// src/modules/analytics/services/analytics.service.ts

import AnalyticsReportModel, { ReportType, ReportFormat, ReportStatus } from '../models/analytics.model.js';
import { PatientModel } from '../../patients/models/patients.model.js';
import { UserModel as User, UserRole } from '../../users/models/users.model.js';
import { AppointmentModel, AppointmentStatus } from '../../appointments/models/appointments.model.js';
import { MedicalRecordModel } from '../../medical_records/models/medical_record.model.js';
import { LabTestModel } from '../../laboratory/models/lab.test.model.js';
import { RadiologyModel } from '../../radiology/models/radiology.model.js';
import { PrescriptionModel } from '../../pharmacy/models/prescription.model.js';
import { BillingModel, BillingStatus } from '../../billing/models/billing.model.js';
import { Op, Sequelize, Transaction } from 'sequelize'; // ✅ تصحيح الاستيراد
import { sequelize } from '../../../database/connection.js';
import { v4 as uuidv4 } from 'uuid';
import * as ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit'; // ✅ تعديل الاستيراد
import { createObjectCsvWriter } from 'csv-writer';
import fs from 'fs';
import path from 'path';

export interface AnalyticsFilter {
  startDate?: Date;
  endDate?: Date;
  doctorId?: string;
  patientId?: string;
  department?: string;
  status?: string | string[];
  groupBy?: 'day' | 'week' | 'month' | 'year';
}

export interface DashboardStats {
  patients: {
    total: number;
    newToday: number;
    newThisWeek: number;
    newThisMonth: number;
    active: number;
  };
  appointments: {
    total: number;
    today: number;
    scheduled: number;
    completed: number;
    cancelled: number;
    noShow: number;
  };
  revenue: {
    total: number;
    today: number;
    thisWeek: number;
    thisMonth: number;
    pending: number;
    paid: number;
  };
  doctors: {
    total: number;
    active: number;
    onLeave: number;
    busy: number;
  };
  laboratory: {
    pending: number;
    completed: number;
    critical: number;
  };
  pharmacy: {
    pendingPrescriptions: number;
    dispensedToday: number;
    lowStock: number;
  };
}

export class AnalyticsService {
  
  // ==================== Dashboard الرئيسي ====================

