// src/modules/appointments/services/appointment.service.ts

import AppointmentModel, { 
  AppointmentStatus, 
  AppointmentType, 
  AppointmentPriority,
  PaymentMethod 
} from '../models/appointments.model.js';
import { PatientModel } from '../../patients/models/patients.model.js';
import { UserModel as User } from '../../users/models/users.model.js';
import { AuditLogModel } from '../../audit/models/audit.log.model.js';
import { Op, Transaction } from 'sequelize';
import { sequelize } from '../../../database/connection.js';
import { v4 as uuidv4 } from 'uuid';
import { NotificationService } from '../../../services/notification.service.js';

export interface AppointmentFilterOptions {
  patientId?: string;
  doctorId?: string;
  status?: AppointmentStatus | AppointmentStatus[];
  type?: AppointmentType | AppointmentType[];
  priority?: AppointmentPriority | AppointmentPriority[];
  fromDate?: Date;
  toDate?: Date;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
  includeDeleted?: boolean;
  includePast?: boolean;
  includeFuture?: boolean;
}

export interface AppointmentStats {
  total: number;
  scheduled: number;
  confirmed: number;
  completed: number;
  cancelled: number;
  noShow: number;
  byType: Array<{ type: AppointmentType; count: number }>;
  byPriority: Array<{ priority: AppointmentPriority; count: number }>;
  byDay: Array<{ date: string; count: number }>;
  averageWaitTime: number;
  completionRate: number;
  revenue: {
    total: number;
    paid: number;
    pending: number;
  };
}

export interface CreateAppointmentData {
  patientId: string;
  doctorId: string;
  department?: string;
  appointmentDate: Date;
  startTime: Date;
  endTime: Date;
  duration?: number;
  type: AppointmentType;
  priority?: AppointmentPriority;
  reason: string;
  symptoms?: string[];
  notes?: string;
  contactPhone?: string;
  contactEmail?: string;
  fee: number;
  paymentMethod?: PaymentMethod;
  insuranceProvider?: string;
  insurancePolicy?: string;
}

export class AppointmentService {
  
  /**
   * إنشاء موعد جديد
   */
  async createAppointment(data: CreateAppointmentData, userId: string, transaction?: Transaction, req?: any): Promise<AppointmentModel> {
    // ✅ تحويل التواريخ من string إلى Date
    const startTime = data.startTime instanceof Date ? data.startTime : new Date(data.startTime);
    const endTime = data.endTime instanceof Date ? data.endTime : new Date(data.endTime);
    const appointmentDate = data.appointmentDate instanceof Date ? data.appointmentDate : new Date(data.appointmentDate);
    
    // ✅ التحقق من صحة التواريخ
    if (isNaN(startTime.getTime()) || isNaN(endTime.getTime()) || isNaN(appointmentDate.getTime())) {
      throw new Error('Invalid date format for startTime, endTime, or appointmentDate');
    }
    
    // ✅ تحديث data بالتواريخ المحولة
    const processedData = {
      ...data,
      startTime,
      endTime,
      appointmentDate
    };
    
    // التحقق من وجود المريض
    const patient = await PatientModel.findByPk(processedData.patientId);
    if (!patient) {
      throw new Error('Patient not found');
    }

    // ✅ التحقق من وجود الطبيب (بـ role الصحيح)
    const doctor = await User.findOne({ 
      where: { 
        id: processedData.doctorId, 
        role: 'doctor'
      } 
    });
    if (!doctor) {
      throw new Error('Doctor not found');
    }

    // التحقق من توفر الطبيب في هذا الوقت
    const isDoctorAvailable = await this.checkDoctorAvailability(
      processedData.doctorId,
      processedData.startTime,
      processedData.endTime
    );

    if (!isDoctorAvailable) {
      throw new Error('Doctor is not available at this time');
    }

    // ✅ حساب المدة إذا لم يتم توفيرها
    const duration = processedData.duration || 
      Math.round((processedData.endTime.getTime() - processedData.startTime.getTime()) / (1000 * 60));

    // ✅ إنشاء ID يدوي للموعد
    const appointmentId = uuidv4();

    // ✅ إنشاء الموعد مع ID محدد
    const appointment = await AppointmentModel.create({
      id: appointmentId,
      patientId: processedData.patientId,
      doctorId: processedData.doctorId,
      department: processedData.department,
      appointmentDate: processedData.appointmentDate,
      startTime: processedData.startTime,
      endTime: processedData.endTime,
      duration,
      type: processedData.type,
      priority: processedData.priority || AppointmentPriority.NORMAL,
      reason: processedData.reason,
      symptoms: processedData.symptoms,
      notes: processedData.notes,
      contactPhone: processedData.contactPhone,
      contactEmail: processedData.contactEmail,
      fee: processedData.fee,
      paymentMethod: processedData.paymentMethod,
      insuranceProvider: processedData.insuranceProvider,
      insurancePolicy: processedData.insurancePolicy,
      status: AppointmentStatus.SCHEDULED,
      paymentStatus: false,
      reminderSent: false,
      createdBy: userId
    }, { transaction });

    // ✅ التحقق من وجود ID
    if (!appointmentId) {
      throw new Error('Failed to create appointment: ID is missing');
    }

    // ✅ تسجيل العملية في Audit Log باستخدام appointmentId
    await AuditLogModel.create({
      userId,
      action: 'CREATE',
      entity: 'Appointment',
      entityId: appointmentId,
      oldValues: null,
      newValues: { 
        patientId: processedData.patientId, 
        doctorId: processedData.doctorId, 
        appointmentDate: processedData.appointmentDate,
        startTime: processedData.startTime,
        endTime: processedData.endTime,
        type: processedData.type,
        fee: processedData.fee
      },
      ipAddress: req?.ip || 'unknown',
      userAgent: req?.headers?.['user-agent'] || 'unknown'
    }, { transaction });

    // ✅ إرسال إشعار للطبيب والمريض
    await this.sendAppointmentNotifications(appointment, 'created');

    return appointment;
  }

