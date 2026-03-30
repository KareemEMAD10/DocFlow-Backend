// src/modules/medical_records/services/medical_record.service.ts

import { MedicalRecordModel, MedicalRecordType, RecordStatus, RecordConfidentiality } from '../models/medical_record.model';
import { PatientModel } from '../../patients/models/patients.model';
import { UserModel } from '../../users/models/users.model';
import { EncounterModel } from '../../encounters/models/encounter.model';
import { AuditLogModel } from '../../audit/models/audit.log.model';
import { Op, Sequelize, Transaction } from 'sequelize';
import { sequelize } from '../../../database/connection';
import { v4 as uuidv4 } from 'uuid';
import { NotificationService } from '../../../services/notification.service';

export interface MedicalRecordFilterOptions {
    patientId?: string;
    doctorId?: string;
    encounterId?: string;
    type?: MedicalRecordType | MedicalRecordType[];
    status?: RecordStatus | RecordStatus[];
    confidentiality?: RecordConfidentiality | RecordConfidentiality[];
    fromDate?: Date;
    toDate?: Date;
    search?: string;
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: 'ASC' | 'DESC';
    includeVoided?: boolean;
    onlySigned?: boolean;
    onlyActive?: boolean;
}

export interface MedicalRecordStats {
    total: number;
    byType: Array<{ type: MedicalRecordType; count: number }>;
    byStatus: Array<{ status: RecordStatus; count: number }>;
    byConfidentiality: Array<{ confidentiality: RecordConfidentiality; count: number }>;
    byMonth: Array<{ month: string; count: number }>;
    signed: number;
    draft: number;
    voided: number;
    amended: number;
    aiGenerated: number;
    averagePerPatient: number;
}

export interface NotificationData {
    type: string;
    title: string;
    message: string;  // 👈 بدل body
    data?: any;
}

export class MedicalRecordService {
    
    /**
     * الحصول على السجلات الطبية مع فلترة متقدمة
     */
    async getMedicalRecords(options: MedicalRecordFilterOptions = {}) {
        const {
            patientId,
            doctorId,
            encounterId,
            type,
            status,
            confidentiality,
            fromDate,
            toDate,
            search,
            page = 1,
            limit = 20,
            sortBy = 'recordDate',
            sortOrder = 'DESC',
            includeVoided = false,
            onlySigned = false,
            onlyActive = false
        } = options;

        const offset = (page - 1) * limit;
        const whereClause: any = {};  // 👈 استخدم any بدل WhereOptions

        if (patientId) whereClause.patientId = patientId;
        if (doctorId) whereClause.doctorId = doctorId;
        if (encounterId) whereClause.encounterId = encounterId;
        
        if (type) {
            if (Array.isArray(type)) {
                whereClause.type = { [Op.in]: type };
            } else {
                whereClause.type = type;
            }
        }

        if (status) {
            if (Array.isArray(status)) {
                whereClause.status = { [Op.in]: status };
            } else {
                whereClause.status = status;
            }
        }

        if (confidentiality) {
            if (Array.isArray(confidentiality)) {
                whereClause.confidentiality = { [Op.in]: confidentiality };
            } else {
                whereClause.confidentiality = confidentiality;
            }
        }

        if (!includeVoided) {
            whereClause.status = { [Op.ne]: RecordStatus.VOIDED };
        }

        if (onlySigned) {
            whereClause.isSigned = true;
        }

        if (onlyActive) {
            whereClause[Op.and] = [
                { status: RecordStatus.FINAL },
                {
                    [Op.or]: [
                        { expiryDate: null },
                        { expiryDate: { [Op.gt]: new Date() } }
                    ]
                }
            ];
        }

        if (fromDate || toDate) {
            whereClause.recordDate = {};
            if (fromDate) whereClause.recordDate[Op.gte] = fromDate;
            if (toDate) whereClause.recordDate[Op.lte] = toDate;
        }

        if (search) {
            whereClause[Op.or] = [
                { title: { [Op.iLike]: `%${search}%` } },
                { description: { [Op.iLike]: `%${search}%` } },
                { '$patient.name$': { [Op.iLike]: `%${search}%` } },
                { '$doctor.name$': { [Op.iLike]: `%${search}%` } }
            ];
        }

        const { rows, count } = await MedicalRecordModel.findAndCountAll({
            where: whereClause,
            include: [
                {
                    model: PatientModel,
                    as: 'patient',
                    attributes: ['id', 'name', 'age', 'gender', 'medicalRecordNumber']
                },
                {
                    model: UserModel,
                    as: 'doctor',
                    attributes: ['id', 'name', 'specialization', 'department']
                },
                {
                    model: EncounterModel,
                    as: 'encounter',
                    attributes: ['id', 'visitDate', 'visitType']
                },
                {
                    model: UserModel,
                    as: 'signedByUser',
                    attributes: ['id', 'name']
                }
            ],
            limit,
            offset,
            order: [[sortBy, sortOrder]],
            distinct: true
        });

        return {
            data: rows,
            pagination: {
                total: count,
                page,
                limit,
                totalPages: Math.ceil(count / limit)
            }
        };
    }