  /**
   * الحصول على إحصائيات dashboard
   */
  async getDashboardStats(filter: AnalyticsFilter = {}): Promise<DashboardStats> {
    const today = new Date();
    const startOfDay = new Date(today.setHours(0, 0, 0, 0));
    const endOfDay = new Date(today.setHours(23, 59, 59, 999));
    
    const startOfWeek = new Date(today);
    startOfWeek.setDate(today.getDate() - today.getDay());
    startOfWeek.setHours(0, 0, 0, 0);
    
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    startOfMonth.setHours(0, 0, 0, 0);

    // إحصائيات المرضى
    const totalPatients = await PatientModel.count();
    const newToday = await PatientModel.count({
      where: { createdAt: { [Op.between]: [startOfDay, endOfDay] } }
    });
    const newThisWeek = await PatientModel.count({
      where: { createdAt: { [Op.gte]: startOfWeek } }
    });
    const newThisMonth = await PatientModel.count({
      where: { createdAt: { [Op.gte]: startOfMonth } }
    });

    // إحصائيات المواعيد
    const totalAppointments = await AppointmentModel.count();
    const todayAppointments = await AppointmentModel.count({
      where: {
        appointmentDate: { [Op.between]: [startOfDay, endOfDay] }
      }
    });
    const scheduledAppointments = await AppointmentModel.count({
      where: { status: AppointmentStatus.SCHEDULED }
    });
    const completedAppointments = await AppointmentModel.count({
      where: { status: AppointmentStatus.COMPLETED }
    });
    const cancelledAppointments = await AppointmentModel.count({
      where: { status: AppointmentStatus.CANCELLED }
    });
    const noShowAppointments = await AppointmentModel.count({
      where: { status: AppointmentStatus.NO_SHOW }
    });

    // إحصائيات الإيرادات
    const revenueResult = await BillingModel.findAll({
      where: { status: BillingStatus.PAID },
      attributes: [
        [sequelize.fn('SUM', sequelize.col('total')), 'totalRevenue']
      ],
      raw: true
    });
    const totalRevenue = parseFloat((revenueResult[0] as any)?.totalRevenue || 0);

    const todayRevenue = await this.calculateRevenue(startOfDay, endOfDay);
    const weekRevenue = await this.calculateRevenue(startOfWeek, endOfDay);
    const monthRevenue = await this.calculateRevenue(startOfMonth, endOfDay);

    const pendingRevenueResult = await BillingModel.findAll({
      where: { status: { [Op.in]: [BillingStatus.PENDING, BillingStatus.PARTIALLY_PAID] } },
      attributes: [
        [sequelize.fn('SUM', sequelize.col('remainingAmount')), 'pendingRevenue']
      ],
      raw: true
    });
    const pendingRevenue = parseFloat((pendingRevenueResult[0] as any)?.pendingRevenue || 0);

    // إحصائيات الأطباء
    const totalDoctors = await User.count({ where: { role: UserRole.DOCTOR } });
    const activeDoctors = await User.count({ 
      where: { role: UserRole.DOCTOR, isActive: true } 
    });

    // إحصائيات المختبر
    const pendingLabs = await LabTestModel.count({ where: { status: 'pending' } });
    const completedLabs = await LabTestModel.count({ where: { status: 'completed' } });
    const criticalLabs = await LabTestModel.count({ 
      where: { abnormalFlags: { [Op.contains]: ['critical'] } } 
    });

    // إحصائيات الصيدلية
    const pendingPrescriptions = await PrescriptionModel.count({ 
      where: { status: 'pending' } 
    });
    const dispensedToday = await PrescriptionModel.count({
      where: {
        status: 'dispensed',
        dispensedAt: { [Op.between]: [startOfDay, endOfDay] }
      }
    });
    const lowStock = 0; // يمكن إضافته من خدمة المخزون

    return {
      patients: {
        total: totalPatients,
        newToday,
        newThisWeek,
        newThisMonth,
        active: totalPatients
      },
      appointments: {
        total: totalAppointments,
        today: todayAppointments,
        scheduled: scheduledAppointments,
        completed: completedAppointments,
        cancelled: cancelledAppointments,
        noShow: noShowAppointments
      },
      revenue: {
        total: totalRevenue,
        today: todayRevenue,
        thisWeek: weekRevenue,
        thisMonth: monthRevenue,
        pending: pendingRevenue,
        paid: totalRevenue - pendingRevenue
      },
      doctors: {
        total: totalDoctors,
        active: activeDoctors,
        onLeave: 0,
        busy: 0
      },
      laboratory: {
        pending: pendingLabs,
        completed: completedLabs,
        critical: criticalLabs
      },
      pharmacy: {
        pendingPrescriptions,
        dispensedToday,
        lowStock
      }
    };
  }

  /**
   * حساب الإيرادات في فترة زمنية
   */
  private async calculateRevenue(startDate: Date, endDate: Date): Promise<number> {
    const result = await BillingModel.findAll({
      where: {
        paidAt: { [Op.between]: [startDate, endDate] },
        status: BillingStatus.PAID
      },
      attributes: [
        [sequelize.fn('SUM', sequelize.col('paidAmount')), 'revenue']
      ],
      raw: true
    });
    return parseFloat((result[0] as any)?.revenue || 0);
  }

  // ==================== تقارير المرضى ====================

