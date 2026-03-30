// src/modules/radiology/services/radiology.service.ts

import { RadiologyModel, RadiologyStatus, RadiologyType, RadiologyPriority } from '../models/radiology.model.js';
import { PatientModel } from '../../patients/models/patients.model.js';
import { UserModel } from '../../users/models/users.model.js';
import { AIAnalysis } from '../../ai_education/models/ai_analysis.model.js';
import { Op } from 'sequelize';
import { sequelize } from '../../../database/connection.js';
import { storageService, STORAGE_BUCKETS } from '../../../config/storage.js';
import { kafkaService } from '../../../config/kafka.js';
import { NotificationService } from '../../../services/notification.service.js';

export interface RadiologyFilterOptions {
    patientId?: string;
    doctorId?: string;
    radiologistId?: string;
    status?: RadiologyStatus | RadiologyStatus[];
    type?: RadiologyType | RadiologyType[];
    priority?: RadiologyPriority | RadiologyPriority[];
    fromDate?: Date;
    toDate?: Date;
    search?: string;
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: 'ASC' | 'DESC';
}

export interface RadiologyStats {
    total: number;
    pending: number;
    inProgress: number;
    completed: number;
    approved: number;
    cancelled: number;
    byType: Array<{ type: RadiologyType; count: number }>;
    byPriority: Array<{ priority: RadiologyPriority; count: number }>;
    averageWaitTime: number;
    averageCompletionTime: number;
}

export class RadiologyService {
    