    /**
     * الحصول على سجل طبي بالـ ID
     */
    async getMedicalRecordById(id: string, includeVersions: boolean = false): Promise<MedicalRecordModel | null> {
        const record = await MedicalRecordModel.findByPk(id, {
            include: [
                {
                    model: PatientModel,
                    as: 'patient',
                    attributes: ['id', 'name', 'age', 'gender', 'medicalRecordNumber', 'dateOfBirth']
                },
                {
                    model: UserModel,
                    as: 'doctor',
                    attributes: ['id', 'name', 'specialization', 'department']
                },
                {
                    model: EncounterModel,
                    as: 'encounter'
                },
                {
                    model: UserModel,
                    as: 'signedByUser',
                    attributes: ['id', 'name']
                },
                {
                    model: UserModel,
                    as: 'createdByUser',
                    attributes: ['id', 'name']
                },
                {
                    model: UserModel,
                    as: 'updatedByUser',
                    attributes: ['id', 'name']
                }
            ]
        });

        return record;
    }

    /**
     * إنشاء سجل طبي جديد
     */
    async createMedicalRecord(data: any, userId: string, transaction?: Transaction): Promise<MedicalRecordModel> {
        const {
            patientId,
            encounterId,
            type,
            title,
            description,
            content,
            diagnosis,
            medications,
            procedures,
            vitalSigns,
            labResults,
            radiologyResults,
            confidentiality = RecordConfidentiality.NORMAL,
            effectiveDate,
            expiryDate,
            source = 'manual'
        } = data;

        // التحقق من وجود المريض
        const patient = await PatientModel.findByPk(patientId);
        if (!patient) {
            throw new Error('Patient not found');
        }

        // إنشاء السجل
        const medicalRecord = await MedicalRecordModel.create({
            id: uuidv4(),
            patientId,
            encounterId,
            doctorId: userId,
            type,
            title,
            description,
            content: content || {},
            diagnosis,
            medications,
            procedures,
            vitalSigns,
            labResults,
            radiologyResults,
            confidentiality,
            status: RecordStatus.DRAFT,
            recordDate: new Date(),
            effectiveDate: effectiveDate || new Date(),
            expiryDate,
            source,
            aiGenerated: source === 'ai_generated',
            createdBy: userId,
            version: 1
        }, { transaction });

        // تسجيل العملية
        await AuditLogModel.create({
            userId,
            action: 'CREATE',
            entity: 'MedicalRecord',
            entityId: medicalRecord.id,
            newValues: { type, title, patientId }
        }, { transaction });

        return medicalRecord;
    }

