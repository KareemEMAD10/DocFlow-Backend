import RequestTrackingModel, { RequestType, RequestStatus } from '../models/request-tracking.model.js';
import { sequelize } from '../../../database/connection.js';
import { v4 as uuidv4 } from 'uuid';

export class RequestTrackingService {
    
    /**
     * إنشاء تتبع لطلب تحليل
     */
    async createLabRequestTracking(labTestId: string, patientId: string, doctorId: string) {
        const tracking = await RequestTrackingModel.create({
            id: uuidv4(),
            requestType: RequestType.LAB,
            requestId: labTestId,
            patientId,
            requestedBy: doctorId,
            status: RequestStatus.PENDING,
            patientNotified: false
        });
        
        return tracking;
    }

    /**
     * إنشاء تتبع لطلب أشعة
     */
    async createRadiologyRequestTracking(radiologyId: string, patientId: string, doctorId: string) {
        const tracking = await RequestTrackingModel.create({
            id: uuidv4(),
            requestType: RequestType.RADIOLOGY,
            requestId: radiologyId,
            patientId,
            requestedBy: doctorId,
            status: RequestStatus.PENDING,
            patientNotified: false
        });
        
        return tracking;
    }

    // ✅ دالة جديدة: إنشاء تتبع لوصفة طبية
    /**
     * إنشاء تتبع لوصفة طبية
     */
    async createPrescriptionRequestTracking(prescriptionId: string, patientId: string, doctorId: string) {
        const tracking = await RequestTrackingModel.create({
            id: uuidv4(),
            requestType: RequestType.PRESCRIPTION,
            requestId: prescriptionId,
            patientId,
            requestedBy: doctorId,
            status: RequestStatus.PENDING,
            patientNotified: false
        });
        
        return tracking;
    }

    /**
     * تحديث حالة الطلب
     */
    async updateRequestStatus(requestId: string, type: RequestType, status: RequestStatus, assignedTo?: string) {
        const tracking = await RequestTrackingModel.findOne({
            where: { requestId, requestType: type }
        });

        if (!tracking) return null;

        await tracking.update({ status, assignedTo });
        
        return tracking;
    }

    /**
     * إضافة نتيجة الطلب
     */
    async addResult(requestId: string, type: RequestType, resultData: any, completedBy: string) {
        const tracking = await RequestTrackingModel.findOne({
            where: { requestId, requestType: type }
        });

        if (!tracking) return null;

        await tracking.update({
            resultData,
            status: RequestStatus.COMPLETED,
            assignedTo: completedBy,
            completedAt: new Date()
        });

        return tracking;
    }

    /**
     * جلب طلبات دكتور معين
     */
    async getDoctorRequests(doctorId: string, type?: RequestType) {
        const where: any = { requestedBy: doctorId };
        if (type) where.requestType = type;

        return RequestTrackingModel.findAll({
            where,
            order: [['createdAt', 'DESC']]
        });
    }

    /**
     * جلب الطلبات المعلقة لدكتور المختبر
     */
    async getPendingLabRequests() {
        return RequestTrackingModel.findAll({
            where: {
                requestType: RequestType.LAB,
                status: RequestStatus.PENDING
            },
            order: [['createdAt', 'ASC']]
        });
    }

    /**
     * جلب الطلبات المعلقة لدكتور الأشعة
     */
    async getPendingRadiologyRequests() {
        return RequestTrackingModel.findAll({
            where: {
                requestType: RequestType.RADIOLOGY,
                status: RequestStatus.PENDING
            },
            order: [['createdAt', 'ASC']]
        });
    }

    // ✅ دالة جديدة: جلب الطلبات المعلقة للصيدلي
    /**
     * جلب الطلبات المعلقة للصيدلي
     */
    async getPendingPrescriptionRequests() {
        return RequestTrackingModel.findAll({
            where: {
                requestType: RequestType.PRESCRIPTION,
                status: RequestStatus.PENDING
            },
            order: [['createdAt', 'ASC']]
        });
    }

    /**
     * إشعار المريض
     */
    async markPatientNotified(requestId: string, type: RequestType) {
        const tracking = await RequestTrackingModel.findOne({
            where: { requestId, requestType: type }
        });

        if (tracking) {
            await tracking.update({ patientNotified: true });
        }
    }

    // ✅ دالة جديدة: الحصول على إحصائيات الطلبات
    /**
     * الحصول على إحصائيات الطلبات
     */
    async getRequestStatistics(doctorId?: string) {
        const where: any = {};
        if (doctorId) where.requestedBy = doctorId;

        const total = await RequestTrackingModel.count({ where });
        const pending = await RequestTrackingModel.count({ 
            where: { ...where, status: RequestStatus.PENDING } 
        });
        const completed = await RequestTrackingModel.count({ 
            where: { ...where, status: RequestStatus.COMPLETED } 
        });
        const cancelled = await RequestTrackingModel.count({ 
            where: { ...where, status: RequestStatus.CANCELLED } 
        });

        const byType = await RequestTrackingModel.findAll({
            where,
            attributes: [
                'requestType',
                [sequelize.fn('COUNT', sequelize.col('requestType')), 'count']
            ],
            group: ['requestType']
        });

        return {
            total,
            pending,
            completed,
            cancelled,
            byType: byType.map(item => ({
                type: item.get('requestType'),
                count: parseInt(item.get('count') as string)
            }))
        };
    }
}

export default new RequestTrackingService();