    /**
     * الحصول على طلبات الأشعة مع فلترة
     */
    async getRadiologyRequests(options: RadiologyFilterOptions = {}) {
        const {
            patientId,
            doctorId,
            radiologistId,
            status,
            type,
            priority,
            fromDate,
            toDate,
            search,
            page = 1,
            limit = 20,
            sortBy = 'createdAt',
            sortOrder = 'DESC'
        } = options;

        const offset = (page - 1) * limit;
        const whereClause: any = {};

        if (patientId) whereClause.patientId = patientId;
        if (doctorId) whereClause.doctorId = doctorId;
        if (radiologistId) whereClause.radiologistId = radiologistId;
        
        if (status) {
            if (Array.isArray(status)) {
                whereClause.status = { [Op.in]: status };
            } else {
                whereClause.status = status;
            }
        }

        if (type) {
            if (Array.isArray(type)) {
                whereClause.type = { [Op.in]: type };
            } else {
                whereClause.type = type;
            }
        }

        if (priority) {
            if (Array.isArray(priority)) {
                whereClause.priority = { [Op.in]: priority };
            } else {
                whereClause.priority = priority;
            }
        }

        if (fromDate || toDate) {
            whereClause.createdAt = {};
            if (fromDate) whereClause.createdAt[Op.gte] = fromDate;
            if (toDate) whereClause.createdAt[Op.lte] = toDate;
        }

        if (search) {
            whereClause[Op.or] = [
                { '$patient.name$': { [Op.iLike]: `%${search}%` } },
                { '$requestingDoctor.name$': { [Op.iLike]: `%${search}%` } },
                { 'region': { [Op.iLike]: `%${search}%` } },
                { 'clinicalHistory': { [Op.iLike]: `%${search}%` } }
            ];
        }

        const { rows, count } = await RadiologyModel.findAndCountAll({
            where: whereClause,
            include: [
                {
                    model: PatientModel,
                    as: 'patient',
                    attributes: ['id', 'name', 'age', 'gender', 'medicalRecordNumber']
                },
                {
                    model: UserModel,
                    as: 'requestingDoctor',
                    attributes: ['id', 'name', 'specialization', 'department']
                },
                {
                    model: UserModel,
                    as: 'radiologist',
                    attributes: ['id', 'name', 'specialization']
                },
                {
                    model: UserModel,
                    as: 'approvedByUser',
                    attributes: ['id', 'name']
                }
            ],
            limit,
            offset,
            order: [[sortBy, sortOrder]]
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
     * الحصول على طلب أشعة بالـ ID
     */
    async getRadiologyById(id: string): Promise<RadiologyModel | null> {
        return await RadiologyModel.findByPk(id, {
            include: [
                {
                    model: PatientModel,
                    as: 'patient',
                    attributes: ['id', 'name', 'age', 'gender', 'medicalRecordNumber']
                },
                {
                    model: UserModel,
                    as: 'requestingDoctor',
                    attributes: ['id', 'name', 'specialization']
                },
                {
                    model: UserModel,
                    as: 'radiologist',
                    attributes: ['id', 'name', 'specialization']
                },
                {
                    model: UserModel,
                    as: 'approvedByUser',
                    attributes: ['id', 'name']
                },
                {
                    model: AIAnalysis,
                    as: 'aiAnalysis'
                }
            ]
        });
    }

    /**
     * إنشاء طلب أشعة جديد
     */
    async createRadiologyRequest(data: any, userId: string): Promise<RadiologyModel> {
        const radiology = await RadiologyModel.create({
            ...data,
            status: RadiologyStatus.PENDING,
            requestDate: new Date(),
            createdBy: userId
        });

        // إرسال إشعار إلى دكتور الأشعة
        await kafkaService.sendMessage('radiology-requests', {
            type: 'NEW_RADIOLOGY_REQUEST',
            radiologyId: radiology.id,
            patientId: radiology.patientId,
            priority: radiology.priority
        });

        return radiology;
    }

    /**
     * تحديث طلب أشعة
     */
    async updateRadiologyRequest(id: string, updates: any, userId: string): Promise<RadiologyModel> {
        const radiology = await RadiologyModel.findByPk(id);
        if (!radiology) {
            throw new Error('Radiology request not found');
        }

        await radiology.update({
            ...updates,
            updatedBy: userId
        });

        return radiology;
    }

    /**
     * تعيين دكتور الأشعة للطلب
     */
    async assignRadiologist(id: string, radiologistId: string, userId: string): Promise<RadiologyModel> {
        const radiology = await RadiologyModel.findByPk(id);
        if (!radiology) {
            throw new Error('Radiology request not found');
        }

        await radiology.update({
            radiologistId,
            status: RadiologyStatus.SCHEDULED,
            updatedBy: userId
        });

        // إرسال إشعار للدكتور المعين
        await NotificationService.sendToDoctor(radiologistId, {
            type: 'RADIOLOGY_ASSIGNED',
            radiologyId: radiology.id,
            patientId: radiology.patientId
        });

        return radiology;
    }

    /**
     * تحديث حالة الطلب
     */
    async updateStatus(id: string, status: RadiologyStatus, userId: string): Promise<RadiologyModel> {
        const radiology = await RadiologyModel.findByPk(id);
        if (!radiology) {
            throw new Error('Radiology request not found');
        }

        const updates: any = { status, updatedBy: userId };

        if (status === RadiologyStatus.COMPLETED) {
            updates.completionDate = new Date();
        }

        await radiology.update(updates);

        // إرسال إشعار للطبيب المعالج
        if (status === RadiologyStatus.COMPLETED) {
            await NotificationService.sendToDoctor(radiology.doctorId, {
                type: 'RADIOLOGY_COMPLETED',
                radiologyId: radiology.id,
                patientId: radiology.patientId
            });
        }

        return radiology;
    }

    /**
     * حفظ تحليل AI
     */
    async saveAIAnalysis(id: string, analysis: any): Promise<RadiologyModel> {
        const radiology = await RadiologyModel.findByPk(id);
        if (!radiology) {
            throw new Error('Radiology request not found');
        }

        // حفظ تحليل AI
        const aiAnalysis = await AIAnalysis.create({
            patientId: radiology.patientId,
            doctorId: radiology.radiologistId,
            radiologyId: id,
            type: 'radiology',
            findings: analysis.text,
            confidence: analysis.confidence,
            status: 'pending_review'
        });

        await radiology.update({
            aiAnalysis: analysis.text,
            aiConfidence: analysis.confidence,
            aiWarnings: analysis.warnings,
            aiStatus: 'completed',
            aiAnalyzedAt: new Date(),
            status: RadiologyStatus.ANALYZED
        });

        return radiology;
    }

    /**
     * اعتماد تقرير الأشعة
     */
    async approveReport(id: string, report: string, modifications?: string, userId?: string): Promise<RadiologyModel> {
        const radiology = await RadiologyModel.findByPk(id);
        if (!radiology) {
            throw new Error('Radiology request not found');
        }

        await radiology.update({
            finalReport: report,
            aiModifications: modifications,
            reportReady: true,
            reportGeneratedAt: new Date(),
            approvedBy: userId,
            approvedAt: new Date(),
            status: RadiologyStatus.APPROVED,
            updatedBy: userId
        });

        // إرسال إشعار للطبيب المعالج
        await NotificationService.sendToDoctor(radiology.doctorId, {
            type: 'RADIOLOGY_REPORT_READY',
            radiologyId: radiology.id,
            patientId: radiology.patientId
        });

        return radiology;
    }

    /**
     * إلغاء طلب الأشعة
     */
    async cancelRadiology(id: string, reason: string, userId: string): Promise<RadiologyModel> {
        const radiology = await RadiologyModel.findByPk(id);
        if (!radiology) {
            throw new Error('Radiology request not found');
        }

        await radiology.update({
            status: RadiologyStatus.CANCELLED,
            clinicalHistory: reason,
            updatedBy: userId
        });

        return radiology;
    }

    /**
     * الحصول على إحصائيات الأشعة
     */
    async getStatistics(options: RadiologyFilterOptions = {}): Promise<RadiologyStats> {
        const whereClause: any = {};

        if (options.fromDate || options.toDate) {
            whereClause.createdAt = {};
            if (options.fromDate) whereClause.createdAt[Op.gte] = options.fromDate;
            if (options.toDate) whereClause.createdAt[Op.lte] = options.toDate;
        }

        if (options.patientId) whereClause.patientId = options.patientId;
        if (options.doctorId) whereClause.doctorId = options.doctorId;
        if (options.radiologistId) whereClause.radiologistId = options.radiologistId;

        // إحصائيات عامة
        const total = await RadiologyModel.count({ where: whereClause });
        const pending = await RadiologyModel.count({ where: { ...whereClause, status: RadiologyStatus.PENDING } });
        const inProgress = await RadiologyModel.count({ 
            where: { 
                ...whereClause, 
                status: { [Op.in]: [RadiologyStatus.SCHEDULED, RadiologyStatus.IN_PROGRESS, RadiologyStatus.ANALYZING] }
            } 
        });
        const completed = await RadiologyModel.count({ where: { ...whereClause, status: RadiologyStatus.COMPLETED } });
        const approved = await RadiologyModel.count({ where: { ...whereClause, status: RadiologyStatus.APPROVED } });
        const cancelled = await RadiologyModel.count({ where: { ...whereClause, status: RadiologyStatus.CANCELLED } });

        // إحصائيات حسب النوع
        const byType = await RadiologyModel.findAll({
            where: whereClause,
            attributes: [
                'type',
                [sequelize.fn('COUNT', sequelize.col('type')), 'count']
            ],
            group: ['type']
        });

        // إحصائيات حسب الأولوية
        const byPriority = await RadiologyModel.findAll({
            where: whereClause,
            attributes: [
                'priority',
                [sequelize.fn('COUNT', sequelize.col('priority')), 'count']
            ],
            group: ['priority']
        });

        // متوسط وقت الانتظار (بالدقائق)
        const waitTimeResult = await RadiologyModel.findAll({
            where: {
                ...whereClause,
                scheduledDate: { [Op.ne]: null }
            },
            attributes: [
                [sequelize.fn('AVG', sequelize.literal('EXTRACT(EPOCH FROM (scheduled_date - request_date)) / 60')), 'avgWait']
            ],
            raw: true
        });
        const averageWaitTime = parseFloat((waitTimeResult[0] as any)?.avgWait || 0);

        // متوسط وقت الإنجاز (بالدقائق)
        const completionTimeResult = await RadiologyModel.findAll({
            where: {
                ...whereClause,
                completionDate: { [Op.ne]: null }
            },
            attributes: [
                [sequelize.fn('AVG', sequelize.literal('EXTRACT(EPOCH FROM (completion_date - scheduled_date)) / 60')), 'avgCompletion']
            ],
            raw: true
        });
        const averageCompletionTime = parseFloat((completionTimeResult[0] as any)?.avgCompletion || 0);

        return {
            total,
            pending,
            inProgress,
            completed,
            approved,
            cancelled,
            byType: byType.map(item => ({
                type: item.get('type') as RadiologyType,
                count: parseInt(item.get('count') as string)
            })),
            byPriority: byPriority.map(item => ({
                priority: item.get('priority') as RadiologyPriority,
                count: parseInt(item.get('count') as string)
            })),
            averageWaitTime,
            averageCompletionTime
        };
    }

    /**
     * الحصول على طلبات الأشعة العاجلة
     */
    async getUrgentRequests(): Promise<RadiologyModel[]> {
        return await RadiologyModel.findAll({
            where: {
                status: RadiologyStatus.PENDING,
                priority: { [Op.in]: [RadiologyPriority.URGENT, RadiologyPriority.EMERGENCY] }
            },
            include: [
                {
                    model: PatientModel,
                    as: 'patient',
                    attributes: ['id', 'name', 'age', 'medicalRecordNumber']
                },
                {
                    model: UserModel,
                    as: 'requestingDoctor',
                    attributes: ['id', 'name', 'specialization']
                }
            ],
            order: [
                ['priority', 'DESC'],
                ['createdAt', 'ASC']
            ]
        });
    }

    /**
     * البحث في تقارير الأشعة
     */
    async searchReports(query: string, options: RadiologyFilterOptions = {}): Promise<any> {
        const { page = 1, limit = 20 } = options;
        const offset = (page - 1) * limit;

        const whereClause: any = {
            [Op.or]: [
                { findings: { [Op.iLike]: `%${query}%` } },
                { impression: { [Op.iLike]: `%${query}%` } },
                { finalReport: { [Op.iLike]: `%${query}%` } },
                { aiAnalysis: { [Op.iLike]: `%${query}%` } }
            ]
        };

        if (options.patientId) whereClause.patientId = options.patientId;
        if (options.doctorId) whereClause.doctorId = options.doctorId;
        if (options.radiologistId) whereClause.radiologistId = options.radiologistId;

        const { rows, count } = await RadiologyModel.findAndCountAll({
            where: whereClause,
            include: [
                {
                    model: PatientModel,
                    as: 'patient',
                    attributes: ['id', 'name', 'medicalRecordNumber']
                }
            ],
            limit,
            offset,
            order: [['createdAt', 'DESC']]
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
     * تصدير تقارير الأشعة
     */
    async exportReports(patientId?: string, fromDate?: Date, toDate?: Date): Promise<any[]> {
        const whereClause: any = {};

        if (patientId) whereClause.patientId = patientId;
        if (fromDate || toDate) {
            whereClause.createdAt = {};
            if (fromDate) whereClause.createdAt[Op.gte] = fromDate;
            if (toDate) whereClause.createdAt[Op.lte] = toDate;
        }

        const reports = await RadiologyModel.findAll({
            where: whereClause,
            include: [
                {
                    model: PatientModel,
                    as: 'patient',
                    attributes: ['id', 'name', 'medicalRecordNumber']
                },
                {
                    model: UserModel,
                    as: 'requestingDoctor',
                    attributes: ['id', 'name']
                },
                {
                    model: UserModel,
                    as: 'radiologist',
                    attributes: ['id', 'name']
                }
            ],
            order: [['createdAt', 'DESC']]
        });

        return reports;
    }

    /**
     * تنظيف الملفات المؤقتة
     */
    async cleanupTempFiles(): Promise<number> {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        const oldRequests = await RadiologyModel.findAll({
            where: {
                status: RadiologyStatus.CANCELLED,
                updatedAt: { [Op.lt]: thirtyDaysAgo }
            }
        });

        let deletedCount = 0;
        for (const request of oldRequests) {
            if (request.imagePath) {
                try {
                    await storageService.deleteFile(STORAGE_BUCKETS.RADIOLOGY_IMAGES, request.imagePath);
                    deletedCount++;
                } catch (error) {
                    console.error(`Failed to delete file: ${request.imagePath}`, error);
                }
            }
        }

        return deletedCount;
    }

    /**
     * تحديث أولوية الطلب
     */
    async updatePriority(id: string, priority: RadiologyPriority, userId: string): Promise<RadiologyModel> {
        const radiology = await RadiologyModel.findByPk(id);
        if (!radiology) {
            throw new Error('Radiology request not found');
        }

        await radiology.update({
            priority,
            updatedBy: userId
        });

        return radiology;
    }

    /**
     * إضافة ملاحظات للطلب
     */
    async addNotes(id: string, notes: string, userId: string): Promise<RadiologyModel> {
        const radiology = await RadiologyModel.findByPk(id);
        if (!radiology) {
            throw new Error('Radiology request not found');
        }

        const currentNotes = radiology.clinicalHistory || '';
        const updatedNotes = currentNotes 
            ? `${currentNotes}\n\n[${new Date().toLocaleString()}] ${notes}`
            : `[${new Date().toLocaleString()}] ${notes}`;

        await radiology.update({
            clinicalHistory: updatedNotes,
            updatedBy: userId
        });

        return radiology;
    }
}

export default new RadiologyService();