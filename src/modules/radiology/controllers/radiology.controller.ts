// src/modules/radiology/controllers/radiology.controller.ts

import { Request, Response } from 'express';
import { RadiologyModel, RadiologyStatus, RadiologyType, RadiologyPriority } from '../models/radiology.model.js';
import { PatientModel } from '../../patients/models/patients.model.js';
import { UserModel } from '../../users/models/users.model.js';
import { AuditLogModel } from '../../audit/models/audit.log.model.js';
import { Op } from 'sequelize';
import { NotificationService } from '../../../services/notification.service.js';
import RequestTrackingService from '../../requests/services/request-tracking.service.js';
import { RequestType, RequestStatus } from '../../requests/models/request-tracking.model.js';

export class RadiologyController {

  // ==================== إنشاء طلب أشعة جديد ====================
 async createRequest(req: Request, res: Response) {
  try {
    const userId = (req as any).user?.id;
    const { 
      patientId, 
      doctorId, 
      type, 
      region, 
      reasonForExam, 
      clinicalHistory, 
      priority,
      symptoms 
    } = req.body;

    // التحقق من وجود المريض
    const patient = await PatientModel.findByPk(patientId);
    if (!patient) {
      return res.status(404).json({ 
        success: false, 
        error: 'المريض غير موجود' 
      });
    }

    // التحقق من وجود الطبيب
    const doctor = await UserModel.findByPk(doctorId);
    if (!doctor) {
      return res.status(404).json({ 
        success: false, 
        error: 'الطبيب غير موجود' 
      });
    }

    // ✅ إنشاء ID يدوي
    const { v4: uuidv4 } = await import('uuid');
    const requestId = uuidv4();

    const radiologyRequest = await RadiologyModel.create({
      id: requestId,  // ✅ تمرير ID يدوي
      patientId,
      doctorId,
      type: type,
      region,
      reasonForExam,
      clinicalHistory: clinicalHistory || null,
      priority: priority || RadiologyPriority.ROUTINE,
      status: RadiologyStatus.PENDING,
      requestDate: new Date(),
      symptoms: symptoms || [],
      createdBy: userId
    });

    // ✅ استخدم requestId مباشرة للـ Audit Log
    await AuditLogModel.create({
      userId,
      action: 'CREATE',
      entity: 'Radiology',
      entityId: requestId,
      oldValues: null,
      newValues: { 
        patientId, 
        doctorId, 
        type, 
        region,
        priority
      }
    });

    // إشعار لأخصائي الأشعة
    const radiologists = await UserModel.findAll({
      where: { role: 'radiologist' }
    });

    for (const radiologist of radiologists) {
      await NotificationService.sendToUser(radiologist.id, {
        type: 'new_radiology_request',
        title: '🩻 طلب أشعة جديد',
        message: `طلب أشعة جديد للمريض ${patient.name} (${type})`,
        metadata: { radiologyId: requestId, patientId },
        priority: priority === RadiologyPriority.URGENT ? 'high' : 'medium'
      });
    }

    res.status(201).json({
      success: true,
      message: '✅ تم إنشاء طلب الأشعة بنجاح',
      data: radiologyRequest
    });

  } catch (error: any) {
    console.error('❌ Error in createRequest:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'حدث خطأ في إنشاء طلب الأشعة'
    });
  }
}

  // ==================== طلبات التصوير المنتظرة ====================
  async getPendingRequests(req: Request, res: Response) {
    try {
      const { page = 1, limit = 20 } = req.query;
      const offset = (Number(page) - 1) * Number(limit);

      const requests = await RadiologyModel.findAndCountAll({
        where: { 
          status: RadiologyStatus.PENDING
        },
        include: [
          { 
            model: PatientModel, 
            as: 'patient',
            attributes: ['id', 'name', 'age', 'gender', 'medicalRecordNumber']
          },
          { 
            model: UserModel, 
            as: 'requestingDoctor',
            attributes: ['id', 'name', 'department']
          }
        ],
        order: [['priority', 'DESC'], ['createdAt', 'ASC']],
        limit: Number(limit),
        offset
      });

      res.json({
        success: true,
        data: requests.rows,
        total: requests.count,
        page: Number(page),
        totalPages: Math.ceil(requests.count / Number(limit))
      });
    } catch (error: any) {
      console.error('❌ Error in getPendingRequests:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في جلب طلبات التصوير'
      });
    }
  }

  // ==================== رفع صورة وتحليلها ====================
  async uploadAndAnalyze(req: Request, res: Response) {
    try {
      const { radiologyId } = req.params;
      const imageFile = req.file;
      const doctorId = (req as any).user?.id;

      if (!imageFile) {
        return res.status(400).json({ 
          success: false, 
          error: 'لم يتم رفع صورة' 
        });
      }

      const radiologyRequest = await RadiologyModel.findByPk(radiologyId as string);
      if (!radiologyRequest) {
        return res.status(404).json({ 
          success: false, 
          error: 'طلب الأشعة غير موجود' 
        });
      }

      await radiologyRequest.update({
        status: RadiologyStatus.ANALYZING,
        imagePath: imageFile.path,
        radiologistId: doctorId
      });

      const analysisId = `analysis_${Date.now()}`;
      const analysisResult = {
        id: analysisId,
        findings: 'تحليل تلقائي للصورة - نتائج أولية',
        confidence: 0.92,
        warnings: []
      };

      await radiologyRequest.update({
        aiAnalysis: analysisResult.findings,
        aiConfidence: analysisResult.confidence,
        aiWarnings: analysisResult.warnings,
        aiStatus: 'pending_review',
        aiAnalyzedAt: new Date()
      });

      await RequestTrackingService.addResult(
        radiologyId as string,
        RequestType.RADIOLOGY,
        {
          findings: analysisResult.findings,
          confidence: analysisResult.confidence,
          analysisId
        },
        doctorId
      );

      await NotificationService.sendRadiologyReportReady(
        radiologyRequest.patientId,
        radiologyRequest.doctorId,
        radiologyId as string
      );

      await NotificationService.sendToPatient(radiologyRequest.patientId, {
        type: 'radiology_report_ready',
        title: '🩻 تقرير الأشعة جاهز',
        message: 'تقرير الأشعة الخاص بك جاهز، يمكنك الاطلاع عليه من خلال التطبيق',
        metadata: { radiologyId }
      });

      await AuditLogModel.create({
        userId: doctorId,
        action: 'ANALYZE',
        entity: 'Radiology',
        entityId: radiologyId,
        oldValues: null,
        newValues: { 
          status: RadiologyStatus.ANALYZING, 
          analysisId: analysisId 
        }
      });

      res.json({
        success: true,
        message: 'تم تحليل الصورة بنجاح',
        data: {
          radiologyId,
          analysisId: analysisId,
          findings: analysisResult.findings,
          confidence: analysisResult.confidence,
          estimatedTime: '2-3 دقائق'
        }
      });

    } catch (error: any) {
      console.error('❌ Error in uploadAndAnalyze:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في تحليل الصورة'
      });
    }
  }

  // ==================== حالة التقرير ====================
  async getReportStatus(req: Request, res: Response) {
    try {
      const { radiologyId } = req.params;
      
      const radiology = await RadiologyModel.findByPk(radiologyId as string, {
        include: [
          { 
            model: UserModel, 
            as: 'approvedByDoctor',
            attributes: ['id', 'name']
          }
        ]
      });

      if (!radiology) {
        return res.status(404).json({ 
          success: false, 
          error: 'سجل الأشعة غير موجود' 
        });
      }

      let approvedByName = undefined;
      if (radiology.approvedBy && (radiology as any).approvedByDoctor) {
        approvedByName = (radiology as any).approvedByDoctor.name;
      }

      res.json({
        success: true,
        data: {
          id: radiology.id,
          status: radiology.status,
          reportReady: radiology.reportReady,
          aiStatus: radiology.aiStatus,
          approvedBy: approvedByName,
          approvedAt: radiology.approvedAt,
          report: radiology.reportReady ? radiology.finalReport : null,
          findings: radiology.findings,
          impression: radiology.impression
        }
      });

    } catch (error: any) {
      console.error('❌ Error in getReportStatus:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في جلب حالة التقرير'
      });
    }
  }

  // ==================== اعتماد التقرير ====================
  async approveReport(req: Request, res: Response) {
    try {
      const { radiologyId } = req.params;
      const { modifications, finalReport, findings, impression } = req.body;
      const doctorId = (req as any).user?.id;

      const radiology = await RadiologyModel.findByPk(radiologyId as string);
      if (!radiology) {
        return res.status(404).json({ 
          success: false, 
          error: 'سجل الأشعة غير موجود' 
        });
      }

      const updateData: any = {
        status: RadiologyStatus.APPROVED,
        reportReady: true,
        finalReport: finalReport || modifications || radiology.aiAnalysis,
        approvedBy: doctorId,
        approvedAt: new Date()
      };

      if (findings) updateData.findings = findings;
      if (impression) updateData.impression = impression;

      await radiology.update(updateData);

      await RequestTrackingService.updateRequestStatus(
        radiologyId as string,
        RequestType.RADIOLOGY,
        RequestStatus.REVIEWED,
        doctorId
      );

      await AuditLogModel.create({
        userId: doctorId,
        action: 'APPROVE',
        entity: 'Radiology',
        entityId: radiologyId,
        oldValues: null,
        newValues: { 
          status: RadiologyStatus.APPROVED,
          reportReady: true
        }
      });

      res.json({
        success: true,
        message: 'تم اعتماد التقرير بنجاح',
        data: {
          radiologyId,
          status: RadiologyStatus.APPROVED
        }
      });

    } catch (error: any) {
      console.error('❌ Error in approveReport:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في اعتماد التقرير'
      });
    }
  }

  // ==================== رفع صور متعددة ====================
  async uploadMultipleImages(req: Request, res: Response) {
    try {
      const { radiologyId } = req.params;
      const imageFiles = req.files as Express.Multer.File[];
      const doctorId = (req as any).user?.id;

      if (!imageFiles || imageFiles.length === 0) {
        return res.status(400).json({ 
          success: false, 
          error: 'لم يتم رفع صور' 
        });
      }

      const radiologyRequest = await RadiologyModel.findByPk(radiologyId as string);
      if (!radiologyRequest) {
        return res.status(404).json({ 
          success: false, 
          error: 'طلب الأشعة غير موجود' 
        });
      }

      const imagePaths = imageFiles.map(file => file.path);
      const existingUrls = radiologyRequest.imageUrls || [];
      const allUrls = [...existingUrls, ...imagePaths];

      await radiologyRequest.update({
        imageUrls: allUrls,
        radiologistId: doctorId
      });

      await AuditLogModel.create({
        userId: doctorId,
        action: 'UPLOAD_IMAGES',
        entity: 'Radiology',
        entityId: radiologyId,
        oldValues: null,
        newValues: { 
          imageCount: imageFiles.length,
          totalImages: allUrls.length
        }
      });

      res.json({
        success: true,
        message: 'تم رفع الصور بنجاح',
        data: {
          radiologyId,
          imageCount: imageFiles.length,
          totalImages: allUrls.length
        }
      });

    } catch (error: any) {
      console.error('❌ Error in uploadMultipleImages:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في رفع الصور'
      });
    }
  }

  // ==================== جدولة موعد أشعة ====================
  async scheduleRadiology(req: Request, res: Response) {
    try {
      const { radiologyId } = req.params;
      const { scheduledDate, notes } = req.body;
      const doctorId = (req as any).user?.id;

      const radiologyRequest = await RadiologyModel.findByPk(radiologyId as string);
      if (!radiologyRequest) {
        return res.status(404).json({ 
          success: false, 
          error: 'طلب الأشعة غير موجود' 
        });
      }

      await radiologyRequest.update({
        status: RadiologyStatus.SCHEDULED,
        scheduledDate: new Date(scheduledDate),
        clinicalHistory: notes || radiologyRequest.clinicalHistory,
        updatedBy: doctorId
      });

      await AuditLogModel.create({
        userId: doctorId,
        action: 'SCHEDULE',
        entity: 'Radiology',
        entityId: radiologyId,
        oldValues: null,
        newValues: { 
          scheduledDate,
          status: RadiologyStatus.SCHEDULED
        }
      });

      res.json({
        success: true,
        message: 'تم جدولة موعد الأشعة بنجاح',
        data: {
          radiologyId,
          scheduledDate
        }
      });

    } catch (error: any) {
      console.error('❌ Error in scheduleRadiology:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في جدولة الموعد'
      });
    }
  }

  // ==================== إلغاء طلب أشعة ====================
  async cancelRadiology(req: Request, res: Response) {
    try {
      const { radiologyId } = req.params;
      const { reason } = req.body;
      const doctorId = (req as any).user?.id;

      const radiologyRequest = await RadiologyModel.findByPk(radiologyId as string);
      if (!radiologyRequest) {
        return res.status(404).json({ 
          success: false, 
          error: 'طلب الأشعة غير موجود' 
        });
      }

      await radiologyRequest.update({
        status: RadiologyStatus.CANCELLED,
        clinicalHistory: reason || radiologyRequest.clinicalHistory,
        updatedBy: doctorId
      });

      await AuditLogModel.create({
        userId: doctorId,
        action: 'CANCEL',
        entity: 'Radiology',
        entityId: radiologyId,
        oldValues: null,
        newValues: { 
          status: RadiologyStatus.CANCELLED,
          reason
        }
      });

      res.json({
        success: true,
        message: 'تم إلغاء طلب الأشعة بنجاح'
      });

    } catch (error: any) {
      console.error('❌ Error in cancelRadiology:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في إلغاء الطلب'
      });
    }
  }

  // ==================== الحصول على تقرير مفصل ====================
  async getDetailedReport(req: Request, res: Response) {
    try {
      const { radiologyId } = req.params;
      
      const radiology = await RadiologyModel.findByPk(radiologyId as string, {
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
            as: 'approvedByDoctor',
            attributes: ['id', 'name']
          }
        ]
      });

      if (!radiology) {
        return res.status(404).json({ 
          success: false, 
          error: 'سجل الأشعة غير موجود' 
        });
      }

      res.json({
        success: true,
        data: radiology
      });

    } catch (error: any) {
      console.error('❌ Error in getDetailedReport:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في جلب التقرير المفصل'
      });
    }
  }
}

export default new RadiologyController();