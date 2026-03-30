// src/jobs/data_warehouse_job.ts - نسخة مصححة

import cron from 'node-cron';
import { Op } from 'sequelize';
import { PatientModel } from '../modules/patients/models/patients.model.js';
import { AppointmentModel, AppointmentStatus } from '../modules/appointments/models/appointments.model.js';
import { BillingModel, BillingStatus } from '../modules/billing/models/billing.model.js';
import { UserModel as User, UserRole } from '../modules/users/models/users.model.js'; // ✅ تعديل الاستيراد
import { LabTestModel } from '../modules/laboratory/models/lab.test.model.js';
import { RadiologyModel } from '../modules/radiology/models/radiology.model.js';
import { PrescriptionModel } from '../modules/pharmacy/models/prescription.model.js';
import { sequelize } from '../database/connection.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url'; // ✅ إضافة الاستيراد اللازم للمسارات

// ✅ تعريف المسارات المتوافقة مع ES Modules دون تغيير بقية الكود
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


export class DataWarehouseJob {
  
  /**
   * تجميع البيانات كل ساعة
   */
  async hourlyAggregation() {
    console.log('🕐 [Hourly Aggregation] Starting...', new Date().toISOString());
    try {
      const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
      
      const [
        patientsCount, 
        appointmentsCount, 
        labTestsCount, 
        radiologyCount,
        prescriptionsCount
      ] = await Promise.all([
        PatientModel.count({ where: { createdAt: { [Op.gte]: hourAgo } } }),
        AppointmentModel.count({ where: { createdAt: { [Op.gte]: hourAgo } } }),
        LabTestModel.count({ where: { createdAt: { [Op.gte]: hourAgo } } }),
        RadiologyModel.count({ where: { createdAt: { [Op.gte]: hourAgo } } }),
        PrescriptionModel.count({ where: { createdAt: { [Op.gte]: hourAgo } } })
      ]);
      
      console.log(`✅ [Hourly Aggregation] Completed:`);
      console.log(`   - New patients: ${patientsCount}`);
      console.log(`   - New appointments: ${appointmentsCount}`);
      console.log(`   - Lab tests: ${labTestsCount}`);
      console.log(`   - Radiology requests: ${radiologyCount}`);
      console.log(`   - Prescriptions: ${prescriptionsCount}`);
      
      // تسجيل النتائج في ملف log
      this.logToFile('hourly', {
        timestamp: new Date().toISOString(),
        patients: patientsCount,
        appointments: appointmentsCount,
        labTests: labTestsCount,
        radiology: radiologyCount,
        prescriptions: prescriptionsCount
      });
      
    } catch (error) {
      console.error('❌ [Hourly Aggregation] Failed:', error);
      this.logError('hourly', error);
    }
  }

