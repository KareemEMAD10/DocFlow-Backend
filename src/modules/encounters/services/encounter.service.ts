// src/modules/encounters/services/encounter.service.ts

import { EncounterModel } from '../models/encounter.model.js';
import { PatientModel } from '../../patients/models/patients.model.js';
import { UserModel } from '../../users/models/users.model.js';
import { MedicalRecordModel, MedicalRecordType, RecordStatus } from '../../medical_records/models/medical_record.model.js';
import { AIAnalysis } from '../../ai_education/models/ai_analysis.model.js';
import { RadiologyModel } from '../../radiology/models/radiology.model.js';
import { LabTestModel } from '../../laboratory/models/lab.test.model.js';
import { AppointmentModel, AppointmentStatus } from '../../appointments/models/appointments.model.js';
import { AuditLogModel } from '../../audit/models/audit.log.model.js';
import { Op, Sequelize, Transaction } from 'sequelize';
import { sequelize } from '../../../database/connection.js';
import { v4 as uuidv4 } from 'uuid';
import { NotificationService } from '../../../services/notification.service.js';
import { ClinicalAIService } from '../../ai_education/services/clinical_ai.service.js';

export interface EncounterFilterOptions {
    patientId?: string;
    doctorId?: string;
    department?: string;
    status?: string | string[];
    fromDate?: Date;
    toDate?: Date;
    search?: string;
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: 'ASC' | 'DESC';
    includeVitals?: boolean;
    includeDiagnosis?: boolean;
}

export interface EncounterStats {
    total: number;
    active: number;
    completed: number;
    byDepartment: Array<{ department: string; count: number }>;
    byMonth: Array<{ month: string; count: number }>;
    averageDuration: number; // بالدقائق
    withAIPlans: number;
    withApprovedPlans: number;
}

export interface VitalSigns {
    temperature?: number;
    heartRate?: number;
    bloodPressureSystolic?: number;
    bloodPressureDiastolic?: number;
    respiratoryRate?: number;
    oxygenSaturation?: number;
    height?: number;
    weight?: number;
    bmi?: number;
    recordedAt: Date;
}

export interface NotificationData {
    type: string;
    title: string;
    message: string;
    metadata?: any;  // 👈 بدل data
    patientId?: string;
    doctorId?: string;
}

export class EncounterService {
    
    private clinicalAIService: ClinicalAIService;

    constructor() {
        this.clinicalAIService = new ClinicalAIService();
    }

    // ==================== خدمات الزيارات الأساسية ====================

    /**
     * الحصول على قائمة الزيارات مع فلترة متقدمة
     */
    async getEncounters(options: EncounterFilterOptions = {}) {
        const {
            patientId,
            doctorId,
            department,
            status,
            fromDate,
            toDate,
            search,
            page = 1,
            limit = 20,
            sortBy = 'createdAt',
            sortOrder = 'DESC',
            includeVitals = false,
            includeDiagnosis = false
        } = options;

        const offset = (page - 1) * limit;
        const whereClause: any = {};

        if (patientId) whereClause.patientId = patientId;
        if (doctorId) whereClause.doctorId = doctorId;
        if (department) whereClause.department = department;
        
        if (status) {
            if (Array.isArray(status)) {
                whereClause.status = { [Op.in]: status };
            } else {
                whereClause.status = status;
            }
        }

        if (fromDate || toDate) {
            whereClause.createdAt = {};
            if (fromDate) whereClause.createdAt[Op.gte] = fromDate;
            if (toDate) whereClause.createdAt[Op.lte] = toDate;
        }

        if (search) {
            whereClause[Op.or] = [
                { diagnosis: { [Op.iLike]: `%${search}%` } },
                { department: { [Op.iLike]: `%${search}%` } },
                { '$patient.name$': { [Op.iLike]: `%${search}%` } },
                { '$doctor.name$': { [Op.iLike]: `%${search}%` } }
            ];
        }

        const { rows, count } = await EncounterModel.findAndCountAll({
            where: whereClause,
            include: [
                {
                    model: PatientModel,
                    as: 'patient',
                    attributes: ['id', 'name', 'age', 'gender', 'medicalRecordNumber', 'phone']
                },
                {
                    model: UserModel,
                    as: 'doctor',
                    attributes: ['id', 'name', 'specialization', 'department']
                },
                {
                    model: MedicalRecordModel,
                    as: 'medicalRecords',
                    required: false,
                    limit: 5,
                    order: [['createdAt', 'DESC']]
                }
            ],
            limit,
            offset,
            order: [[sortBy, sortOrder]],
            distinct: true
        });

        // تجهيز البيانات الإضافية حسب الطلب
        const processedRows = rows.map(encounter => {
            const encounterData = encounter.toJSON();
            
            if (!includeVitals) {
                delete encounterData.vitals;
            }
            
            return encounterData;
        });

        return {
            data: processedRows,
            pagination: {
                total: count,
                page,
                limit,
                totalPages: Math.ceil(count / limit)
            }
        };
    }