    /**
     * تحديث سجل طبي
     */
    async updateMedicalRecord(id: string, updates: any, userId: string, transaction?: Transaction): Promise<MedicalRecordModel> {
        const record = await MedicalRecordModel.findByPk(id);
        if (!record) {
            throw new Error('Medical record not found');
        }

        // لا يمكن تعديل السجلات الموقعة
        if (record.isSigned) {
            throw new Error('Cannot update signed record. Create an amendment instead.');
        }

        const oldValues = { ...record.toJSON() };

        await record.update({
            ...updates,
            updatedBy: userId,
            updatedAt: new Date()
        }, { transaction });

        // تسجيل التعديل
        await AuditLogModel.create({
            userId,
            action: 'UPDATE',
            entity: 'MedicalRecord',
            entityId: id,
            oldValues,
            newValues: updates
        }, { transaction });

        return record;
    }

    /**
     * توقيع سجل طبي
     */
    async signMedicalRecord(id: string, userId: string, transaction?: Transaction): Promise<MedicalRecordModel> {
        const record = await MedicalRecordModel.findByPk(id);
        if (!record) {
            throw new Error('Medical record not found');
        }

        if (record.doctorId !== userId) {
            throw new Error('You can only sign your own records');
        }

        if (record.isSigned) {
            throw new Error('Record is already signed');
        }

        await record.sign(userId);

        // إرسال إشعار
        const notificationData: NotificationData = {
            type: 'RECORD_SIGNED',
            title: 'تم توقيع سجل طبي',
            message: `تم توقيع السجل: ${record.title}`,  // 👈 استخدم message بدل body
            data: { recordId: record.id }
        };

        await NotificationService.sendToPatient(record.patientId, notificationData);

        return record;
    }

    /**
     * إنشاء تعديل على سجل
     */
    async amendMedicalRecord(id: string, content: any, reason: string, userId: string, transaction?: Transaction): Promise<MedicalRecordModel> {
        const record = await MedicalRecordModel.findByPk(id);
        if (!record) {
            throw new Error('Medical record not found');
        }

        const newRecord = await record.amend(content, reason, userId);

        // تسجيل التعديل
        await AuditLogModel.create({
            userId,
            action: 'AMEND',
            entity: 'MedicalRecord',
            entityId: id,
            newValues: { amendmentId: newRecord.id, reason }
        }, { transaction });

        return newRecord;
    }

    /**
     * إلغاء سجل طبي
     */
    async voidMedicalRecord(id: string, reason: string, userId: string, transaction?: Transaction): Promise<void> {
        const record = await MedicalRecordModel.findByPk(id);
        if (!record) {
            throw new Error('Medical record not found');
        }

        await record.void(reason, userId);

        // تسجيل الإلغاء
        await AuditLogModel.create({
            userId,
            action: 'VOID',
            entity: 'MedicalRecord',
            entityId: id,
            newValues: { reason }
        }, { transaction });
    }

    /**
     * الحصول على تاريخ السجل (الإصدارات)
     */
    async getRecordHistory(id: string): Promise<MedicalRecordModel[]> {
        const record = await MedicalRecordModel.findByPk(id);
        if (!record) {
            throw new Error('Medical record not found');
        }

        // جلب جميع الإصدارات
        const versions = await MedicalRecordModel.findAll({
            where: {
                [Op.or]: [
                    { id },
                    { previousVersionId: id },
                    { id: record.previousVersionId }
                ]
            },
            order: [['version', 'ASC']],
            include: [
                {
                    model: UserModel,
                    as: 'createdByUser',
                    attributes: ['id', 'name']
                }
            ]
        });

        return versions;
    }

    /**
     * الحصول على سجلات مريض معين
     */
    async getPatientRecords(patientId: string, options: MedicalRecordFilterOptions = {}): Promise<any> {
        return this.getMedicalRecords({
            ...options,
            patientId
        });
    }

