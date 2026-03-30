// src/modules/laboratory/controllers/laboratory.controller.ts

import { Request, Response } from 'express';
import { Op } from 'sequelize';
import { LabTestModel } from '../models/lab.test.model.js';
import { PatientModel } from '../../patients/models/patients.model.js';
import { UserModel } from '../../users/models/users.model.js';
import { AILabService } from '../services/ai_lab.service.js';
import { ETLProcessor } from '../../../utils/etl_processor.js';
import { AuditLogModel } from '../../audit/models/audit.log.model.js';
import { sequelize } from '../../../database/connection.js';
import { NotificationService } from '../../../services/notification.service.js';
import RequestTrackingService from '../../requests/services/request-tracking.service.js';
import { RequestType, RequestStatus } from '../../requests/models/request-tracking.model.js';

export class LaboratoryController {
  constructor(
    private etlProcessor: ETLProcessor,
    private aiLabService: AILabService
  ) {}

  // 1. قائمة العينات المطلوبة
  async getPendingSamples(req: Request, res: Response) {
    try {
      const { priority, page = 1, limit = 20 } = req.query;
      const offset = (Number(page) - 1) * Number(limit);

      const whereClause: any = { 
        status: 'sample_collected' 
      };

      if (priority) {
        whereClause.priority = priority;
      }

      const samples = await LabTestModel.findAndCountAll({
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
            attributes: ['id', 'name', 'department']
          }
        ],
        order: [
          ['priority', 'DESC'],
          ['collectionTime', 'ASC']
        ],
        limit: Number(limit),
        offset
      });