  /**
   * تقرير إحصائيات المرضى
   */
  async getPatientReport(filter: AnalyticsFilter = {}) {
    const {
      startDate = new Date(new Date().setFullYear(new Date().getFullYear() - 1)),
      endDate = new Date(),
      groupBy = 'month'
    } = filter;

    const whereClause: any = {
      createdAt: { [Op.between]: [startDate, endDate] }
    };

    // إحصائيات عامة
    const total = await PatientModel.count({ where: whereClause });
    
    // حسب الجنس
    const byGender = await PatientModel.findAll({
      where: whereClause,
      attributes: [
        'gender',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: ['gender']
    });

    // حسب العمر
    const ageGroups = await this.getPatientAgeGroups(whereClause);

    // حسب الشهر
    const byMonth = await PatientModel.findAll({
      where: whereClause,
      attributes: [
        [sequelize.fn('DATE_TRUNC', 'month', sequelize.col('createdAt')), 'month'],
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: [sequelize.fn('DATE_TRUNC', 'month', sequelize.col('createdAt'))],
      order: [[sequelize.fn('DATE_TRUNC', 'month', sequelize.col('createdAt')), 'ASC']]
    });

    return {
      summary: {
        total,
        period: { startDate, endDate }
      },
      byGender: byGender.map(item => ({
        gender: item.get('gender'),
        count: parseInt(item.get('count') as string)
      })),
      byAge: ageGroups,
      byMonth: byMonth.map(item => ({
        month: (item.get('month') as Date).toISOString().slice(0, 7),
        count: parseInt(item.get('count') as string)
      }))
    };
  }

  /**
   * توزيع المرضى حسب العمر
   */
  private async getPatientAgeGroups(whereClause: any): Promise<any[]> {
    const patients = await PatientModel.findAll({ where: whereClause });
    
    const groups = {
      '0-18': 0,
      '19-30': 0,
      '31-45': 0,
      '46-60': 0,
      '60+': 0
    };

    patients.forEach(patient => {
      const age = patient.age || 0;
      if (age <= 18) groups['0-18']++;
      else if (age <= 30) groups['19-30']++;
      else if (age <= 45) groups['31-45']++;
      else if (age <= 60) groups['46-60']++;
      else groups['60+']++;
    });

    return Object.entries(groups).map(([range, count]) => ({ range, count }));
  }

  // ==================== تقارير المواعيد ====================

  /**
   * تقرير المواعيد
   */
  async getAppointmentReport(filter: AnalyticsFilter = {}) {
    const {
      startDate = new Date(new Date().setMonth(new Date().getMonth() - 3)),
      endDate = new Date(),
      doctorId,
      groupBy = 'day'
    } = filter;

    const whereClause: any = {
      createdAt: { [Op.between]: [startDate, endDate] }
    };

    if (doctorId) whereClause.doctorId = doctorId;

    const total = await AppointmentModel.count({ where: whereClause });

    // حسب الحالة
    const byStatus = await AppointmentModel.findAll({
      where: whereClause,
      attributes: [
        'status',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: ['status']
    });

    // حسب النوع
    const byType = await AppointmentModel.findAll({
      where: whereClause,
      attributes: [
        'type',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: ['type']
    });

    // حسب الأولوية
    const byPriority = await AppointmentModel.findAll({
      where: whereClause,
      attributes: [
        'priority',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: ['priority']
    });

    // حسب الطبيب
    const byDoctor = await AppointmentModel.findAll({
      where: whereClause,
      attributes: [
        'doctorId',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: ['doctorId'],
      include: [{
        model: User,
        as: 'doctor',
        attributes: ['name']
      }]
    });

    // ✅ استخدام sequelize.fn بدل literal
    const groupByFn = groupBy === 'day' 
      ? sequelize.fn('DATE', sequelize.col('appointmentDate'))
      : groupBy === 'week' 
        ? sequelize.fn('DATE_TRUNC', 'week', sequelize.col('appointmentDate'))
        : sequelize.fn('DATE_TRUNC', 'month', sequelize.col('appointmentDate'));

    const byDate = await AppointmentModel.findAll({
      where: whereClause,
      attributes: [
        [groupByFn, 'date'],
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: [groupByFn],
      order: [[groupByFn, 'ASC']]
    });

    // متوسط وقت الانتظار
    const waitTimeResult = await AppointmentModel.findAll({
      where: {
        ...whereClause,
        waitingTime: { [Op.ne]: null }
      },
      attributes: [
        [sequelize.fn('AVG', sequelize.col('waitingTime')), 'avgWait']
      ],
      raw: true
    });
    const avgWaitTime = parseFloat((waitTimeResult[0] as any)?.avgWait || 0);

    return {
      summary: {
        total,
        avgWaitTime,
        period: { startDate, endDate }
      },
      byStatus: byStatus.map(item => ({
        status: item.get('status'),
        count: parseInt(item.get('count') as string)
      })),
      byType: byType.map(item => ({
        type: item.get('type'),
        count: parseInt(item.get('count') as string)
      })),
      byPriority: byPriority.map(item => ({
        priority: item.get('priority'),
        count: parseInt(item.get('count') as string)
      })),
      byDoctor: byDoctor.map(item => ({
        doctorId: item.get('doctorId'),
        doctorName: (item as any).doctor?.name || 'Unknown',
        count: parseInt(item.get('count') as string)
      })),
      byDate: byDate.map(item => ({
        date: item.get('date'),
        count: parseInt(item.get('count') as string)
      }))
    };
  }

  // ==================== تقارير الإيرادات ====================

  /**
   * تقرير الإيرادات
   */
  async getRevenueReport(filter: AnalyticsFilter = {}) {
    const {
      startDate = new Date(new Date().setFullYear(new Date().getFullYear() - 1)),
      endDate = new Date(),
      groupBy = 'month'
    } = filter;

    const whereClause: any = {
      paidAt: { [Op.between]: [startDate, endDate] },
      status: BillingStatus.PAID
    };

    // إجمالي الإيرادات
    const totalResult = await BillingModel.findAll({
      where: whereClause,
      attributes: [
        [sequelize.fn('SUM', sequelize.col('paidAmount')), 'total']
      ],
      raw: true
    });
    const total = parseFloat((totalResult[0] as any)?.total || 0);

    // حسب طريقة الدفع
    const byPaymentMethod = await BillingModel.findAll({
      where: whereClause,
      attributes: [
        'paymentMethod',
        [sequelize.fn('SUM', sequelize.col('paidAmount')), 'amount']
      ],
      group: ['paymentMethod']
    });

    // حسب نوع الفاتورة
    const byInvoiceType = await BillingModel.findAll({
      where: whereClause,
      attributes: [
        'invoiceType',
        [sequelize.fn('SUM', sequelize.col('paidAmount')), 'amount']
      ],
      group: ['invoiceType']
    });

    // ✅ استخدام sequelize.fn بدل literal
    const groupByFn = groupBy === 'day' 
      ? sequelize.fn('DATE', sequelize.col('paidAt'))
      : groupBy === 'week' 
        ? sequelize.fn('DATE_TRUNC', 'week', sequelize.col('paidAt'))
        : sequelize.fn('DATE_TRUNC', 'month', sequelize.col('paidAt'));

    const byDate = await BillingModel.findAll({
      where: whereClause,
      attributes: [
        [groupByFn, 'date'],
        [sequelize.fn('SUM', sequelize.col('paidAmount')), 'amount']
      ],
      group: [groupByFn],
      order: [[groupByFn, 'ASC']]
    });

    return {
      summary: {
        total,
        period: { startDate, endDate }
      },
      byPaymentMethod: byPaymentMethod.map(item => ({
        method: item.get('paymentMethod'),
        amount: parseFloat(item.get('amount') as string)
      })),
      byInvoiceType: byInvoiceType.map(item => ({
        type: item.get('invoiceType'),
        amount: parseFloat(item.get('amount') as string)
      })),
      byDate: byDate.map(item => ({
        date: item.get('date'),
        amount: parseFloat(item.get('amount') as string)
      }))
    };
  }

  // ==================== تقارير الأداء ====================

  /**
   * تقرير أداء الأطباء
   */
  async getDoctorPerformanceReport(filter: AnalyticsFilter = {}) {
    const {
      startDate = new Date(new Date().setMonth(new Date().getMonth() - 1)),
      endDate = new Date()
    } = filter;

    const doctors = await User.findAll({
      where: { role: UserRole.DOCTOR }
    });

    const performance = [];

    for (const doctor of doctors) {
      // عدد المواعيد
      const appointments = await AppointmentModel.count({
        where: {
          doctorId: doctor.id,
          createdAt: { [Op.between]: [startDate, endDate] }
        }
      });

      // عدد المواعيد المكتملة
      const completed = await AppointmentModel.count({
        where: {
          doctorId: doctor.id,
          status: AppointmentStatus.COMPLETED,
          createdAt: { [Op.between]: [startDate, endDate] }
        }
      });

      // عدد المرضى الفريدين
      const uniquePatients = await AppointmentModel.count({
        where: {
          doctorId: doctor.id,
          createdAt: { [Op.between]: [startDate, endDate] }
        },
        distinct: true,
        col: 'patientId'
      });

      // الإيرادات
      const revenueResult = await AppointmentModel.findAll({
        where: {
          doctorId: doctor.id,
          paymentStatus: true,
          createdAt: { [Op.between]: [startDate, endDate] }
        },
        attributes: [
          [sequelize.fn('SUM', sequelize.col('fee')), 'revenue']
        ],
        raw: true
      });
      const revenue = parseFloat((revenueResult[0] as any)?.revenue || 0);

      performance.push({
        doctorId: doctor.id,
        doctorName: doctor.name,
        appointments,
        completed,
        completionRate: appointments > 0 ? (completed / appointments) * 100 : 0,
        uniquePatients,
        revenue,
        averagePerAppointment: appointments > 0 ? revenue / appointments : 0
      });
    }

    return {
      summary: {
        period: { startDate, endDate },
        totalDoctors: doctors.length
      },
      performance: performance.sort((a, b) => b.appointments - a.appointments)
    };
  }

  // ==================== إدارة التقارير المحفوظة ====================

  /**
   * إنشاء تقرير جديد
   */
  async createReport(data: {
    name: string;
    type: ReportType;
    format: ReportFormat;
    filters?: any;
    dateRange: { startDate: Date; endDate: Date };
    isScheduled?: boolean;
    schedule?: string;
  }, userId: string, transaction?: Transaction): Promise<AnalyticsReportModel> {
    const report = await AnalyticsReportModel.create({
      id: uuidv4(),
      ...data,
      status: ReportStatus.PENDING,
      recordCount: 0,
      isPublic: false,
      createdBy: userId
    }, { transaction });

    // بدأ إنشاء التقرير في الخلفية
    this.generateReport(report.id).catch(console.error);

    return report;
  }

  /**
   * توليد بيانات التقرير
   */
  async generateReport(reportId: string): Promise<void> {
    const report = await AnalyticsReportModel.findByPk(reportId);
    if (!report) return;

    try {
      await report.updateStatus(ReportStatus.PROCESSING);

      let data;
      switch (report.type) {
        case ReportType.PATIENT:
          data = await this.getPatientReport(report.filters);
          break;
        case ReportType.APPOINTMENT:
          data = await this.getAppointmentReport(report.filters);
          break;
        case ReportType.REVENUE:
          data = await this.getRevenueReport(report.filters);
          break;
        case ReportType.PERFORMANCE:
          data = await this.getDoctorPerformanceReport(report.filters);
          break;
        default:
          throw new Error(`Unsupported report type: ${report.type}`);
      }

      await report.setResults(data.data, data.summary, data.charts);
    } catch (error) {
      console.error('Error generating report:', error);
      await report.updateStatus(ReportStatus.FAILED);
    }
  }

  /**
   * الحصول على جميع التقارير
   */
  async getReports(filter: {
    type?: ReportType;
    status?: ReportStatus;
    userId?: string;
    page?: number;
    limit?: number;
  } = {}) {
    const {
      type,
      status,
      userId,
      page = 1,
      limit = 20
    } = filter;

    const offset = (page - 1) * limit;
    const whereClause: any = {};

    if (type) whereClause.type = type;
    if (status) whereClause.status = status;
    if (userId) whereClause.createdBy = userId;

    const { rows, count } = await AnalyticsReportModel.findAndCountAll({
      where: whereClause,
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
   * الحصول على تقرير بالـ ID
   */
  async getReportById(id: string): Promise<AnalyticsReportModel | null> {
    return AnalyticsReportModel.findByPk(id);
  }

  /**
   * تصدير التقرير
   */
  async exportReport(reportId: string, format: 'json' | 'csv' | 'excel' | 'pdf'): Promise<string> {
    const report = await AnalyticsReportModel.findByPk(reportId);
    if (!report || !report.data) {
      throw new Error('Report not found or not ready');
    }

    const fileName = `${report.name}_${Date.now()}`;
    const filePath = path.join(__dirname, '../../../uploads/reports', fileName);

    // التأكد من وجود المجلد
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    switch (format) {
      case 'json':
        await this.exportToJson(report.data, `${filePath}.json`);
        report.filePath = `${filePath}.json`;
        report.fileUrl = `/uploads/reports/${fileName}.json`;
        break;
      case 'csv':
        await this.exportToCsv(report.data, `${filePath}.csv`);
        report.filePath = `${filePath}.csv`;
        report.fileUrl = `/uploads/reports/${fileName}.csv`;
        break;
      case 'excel':
        await this.exportToExcel(report.data, `${filePath}.xlsx`);
        report.filePath = `${filePath}.xlsx`;
        report.fileUrl = `/uploads/reports/${fileName}.xlsx`;
        break;
      case 'pdf':
        await this.exportToPdf(report, `${filePath}.pdf`);
        report.filePath = `${filePath}.pdf`;
        report.fileUrl = `/uploads/reports/${fileName}.pdf`;
        break;
    }

    await report.save();
    return report.fileUrl;
  }

  /**
   * تصدير إلى JSON
   */
  private async exportToJson(data: any, filePath: string): Promise<void> {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  }

  /**
   * تصدير إلى CSV
   */
  private async exportToCsv(data: any[], filePath: string): Promise<void> {
    if (!Array.isArray(data)) {
      data = [data];
    }

    const headers = Object.keys(data[0] || {}).map(key => ({
      id: key,
      title: key
    }));

    const csvWriter = createObjectCsvWriter({
      path: filePath,
      header: headers
    });

    await csvWriter.writeRecords(data);
  }

  /**
   * تصدير إلى Excel
   */
  private async exportToExcel(data: any, filePath: string): Promise<void> {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Report');

    if (Array.isArray(data)) {
      // إذا كانت البيانات مصفوفة
      if (data.length > 0) {
        const headers = Object.keys(data[0]);
        worksheet.addRow(headers);
        
        data.forEach(item => {
          worksheet.addRow(Object.values(item));
        });
      }
    } else if (typeof data === 'object') {
      // إذا كانت البيانات كائن (مثل summary)
      const rows = Object.entries(data);
      rows.forEach(([key, value]) => {
        worksheet.addRow([key, JSON.stringify(value)]);
      });
    }

    await workbook.xlsx.writeFile(filePath);
  }

  /**
   * تصدير إلى PDF
   */
  private async exportToPdf(report: AnalyticsReportModel, filePath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument();
        const stream = fs.createWriteStream(filePath);

        doc.pipe(stream);

        // عنوان التقرير
        doc.fontSize(20).text(report.name, { align: 'center' });
        doc.moveDown();

        // تاريخ التقرير
        doc.fontSize(12).text(`Generated: ${new Date().toLocaleString()}`);
        doc.moveDown();

        // نوع التقرير
        doc.fontSize(14).text(`Report Type: ${report.type}`);
        doc.moveDown();

        // الفترة
        doc.fontSize(12).text(`Period: ${report.dateRange.startDate.toLocaleDateString()} - ${report.dateRange.endDate.toLocaleDateString()}`);
        doc.moveDown();

        // الملخص
        if (report.summary) {
          doc.fontSize(16).text('Summary');
          doc.moveDown();
          
          Object.entries(report.summary).forEach(([key, value]) => {
            doc.fontSize(12).text(`${key}: ${value}`);
          });
          doc.moveDown();
        }

        // البيانات
        if (Array.isArray(report.data)) {
          doc.fontSize(16).text('Data');
          doc.moveDown();

          report.data.slice(0, 50).forEach((item: any, index: number) => {
            doc.fontSize(10).text(`${index + 1}. ${JSON.stringify(item).substring(0, 100)}...`);
          });

          if (report.data.length > 50) {
            doc.fontSize(10).text(`... and ${report.data.length - 50} more items`);
          }
        }

        doc.end();

        stream.on('finish', resolve);
        stream.on('error', reject);
      } catch (error) {
        reject(error);
      }
    });
  }

  /**
   * حذف تقرير
   */
  async deleteReport(id: string, userId: string): Promise<void> {
    const report = await AnalyticsReportModel.findByPk(id);
    if (!report) {
      throw new Error('Report not found');
    }

    // التحقق من الصلاحية
    if (report.createdBy !== userId && userId !== 'admin') {
      throw new Error('You do not have permission to delete this report');
    }

    // حذف الملف المرتبط
    if (report.filePath && fs.existsSync(report.filePath)) {
      fs.unlinkSync(report.filePath);
    }

    await report.destroy();
  }
}

export default new AnalyticsService();