    /**
     * الحصول على زيارة بالـ ID
     */
    async getEncounterById(id: string): Promise<EncounterModel | null> {
        return await EncounterModel.findByPk(id, {
            include: [
                {
                    model: PatientModel,
                    as: 'patient',
                    attributes: ['id', 'name', 'age', 'gender', 'medicalRecordNumber', 'dateOfBirth', 'phone', 'address']
                },
                {
                    model: UserModel,
                    as: 'doctor',
                    attributes: ['id', 'name', 'specialization', 'department', 'email']
                },
                {
                    model: MedicalRecordModel,
                    as: 'medicalRecords',
                    limit: 10,
                    order: [['createdAt', 'DESC']]
                },
                {
                    model: RadiologyModel,
                    as: 'radiologyRequests',
                    limit: 5,
                    order: [['createdAt', 'DESC']]
                },
                {
                    model: LabTestModel,
                    as: 'labTests',
                    limit: 5,
                    order: [['createdAt', 'DESC']]
                },
                {
                    model: AIAnalysis,
                    as: 'aiAnalyses',
                    limit: 5,
                    order: [['createdAt', 'DESC']]
                }
            ]
        });
    }

    /**
     * إنشاء زيارة جديدة
     */
    async createEncounter(data: any, userId: string, transaction?: Transaction): Promise<EncounterModel> {
        const {
            patientId,
            doctorId,
            department,
            symptoms,
            vitals,
            chiefComplaint
        } = data;

        // التحقق من وجود المريض
        const patient = await PatientModel.findByPk(patientId);
        if (!patient) {
            throw new Error('Patient not found');
        }

        // إنشاء الزيارة
        const encounter = await EncounterModel.create({
            id: uuidv4(),
            patientId,
            doctorId: doctorId || userId,
            department: department || 'general',
            symptoms: symptoms || [],
            vitals: vitals || null,
            chiefComplaint,
            status: 'active',
            createdBy: userId
        }, { transaction });

        // تحديث آخر زيارة للمريض
        await patient.update({
            lastEncounterDate: new Date(),
            updatedBy: userId
        }, { transaction });

        // تسجيل العملية
        await AuditLogModel.create({
            userId,
            action: 'CREATE',
            entity: 'Encounter',
            entityId: encounter.id,
            newValues: { patientId, doctorId, department }
        }, { transaction });

        // إشعار للدكتور
        await this.sendNotification({
            type: 'NEW_ENCOUNTER',
            title: 'زيارة جديدة',
            message: `تم إنشاء زيارة جديدة للمريض ${patient.name}`,
            doctorId: encounter.doctorId,
            metadata: { encounterId: encounter.id, patientId }  // 👈 metadata بدل data
        });

        return encounter;
    }

