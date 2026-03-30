// src/modules/medical_records/controllers/medical_record.controller.ts

import { Request, Response } from 'express';
import { MedicalRecordModel, MedicalRecordType, RecordStatus, RecordConfidentiality } from '../models/medical_record.model.js';
import { PatientModel } from '../../patients/models/patients.model.js';
import { EncounterModel } from '../../encounters/models/encounter.model.js';
import { AuditLogModel } from '../../audit/models/audit.log.model.js';
import { Op, Sequelize } from 'sequelize';
import { v4 as uuidv4 } from 'uuid';
import { sequelize } from '../../../database/connection.js';
import { UserModel } from '../../users/models/users.model.js';

export class MedicalRecordController {
    
    /**
     * إنشاء سجل طبي جديد
     */
    static async create(req: Request, res: Response) {
        try {
            const doctorId = (req as any).user?.id;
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
                confidentiality,
                effectiveDate,
                expiryDate,
                source = 'manual'
            } = req.body;

            if (!doctorId) {
                return res.status(401).json({ 
                    success: false,
                    error: "غير مصرح بهذا الإجراء" 
                });
            }

            // التحقق من وجود المريض
            const patient = await PatientModel.findByPk(patientId as string);
            if (!patient) {
                return res.status(404).json({ 
                    success: false,
                    error: "المريض غير موجود" 
                });
            }

            // إنشاء السجل
            const medicalRecord = await MedicalRecordModel.create({
                id: uuidv4(),
                patientId,
                encounterId,
                doctorId,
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
                confidentiality: confidentiality || RecordConfidentiality.NORMAL,
                status: RecordStatus.DRAFT,
                recordDate: new Date(),
                effectiveDate: effectiveDate || new Date(),
                expiryDate,
                source,
                aiGenerated: source === 'ai_generated',
                createdBy: doctorId,
                version: 1
            });

            // تسجيل العملية
            await AuditLogModel.create({
                userId: doctorId,
                action: 'CREATE',
                entity: 'MedicalRecord',
                entityId: medicalRecord.id,
                newValues: { type, title, patientId }
            });

            return res.status(201).json({
                success: true,
                message: "✅ تم إنشاء السجل الطبي بنجاح",
                data: medicalRecord
            });

        } catch (error: any) {
            console.error('❌ Error creating medical record:', error);
            return res.status(500).json({ 
                success: false,
                error: error.message || "حدث خطأ أثناء إنشاء السجل الطبي" 
            });
        }
    }

    /**
     * الحصول على سجل طبي بالـ ID
     */
    static async getById(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const userId = (req as any).user?.id;
            const userRole = (req as any).user?.role;

            // ✅ إضافة as string
            const record = await MedicalRecordModel.findByPk(id as string, {
                include: [
                    {
                        model: PatientModel,
                        as: 'patient',
                        attributes: ['id', 'name', 'age', 'gender', 'medicalRecordNumber']
                    },
                    {
                        model: UserModel,
                        as: 'doctor',
                        attributes: ['id', 'name', 'specialization']
                    },
                    {
                        model: EncounterModel,
                        as: 'encounter'
                    }
                ]
            });

            if (!record) {
                return res.status(404).json({ 
                    success: false,
                    error: "السجل الطبي غير موجود" 
                });
            }

            // التحقق من الصلاحية
            if (record.isConfidential && userRole !== 'admin' && record.doctorId !== userId) {
                return res.status(403).json({ 
                    success: false,
                    error: "لا تملك صلاحية الوصول إلى هذا السجل السري" 
                });
            }

            return res.status(200).json({
                success: true,
                data: record
            });

        } catch (error: any) {
            console.error('❌ Error fetching medical record:', error);
            return res.status(500).json({ 
                success: false,
                error: error.message 
            });
        }
    }

    /**
     * الحصول على سجلات مريض معين
     */
    static async getByPatient(req: Request, res: Response) {
        try {
            const { patientId } = req.params;
            const { 
                type, 
                status, 
                fromDate, 
                toDate, 
                page = 1, 
                limit = 20,
                includeVoided = false 
            } = req.query;

            const offset = (Number(page) - 1) * Number(limit);

            const whereClause: any = { patientId: patientId as string };

            if (!includeVoided) {
                whereClause.status = { [Op.ne]: RecordStatus.VOIDED };
            }

            if (type) {
                whereClause.type = type;
            }

            if (status) {
                whereClause.status = status;
            }

            if (fromDate || toDate) {
                whereClause.recordDate = {};
                if (fromDate) whereClause.recordDate[Op.gte] = new Date(fromDate as string);
                if (toDate) whereClause.recordDate[Op.lte] = new Date(toDate as string);
            }

            const records = await MedicalRecordModel.findAndCountAll({
                where: whereClause,
                include: [
                    {
                        model: UserModel,
                        as: 'doctor',
                        attributes: ['id', 'name', 'specialization']
                    }
                ],
                order: [['recordDate', 'DESC']],
                limit: Number(limit),
                offset
            });

            return res.status(200).json({
                success: true,
                data: records.rows,
                total: records.count,
                page: Number(page),
                totalPages: Math.ceil(records.count / Number(limit))
            });

        } catch (error: any) {
            console.error('❌ Error fetching patient records:', error);
            return res.status(500).json({ 
                success: false,
                error: error.message 
            });
        }
    }

    /**
     * تحديث سجل طبي
     */
    static async update(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const doctorId = (req as any).user?.id;
            const updates = req.body;

            // ✅ إضافة as string
            const record = await MedicalRecordModel.findByPk(id as string);

            if (!record) {
                return res.status(404).json({ 
                    success: false,
                    error: "السجل الطبي غير موجود" 
                });
            }

            // التحقق من الصلاحية
            if (record.doctorId !== doctorId && (req as any).user?.role !== 'admin') {
                return res.status(403).json({ 
                    success: false,
                    error: "لا تملك صلاحية تعديل هذا السجل" 
                });
            }

            // لا يمكن تعديل السجلات الموقعة
            if (record.isSigned) {
                return res.status(400).json({ 
                    success: false,
                    error: "لا يمكن تعديل سجل موقع. قم بإنشاء تعديل (amendment) بدلاً من ذلك." 
                });
            }

            const oldValues = { ...record.toJSON() };
            
            // تحديث السجل
            await record.update({
                ...updates,
                updatedBy: doctorId,
                updatedAt: new Date()
            });

            // تسجيل التعديل
            await AuditLogModel.create({
                userId: doctorId,
                action: 'UPDATE',
                entity: 'MedicalRecord',
                entityId: id,
                oldValues,
                newValues: updates
            });

            return res.status(200).json({
                success: true,
                message: "✅ تم تحديث السجل الطبي بنجاح",
                data: record
            });

        } catch (error: any) {
            console.error('❌ Error updating medical record:', error);
            return res.status(500).json({ 
                success: false,
                error: error.message 
            });
        }
    }

    /**
     * توقيع سجل طبي
     */
    static async sign(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const doctorId = (req as any).user?.id;

            // ✅ إضافة as string
            const record = await MedicalRecordModel.findByPk(id as string);

            if (!record) {
                return res.status(404).json({ 
                    success: false,
                    error: "السجل الطبي غير موجود" 
                });
            }

            if (record.doctorId !== doctorId) {
                return res.status(403).json({ 
                    success: false,
                    error: "أنت فقط من يمكنه توقيع سجلاتك" 
                });
            }

            if (record.isSigned) {
                return res.status(400).json({ 
                    success: false,
                    error: "السجل موقع بالفعل" 
                });
            }

            await record.sign(doctorId);

            return res.status(200).json({
                success: true,
                message: "✅ تم توقيع السجل الطبي بنجاح",
                data: record
            });

        } catch (error: any) {
            console.error('❌ Error signing medical record:', error);
            return res.status(500).json({ 
                success: false,
                error: error.message 
            });
        }
    }

    /**
     * إنشاء تعديل (Amendment) على سجل
     */
    static async amend(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const { content, reason } = req.body;
            const doctorId = (req as any).user?.id;

            // ✅ إضافة as string
            const record = await MedicalRecordModel.findByPk(id as string);

            if (!record) {
                return res.status(404).json({ 
                    success: false,
                    error: "السجل الطبي غير موجود" 
                });
            }

            if (record.doctorId !== doctorId && (req as any).user?.role !== 'admin') {
                return res.status(403).json({ 
                    success: false,
                    error: "لا تملك صلاحية تعديل هذا السجل" 
                });
            }

            const newRecord = await record.amend(content, reason, doctorId);

            return res.status(201).json({
                success: true,
                message: "✅ تم إنشاء تعديل على السجل بنجاح",
                data: newRecord
            });

        } catch (error: any) {
            console.error('❌ Error amending medical record:', error);
            return res.status(500).json({ 
                success: false,
                error: error.message 
            });
        }
    }

    /**
     * إلغاء سجل طبي
     */
    static async void(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const { reason } = req.body;
            const doctorId = (req as any).user?.id;

            // ✅ إضافة as string
            const record = await MedicalRecordModel.findByPk(id as string);

            if (!record) {
                return res.status(404).json({ 
                    success: false,
                    error: "السجل الطبي غير موجود" 
                });
            }

            if (record.doctorId !== doctorId && (req as any).user?.role !== 'admin') {
                return res.status(403).json({ 
                    success: false,
                    error: "لا تملك صلاحية إلغاء هذا السجل" 
                });
            }

            await record.void(reason, doctorId);

            return res.status(200).json({
                success: true,
                message: "✅ تم إلغاء السجل الطبي بنجاح"
            });

        } catch (error: any) {
            console.error('❌ Error voiding medical record:', error);
            return res.status(500).json({ 
                success: false,
                error: error.message 
            });
        }
    }

    /**
     * الحصول على تاريخ السجل (الإصدارات)
     */
    static async getHistory(req: Request, res: Response) {
        try {
            const { id } = req.params;

            // ✅ إضافة as string
            const record = await MedicalRecordModel.findByPk(id as string);

            if (!record) {
                return res.status(404).json({ 
                    success: false,
                    error: "السجل الطبي غير موجود" 
                });
            }

            // جلب جميع الإصدارات
            const versions = await MedicalRecordModel.findAll({
                where: {
                    [Op.or]: [
                        { id: id as string },
                        { previousVersionId: id as string },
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

            return res.status(200).json({
                success: true,
                data: versions
            });

        } catch (error: any) {
            console.error('❌ Error fetching record history:', error);
            return res.status(500).json({ 
                success: false,
                error: error.message 
            });
        }
    }

    /**
     * البحث في السجلات الطبية
     */
    static async search(req: Request, res: Response) {
        try {
            const { 
                query,
                patientId,
                doctorId,
                type,
                fromDate,
                toDate,
                page = 1,
                limit = 20 
            } = req.query;

            const offset = (Number(page) - 1) * Number(limit);

            const whereClause: any = {};

            if (patientId) whereClause.patientId = patientId as string;
            if (doctorId) whereClause.doctorId = doctorId as string;
            if (type) whereClause.type = type;

            if (fromDate || toDate) {
                whereClause.recordDate = {};
                if (fromDate) whereClause.recordDate[Op.gte] = new Date(fromDate as string);
                if (toDate) whereClause.recordDate[Op.lte] = new Date(toDate as string);
            }

            if (query) {
                whereClause[Op.or] = [
                    { title: { [Op.iLike]: `%${query}%` } },
                    { description: { [Op.iLike]: `%${query}%` } },
                    { diagnosis: { [Op.overlap]: [query] } }
                ];
            }

            const records = await MedicalRecordModel.findAndCountAll({
                where: whereClause,
                include: [
                    {
                        model: PatientModel,
                        as: 'patient',
                        attributes: ['id', 'name', 'medicalRecordNumber']
                    },
                    {
                        model: UserModel,
                        as: 'doctor',
                        attributes: ['id', 'name']
                    }
                ],
                order: [['recordDate', 'DESC']],
                limit: Number(limit),
                offset
            });

            return res.status(200).json({
                success: true,
                data: records.rows,
                total: records.count,
                page: Number(page),
                totalPages: Math.ceil(records.count / Number(limit))
            });

        } catch (error: any) {
            console.error('❌ Error searching medical records:', error);
            return res.status(500).json({ 
                success: false,
                error: error.message 
            });
        }
    }

    /**
     * إحصائيات السجلات الطبية
     */
    static async getStatistics(req: Request, res: Response) {
        try {
            const { patientId, doctorId, fromDate, toDate } = req.query;

            const whereClause: any = {};

            if (patientId) whereClause.patientId = patientId as string;
            if (doctorId) whereClause.doctorId = doctorId as string;

            if (fromDate || toDate) {
                whereClause.recordDate = {};
                if (fromDate) whereClause.recordDate[Op.gte] = new Date(fromDate as string);
                if (toDate) whereClause.recordDate[Op.lte] = new Date(toDate as string);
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

            // إحصائيات حسب الشهر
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

            return res.status(200).json({
                success: true,
                data: {
                    byType: typeStats,
                    monthly: monthlyStats,
                    total: await MedicalRecordModel.count({ where: whereClause }),
                    signed: await MedicalRecordModel.count({ where: { ...whereClause, isSigned: true } }),
                    draft: await MedicalRecordModel.count({ where: { ...whereClause, status: RecordStatus.DRAFT } })
                }
            });

        } catch (error: any) {
            console.error('❌ Error getting statistics:', error);
            return res.status(500).json({ 
                success: false,
                error: error.message 
            });
        }
    }

    /**
     * تصدير سجلات المريض
     */
    static async exportPatientRecords(req: Request, res: Response) {
        try {
            const { patientId } = req.params;
            const { format = 'json' } = req.query;

            const records = await MedicalRecordModel.findAll({
                where: { patientId: patientId as string },
                include: [
                    {
                        model: UserModel,
                        as: 'doctor',
                        attributes: ['id', 'name']
                    }
                ],
                order: [['recordDate', 'ASC']]
            });

            if (format === 'csv') {
                // تحويل لـ CSV
                const csvData = this.convertToCSV(records);
                res.setHeader('Content-Type', 'text/csv');
                res.setHeader('Content-Disposition', `attachment; filename=patient_${patientId}_records.csv`);
                return res.send(csvData);
            }

            // تصدير JSON
            res.setHeader('Content-Type', 'application/json');
            res.setHeader('Content-Disposition', `attachment; filename=patient_${patientId}_records.json`);
            return res.json(records);

        } catch (error: any) {
            console.error('❌ Error exporting records:', error);
            return res.status(500).json({ 
                success: false,
                error: error.message 
            });
        }
    }

    private static convertToCSV(records: any[]): string {
        const headers = ['ID', 'التاريخ', 'النوع', 'العنوان', 'الطبيب', 'الحالة'];
        const rows = records.map(r => [
            r.id,
            r.recordDate,
            r.type,
            r.title,
            r.doctor?.name,
            r.status
        ]);
        
        return [headers.join(','), ...rows.map(row => row.join(','))].join('\n');
    }
}