  /**
   * تحديث مستودع البيانات اليومي
   */
  async dailyWarehouseUpdate() {
    console.log('📊 [Daily Warehouse Update] Starting...', new Date().toISOString());
    try {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      yesterday.setHours(0, 0, 0, 0);

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // إحصائيات الأمس
      const [
        newPatients,
        newAppointments,
        completedAppointments,
        cancelledAppointments,
        newLabTests,
        completedLabTests,
        newRadiology,
        completedRadiology,
        newPrescriptions,
        dispensedPrescriptions,
        dailyRevenue
      ] = await Promise.all([
        // المرضى
        PatientModel.count({ where: { createdAt: { [Op.gte]: yesterday, [Op.lt]: today } } }),
        
        // المواعيد
        AppointmentModel.count({ where: { createdAt: { [Op.gte]: yesterday, [Op.lt]: today } } }),
        AppointmentModel.count({ 
          where: { 
            status: AppointmentStatus.COMPLETED,
            updatedAt: { [Op.gte]: yesterday, [Op.lt]: today }
          } 
        }),
        AppointmentModel.count({ 
          where: { 
            status: AppointmentStatus.CANCELLED,
            updatedAt: { [Op.gte]: yesterday, [Op.lt]: today }
          } 
        }),
        
        // المختبر
        LabTestModel.count({ where: { createdAt: { [Op.gte]: yesterday, [Op.lt]: today } } }),
        LabTestModel.count({ 
          where: { 
            status: 'completed',
            completedAt: { [Op.gte]: yesterday, [Op.lt]: today }
          } 
        }),
        
        // الأشعة
        RadiologyModel.count({ where: { createdAt: { [Op.gte]: yesterday, [Op.lt]: today } } }),
        RadiologyModel.count({ 
          where: { 
            status: 'completed',
            completionDate: { [Op.gte]: yesterday, [Op.lt]: today }
          } 
        }),
        
        // الصيدلية
        PrescriptionModel.count({ where: { createdAt: { [Op.gte]: yesterday, [Op.lt]: today } } }),
        PrescriptionModel.count({ 
          where: { 
            status: 'dispensed',
            dispensedAt: { [Op.gte]: yesterday, [Op.lt]: today }
          } 
        }),
        
        // الإيرادات
        BillingModel.sum('paidAmount', { 
          where: { 
            paidAt: { [Op.gte]: yesterday, [Op.lt]: today },
            status: BillingStatus.PAID
          } 
        })
      ]);

      const summary = {
        date: yesterday.toISOString().split('T')[0],
        patients: {
          new: newPatients,
          total: await PatientModel.count()
        },
        appointments: {
          new: newAppointments,
          completed: completedAppointments,
          cancelled: cancelledAppointments,
          total: await AppointmentModel.count()
        },
        laboratory: {
          new: newLabTests,
          completed: completedLabTests,
          total: await LabTestModel.count()
        },
        radiology: {
          new: newRadiology,
          completed: completedRadiology,
          total: await RadiologyModel.count()
        },
        pharmacy: {
          new: newPrescriptions,
          dispensed: dispensedPrescriptions,
          total: await PrescriptionModel.count()
        },
        revenue: {
          daily: dailyRevenue || 0,
          total: await BillingModel.sum('paidAmount', { where: { status: BillingStatus.PAID } }) || 0
        }
      };

      console.log('✅ [Daily Warehouse Update] Completed');
      console.log(`   - Date: ${summary.date}`);
      console.log(`   - New Patients: ${summary.patients.new}`);
      console.log(`   - Appointments: ${summary.appointments.new} new, ${summary.appointments.completed} completed`);
      console.log(`   - Lab Tests: ${summary.laboratory.new} new, ${summary.laboratory.completed} completed`);
      console.log(`   - Revenue: $${summary.revenue.daily}`);
      
      // حفظ التقرير اليومي
      await this.saveDailyReport(summary);
      
    } catch (error) {
      console.error('❌ [Daily Warehouse Update] Failed:', error);
      this.logError('daily', error);
    }
  }

  /**
   * تحليلات أسبوعية
   */
  async weeklyAnalytics() {
    console.log('📈 [Weekly Analytics] Starting...', new Date().toISOString());
    try {
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      weekAgo.setHours(0, 0, 0, 0);

      // إحصائيات الأسبوع
      const [
        newPatients,
        totalAppointments,
        completedAppointments,
        cancelledAppointments,
        totalRevenue,
        activeDoctors,
        criticalLabResults,
        pendingPrescriptions
      ] = await Promise.all([
        PatientModel.count({ where: { createdAt: { [Op.gte]: weekAgo } } }),
        AppointmentModel.count({ where: { createdAt: { [Op.gte]: weekAgo } } }),
        AppointmentModel.count({ 
          where: { 
            status: AppointmentStatus.COMPLETED,
            updatedAt: { [Op.gte]: weekAgo }
          } 
        }),
        AppointmentModel.count({ 
          where: { 
            status: AppointmentStatus.CANCELLED,
            updatedAt: { [Op.gte]: weekAgo }
          } 
        }),
        BillingModel.sum('paidAmount', { 
          where: { 
            paidAt: { [Op.gte]: weekAgo },
            status: BillingStatus.PAID
          } 
        }),
        User.count({ where: { role: UserRole.DOCTOR, isActive: true } }), // ✅ استخدام User بدل UserModel
        LabTestModel.count({ 
          where: { 
            completedAt: { [Op.gte]: weekAgo },
            abnormalFlags: { [Op.contains]: ['critical'] }
          } 
        }),
        PrescriptionModel.count({ where: { status: 'pending' } })
      ]);

      const stats = {
        period: {
          from: weekAgo.toISOString().split('T')[0],
          to: new Date().toISOString().split('T')[0]
        },
        patients: {
          new: newPatients,
          total: await PatientModel.count()
        },
        appointments: {
          total: totalAppointments,
          completed: completedAppointments,
          cancelled: cancelledAppointments,
          completionRate: totalAppointments > 0 
            ? (completedAppointments / totalAppointments) * 100 
            : 0
        },
        revenue: {
          weekly: totalRevenue || 0,
          averageDaily: (totalRevenue || 0) / 7
        },
        doctors: {
          active: activeDoctors
        },
        alerts: {
          criticalLabResults,
          pendingPrescriptions
        }
      };

      console.log('✅ [Weekly Analytics] Completed');
      console.log(`   - Period: ${stats.period.from} to ${stats.period.to}`);
      console.log(`   - New Patients: ${stats.patients.new}`);
      console.log(`   - Appointments: ${stats.appointments.total} total, ${stats.appointments.completionRate.toFixed(1)}% completion`);
      console.log(`   - Weekly Revenue: $${stats.revenue.weekly.toFixed(2)}`);
      console.log(`   - Critical Lab Results: ${stats.alerts.criticalLabResults}`);
      
      // حفظ التحليل الأسبوعي
      await this.saveWeeklyReport(stats);
      
    } catch (error) {
      console.error('❌ [Weekly Analytics] Failed:', error);
      this.logError('weekly', error);
    }
  }