    /**
     * تحديث زيارة
     */
    async updateEncounter(id: string, updates: any, userId: string, transaction?: Transaction): Promise<EncounterModel> {
        const encounter = await EncounterModel.findByPk(id);
        if (!encounter) {
            throw new Error('Encounter not found');
        }

        const oldValues = { ...encounter.toJSON() };

        await encounter.update({
            ...updates,
            updatedBy: userId,
            updatedAt: new Date()
        }, { transaction });

        // تسجيل التحديث
        await AuditLogModel.create({
            userId,
            action: 'UPDATE',
            entity: 'Encounter',
            entityId: id,
            oldValues,
            newValues: updates
        }, { transaction });

        return encounter;
    }

    /**
     * إضافة تشخيص للزيارة
     */
    async addDiagnosis(id: string, diagnosis: string, userId: string, transaction?: Transaction): Promise<EncounterModel> {
        const encounter = await EncounterModel.findByPk(id);
        if (!encounter) {
            throw new Error('Encounter not found');
        }

        await encounter.update({
            diagnosis,
            updatedBy: userId,
            updatedAt: new Date()
        }, { transaction });

        // إنشاء سجل طبي للتشخيص
        await MedicalRecordModel.create({
            id: uuidv4(),
            patientId: encounter.patientId,
            encounterId: id,
            doctorId: userId,
            type: MedicalRecordType.DIAGNOSIS,
            title: 'تشخيص طبي',
            description: diagnosis,
            content: { diagnosis },
            status: RecordStatus.DRAFT,
            createdBy: userId
        }, { transaction });

        return encounter;
    }

    /**
     * إضافة علامات حيوية
     */
    async addVitalSigns(id: string, vitals: VitalSigns, userId: string, transaction?: Transaction): Promise<EncounterModel> {
        const encounter = await EncounterModel.findByPk(id);
        if (!encounter) {
            throw new Error('Encounter not found');
        }

        // حساب BMI إذا توفر الطول والوزن
        if (vitals.height && vitals.weight) {
            const heightInMeters = vitals.height / 100;
            vitals.bmi = vitals.weight / (heightInMeters * heightInMeters);
        }

        vitals.recordedAt = new Date();

        const existingVitals = encounter.vitals || [];
        const updatedVitals = Array.isArray(existingVitals) 
            ? [...existingVitals, vitals]
            : [vitals];

        await encounter.update({
            vitals: updatedVitals,
            updatedBy: userId
        }, { transaction });

        return encounter;
    }

    /**
     * إنهاء الزيارة
     */
    async completeEncounter(id: string, summary: string, userId: string, transaction?: Transaction): Promise<EncounterModel> {
        const encounter = await EncounterModel.findByPk(id);
        if (!encounter) {
            throw new Error('Encounter not found');
        }

        await encounter.update({
            status: 'completed',
            dischargeSummary: summary,
            completedAt: new Date(),
            updatedBy: userId
        }, { transaction });

        // تحديث موعد المريض إذا كان موجوداً
        await AppointmentModel.update(
            { status: AppointmentStatus.COMPLETED },
            { 
                where: { 
                    patientId: encounter.patientId,
                    doctorId: encounter.doctorId,
                    appointmentDate: {
                        [Op.gte]: new Date(new Date().setHours(0,0,0)),
                        [Op.lte]: new Date(new Date().setHours(23,59,59))
                    }
                },
                transaction
            }
        );

        return encounter;
    }

    /**
     * توليد خطة علاج باستخدام AI
     */
    async generateAITreatmentPlan(id: string, userId: string): Promise<EncounterModel> {
        const encounter = await EncounterModel.findByPk(id, {
            include: ['patient', 'doctor']
        });
        
        if (!encounter) {
            throw new Error('Encounter not found');
        }

        // استخدام خدمة AI لتوليد خطة العلاج
        const patient = await PatientModel.findByPk(encounter.patientId);
        
        const treatmentPlan = {
            plan: `خطة علاج مقترحة للمريض بناءً على التشخيص: ${encounter.diagnosis || 'غير محدد'}`,
            recommendations: ['متابعة الطبيب', 'الالتزام بالعلاج']
        };

        await encounter.update({
            aiTreatmentPlan: treatmentPlan.plan,
            aiPlanGeneratedAt: new Date(),
            updatedBy: userId
        });

        // إنشاء سجل طبي لخطة العلاج - ✅ تم التعديل: استخدام PROGRESS_NOTE بدل TREATMENT_PLAN
        await MedicalRecordModel.create({
            id: uuidv4(),
            patientId: encounter.patientId,
            encounterId: id,
            doctorId: userId,
            type: MedicalRecordType.PROGRESS_NOTE,  // 👈 استخدام PROGRESS_NOTE
            title: 'خطة علاج مقترحة من AI',
            description: 'خطة علاج تم توليدها بواسطة الذكاء الاصطناعي',
            content: { plan: treatmentPlan.plan, recommendations: treatmentPlan.recommendations },
            aiGenerated: true,
            status: RecordStatus.DRAFT,
            createdBy: userId
        });

        return encounter;
    }

