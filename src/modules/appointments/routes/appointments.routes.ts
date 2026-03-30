// src/modules/appointments/routes/appointment.routes.ts

import { Router } from 'express';
import AppointmentController from '../controllers/appointments.controller.js';
import { authMiddleware } from '../../../middlewares/auth.middleware.js';
import { roleMiddleware, UserRole } from '../../../middlewares/role.middleware.js';

const router = Router();

// جميع المسارات محمية
router.use(authMiddleware);

// ==================== Routes عامة (للجميع) ====================

/**
 * @route   GET /api/appointments
 * @desc    الحصول على جميع المواعيد مع فلترة
 * @access  Private (Admin, Doctor, Nurse)
 */
router.get('/',
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE]), // 👈 إزالة RECEPTIONIST
  AppointmentController.getAll.bind(AppointmentController)
);

/**
 * @route   GET /api/appointments/search
 * @desc    البحث في المواعيد
 * @access  Private (Admin, Doctor, Nurse)
 */
router.get('/search',
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE]),
  AppointmentController.search.bind(AppointmentController)
);

/**
 * @route   GET /api/appointments/statistics
 * @desc    إحصائيات المواعيد
 * @access  Private (Admin, Doctor)
 */
router.get('/statistics',
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
  AppointmentController.getStatistics.bind(AppointmentController)
);

/**
 * @route   GET /api/appointments/today
 * @desc    مواعيد اليوم
 * @access  Private (Admin, Doctor, Nurse)
 */
router.get('/today',
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE]),
  AppointmentController.getTodayAppointments.bind(AppointmentController)
);

/**
 * @route   GET /api/appointments/export
 * @desc    تصدير المواعيد
 * @access  Private (Admin)
 */
router.get('/export',
  roleMiddleware([UserRole.ADMIN]),
  AppointmentController.export.bind(AppointmentController)
);

// ==================== Routes لموعد معين ====================

/**
 * @route   GET /api/appointments/:id
 * @desc    الحصول على موعد بالـ ID
 * @access  Private (Admin, Doctor, Nurse)
 */
router.get('/:id',
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE]),
  AppointmentController.getById.bind(AppointmentController)
);

/**
 * @route   PUT /api/appointments/:id
 * @desc    تحديث موعد
 * @access  Private (Admin)
 */
router.put('/:id',
  roleMiddleware([UserRole.ADMIN]), // 👈 إزالة RECEPTIONIST
  AppointmentController.update.bind(AppointmentController)
);

/**
 * @route   POST /api/appointments/:id/confirm
 * @desc    تأكيد موعد
 * @access  Private (Admin, Doctor)
 */
router.post('/:id/confirm',
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
  AppointmentController.confirm.bind(AppointmentController)
);

/**
 * @route   POST /api/appointments/:id/cancel
 * @desc    إلغاء موعد
 * @access  Private (Admin, Doctor)
 */
router.post('/:id/cancel',
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
  AppointmentController.cancel.bind(AppointmentController)
);

/**
 * @route   POST /api/appointments/:id/check-in
 * @desc    تسجيل حضور المريض
 * @access  Private (Admin)
 */
router.post('/:id/check-in',
  roleMiddleware([UserRole.ADMIN]), // 👈 إزالة RECEPTIONIST
  AppointmentController.checkIn.bind(AppointmentController)
);

/**
 * @route   POST /api/appointments/:id/check-out
 * @desc    تسجيل انتهاء الكشف
 * @access  Private (Admin, Doctor)
 */
router.post('/:id/check-out',
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
  AppointmentController.checkOut.bind(AppointmentController)
);

/**
 * @route   POST /api/appointments/:id/reschedule
 * @desc    إعادة جدولة موعد
 * @access  Private (Admin)
 */
router.post('/:id/reschedule',
  roleMiddleware([UserRole.ADMIN]), // 👈 إزالة RECEPTIONIST
  AppointmentController.reschedule.bind(AppointmentController)
);

/**
 * @route   POST /api/appointments/:id/no-show
 * @desc    تسجيل عدم حضور المريض
 * @access  Private (Admin)
 */
router.post('/:id/no-show',
  roleMiddleware([UserRole.ADMIN]), // 👈 إزالة RECEPTIONIST
  AppointmentController.markNoShow.bind(AppointmentController)
);

/**
 * @route   POST /api/appointments/:id/payment
 * @desc    تحديث حالة الدفع
 * @access  Private (Admin)
 */
router.post('/:id/payment',
  roleMiddleware([UserRole.ADMIN]), // 👈 إزالة RECEPTIONIST
  AppointmentController.updatePayment.bind(AppointmentController)
);

// ==================== Routes لمريض معين ====================

/**
 * @route   GET /api/appointments/patient/:patientId
 * @desc    مواعيد مريض معين
 * @access  Private (Admin, Doctor, Nurse)
 */
router.get('/patient/:patientId',
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE]),
  AppointmentController.getPatientAppointments.bind(AppointmentController)
);

// ==================== Routes لطبيب معين ====================

/**
 * @route   GET /api/appointments/doctor/:doctorId
 * @desc    مواعيد طبيب معين
 * @access  Private (Admin, Doctor, Nurse)
 */
router.get('/doctor/:doctorId',
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE]),
  AppointmentController.getDoctorAppointments.bind(AppointmentController)
);

// ==================== Routes للمسؤولين فقط ====================

/**
 * @route   POST /api/appointments
 * @desc    إنشاء موعد جديد
 * @access  Private (Admin)
 */
router.post('/',
  roleMiddleware([UserRole.ADMIN]), // 👈 إزالة RECEPTIONIST
  AppointmentController.create.bind(AppointmentController)
);

/**
 * @route   POST /api/appointments/send-reminders
 * @desc    إرسال تذكيرات المواعيد يدوياً
 * @access  Private (Admin)
 */
router.post('/send-reminders',
  roleMiddleware([UserRole.ADMIN]),
  AppointmentController.sendReminders.bind(AppointmentController)
);

export default router;