  /**
   * التحقق من توفر الطبيب
   */
  async checkDoctorAvailability(doctorId: string, startTime: Date, endTime: Date): Promise<boolean> {
    const conflictingAppointment = await AppointmentModel.findOne({
      where: {
        doctorId,
        status: {
          [Op.notIn]: [AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW]
        },
        [Op.or]: [
          {
            startTime: { [Op.between]: [startTime, endTime] }
          },
          {
            endTime: { [Op.between]: [startTime, endTime] }
          },
          {
            [Op.and]: [
              { startTime: { [Op.lte]: startTime } },
              { endTime: { [Op.gte]: endTime } }
            ]
          }
        ]
      }
    });

    return !conflictingAppointment;
  }

  /**
   * الحصول على موعد بالـ ID
   */
  async getAppointmentById(id: string, includeDeleted: boolean = false): Promise<AppointmentModel | null> {
    const options: any = {
      include: [
        {
          model: PatientModel,
          as: 'patient',
          attributes: ['id', 'name', 'medicalRecordNumber', 'phone', 'email']
        },
        {
          model: User,
          as: 'doctor',
          attributes: ['id', 'name', 'specialization']
        }
      ]
    };

    if (includeDeleted) {
      options.paranoid = false;
    }

    return AppointmentModel.findByPk(id, options);
  }