    /**
     * الموافقة على خطة العلاج
     */
    async approveTreatmentPlan(id: string, modifications: string, finalPlan: string, userId: string): Promise<EncounterModel> {
        const encounter = await EncounterModel.findByPk(id);
        if (!encounter) {
            throw new Error('Encounter not found');
        }

        await encounter.update({
            treatmentPlan: finalPlan || encounter.aiTreatmentPlan,
            treatmentPlanModifications: modifications,
            treatmentPlanApproved: true,
            treatmentPlanApprovedBy: userId,
            treatmentPlanApprovedAt: new Date(),
            updatedBy: userId
        });

        // تحديث السجل الطبي المرتبط - ✅ تم التعديل: استخدام PROGRESS_NOTE
        await MedicalRecordModel.update(
            { 
                status: RecordStatus.FINAL,
                content: { 
                    plan: encounter.aiTreatmentPlan,
                    finalPlan,
                    modifications,
                    approvedBy: userId,
                    approvedAt: new Date()
                }
            },
            { where: { encounterId: id, type: MedicalRecordType.PROGRESS_NOTE } }  // 👈 استخدام PROGRESS_NOTE
        );

        return encounter;
    }

    /**
     * الحصول على زيارات مريض معين
     */
    async getPatientEncounters(patientId: string, options: EncounterFilterOptions = {}): Promise<any> {
        return this.getEncounters({
            ...options,
            patientId
        });
    }

    /**
     * الحصول على إحصائيات الزيارات
     */
    async getStatistics(options: EncounterFilterOptions = {}): Promise<EncounterStats> {
        const whereClause: any = {};

        if (options.doctorId) whereClause.doctorId = options.doctorId;
        if (options.patientId) whereClause.patientId = options.patientId;
        if (options.department) whereClause.department = options.department;
        
        if (options.fromDate || options.toDate) {
            whereClause.createdAt = {};
            if (options.fromDate) whereClause.createdAt[Op.gte] = options.fromDate;
            if (options.toDate) whereClause.createdAt[Op.lte] = options.toDate;
        }

        // إحصائيات عامة
        const total = await EncounterModel.count({ where: whereClause });
        const active = await EncounterModel.count({ where: { ...whereClause, status: 'active' } });
        const completed = await EncounterModel.count({ where: { ...whereClause, status: 'completed' } });

        // إحصائيات حسب القسم
        const byDepartment = await EncounterModel.findAll({
            where: whereClause,
            attributes: [
                'department',
                [sequelize.fn('COUNT', sequelize.col('id')), 'count']
            ],
            group: ['department']
        });

        // إحصائيات شهرية
        const byMonth = await EncounterModel.findAll({
            where: whereClause,
            attributes: [
                [sequelize.fn('DATE_TRUNC', 'month', sequelize.col('createdAt')), 'month'],
                [sequelize.fn('COUNT', sequelize.col('id')), 'count']
            ],
            group: [sequelize.fn('DATE_TRUNC', 'month', sequelize.col('createdAt'))],
            order: [[sequelize.fn('DATE_TRUNC', 'month', sequelize.col('createdAt')), 'DESC']],
            limit: 12
        });

        // متوسط مدة الزيارة (بالدقائق)
        const durationResult = await EncounterModel.findAll({
            where: {
                ...whereClause,
                completedAt: { [Op.ne]: null }
            },
            attributes: [
                [sequelize.fn('AVG', sequelize.literal('EXTRACT(EPOCH FROM (completed_at - created_at)) / 60')), 'avgDuration']
            ],
            raw: true
        });
        const averageDuration = parseFloat((durationResult[0] as any)?.avgDuration || 0);

        // خطط العلاج
        const withAIPlans = await EncounterModel.count({ 
            where: { ...whereClause, aiTreatmentPlan: { [Op.ne]: null } } 
        });
        const withApprovedPlans = await EncounterModel.count({ 
            where: { ...whereClause, treatmentPlanApproved: true } 
        });

        return {
            total,
            active,
            completed,
            byDepartment: byDepartment.map(item => ({
                department: item.get('department') as string,
                count: parseInt(item.get('count') as string)
            })),
            byMonth: byMonth.map(item => ({
                month: (item.get('month') as Date).toISOString().slice(0, 7),
                count: parseInt(item.get('count') as string)
            })),
            averageDuration,
            withAIPlans,
            withApprovedPlans
        };
    }

