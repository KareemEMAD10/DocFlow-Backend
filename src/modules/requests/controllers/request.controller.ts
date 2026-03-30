// src/modules/requests/controllers/request.controller.ts

import { Request, Response } from 'express';
import RequestTrackingService from '../services/request-tracking.service.js';
import { RequestType } from '../models/request-tracking.model.js';

export class RequestController {
    
    /**
     * جلب طلبات الدكتور المتخصص
     */
    static async getDoctorRequests(req: Request, res: Response) {
        try {
            const doctorId = (req as any).user.id;
            const { type } = req.query;
            
            const requests = await RequestTrackingService.getDoctorRequests(
                doctorId, 
                type as RequestType
            );
            
            res.json({ 
                success: true, 
                data: requests 
            });
        } catch (error: any) {
            res.status(500).json({ 
                success: false, 
                error: error.message 
            });
        }
    }

    /**
     * جلب طلبات المختبر المعلقة
     */
    static async getPendingLabRequests(req: Request, res: Response) {
        try {
            const requests = await RequestTrackingService.getPendingLabRequests();
            res.json({ 
                success: true, 
                data: requests 
            });
        } catch (error: any) {
            res.status(500).json({ 
                success: false, 
                error: error.message 
            });
        }
    }

    /**
     * جلب طلبات الأشعة المعلقة
     */
    static async getPendingRadiologyRequests(req: Request, res: Response) {
        try {
            const requests = await RequestTrackingService.getPendingRadiologyRequests();
            res.json({ 
                success: true, 
                data: requests 
            });
        } catch (error: any) {
            res.status(500).json({ 
                success: false, 
                error: error.message 
            });
        }
    }

    /**
     * تحديث حالة الطلب
     */
    static async updateRequestStatus(req: Request, res: Response) {
        try {
            const { requestId } = req.params;
            const { type, status } = req.body;
            const userId = (req as any).user.id;

            // ✅ تحويل requestId إلى string
            const requestIdStr = Array.isArray(requestId) ? requestId[0] : requestId;

            const tracking = await RequestTrackingService.updateRequestStatus(
                requestIdStr,
                type as RequestType,
                status,
                userId
            );

            if (!tracking) {
                return res.status(404).json({
                    success: false,
                    error: 'الطلب غير موجود'
                });
            }

            res.json({
                success: true,
                message: 'تم تحديث حالة الطلب',
                data: tracking
            });
        } catch (error: any) {
            res.status(500).json({ 
                success: false, 
                error: error.message 
            });
        }
    }

    /**
     * إضافة نتيجة لطلب
     */
    static async addResult(req: Request, res: Response) {
        try {
            const { requestId } = req.params;
            const { type, resultData } = req.body;
            const userId = (req as any).user.id;

            // ✅ تحويل requestId إلى string
            const requestIdStr = Array.isArray(requestId) ? requestId[0] : requestId;

            const tracking = await RequestTrackingService.addResult(
                requestIdStr,
                type as RequestType,
                resultData,
                userId
            );

            if (!tracking) {
                return res.status(404).json({
                    success: false,
                    error: 'الطلب غير موجود'
                });
            }

            res.json({
                success: true,
                message: 'تم إضافة النتيجة بنجاح',
                data: tracking
            });
        } catch (error: any) {
            res.status(500).json({ 
                success: false, 
                error: error.message 
            });
        }
    }
}

export default RequestController;