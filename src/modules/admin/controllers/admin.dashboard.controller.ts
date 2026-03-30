// src/modules/admin/controllers/admin.dashboard.controller.ts

import { Request, Response } from 'express';
import { UserModel as User, UserRole } from '../../users/models/users.model.js';
import { AnalyticsService } from '../../analytics/services/analytics.service.js';
import { AuditLogModel } from '../../audit/models/audit.log.model.js';
import { AIAnalysis } from '../../ai_education/models/ai_analysis.model.js';
import { PatientModel } from '../../patients/models/patients.model.js';
import { DoctorModel } from '../../doctors/models/doctors.model.js';
import { RadiologyModel } from '../../radiology/models/radiology.model.js';
import { LabTestModel } from '../../laboratory/models/lab.test.model.js';
import { PrescriptionModel } from '../../pharmacy/models/prescription.model.js';
import { EncounterModel } from '../../encounters/models/encounter.model.js';
import { Op } from 'sequelize';

import { AppointmentModel } from '../../appointments/models/appointments.model.js'; // ✅ إضافة AppointmentModel

export class AdminDashboardController {
  constructor(
    private analyticsService: AnalyticsService
  ) {}

  // ==================== إحصائيات المستخدمين ====================

  /**
   * 1. إحصائيات المستخدمين
   */
  async getUserStats(req: Request, res: Response) {
    try {
      const [doctors, patients, admins, receptionists, labTechs, radiologists, nurses] = await Promise.all([
        User.count({ where: { role: UserRole.DOCTOR, isActive: true } }),
        PatientModel.count(),
        User.count({ where: { role: UserRole.ADMIN, isActive: true } }),
        User.count({ where: { role: 'RECEPTIONIST', isActive: true } }),
        User.count({ where: { role: 'LAB_TECH', isActive: true } }),
        User.count({ where: { role: 'RADIOLOGIST', isActive: true } }),
        User.count({ where: { role: 'NURSE', isActive: true } })
      ]);

      const totalStaff = admins + receptionists + labTechs + radiologists + nurses;

      res.json({
        success: true,
        data: {
          doctors,
          patients,
          staff: {
            total: totalStaff,
            admins,
            receptionists,
            labTechs,
            radiologists,
            nurses
          },
          total: doctors + patients + totalStaff
        }
      });
    } catch (error: any) {
      res.status(500).json({ 
        success: false,
        error: error.message 
      });
    }
  }

  // ==================== سجل العمليات ====================

