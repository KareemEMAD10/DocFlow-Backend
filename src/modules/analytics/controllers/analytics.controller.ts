// src/modules/analytics/controllers/analytics.controller.ts

import { Request, Response } from 'express';
import AnalyticsService from '../services/analytics.service.js';
import { ReportType, ReportFormat } from '../models/analytics.model.js';

export class AnalyticsController {
  
  /**
   * الحصول على إحصائيات dashboard
   */
  async getDashboardStats(req: Request, res: Response) {
    try {
      const {
        startDate,
        endDate,
        doctorId,
        patientId,
        department
      } = req.query;

      const stats = await AnalyticsService.getDashboardStats({
        startDate: startDate ? new Date(startDate as string) : undefined,
        endDate: endDate ? new Date(endDate as string) : undefined,
        doctorId: doctorId as string,
        patientId: patientId as string,
        department: department as string
      });

      res.json({
        success: true,
        data: stats
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * تقرير المرضى
   */
  async getPatientReport(req: Request, res: Response) {
    try {
      const {
        startDate,
        endDate,
        groupBy
      } = req.query;

      const report = await AnalyticsService.getPatientReport({
        startDate: startDate ? new Date(startDate as string) : undefined,
        endDate: endDate ? new Date(endDate as string) : undefined,
        groupBy: groupBy as any
      });

      res.json({
        success: true,
        data: report
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * تقرير المواعيد
   */
  async getAppointmentReport(req: Request, res: Response) {
    try {
      const {
        startDate,
        endDate,
        doctorId,
        groupBy
      } = req.query;

      const report = await AnalyticsService.getAppointmentReport({
        startDate: startDate ? new Date(startDate as string) : undefined,
        endDate: endDate ? new Date(endDate as string) : undefined,
        doctorId: doctorId as string,
        groupBy: groupBy as any
      });

      res.json({
        success: true,
        data: report
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * تقرير الإيرادات
   */
  async getRevenueReport(req: Request, res: Response) {
    try {
      const {
        startDate,
        endDate,
        groupBy
      } = req.query;

      const report = await AnalyticsService.getRevenueReport({
        startDate: startDate ? new Date(startDate as string) : undefined,
        endDate: endDate ? new Date(endDate as string) : undefined,
        groupBy: groupBy as any
      });

      res.json({
        success: true,
        data: report
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * تقرير أداء الأطباء
   */
  async getDoctorPerformanceReport(req: Request, res: Response) {
    try {
      const {
        startDate,
        endDate
      } = req.query;

      const report = await AnalyticsService.getDoctorPerformanceReport({
        startDate: startDate ? new Date(startDate as string) : undefined,
        endDate: endDate ? new Date(endDate as string) : undefined
      });

      res.json({
        success: true,
        data: report
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * إنشاء تقرير جديد
   */
  async createReport(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const report = await AnalyticsService.createReport(req.body, userId);

      res.status(201).json({
        success: true,
        message: '✅ Report created successfully',
        data: report
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * الحصول على جميع التقارير
   */
  async getReports(req: Request, res: Response) {
    try {
      const {
        type,
        status,
        userId,
        page,
        limit
      } = req.query;

      const result = await AnalyticsService.getReports({
        type: type as ReportType,
        status: status as any,
        userId: userId as string,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined
      });

      res.json({
        success: true,
        ...result
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * الحصول على تقرير بالـ ID
   */
  async getReportById(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const report = await AnalyticsService.getReportById(id as string); // ✅ تحويل النوع

      if (!report) {
        return res.status(404).json({
          success: false,
          message: 'Report not found'
        });
      }

      // التحقق من الصلاحية
      const userId = (req as any).user?.id;
      const userRole = (req as any).user?.role;
      
      if (!report.canAccess(userId, userRole)) {
        return res.status(403).json({
          success: false,
          message: 'You do not have permission to access this report'
        });
      }

      res.json({
        success: true,
        data: report
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * تصدير تقرير
   */
  async exportReport(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { format = 'json' } = req.query;

      const fileUrl = await AnalyticsService.exportReport(
        id as string,
        format as 'json' | 'csv' | 'excel' | 'pdf'
      );

      res.json({
        success: true,
        message: '✅ Report exported successfully',
        fileUrl
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * حذف تقرير
   */
  async deleteReport(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const userId = (req as any).user?.id;

      await AnalyticsService.deleteReport(id as string, userId);

      res.json({
        success: true,
        message: '✅ Report deleted successfully'
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  }
}

export default new AnalyticsController();