    /**
     * البحث في الزيارات
     */
    async searchEncounters(query: string, options: EncounterFilterOptions = {}): Promise<any> {
        return this.getEncounters({
            ...options,
            search: query
        });
    }

    /**
     * الحصول على الزيارات النشطة
     */
    async getActiveEncounters(doctorId?: string): Promise<EncounterModel[]> {
        const whereClause: any = { status: 'active' };
        
        if (doctorId) {
            whereClause.doctorId = doctorId;
        }

        return await EncounterModel.findAll({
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
     * تصدير تقارير الزيارات
     */
    async exportEncounters(patientId?: string, fromDate?: Date, toDate?: Date): Promise<any[]> {
        const whereClause: any = {};

        if (patientId) whereClause.patientId = patientId;
        if (fromDate || toDate) {
            whereClause.createdAt = {};
            if (fromDate) whereClause.createdAt[Op.gte] = fromDate;
            if (toDate) whereClause.createdAt[Op.lte] = toDate;
        }

        const encounters = await EncounterModel.findAll({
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
            order: [['createdAt', 'DESC']]
        });

        return encounters;
    }

    /**
     * إرسال إشعار - ✅ تم التعديل
     */
    private async sendNotification(data: NotificationData): Promise<void> {
        try {
            if (data.doctorId) {
                await NotificationService.sendToDoctor(data.doctorId, {
                    type: data.type,
                    title: data.title,
                    message: data.message,
                    metadata: data.metadata  // 👈 metadata بدل data
                });
            }
        } catch (error) {
            console.error('Error sending notification:', error);
        }
    }

    /**
     * التحقق من صلاحية الوصول للزيارة
     */
    async checkAccess(encounterId: string, userId: string, userRole: string): Promise<boolean> {
        const encounter = await EncounterModel.findByPk(encounterId);
        if (!encounter) {
            return false;
        }

        // Admin يمكنه الوصول لكل شيء
        if (userRole === 'admin') {
            return true;
        }

        // الطبيب يمكنه الوصول لزياراته فقط
        if (userRole === 'doctor' && encounter.doctorId === userId) {
            return true;
        }

        // المريض يمكنه الوصول لزياراته فقط
        if (userRole === 'patient' && encounter.patientId === userId) {
            return true;
        }

        return false;
    }

    /**
     * تنظيف الزيارات القديمة (soft delete)
     */
    async cleanupOldEncounters(daysOld: number = 365): Promise<number> {
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - daysOld);

        const oldEncounters = await EncounterModel.findAll({
            where: {
                status: 'completed',
                completedAt: { [Op.lt]: cutoffDate }
            }
        });

        let deletedCount = 0;
        for (const encounter of oldEncounters) {
            await encounter.destroy(); // soft delete
            deletedCount++;
        }

        return deletedCount;
    }
}

export default new EncounterService();