  /**
   * تقارير شهرية
   */
  async monthlyReporting() {
    console.log('📑 [Monthly Reporting] Starting...', new Date().toISOString());
    try {
      const monthAgo = new Date();
      monthAgo.setMonth(monthAgo.getMonth() - 1);
      monthAgo.setHours(0, 0, 0, 0);

      const lastMonth = new Date(monthAgo);
      lastMonth.setMonth(lastMonth.getMonth() - 1);

      // إحصائيات متقدمة
      const [
        totalPatients,
        activePatients,
        newPatients,
        previousMonthNewPatients,
        totalAppointments,
        completedAppointments,
        previousMonthAppointments,
        totalRevenue,
        previousMonthRevenue,
        doctorsCount,
        labTestsCount,
        radiologyCount,
        prescriptionsCount
      ] = await Promise.all([
        // إجمالي المرضى
        PatientModel.count(),
        
        // المرضى النشطين (زاروا خلال الشهر)
        PatientModel.count({ 
          where: { 
            lastEncounterDate: { [Op.gte]: monthAgo } 
          } 
        }),
        
        // مرضى جدد هذا الشهر
        PatientModel.count({ where: { createdAt: { [Op.gte]: monthAgo } } }),
        
        // مرضى جدد الشهر الماضي
        PatientModel.count({ 
          where: { 
            createdAt: { 
              [Op.gte]: lastMonth, 
              [Op.lt]: monthAgo 
            } 
          } 
        }),
        
        // المواعيد
        AppointmentModel.count({ where: { createdAt: { [Op.gte]: monthAgo } } }),
        AppointmentModel.count({ 
          where: { 
            status: AppointmentStatus.COMPLETED,
            updatedAt: { [Op.gte]: monthAgo }
          } 
        }),
        AppointmentModel.count({ 
          where: { 
            createdAt: { 
              [Op.gte]: lastMonth, 
              [Op.lt]: monthAgo 
            } 
          } 
        }),
        
        // الإيرادات
        BillingModel.sum('paidAmount', { 
          where: { 
            paidAt: { [Op.gte]: monthAgo },
            status: BillingStatus.PAID
          } 
        }),
        BillingModel.sum('paidAmount', { 
          where: { 
            paidAt: { 
              [Op.gte]: lastMonth, 
              [Op.lt]: monthAgo 
            },
            status: BillingStatus.PAID
          } 
        }),
        
        // أعداد أخرى
        User.count({ where: { role: UserRole.DOCTOR, isActive: true } }), // ✅ استخدام User بدل UserModel
        LabTestModel.count({ where: { createdAt: { [Op.gte]: monthAgo } } }),
        RadiologyModel.count({ where: { createdAt: { [Op.gte]: monthAgo } } }),
        PrescriptionModel.count({ where: { createdAt: { [Op.gte]: monthAgo } } })
      ]);

      const stats = {
        month: monthAgo.toLocaleString('default', { month: 'long', year: 'numeric' }),
        summary: {
          totalPatients,
          activePatients,
          retentionRate: totalPatients > 0 ? (activePatients / totalPatients) * 100 : 0,
          newPatients,
          previousMonthNewPatients,
          patientGrowth: previousMonthNewPatients > 0 
            ? ((newPatients - previousMonthNewPatients) / previousMonthNewPatients) * 100 
            : 0
        },
        appointments: {
          total: totalAppointments,
          completed: completedAppointments,
          completionRate: totalAppointments > 0 ? (completedAppointments / totalAppointments) * 100 : 0,
          previousMonth: previousMonthAppointments,
          growth: previousMonthAppointments > 0 
            ? ((totalAppointments - previousMonthAppointments) / previousMonthAppointments) * 100 
            : 0
        },
        revenue: {
          monthly: totalRevenue || 0,
          previousMonth: previousMonthRevenue || 0,
          growth: (previousMonthRevenue || 0) > 0 
            ? (((totalRevenue || 0) - (previousMonthRevenue || 0)) / (previousMonthRevenue || 0)) * 100 
            : 0,
          averageDaily: (totalRevenue || 0) / 30
        },
        operations: {
          activeDoctors: doctorsCount,
          labTests: labTestsCount,
          radiology: radiologyCount,
          prescriptions: prescriptionsCount
        }
      };

      console.log('✅ [Monthly Reporting] Completed');
      console.log(`   - Month: ${stats.month}`);
      console.log(`   - Total Patients: ${stats.summary.totalPatients}`);
      console.log(`   - Active Patients: ${stats.summary.activePatients} (${stats.summary.retentionRate.toFixed(1)}%)`);
      console.log(`   - New Patients: ${stats.summary.newPatients} (${stats.summary.patientGrowth > 0 ? '+' : ''}${stats.summary.patientGrowth.toFixed(1)}%)`);
      console.log(`   - Appointments: ${stats.appointments.total} (${stats.appointments.growth > 0 ? '+' : ''}${stats.appointments.growth.toFixed(1)}%)`);
      console.log(`   - Revenue: $${stats.revenue.monthly.toFixed(2)} (${stats.revenue.growth > 0 ? '+' : ''}${stats.revenue.growth.toFixed(1)}%)`);
      
      // توليد تقرير شهري
      await this.generateMonthlyReport(stats);
      
    } catch (error) {
      console.error('❌ [Monthly Reporting] Failed:', error);
      this.logError('monthly', error);
    }
  }