    /**
     * الحصول على إحصائيات السجلات الطبية
     */
    async getStatistics(options: MedicalRecordFilterOptions = {}): Promise<MedicalRecordStats> {
        const whereClause: any = {};  // 👈 استخدم any

        if (options.patientId) whereClause.patientId = options.patientId;
        if (options.doctorId) whereClause.doctorId = options.doctorId;
        if (options.fromDate || options.toDate) {
            whereClause.recordDate = {};
            if (options.fromDate) whereClause.recordDate[Op.gte] = options.fromDate;
            if (options.toDate) whereClause.recordDate[Op.lte] = options.toDate;
        }

        // إحصائيات حسب النوع
        const typeStats = await MedicalRecordModel.findAll({
            where: whereClause,
            attributes: [
                'type',
                [sequelize.fn('COUNT', sequelize.col('id')), 'count']
            ],
            group: ['type']
        });

        // إحصائيات حسب الحالة
        const statusStats = await MedicalRecordModel.findAll({
            where: whereClause,
            attributes: [
                'status',
                [sequelize.fn('COUNT', sequelize.col('id')), 'count']
            ],
            group: ['status']
        });

        // إحصائيات حسب السرية
        const confidentialityStats = await MedicalRecordModel.findAll({
            where: whereClause,
            attributes: [
                'confidentiality',
                [sequelize.fn('COUNT', sequelize.col('id')), 'count']
            ],
            group: ['confidentiality']
        });

        // إحصائيات شهرية
        const monthlyStats = await MedicalRecordModel.findAll({
            where: whereClause,
            attributes: [
                [sequelize.fn('DATE_TRUNC', 'month', sequelize.col('recordDate')), 'month'],
                [sequelize.fn('COUNT', sequelize.col('id')), 'count']
            ],
            group: [sequelize.fn('DATE_TRUNC', 'month', sequelize.col('recordDate'))],
            order: [[sequelize.fn('DATE_TRUNC', 'month', sequelize.col('recordDate')), 'DESC']],
            limit: 12
        });

        // إحصائيات عامة
        const total = await MedicalRecordModel.count({ where: whereClause });
        const signed = await MedicalRecordModel.count({ 
            where: { ...whereClause, isSigned: true } 
        });
        const draft = await MedicalRecordModel.count({ 
            where: { ...whereClause, status: RecordStatus.DRAFT } 
        });
        const voided = await MedicalRecordModel.count({ 
            where: { ...whereClause, status: RecordStatus.VOIDED } 
        });
        const amended = await MedicalRecordModel.count({ 
            where: { ...whereClause, status: RecordStatus.AMENDED } 
        });
        const aiGenerated = await MedicalRecordModel.count({ 
            where: { ...whereClause, aiGenerated: true } 
        });

        // متوسط السجلات لكل مريض
        const patientCount = await PatientModel.count();
        const averagePerPatient = patientCount > 0 ? total / patientCount : 0;

        return {
            total,
            byType: typeStats.map(item => ({
                type: item.get('type') as MedicalRecordType,
                count: parseInt(item.get('count') as string)
            })),
            byStatus: statusStats.map(item => ({
                status: item.get('status') as RecordStatus,
                count: parseInt(item.get('count') as string)
            })),
            byConfidentiality: confidentialityStats.map(item => ({
                confidentiality: item.get('confidentiality') as RecordConfidentiality,
                count: parseInt(item.get('count') as string)
            })),
            byMonth: monthlyStats.map(item => ({
                month: (item.get('month') as Date).toISOString().slice(0, 7),
                count: parseInt(item.get('count') as string)
            })),
            signed,
            draft,
            voided,
            amended,
            aiGenerated,
            averagePerPatient
        };
    }

    /**
     * البحث في السجلات الطبية
     */
    async searchRecords(query: string, options: MedicalRecordFilterOptions = {}): Promise<any> {
        const searchOptions: MedicalRecordFilterOptions = {
            ...options,
            search: query
        };
        return this.getMedicalRecords(searchOptions);
    }

