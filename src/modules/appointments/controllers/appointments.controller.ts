// src/modules/appointments/controllers/appointment.controller.ts

import { Request, Response } from 'express';
import AppointmentService from '../services/appointments.service.js';
import { AppointmentStatus, AppointmentType, AppointmentPriority, PaymentMethod } from '../models/appointments.model.js';

export class AppointmentController {
  
  /**
   * إنشاء موعد جديد
   * POST /api/appointments
   */
  async create(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const appointment = await AppointmentService.createAppointment(req.body, userId);

      res.status(201).json({
        success: true,
        message: '✅ Appointment created successfully',
        data: appointment
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * الحصول على جميع المواعيد
   * GET /api/appointments
   */
  async getAll(req: Request, res: Response) {
    try {
      const {
        patientId,
        doctorId,
        status,
        type,
        priority,
        fromDate,
        toDate,
        search,
        page,
        limit,
        sortBy,
        sortOrder,
        includeDeleted,
        includePast,
        includeFuture
      } = req.query;

      const result = await AppointmentService.getAppointments({
        patientId: patientId as string,
        doctorId: doctorId as string,
        status: status as any,
        type: type as any,
        priority: priority as any,
        fromDate: fromDate ? new Date(fromDate as string) : undefined,
        toDate: toDate ? new Date(toDate as string) : undefined,
        search: search as string,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
        sortBy: sortBy as string,
        sortOrder: sortOrder as 'ASC' | 'DESC',
        includeDeleted: includeDeleted === 'true',
        includePast: includePast !== 'false',
        includeFuture: includeFuture !== 'false'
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
   * الحصول على موعد بالـ ID
   * GET /api/appointments/:id
   */
  async getById(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { includeDeleted } = req.query;
      
      const appointment = await AppointmentService.getAppointmentById(
        id as string,
        includeDeleted === 'true'
      );

      if (!appointment) {
        return res.status(404).json({
          success: false,
          message: 'Appointment not found'
        });
      }

      res.json({
        success: true,
        data: appointment
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * تحديث موعد
   * PUT /api/appointments/:id
   */
  async update(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const userId = (req as any).user?.id;
      
      const appointment = await AppointmentService.updateAppointment(
        id as string,
        req.body,
        userId
      );

      res.json({
        success: true,
        message: '✅ Appointment updated successfully',
        data: appointment
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * تأكيد موعد
   * POST /api/appointments/:id/confirm
   */
  async confirm(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const userId = (req as any).user?.id;
      
      const appointment = await AppointmentService.confirmAppointment(
        id as string,
        userId
      );

      res.json({
        success: true,
        message: '✅ Appointment confirmed successfully',
        data: appointment
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * إلغاء موعد
   * POST /api/appointments/:id/cancel
   */
  async cancel(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { reason } = req.body;
      const userId = (req as any).user?.id;
      
      const appointment = await AppointmentService.cancelAppointment(
        id as string,
        reason,
        userId
      );

      res.json({
        success: true,
        message: '✅ Appointment cancelled successfully',
        data: appointment
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * تسجيل حضور المريض
   * POST /api/appointments/:id/check-in
   */
  async checkIn(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const userId = (req as any).user?.id;
      
      const appointment = await AppointmentService.checkIn(
        id as string,
        userId
      );

      res.json({
        success: true,
        message: '✅ Patient checked in successfully',
        data: appointment
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * تسجيل انتهاء الكشف
   * POST /api/appointments/:id/check-out
   */
  async checkOut(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { doctorNotes, prescription } = req.body;
      const userId = (req as any).user?.id;
      
      const appointment = await AppointmentService.checkOut(
        id as string,
        doctorNotes,
        prescription,
        userId
      );

      res.json({
        success: true,
        message: '✅ Appointment completed successfully',
        data: appointment
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * إعادة جدولة موعد
   * POST /api/appointments/:id/reschedule
   */
  async reschedule(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { newDate, newStartTime, newEndTime, reason } = req.body;
      const userId = (req as any).user?.id;
      
      const appointment = await AppointmentService.rescheduleAppointment(
        id as string,
        new Date(newDate),
        new Date(newStartTime),
        new Date(newEndTime),
        reason,
        userId
      );

      res.json({
        success: true,
        message: '✅ Appointment rescheduled successfully',
        data: appointment
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * تسجيل عدم حضور المريض
   * POST /api/appointments/:id/no-show
   */
  async markNoShow(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { reason } = req.body;
      const userId = (req as any).user?.id;
      
      const appointment = await AppointmentService.markNoShow(
        id as string,
        reason,
        userId
      );

      res.json({
        success: true,
        message: '✅ Patient marked as no-show',
        data: appointment
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * تحديث حالة الدفع
   * POST /api/appointments/:id/payment
   */
  async updatePayment(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { method } = req.body;
      const userId = (req as any).user?.id;
      
      const appointment = await AppointmentService.updatePayment(
        id as string,
        method,
        userId
      );

      res.json({
        success: true,
        message: '✅ Payment updated successfully',
        data: appointment
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * الحصول على مواعيد مريض معين
   * GET /api/appointments/patient/:patientId
   */
  async getPatientAppointments(req: Request, res: Response) {
    try {
      const { patientId } = req.params;
      const {
        status,
        fromDate,
        toDate,
        page,
        limit
      } = req.query;

      const result = await AppointmentService.getPatientAppointments(patientId as string, {
        status: status as any,
        fromDate: fromDate ? new Date(fromDate as string) : undefined,
        toDate: toDate ? new Date(toDate as string) : undefined,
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
   * الحصول على مواعيد طبيب معين
   * GET /api/appointments/doctor/:doctorId
   */
  async getDoctorAppointments(req: Request, res: Response) {
    try {
      const { doctorId } = req.params;
      const {
        status,
        fromDate,
        toDate,
        page,
        limit,
        includePast,
        includeFuture
      } = req.query;

      const result = await AppointmentService.getDoctorAppointments(doctorId as string, {
        status: status as any,
        fromDate: fromDate ? new Date(fromDate as string) : undefined,
        toDate: toDate ? new Date(toDate as string) : undefined,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
        includePast: includePast !== 'false',
        includeFuture: includeFuture !== 'false'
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
   * الحصول على مواعيد اليوم
   * GET /api/appointments/today
   */
  async getTodayAppointments(req: Request, res: Response) {
    try {
      const { doctorId } = req.query;
      
      const appointments = await AppointmentService.getTodayAppointments(
        doctorId as string
      );

      res.json({
        success: true,
        data: appointments,
        total: appointments.length
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * البحث في المواعيد
   * GET /api/appointments/search
   */
  async search(req: Request, res: Response) {
    try {
      const { q, ...filters } = req.query;

      if (!q) {
        return res.status(400).json({
          success: false,
          message: 'Search query is required'
        });
      }

      const result = await AppointmentService.searchAppointments(q as string, {
        patientId: filters.patientId as string,
        doctorId: filters.doctorId as string,
        status: filters.status as any,
        page: filters.page ? Number(filters.page) : undefined,
        limit: filters.limit ? Number(filters.limit) : undefined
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
   * إحصائيات المواعيد
   * GET /api/appointments/statistics
   */
  async getStatistics(req: Request, res: Response) {
    try {
      const {
        doctorId,
        patientId,
        fromDate,
        toDate
      } = req.query;

      const stats = await AppointmentService.getStatistics({
        doctorId: doctorId as string,
        patientId: patientId as string,
        fromDate: fromDate ? new Date(fromDate as string) : undefined,
        toDate: toDate ? new Date(toDate as string) : undefined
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
   * تصدير المواعيد
   * GET /api/appointments/export
   */
  async export(req: Request, res: Response) {
    try {
      const {
        doctorId,
        fromDate,
        toDate,
        format = 'json'
      } = req.query;

      const appointments = await AppointmentService.exportAppointments(
        doctorId as string,
        fromDate ? new Date(fromDate as string) : undefined,
        toDate ? new Date(toDate as string) : undefined
      );

      if (format === 'csv') {
        const csv = this.convertToCSV(appointments);
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename=appointments.csv');
        return res.send(csv);
      }

      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', 'attachment; filename=appointments.json');
      res.json(appointments);
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * تحويل إلى CSV
   */
  private convertToCSV(appointments: any[]): string {
    const headers = ['ID', 'التاريخ', 'الوقت', 'المريض', 'الطبيب', 'الحالة', 'النوع', 'الرسوم', 'الدفع'];
    const rows = appointments.map(apt => [
      apt.id,
      new Date(apt.appointmentDate).toLocaleDateString('ar-EG'),
      new Date(apt.startTime).toLocaleTimeString('ar-EG'),
      apt.patient?.name || '',
      apt.doctor?.name || '',
      apt.status,
      apt.type,
      apt.fee,
      apt.paymentStatus ? 'مدفوع' : 'غير مدفوع'
    ]);
    
    return [headers.join(','), ...rows.map(row => row.join(','))].join('\n');
  }

  /**
   * إرسال التذكيرات يدوياً
   * POST /api/appointments/send-reminders
   */
  async sendReminders(req: Request, res: Response) {
    try {
      const count = await AppointmentService.sendReminders();

      res.json({
        success: true,
        message: `✅ ${count} reminders sent successfully`
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  }
}

export default new AppointmentController();