  /**
   * حفظ التقرير اليومي
   */
  private async saveDailyReport(report: any) {
    try {
      const reportsDir = path.join(__dirname, '../../reports/daily');
      
      // إنشاء المجلد إذا لم يكن موجوداً
      if (!fs.existsSync(reportsDir)) {
        fs.mkdirSync(reportsDir, { recursive: true });
      }

      const fileName = `daily_${report.date}.json`;
      const filePath = path.join(reportsDir, fileName);
      
      fs.writeFileSync(filePath, JSON.stringify(report, null, 2));
      console.log(`   - Report saved: ${fileName}`);
    } catch (error) {
      console.error('Error saving daily report:', error);
    }
  }

  /**
   * حفظ التقرير الأسبوعي
   */
  private async saveWeeklyReport(report: any) {
    try {
      const reportsDir = path.join(__dirname, '../../reports/weekly');
      
      if (!fs.existsSync(reportsDir)) {
        fs.mkdirSync(reportsDir, { recursive: true });
      }

      const fileName = `weekly_${report.period.from}_to_${report.period.to}.json`;
      const filePath = path.join(reportsDir, fileName);
      
      fs.writeFileSync(filePath, JSON.stringify(report, null, 2));
      console.log(`   - Report saved: ${fileName}`);
    } catch (error) {
      console.error('Error saving weekly report:', error);
    }
  }