    /**
     * تصدير سجلات مريض
     */
    async exportPatientRecords(patientId: string, format: 'json' | 'csv' = 'json'): Promise<any> {
        const records = await MedicalRecordModel.findAll({
            where: { patientId },
            include: [
                {
                    model: UserModel,
                    as: 'doctor',
                    attributes: ['id', 'name', 'specialization']
                }
            ],
            order: [['recordDate', 'ASC']]
        });

        if (format === 'csv') {
            return this.convertToCSV(records);
        }

        return records;
    }

    /**
     * تحويل السجلات إلى CSV
     */
    private convertToCSV(records: MedicalRecordModel[]): string {
        const headers = ['ID', 'التاريخ', 'النوع', 'العنوان', 'الطبيب', 'التشخيص', 'الحالة', 'موقّع'];
        const rows = records.map(r => [
            r.id,
            r.recordDate.toISOString().slice(0, 10),
            r.type,
            r.title,
            (r as any).doctor?.name || '',
            Array.isArray(r.diagnosis) ? r.diagnosis.join('; ') : '',
            r.status,
            r.isSigned ? 'نعم' : 'لا'
        ]);
        
        return [headers.join(','), ...rows.map(row => row.join(','))].join('\n');
    }

    /**
     * التحقق من صلاحية الوصول للسجل
     */
    async checkAccess(recordId: string, userId: string, userRole: string): Promise<boolean> {
        const record = await MedicalRecordModel.findByPk(recordId);
        if (!record) {
            return false;
        }

        // Admin يمكنه الوصول لكل شيء
        if (userRole === 'admin') {
            return true;
        }

        // الطبيب يمكنه الوصول لسجلاته فقط
        if (userRole === 'doctor' && record.doctorId === userId) {
            return true;
        }

        // التحقق من السرية
        if (record.isConfidential()) {
            return false;
        }

        // ممرض/صيدلي يمكنهم الوصول للسجلات غير السرية
        if (['nurse', 'pharmacist'].includes(userRole)) {
            return !record.isConfidential();
        }

        return false;
    }

    /**
     * الحصول على سجلات تحتاج مراجعة
     */
    async getRecordsNeedingReview(doctorId?: string): Promise<MedicalRecordModel[]> {
        const whereClause: any = {  // 👈 استخدم any
            status: RecordStatus.DRAFT,
            isSigned: false
        };

        if (doctorId) {
            whereClause.doctorId = doctorId;
        }

        return await MedicalRecordModel.findAll({
            where: whereClause,
            include: [
                {
                    model: PatientModel,
                    as: 'patient',
                    attributes: ['id', 'name', 'medicalRecordNumber']
                }
            ],
            order: [['createdAt', 'ASC']]
        });
    }

    /**
     * دمج سجلين (للمسؤولين فقط)
     */
    async mergeRecords(sourceId: string, targetId: string, userId: string, transaction?: Transaction): Promise<MedicalRecordModel> {
        const source = await MedicalRecordModel.findByPk(sourceId);
        const target = await MedicalRecordModel.findByPk(targetId);

        if (!source || !target) {
            throw new Error('One or both records not found');
        }

        // دمج المحتوى
        const mergedContent = {
            ...target.content,
            ...source.content,
            mergedFrom: sourceId,
            mergedAt: new Date(),
            mergedBy: userId
        };

        // تحديث الهدف
        await target.update({
            content: mergedContent,
            updatedBy: userId
        }, { transaction });

        // إلغاء المصدر
        await source.void(`Merged into record ${targetId}`, userId);

        return target;
    }

    /**
     * تنظيف السجلات القديمة
     */
    async cleanupOldRecords(daysOld: number = 365): Promise<number> {
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - daysOld);

        const oldRecords = await MedicalRecordModel.findAll({
            where: {
                status: RecordStatus.VOIDED,
                updatedAt: { [Op.lt]: cutoffDate }
            }
        });

        let deletedCount = 0;
        for (const record of oldRecords) {
            await record.destroy(); // hard delete
            deletedCount++;
        }

        return deletedCount;
    }
}

export default new MedicalRecordService();