  /**
   * الحصول على المواعيد مع فلترة
   */
  async getAppointments(filter: AppointmentFilterOptions = {}) {
    const {
      patientId,
      doctorId,
      status,
      type,
      priority,
      fromDate,
      toDate,
      search,
      page = 1,
      limit = 20,
      sortBy = 'appointmentDate',
      sortOrder = 'ASC',
      includeDeleted = false,
      includePast = true,
      includeFuture = true
    } = filter;

    const offset = (page - 1) * limit;
    const whereClause: any = {};

    if (patientId) whereClause.patientId = patientId;
    if (doctorId) whereClause.doctorId = doctorId;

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

    // فلترة حسب التاريخ
    if (fromDate || toDate) {
      whereClause.appointmentDate = {};
      if (fromDate) whereClause.appointmentDate[Op.gte] = fromDate;
      if (toDate) whereClause.appointmentDate[Op.lte] = toDate;
    }

    // فلترة المواعيد الماضية والمستقبلية
    if (!includePast && !includeFuture) {
      // لا شيء
    } else if (!includePast) {
      whereClause.appointmentDate = { 
        ...whereClause.appointmentDate,
        [Op.gte]: new Date() 
      };
    } else if (!includeFuture) {
      whereClause.appointmentDate = { 
        ...whereClause.appointmentDate,
        [Op.lte]: new Date() 
      };
    }

    if (search) {
      whereClause[Op.or] = [
        { reason: { [Op.iLike]: `%${search}%` } },
        { '$patient.name$': { [Op.iLike]: `%${search}%` } },
        { '$doctor.name$': { [Op.iLike]: `%${search}%` } }
      ];
    }

    const options: any = {
      where: whereClause,
      include: [
        {
          model: PatientModel,
          as: 'patient',
          attributes: ['id', 'name', 'medicalRecordNumber', 'phone']
        },
        {
          model: User,
          as: 'doctor',
          attributes: ['id', 'name', 'specialization']
        }
      ],
      limit,
      offset,
      order: [[sortBy, sortOrder]],
      distinct: true
    };

    if (includeDeleted) {
      options.paranoid = false;
    }

    const { rows, count } = await AppointmentModel.findAndCountAll(options);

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
   * تحديث موعد
   */
  async updateAppointment(id: string, updates: Partial<AppointmentModel>, userId: string, transaction?: Transaction): Promise<AppointmentModel> {
    const appointment = await AppointmentModel.findByPk(id);
    if (!appointment) {
      throw new Error('Appointment not found');
    }

    // ✅ تحويل التواريخ إذا كانت موجودة في التحديثات
    const processedUpdates = { ...updates };
    
    if (updates.startTime && !(updates.startTime instanceof Date)) {
      processedUpdates.startTime = new Date(updates.startTime as any);
    }
    if (updates.endTime && !(updates.endTime instanceof Date)) {
      processedUpdates.endTime = new Date(updates.endTime as any);
    }
    if (updates.appointmentDate && !(updates.appointmentDate instanceof Date)) {
      processedUpdates.appointmentDate = new Date(updates.appointmentDate as any);
    }

    // إذا كان التحديث يتضمن تغيير الوقت، تحقق من التوفر
    if (processedUpdates.startTime || processedUpdates.endTime) {
      const startTime = processedUpdates.startTime || appointment.startTime;
      const endTime = processedUpdates.endTime || appointment.endTime;
      
      const isAvailable = await this.checkDoctorAvailability(
        appointment.doctorId,
        startTime,
        endTime
      );

      if (!isAvailable) {
        throw new Error('Doctor is not available at this time');
      }
    }

    const oldValues = { ...appointment.toJSON() };

    await appointment.update({
      ...processedUpdates,
      updatedBy: userId
    }, { transaction });

    // ✅ تسجيل العملية في Audit Log
    await AuditLogModel.create({
      userId,
      action: 'UPDATE',
      entity: 'Appointment',
      entityId: id,
      oldValues,
      newValues: processedUpdates
    }, { transaction });

    return appointment;
  }

  /**
   * تأكيد موعد
   */
  async confirmAppointment(id: string, userId: string): Promise<AppointmentModel> {
    const appointment = await AppointmentModel.findByPk(id);
    if (!appointment) {
      throw new Error('Appointment not found');
    }

    if (appointment.status !== AppointmentStatus.SCHEDULED) {
      throw new Error(`Cannot confirm appointment with status: ${appointment.status}`);
    }

    await appointment.confirm(userId);

    // ✅ تسجيل العملية في Audit Log
    await AuditLogModel.create({
      userId,
      action: 'CONFIRM',
      entity: 'Appointment',
      entityId: id,
      oldValues: { status: AppointmentStatus.SCHEDULED },
      newValues: { status: AppointmentStatus.CONFIRMED }
    });

    // إرسال إشعار للمريض
    await this.sendAppointmentNotifications(appointment, 'confirmed');

    return appointment;
  }

  /**
   * إلغاء موعد
   */
  async cancelAppointment(id: string, reason: string, userId: string): Promise<AppointmentModel> {
    const appointment = await AppointmentModel.findByPk(id);
    if (!appointment) {
      throw new Error('Appointment not found');
    }

    if ([AppointmentStatus.COMPLETED, AppointmentStatus.CANCELLED].includes(appointment.status)) {
      throw new Error(`Cannot cancel appointment with status: ${appointment.status}`);
    }

    await appointment.cancel(reason, userId);

    // ✅ تسجيل العملية في Audit Log
    await AuditLogModel.create({
      userId,
      action: 'CANCEL',
      entity: 'Appointment',
      entityId: id,
      oldValues: { status: appointment.status },
      newValues: { status: AppointmentStatus.CANCELLED, cancelReason: reason }
    });

    // إرسال إشعار للمريض والطبيب
    await this.sendAppointmentNotifications(appointment, 'cancelled', { reason });

    return appointment;
  }

  /**
   * تسجيل حضور المريض
   */
  async checkIn(id: string, userId: string): Promise<AppointmentModel> {
    const appointment = await AppointmentModel.findByPk(id);
    if (!appointment) {
      throw new Error('Appointment not found');
    }

    if (appointment.status !== AppointmentStatus.CONFIRMED && 
        appointment.status !== AppointmentStatus.SCHEDULED) {
      throw new Error(`Cannot check in appointment with status: ${appointment.status}`);
    }

    await appointment.checkIn(userId);

    // ✅ تسجيل العملية في Audit Log
    await AuditLogModel.create({
      userId,
      action: 'CHECK_IN',
      entity: 'Appointment',
      entityId: id,
      newValues: { status: AppointmentStatus.IN_PROGRESS, checkInTime: new Date() }
    });

    return appointment;
  }

  /**
   * تسجيل انتهاء الكشف
   */
  async checkOut(id: string, doctorNotes?: string, prescription?: string, userId?: string): Promise<AppointmentModel> {
    const appointment = await AppointmentModel.findByPk(id);
    if (!appointment) {
      throw new Error('Appointment not found');
    }

    if (appointment.status !== AppointmentStatus.IN_PROGRESS) {
      throw new Error(`Cannot check out appointment with status: ${appointment.status}`);
    }

    if (doctorNotes) appointment.doctorNotes = doctorNotes;
    if (prescription) appointment.prescription = prescription;

    await appointment.checkOut(userId || appointment.doctorId);

    // ✅ تسجيل العملية في Audit Log
    await AuditLogModel.create({
      userId: userId || appointment.doctorId,
      action: 'CHECK_OUT',
      entity: 'Appointment',
      entityId: id,
      newValues: { status: AppointmentStatus.COMPLETED, checkOutTime: new Date() }
    });

    return appointment;
  }

  /**
   * إعادة جدولة موعد
   */
  async rescheduleAppointment(
    id: string, 
    newDate: Date, 
    newStartTime: Date, 
    newEndTime: Date, 
    reason: string, 
    userId: string
  ): Promise<AppointmentModel> {
    const appointment = await AppointmentModel.findByPk(id);
    if (!appointment) {
      throw new Error('Appointment not found');
    }

    // ✅ تحويل التواريخ إذا كانت strings
    const processedNewDate = newDate instanceof Date ? newDate : new Date(newDate as any);
    const processedNewStartTime = newStartTime instanceof Date ? newStartTime : new Date(newStartTime as any);
    const processedNewEndTime = newEndTime instanceof Date ? newEndTime : new Date(newEndTime as any);

    // التحقق من توفر الطبيب في الموعد الجديد
    const isAvailable = await this.checkDoctorAvailability(
      appointment.doctorId,
      processedNewStartTime,
      processedNewEndTime
    );

    if (!isAvailable) {
      throw new Error('Doctor is not available at the new time');
    }

    const oldValues = {
      appointmentDate: appointment.appointmentDate,
      startTime: appointment.startTime,
      endTime: appointment.endTime
    };

    const newAppointment = await appointment.reschedule(
      processedNewDate,
      processedNewStartTime,
      processedNewEndTime,
      reason,
      userId
    );

    // ✅ تسجيل العملية في Audit Log
    await AuditLogModel.create({
      userId,
      action: 'RESCHEDULE',
      entity: 'Appointment',
      entityId: id,
      oldValues,
      newValues: {
        appointmentDate: processedNewDate,
        startTime: processedNewStartTime,
        endTime: processedNewEndTime,
        rescheduleReason: reason
      }
    });

    // إرسال إشعار للمريض
    await this.sendAppointmentNotifications(newAppointment, 'rescheduled', { 
      oldDate: appointment.appointmentDate,
      reason 
    });

    return newAppointment;
  }

  /**
   * تسجيل عدم حضور المريض
   */
  async markNoShow(id: string, reason: string, userId: string): Promise<AppointmentModel> {
    const appointment = await AppointmentModel.findByPk(id);
    if (!appointment) {
      throw new Error('Appointment not found');
    }

    if (appointment.status !== AppointmentStatus.SCHEDULED && 
        appointment.status !== AppointmentStatus.CONFIRMED) {
      throw new Error(`Cannot mark as no-show appointment with status: ${appointment.status}`);
    }

    const oldStatus = appointment.status;
    appointment.status = AppointmentStatus.NO_SHOW;
    appointment.noShowReason = reason;
    appointment.updatedBy = userId;
    await appointment.save();

    // ✅ تسجيل العملية في Audit Log
    await AuditLogModel.create({
      userId,
      action: 'NO_SHOW',
      entity: 'Appointment',
      entityId: id,
      oldValues: { status: oldStatus },
      newValues: { status: AppointmentStatus.NO_SHOW, noShowReason: reason }
    });

    return appointment;
  }

  /**
   * تحديث حالة الدفع
   */
  async updatePayment(id: string, method: PaymentMethod, userId: string): Promise<AppointmentModel> {
    const appointment = await AppointmentModel.findByPk(id);
    if (!appointment) {
      throw new Error('Appointment not found');
    }

    const oldPaymentStatus = appointment.paymentStatus;
    await appointment.updatePayment(method, userId);

    // ✅ تسجيل العملية في Audit Log
    await AuditLogModel.create({
      userId,
      action: 'PAYMENT',
      entity: 'Appointment',
      entityId: id,
      oldValues: { paymentStatus: oldPaymentStatus },
      newValues: { paymentStatus: true, paymentMethod: method, paymentDate: new Date() }
    });

    return appointment;
  }

  /**
   * الحصول على مواعيد مريض معين
   */
  async getPatientAppointments(patientId: string, filter: AppointmentFilterOptions = {}): Promise<any> {
    return this.getAppointments({
      ...filter,
      patientId
    });
  }

  /**
   * الحصول على مواعيد طبيب معين
   */
  async getDoctorAppointments(doctorId: string, filter: AppointmentFilterOptions = {}): Promise<any> {
    return this.getAppointments({
      ...filter,
      doctorId
    });
  }

  /**
   * الحصول على إحصائيات المواعيد
   */
  async getStatistics(filter: AppointmentFilterOptions = {}): Promise<AppointmentStats> {
    const whereClause: any = {};

    if (filter.doctorId) whereClause.doctorId = filter.doctorId;
    if (filter.patientId) whereClause.patientId = filter.patientId;
    if (filter.fromDate || filter.toDate) {
      whereClause.appointmentDate = {};
      if (filter.fromDate) whereClause.appointmentDate[Op.gte] = filter.fromDate;
      if (filter.toDate) whereClause.appointmentDate[Op.lte] = filter.toDate;
    }

    // إحصائيات عامة
    const total = await AppointmentModel.count({ where: whereClause });
    const scheduled = await AppointmentModel.count({ 
      where: { ...whereClause, status: AppointmentStatus.SCHEDULED } 
    });
    const confirmed = await AppointmentModel.count({ 
      where: { ...whereClause, status: AppointmentStatus.CONFIRMED } 
    });
    const completed = await AppointmentModel.count({ 
      where: { ...whereClause, status: AppointmentStatus.COMPLETED } 
    });
    const cancelled = await AppointmentModel.count({ 
      where: { ...whereClause, status: AppointmentStatus.CANCELLED } 
    });
    const noShow = await AppointmentModel.count({ 
      where: { ...whereClause, status: AppointmentStatus.NO_SHOW } 
    });

    // إحصائيات حسب النوع
    const byType = await AppointmentModel.findAll({
      where: whereClause,
      attributes: [
        'type',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: ['type']
    });

    // إحصائيات حسب الأولوية
    const byPriority = await AppointmentModel.findAll({
      where: whereClause,
      attributes: [
        'priority',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: ['priority']
    });

    // إحصائيات يومية
    const byDay = await AppointmentModel.findAll({
      where: whereClause,
      attributes: [
        [sequelize.fn('DATE', sequelize.col('appointmentDate')), 'date'],
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: [sequelize.fn('DATE', sequelize.col('appointmentDate'))],
      order: [[sequelize.fn('DATE', sequelize.col('appointmentDate')), 'ASC']],
      limit: 30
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
    const averageWaitTime = parseFloat((waitTimeResult[0] as any)?.avgWait || 0);

    // نسبة الإنجاز
    const completionRate = total > 0 ? (completed / total) * 100 : 0;

    // إيرادات
    const revenueResult = await AppointmentModel.findAll({
      where: { ...whereClause, paymentStatus: true },
      attributes: [
        [sequelize.fn('SUM', sequelize.col('fee')), 'paidRevenue']
      ],
      raw: true
    });
    const paidRevenue = parseFloat((revenueResult[0] as any)?.paidRevenue || 0);

    const pendingRevenueResult = await AppointmentModel.findAll({
      where: { ...whereClause, paymentStatus: false },
      attributes: [
        [sequelize.fn('SUM', sequelize.col('fee')), 'pendingRevenue']
      ],
      raw: true
    });
    const pendingRevenue = parseFloat((pendingRevenueResult[0] as any)?.pendingRevenue || 0);

    return {
      total,
      scheduled,
      confirmed,
      completed,
      cancelled,
      noShow,
      byType: byType.map(item => ({
        type: item.get('type') as AppointmentType,
        count: parseInt(item.get('count') as string)
      })),
      byPriority: byPriority.map(item => ({
        priority: item.get('priority') as AppointmentPriority,
        count: parseInt(item.get('count') as string)
      })),
      byDay: byDay.map(item => ({
        date: item.get('date') as string,
        count: parseInt(item.get('count') as string)
      })),
      averageWaitTime,
      completionRate,
      revenue: {
        total: paidRevenue + pendingRevenue,
        paid: paidRevenue,
        pending: pendingRevenue
      }
    };
  }

  /**
   * البحث في المواعيد
   */
  async searchAppointments(query: string, options: AppointmentFilterOptions = {}): Promise<any> {
    return this.getAppointments({
      ...options,
      search: query
    });
  }

  /**
   * الحصول على مواعيد اليوم
   */
  async getTodayAppointments(doctorId?: string): Promise<AppointmentModel[]> {
    const today = new Date();
    const startOfDay = new Date(today.setHours(0, 0, 0, 0));
    const endOfDay = new Date(today.setHours(23, 59, 59, 999));

    const whereClause: any = {
      appointmentDate: {
        [Op.between]: [startOfDay, endOfDay]
      }
    };

    if (doctorId) {
      whereClause.doctorId = doctorId;
    }

    return AppointmentModel.findAll({
      where: whereClause,
      include: [
        {
          model: PatientModel,
          as: 'patient',
          attributes: ['id', 'name', 'medicalRecordNumber', 'phone']
        }
      ],
      order: [['startTime', 'ASC']]
    });
  }

  /**
   * إرسال تذكيرات المواعيد
   */
  async sendReminders(): Promise<number> {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(0, 0, 0, 0);

    const dayAfterTomorrow = new Date(tomorrow);
    dayAfterTomorrow.setDate(dayAfterTomorrow.getDate() + 1);

    const appointmentsNeedingReminder = await AppointmentModel.findAll({
      where: {
        reminderSent: false,
        appointmentDate: {
          [Op.gte]: tomorrow,
          [Op.lt]: dayAfterTomorrow
        },
        status: {
          [Op.in]: [AppointmentStatus.SCHEDULED, AppointmentStatus.CONFIRMED]
        }
      },
      include: [
        {
          model: PatientModel,
          as: 'patient',
          attributes: ['id', 'name', 'phone', 'email']
        },
        {
          model: User,
          as: 'doctor',
          attributes: ['id', 'name']
        }
      ]
    });

    let sentCount = 0;
    for (const apt of appointmentsNeedingReminder) {
      if (apt.needsReminder()) {
        await this.sendReminderNotification(apt);
        await apt.markReminderSent();
        sentCount++;
      }
    }

    return sentCount;
  }

  /**
   * تصدير المواعيد
   */
  async exportAppointments(doctorId?: string, fromDate?: Date, toDate?: Date): Promise<any[]> {
    const whereClause: any = {};

    if (doctorId) whereClause.doctorId = doctorId;
    if (fromDate || toDate) {
      whereClause.appointmentDate = {};
      if (fromDate) whereClause.appointmentDate[Op.gte] = fromDate;
      if (toDate) whereClause.appointmentDate[Op.lte] = toDate;
    }

    const appointments = await AppointmentModel.findAll({
      where: whereClause,
      include: [
        {
          model: PatientModel,
          as: 'patient',
          attributes: ['id', 'name', 'medicalRecordNumber']
        },
        {
          model: User,
          as: 'doctor',
          attributes: ['id', 'name']
        }
      ],
      order: [['appointmentDate', 'ASC']]
    });

    return appointments;
  }

  /**
   * إرسال إشعار تذكير
   */
  private async sendReminderNotification(appointment: AppointmentModel): Promise<void> {
    const patient = (appointment as any).patient;
    const doctor = (appointment as any).doctor;

    if (patient?.phone) {
      console.log(`Sending SMS reminder to ${patient.phone}`);
    }

    if (patient?.email) {
      console.log(`Sending Email reminder to ${patient.email}`);
    }
  }

  /**
   * إرسال إشعارات الموعد
   */
  private async sendAppointmentNotifications(
  appointment: AppointmentModel, 
  action: 'created' | 'confirmed' | 'cancelled' | 'rescheduled',
  extraData?: any,
  fallbackDate?: Date  // ✅ معامل اختياري للتاريخ
): Promise<void> {
  const patient = await PatientModel.findByPk(appointment.patientId);
  const doctor = await User.findByPk(appointment.doctorId);

  // ✅ استخدم التاريخ المتاح
  const appointmentDate = appointment.appointmentDate || fallbackDate;
  
  const formattedDate = appointmentDate ? appointmentDate.toLocaleDateString() : 'تاريخ غير محدد';

  const messages = {
    created: {
      patient: `تم إنشاء موعدك يوم ${formattedDate}`,
      doctor: `موعد جديد مع المريض ${patient?.name}`
    },
    confirmed: {
      patient: `تم تأكيد موعدك يوم ${formattedDate}`,
      doctor: `تم تأكيد موعد المريض ${patient?.name}`
    },
    cancelled: {
      patient: `تم إلغاء موعدك: ${extraData?.reason || 'بدون سبب'}`,
      doctor: `تم إلغاء موعد المريض ${patient?.name}: ${extraData?.reason || 'بدون سبب'}`
    },
    rescheduled: {
      patient: `تم إعادة جدولة موعدك إلى ${formattedDate}`,
      doctor: `تم إعادة جدولة موعد المريض ${patient?.name}`
    }
  };

  // ... باقي الكود كما هو
}

  /**
   * إلغاء المواعيد القديمة تلقائياً
   */
  async autoCancelOldAppointments(daysThreshold: number = 1): Promise<number> {
    const thresholdDate = new Date();
    thresholdDate.setDate(thresholdDate.getDate() - daysThreshold);

    const oldAppointments = await AppointmentModel.findAll({
      where: {
        appointmentDate: { [Op.lt]: thresholdDate },
        status: {
          [Op.in]: [AppointmentStatus.SCHEDULED, AppointmentStatus.CONFIRMED]
        }
      }
    });

    let cancelledCount = 0;
    for (const apt of oldAppointments) {
      await apt.cancel('Auto-cancelled: No show', 'system');
      cancelledCount++;
    }

    return cancelledCount;
  }
}

export default new AppointmentService();