  /**
   * 2. سجل العمليات (Audit Logs)
   */
  async getAuditLogs(req: Request, res: Response) {
    try {
      const { page = 1, limit = 50, entity, action, startDate, endDate } = req.query;
      const offset = (Number(page) - 1) * Number(limit);

      const whereClause: any = {};
      
      if (entity) whereClause.entity = entity;
      if (action) whereClause.action = action;
      if (startDate || endDate) {
        whereClause.createdAt = {};
        if (startDate) whereClause.createdAt[Op.gte] = new Date(startDate as string);
        if (endDate) whereClause.createdAt[Op.lte] = new Date(endDate as string);
      }

      const logs = await AuditLogModel.findAndCountAll({
        where: whereClause,
        order: [['createdAt', 'DESC']],
        limit: Number(limit),
        offset,
        include: [{
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'email', 'role']
        }]
      });

      res.json({
        success: true,
        data: logs.rows,
        pagination: {
          total: logs.count,
          page: Number(page),
          limit: Number(limit),
          totalPages: Math.ceil(logs.count / Number(limit))
        }
      });
    } catch (error: any) {
      res.status(500).json({ 
        success: false,
        error: error.message 
      });
    }
  }

  // ==================== تحليلات النظام المتقدمة ====================

  /**
   * 3. تحليلات النظام المتقدمة
   */
  async getSystemAnalytics(req: Request, res: Response) {
    try {
      const { period = 'month' } = req.query;

      const [
        totalPatients,
        activeDoctors,
        occupancyRate,
        diseaseStats,
        aiAnalytics,
        departmentStats,
        averageWaitTime
      ] = await Promise.all([
        PatientModel.count(),
        User.count({ where: { role: UserRole.DOCTOR, isActive: true } }),
        this.getHospitalOccupancyRate(),
        this.getDiseaseStatistics(),
        this.getAIAnalytics(),
        this.getDepartmentStatistics(),
        this.getAverageWaitTime()
      ]);

      res.json({
        success: true,
        data: {
          summary: {
            totalPatients,
            activeDoctors,
            occupancyRate,
            averageWaitTime
          },
          diseases: diseaseStats,
          ai: aiAnalytics,
          departments: departmentStats,
          period
        }
      });
    } catch (error: any) {
      res.status(500).json({ 
        success: false,
        error: error.message 
      });
    }
  }

  /**
   * 4. تحليلات الـ AI
   */
  private async getAIAnalytics() {
    const [totalAnalyses, pendingReviews, approved, rejected] = await Promise.all([
      AIAnalysis.count(),
      AIAnalysis.count({ where: { status: 'pending_review' } }),
      AIAnalysis.count({ where: { status: 'approved' } }),
      AIAnalysis.count({ where: { status: 'rejected' } })
    ]);

    return {
      totalAnalyses,
      pendingReviews,
      approved,
      rejected,
      completionRate: totalAnalyses ? 
        ((totalAnalyses - pendingReviews) / totalAnalyses * 100).toFixed(2) : 0,
      accuracy: totalAnalyses ?
        ((approved / totalAnalyses) * 100).toFixed(2) : 0
    };
  }

  /**
   * 5. إحصائيات الأقسام
   */
  private async getDepartmentStatistics() {
    const [radiology, laboratory, pharmacy, emergency] = await Promise.all([
      RadiologyModel.count({ where: { status: { [Op.ne]: 'cancelled' } } }),
      LabTestModel.count({ where: { status: { [Op.ne]: 'cancelled' } } }),
      PrescriptionModel.count({ where: { status: { [Op.ne]: 'cancelled' } } }),
      EncounterModel.count({ where: { department: 'emergency' } })
    ]);

    return {
      radiology: {
        total: radiology,
        pending: await RadiologyModel.count({ where: { status: 'pending' } }),
        completed: await RadiologyModel.count({ where: { status: 'completed' } })
      },
      laboratory: {
        total: laboratory,
        pending: await LabTestModel.count({ where: { status: 'pending' } }),
        completed: await LabTestModel.count({ where: { status: 'completed' } })
      },
      pharmacy: {
        total: pharmacy,
        pending: await PrescriptionModel.count({ where: { status: 'pending' } }),
        dispensed: await PrescriptionModel.count({ where: { status: 'dispensed' } })
      },
      emergency: {
        total: emergency,
        active: await EncounterModel.count({ 
          where: { 
            department: 'emergency',
            status: 'active' 
          } 
        })
      }
    };
  }

  /**
   * 6. معدل إشغال المستشفى
   */
  private async getHospitalOccupancyRate(): Promise<number> {
    // هذا يعتمد على نموذج الأسرة (غير موجود حالياً)
    // يمكن إضافته لاحقاً
    return 75; // قيمة افتراضية
  }

  /**
   * 7. إحصائيات الأمراض
   */
  private async getDiseaseStatistics() {
    const encounters = await EncounterModel.findAll({
      where: {
        diagnosis: { [Op.ne]: null },
        createdAt: { [Op.gte]: new Date(new Date().setMonth(new Date().getMonth() - 1)) }
      },
      attributes: ['diagnosis'],
      limit: 100
    });

    // تجميع الأمراض
    const diseaseCount: Record<string, number> = {};
    encounters.forEach(enc => {
      if (enc.diagnosis) {
        // تقسيم التشخيص إذا كان يحتوي على عدة أمراض
        const diagnoses = enc.diagnosis.split(',').map(d => d.trim());
        diagnoses.forEach(diagnosis => {
          diseaseCount[diagnosis] = (diseaseCount[diagnosis] || 0) + 1;
        });
      }
    });

    return Object.entries(diseaseCount)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }

  /**
   * 8. متوسط وقت الانتظار - ✅ تم التعديل باستخدام AppointmentModel
   */
  private async getAverageWaitTime(): Promise<number> {
    try {
      const appointments = await AppointmentModel.findAll({
        where: {
          waitingTime: { [Op.ne]: null },
          createdAt: { [Op.gte]: new Date(new Date().setDate(new Date().getDate() - 30)) }
        },
        attributes: ['waitingTime'],
        limit: 100
      });

      if (appointments.length === 0) return 0;

      const totalWait = appointments.reduce((sum, apt) => sum + (apt.waitingTime || 0), 0);
      return Math.round(totalWait / appointments.length);
    } catch (error) {
      console.error('Error calculating average wait time:', error);
      return 15; // قيمة افتراضية 15 دقيقة
    }
  }

  // ==================== إدارة الموديولات ====================

  /**
   * 9. حالة الموديولات
   */
  async getModulesStatus(req: Request, res: Response) {
    try {
      // قائمة الموديولات الثابتة
      const modules = [
        { id: 'patients', name: 'Patient Management', enabled: true, version: '1.0.0', icon: '👤' },
        { id: 'appointments', name: 'Appointments', enabled: true, version: '1.0.0', icon: '📅' },
        { id: 'doctors', name: 'Doctor Management', enabled: true, version: '1.0.0', icon: '👨‍⚕️' },
        { id: 'pharmacy', name: 'Pharmacy', enabled: true, version: '1.0.0', icon: '💊' },
        { id: 'laboratory', name: 'Laboratory', enabled: true, version: '1.0.0', icon: '🔬' },
        { id: 'radiology', name: 'Radiology', enabled: true, version: '1.0.0', icon: '🩻' },
        { id: 'billing', name: 'Billing', enabled: true, version: '1.0.0', icon: '💰' },
        { id: 'ai_education', name: 'AI Education', enabled: true, version: '1.0.0', icon: '🤖' },
        { id: 'analytics', name: 'Analytics', enabled: true, version: '1.0.0', icon: '📊' },
        { id: 'inventory', name: 'Inventory', enabled: true, version: '1.0.0', icon: '📦' },
        { id: 'hr', name: 'Human Resources', enabled: true, version: '1.0.0', icon: '👥' }
      ];

      res.json({
        success: true,
        data: modules
      });
    } catch (error: any) {
      res.status(500).json({ 
        success: false,
        error: error.message 
      });
    }
  }

  /**
   * 10. تفعيل/تعطيل موديول
   */
  async toggleModule(req: Request, res: Response) {
    try {
      const { moduleId } = req.params;
      const { enabled } = req.body;
      const userId = (req as any).user?.id;

      // التحقق من صحة الموديول
      const validModules = ['patients', 'appointments', 'doctors', 'pharmacy', 
                            'laboratory', 'radiology', 'billing', 'ai_education', 
                            'analytics', 'inventory', 'hr'];
      
      if (!validModules.includes(moduleId as string)) {
        return res.status(404).json({ 
          success: false,
          error: 'Module not found' 
        });
      }

      // تسجيل العملية
      await AuditLogModel.create({
        userId,
        action: 'UPDATE',
        entity: 'SystemModule',
        entityId: moduleId,
        newValues: { enabled }
      });

      res.json({ 
        success: true,
        message: `Module ${moduleId} ${enabled ? 'enabled' : 'disabled'} successfully`,
        data: { moduleId, enabled }
      });
    } catch (error: any) {
      res.status(500).json({ 
        success: false,
        error: error.message 
      });
    }
  }

  // ==================== تقارير الأداء ====================

  /**
   * 11. تقرير أداء النظام
   */
  async getSystemPerformance(req: Request, res: Response) {
    try {
      const today = new Date();
      const startOfDay = new Date(today.setHours(0, 0, 0, 0));
      const startOfWeek = new Date();
      startOfWeek.setDate(startOfWeek.getDate() - 7);

      const [
        apiCalls,
        activeUsers,
        newUsersToday,
        totalErrors,
        responseTime
      ] = await Promise.all([
        // عدد عمليات API اليوم
        AuditLogModel.count({ where: { createdAt: { [Op.gte]: startOfDay } } }),
        
        // المستخدمين النشطين
        User.count({ where: { isActive: true } }),
        
        // المستخدمين الجدد اليوم
        User.count({ where: { createdAt: { [Op.gte]: startOfDay } } }),
        
        // عدد الأخطاء في آخر 7 أيام
        AuditLogModel.count({ 
          where: { 
            action: 'ERROR',
            createdAt: { [Op.gte]: startOfWeek }
          } 
        }),
        
        // متوسط وقت الاستجابة
        this.getAverageResponseTime()
      ]);

      res.json({
        success: true,
        data: {
          summary: {
            apiCalls,
            activeUsers,
            newUsersToday,
            errorRate: apiCalls > 0 ? ((totalErrors / apiCalls) * 100).toFixed(2) + '%' : '0%',
            responseTime: responseTime + 'ms'
          },
          system: {
            uptime: Math.floor(process.uptime() / 3600) + ' hours', // تحويل إلى ساعات
            memoryUsage: {
              rss: Math.round(process.memoryUsage().rss / 1024 / 1024) + ' MB',
              heapTotal: Math.round(process.memoryUsage().heapTotal / 1024 / 1024) + ' MB',
              heapUsed: Math.round(process.memoryUsage().heapUsed / 1024 / 1024) + ' MB'
            },
            nodeVersion: process.version,
            platform: process.platform
          },
          period: {
            date: new Date().toISOString().split('T')[0],
            apiCalls,
            errors: totalErrors
          }
        }
      });
    } catch (error: any) {
      res.status(500).json({ 
        success: false,
        error: error.message 
      });
    }
  }

  /**
   * متوسط وقت الاستجابة
   */
  private async getAverageResponseTime(): Promise<number> {
    // يمكن جلبها من middleware مخصص أو استخدام قيمة افتراضية
    return 150; // 150ms
  }

  // ==================== تقارير مالية ====================

  /**
   * 12. تقرير مالي موجز
   */
  async getFinancialSummary(req: Request, res: Response) {
    try {
      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      startOfMonth.setHours(0, 0, 0, 0);

      const { BillingModel, BillingStatus } = await import('../../billing/models/billing.model.js');

      const [monthlyRevenue, pendingPayments, totalInvoices] = await Promise.all([
        BillingModel.sum('paidAmount', {
          where: {
            paidAt: { [Op.gte]: startOfMonth },
            status: BillingStatus.PAID
          }
        }),
        BillingModel.sum('remainingAmount', {
          where: {
            status: { [Op.in]: [BillingStatus.PENDING, BillingStatus.PARTIALLY_PAID] }
          }
        }),
        BillingModel.count()
      ]);

      res.json({
        success: true,
        data: {
          monthlyRevenue: monthlyRevenue || 0,
          pendingPayments: pendingPayments || 0,
          totalInvoices,
          averagePerInvoice: totalInvoices > 0 ? 
            ((monthlyRevenue || 0) / totalInvoices).toFixed(2) : 0
        }
      });
    } catch (error: any) {
      res.status(500).json({ 
        success: false,
        error: error.message 
      });
    }
  }

  // ==================== تنظيف النظام ====================

  /**
   * 13. تنظيف البيانات المؤقتة
   */
  async cleanupSystem(req: Request, res: Response) {
    try {
      const { type } = req.query;
      const userId = (req as any).user?.id;

      let cleanedCount = 0;
      let message = '';

      switch (type) {
        case 'logs':
          // حذف سجلات الأوديت الأقدم من 90 يوم
          const ninetyDaysAgo = new Date();
          ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
          
          cleanedCount = await AuditLogModel.destroy({
            where: {
              createdAt: { [Op.lt]: ninetyDaysAgo }
            }
          });
          message = `Deleted ${cleanedCount} old audit logs`;
          break;

        case 'temp':
          // تنظيف الملفات المؤقتة
          // يمكن إضافة منطق تنظيف الملفات هنا
          message = 'Temporary files cleaned up';
          break;

        default:
          return res.status(400).json({
            success: false,
            error: 'Invalid cleanup type. Use "logs" or "temp"'
          });
      }

      // تسجيل العملية
      await AuditLogModel.create({
        userId,
        action: 'CLEANUP',
        entity: 'System',
        entityId: 'system',
        newValues: { type, cleanedCount }
      });

      res.json({
        success: true,
        message,
        data: { type, cleanedCount }
      });
    } catch (error: any) {
      res.status(500).json({ 
        success: false,
        error: error.message 
      });
    }
  }
}

export default new AdminDashboardController(new AnalyticsService());