  /**
   * توليد تقرير شهري
   */
  private async generateMonthlyReport(stats: any) {
    try {
      const reportsDir = path.join(__dirname, '../../reports/monthly');
      
      if (!fs.existsSync(reportsDir)) {
        fs.mkdirSync(reportsDir, { recursive: true });
      }

      // حفظ JSON
      const jsonFileName = `monthly_${stats.month.replace(' ', '_')}.json`;
      const jsonPath = path.join(reportsDir, jsonFileName);
      fs.writeFileSync(jsonPath, JSON.stringify(stats, null, 2));
      
      // إنشاء ملف نصي بسيط
      const txtFileName = `monthly_${stats.month.replace(' ', '_')}.txt`;
      const txtPath = path.join(reportsDir, txtFileName);
      
      const content = `
====================================
    التقرير الشهري - ${stats.month}
====================================

ملخص عام:
---------
✓ إجمالي المرضى: ${stats.summary.totalPatients}
✓ المرضى النشطين: ${stats.summary.activePatients} (${stats.summary.retentionRate.toFixed(1)}%)
✓ مرضى جدد: ${stats.summary.newPatients} (${stats.summary.patientGrowth > 0 ? '+' : ''}${stats.summary.patientGrowth.toFixed(1)}%)

المواعيد:
---------
✓ إجمالي المواعيد: ${stats.appointments.total}
✓ المواعيد المكتملة: ${stats.appointments.completed}
✓ نسبة الإنجاز: ${stats.appointments.completionRate.toFixed(1)}%
✓ النمو: ${stats.appointments.growth > 0 ? '+' : ''}${stats.appointments.growth.toFixed(1)}%

الإيرادات:
----------
✓ إيرادات الشهر: $${stats.revenue.monthly.toFixed(2)}
✓ متوسط يومي: $${stats.revenue.averageDaily.toFixed(2)}
✓ النمو: ${stats.revenue.growth > 0 ? '+' : ''}${stats.revenue.growth.toFixed(1)}%

العمليات:
---------
✓ الأطباء النشطين: ${stats.operations.activeDoctors}
✓ تحاليل المختبر: ${stats.operations.labTests}
✓ طلبات الأشعة: ${stats.operations.radiology}
✓ الروشتات: ${stats.operations.prescriptions}

====================================
    تم إنشاء التقرير في: ${new Date().toLocaleString()}
====================================
`;
      
      fs.writeFileSync(txtPath, content);
      console.log(`   - Reports saved: ${jsonFileName} and ${txtFileName}`);
      
    } catch (error) {
      console.error('Error generating monthly report:', error);
    }
  }

  /**
   * تسجيل الأخطاء
   */
  private logError(jobName: string, error: any) {
    try {
      const logsDir = path.join(__dirname, '../../logs/jobs');
      
      if (!fs.existsSync(logsDir)) {
        fs.mkdirSync(logsDir, { recursive: true });
      }

      const logFile = path.join(logsDir, 'errors.log');
      const logEntry = `[${new Date().toISOString()}] ${jobName} - ${error.message}\n${error.stack}\n\n`;
      
      fs.appendFileSync(logFile, logEntry);
    } catch (err) {
      console.error('Error writing to log file:', err);
    }
  }

  /**
   * تسجيل البيانات إلى ملف
   */
  private logToFile(jobName: string, data: any) {
    try {
      const logsDir = path.join(__dirname, '../../logs/jobs');
      
      if (!fs.existsSync(logsDir)) {
        fs.mkdirSync(logsDir, { recursive: true });
      }

      const logFile = path.join(logsDir, `${jobName}.log`);
      const logEntry = `${JSON.stringify(data)}\n`;
      
      fs.appendFileSync(logFile, logEntry);
    } catch (err) {
      console.error('Error writing to log file:', err);
    }
  }

  /**
   * بدء المهام المجدولة
   */
  async startScheduledJobs() {
    console.log('🚀 Starting scheduled jobs...');

    // كل ساعة (في الدقيقة 0)
    cron.schedule('0 * * * *', () => {
      this.hourlyAggregation();
    });

    // كل يوم في 2:00 صباحاً
    cron.schedule('0 2 * * *', () => {
      this.dailyWarehouseUpdate();
    });

    // كل أحد في 3:00 صباحاً
    cron.schedule('0 3 * * 0', () => {
      this.weeklyAnalytics();
    });

    // أول كل شهر في 4:00 صباحاً
    cron.schedule('0 4 1 * *', () => {
      this.monthlyReporting();
    });

    // كل 15 دقيقة للاختبار (يمكن تعطيله في الإنتاج)
    if (process.env.NODE_ENV === 'development') {
      cron.schedule('*/15 * * * *', () => {
        console.log('⏰ [Dev] Test job running...');
      });
    }

    console.log('✅ Scheduled jobs started successfully');
    console.log('   📅 Schedule:');
    console.log('   - Hourly aggregation: At minute 0 of every hour');
    console.log('   - Daily warehouse: At 2:00 AM');
    console.log('   - Weekly analytics: At 3:00 AM on Sunday');
    console.log('   - Monthly reporting: At 4:00 AM on the 1st');
    
    if (process.env.NODE_ENV === 'development') {
      console.log('   - Test job: Every 15 minutes (development only)');
    }
  }
}

export const dataWarehouseJob = new DataWarehouseJob();