      res.json({
        success: true,
        data: samples.rows,
        total: samples.count,
        page: Number(page),
        totalPages: Math.ceil(samples.count / Number(limit))
      });

    } catch (error: any) {
      console.error('❌ Error in getPendingSamples:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في جلب العينات' 
      });
    }
  }

  // 2. معالجة نتائج التحاليل
  async processLabResults(req: Request, res: Response) {
    try {
      const { testId } = req.params;
      const { machineOutput, notes } = req.body;
      const doctorId = (req as any).user?.id;

      const labTest = await LabTestModel.findByPk(testId as string, {
        include: ['patient', 'requestingDoctor']
      });

      if (!labTest) {
        return res.status(404).json({ 
          success: false, 
          error: 'Lab test not found' 
        });
      }

      const patient = await PatientModel.findByPk(labTest.patientId as string);

      const cleanedData = await this.etlProcessor.processLabData({
        rawData: machineOutput,
        testType: labTest.testType,
        parameters: labTest.parameters
      });

      const abnormalResults = await this.aiLabService.detectAbnormalResults({
        testId: labTest.id,
        patientId: labTest.patientId,
        testType: labTest.testType,
        results: cleanedData.results || [],
        patientAge: patient?.age,
        patientGender: patient?.gender,
        referenceRanges: cleanedData.referenceRanges
      });

      const interpretation = await this.aiLabService.generateLabInterpretation({
        testType: labTest.testType,
        results: cleanedData.results || [],
        abnormalFlags: abnormalResults.flags,
        patientHistory: patient?.medicalHistory
      });

      await labTest.update({
        status: 'completed',
        results: cleanedData.results || [],
        referenceRanges: cleanedData.referenceRanges,
        abnormalFlags: abnormalResults.flags.map(f => f.description),
        interpretation: interpretation,
        completedBy: doctorId,
        completionTime: new Date(),  // ✅ تم التعديل من completedAt إلى completionTime
        notes: notes,
        machineData: machineOutput
      });

      await AuditLogModel.create({
        userId: doctorId,
        action: 'PROCESS',
        entity: 'LabTest',
        entityId: testId,
        newValues: { 
          status: 'completed', 
          abnormalCount: abnormalResults.flags.length 
        }
      });

      // تحديث تتبع الطلب
      await RequestTrackingService.addResult(
        testId as string,
        RequestType.LAB,
        {
          results: cleanedData.results,
          abnormalFlags: abnormalResults.flags,
          interpretation,
          summary: {
            normal: (cleanedData.results?.length || 0) - abnormalResults.flags.length,
            abnormal: abnormalResults.flags.length,
            critical: abnormalResults.criticalFlags?.length || 0
          }
        },
        doctorId
      );

      // إشعار للدكتور المتخصص
      await NotificationService.sendLabResultReady(
        labTest.patientId,
        labTest.doctorId,
        testId as string
      );

      // إشعار للمريض
      await NotificationService.sendToPatient(labTest.patientId, {
        type: 'lab_result_ready',
        title: '🧪 نتيجة التحليل جاهزة',
        message: 'نتيجة التحليل الخاصة بك جاهزة، يمكنك الاطلاع عليها من خلال التطبيق',
        metadata: { testId }
      });

      // تنبيه إذا في نتائج حرجة
      if (abnormalResults.criticalFlags?.length > 0) {
        await this.sendCriticalAlert(labTest, abnormalResults.criticalFlags);
      }

      res.json({
        success: true,
        message: 'Lab results processed successfully',
        data: {
          testId,
          summary: {
            normal: (cleanedData.results?.length || 0) - abnormalResults.flags.length,
            abnormal: abnormalResults.flags.length,
            critical: abnormalResults.criticalFlags?.length || 0
          },
          interpretation: interpretation,
          abnormalResults: abnormalResults.flags
        }
      });

    } catch (error: any) {
      console.error('❌ Error in processLabResults:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في معالجة النتائج' 
      });
    }
  }

  // 3. الحصول على تحليل سريع
  async getQuickAnalysis(req: Request, res: Response) {
    try {
      const { testId } = req.params;
      
      const labTest = await LabTestModel.findByPk(testId as string, {
        include: ['patient']
      });

      if (!labTest) {
        return res.status(404).json({ 
          success: false, 
          error: 'Lab test not found' 
        });
      }

      const patient = await PatientModel.findByPk(labTest.patientId as string);

      const quickAnalysis = await this.aiLabService.quickLabAnalysis({
        testType: labTest.testType,
        results: labTest.results || [],
        patientId: labTest.patientId
      });

      res.json({
        success: true,
        data: {
          testId,
          patientName: patient?.name,
          quickAnalysis
        }
      });

    } catch (error: any) {
      console.error('❌ Error in getQuickAnalysis:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في التحليل السريع' 
      });
    }
  }

  // 4. مراجعة وتعديل النتائج
  async reviewAndModify(req: Request, res: Response) {
    try {
      const { testId } = req.params;
      const { modifications, finalReport } = req.body;
      const doctorId = (req as any).user?.id;

      const labTest = await LabTestModel.findByPk(testId as string);

      if (!labTest) {
        return res.status(404).json({ 
          success: false, 
          error: 'Lab test not found' 
        });
      }

      await labTest.update({
        results: modifications?.results || labTest.results,
        interpretation: finalReport || labTest.interpretation,
        status: 'reviewed',
        reviewedBy: doctorId,
        reviewedAt: new Date(),
        modificationNotes: modifications?.notes
      });

      // تحديث حالة الطلب في التتبع
      await RequestTrackingService.updateRequestStatus(
        testId as string,
        RequestType.LAB,
        RequestStatus.REVIEWED,
        doctorId
      );

      res.json({
        success: true,
        message: 'Lab results reviewed and updated',
        data: {
          testId,
          status: 'reviewed'
        }
      });

    } catch (error: any) {
      console.error('❌ Error in reviewAndModify:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في مراجعة النتائج' 
      });
    }
  }

  // 5. إحصائيات المعمل
  async getLabStatistics(req: Request, res: Response) {
    try {
      const { period = 'week' } = req.query;

      let dateFilter = new Date();
      
      switch(period) {
        case 'day':
          dateFilter.setDate(dateFilter.getDate() - 1);
          break;
        case 'week':
          dateFilter.setDate(dateFilter.getDate() - 7);
          break;
        case 'month':
          dateFilter.setMonth(dateFilter.getMonth() - 1);
          break;
        default:
          dateFilter.setDate(dateFilter.getDate() - 7);
      }

      // ✅ استخدم completionTime بدلاً من completedAt
      const stats = await LabTestModel.findAll({
        where: {
          completionTime: { [Op.gte]: dateFilter }
        },
        attributes: [
          ['test_type', 'testType'],
          [sequelize.fn('COUNT', sequelize.col('id')), 'count']
        ],
        group: ['test_type']
      });

      // ✅ استخدم completionTime أيضاً هنا
      const criticalCases = await LabTestModel.count({
        where: {
          completionTime: { [Op.gte]: dateFilter },
          abnormalFlags: { [Op.contains]: ['critical'] }
        }
      });

      res.json({
        success: true,
        data: {
          period,
          totalTests: stats.reduce((acc: number, s: any) => acc + Number(s.dataValues.count), 0),
          byType: stats,
          criticalCases
        }
      });

    } catch (error: any) {
      console.error('❌ Error in getLabStatistics:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في جلب الإحصائيات' 
      });
    }
  }

  // دالة مساعدة للتنبيهات الحرجة
  private async sendCriticalAlert(labTest: any, criticalFlags: any[]) {
    // تنبيه للدكتور المعالج
    await NotificationService.sendCriticalAlert(
      labTest.doctorId,
      labTest.patientId,
      {
        flags: criticalFlags,
        message: `🚨 نتائج حرجة في تحليل ${labTest.testType || 'المعمل'}`
      }
    );

    // إشعار للمريض
    await NotificationService.sendToPatient(labTest.patientId, {
      type: 'critical_result',
      title: '⚠️ تنبيه صحي',
      message: 'توجد نتائج حرجة في تحاليلك، يرجى التواصل مع الدكتور فوراً',
      priority: 'high',
      metadata: { testId: labTest.id }
    });
  }
}