// src/modules/analytics/routes/analytics.routes.ts

import { Router } from 'express';
import AnalyticsController from '../controllers/analytics.controller.js';
import { authMiddleware } from '../../../middlewares/auth.middleware.js';
import { roleMiddleware, UserRole } from '../../../middlewares/role.middleware.js';

const router = Router();

// جميع المسارات محمية
router.use(authMiddleware);

// ==================== Dashboard ====================

/**
 * @route   GET /api/analytics/dashboard
 * @desc    إحصائيات dashboard الرئيسية
 * @access  Admin, Doctor
 */
router.get('/dashboard',
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
  AnalyticsController.getDashboardStats.bind(AnalyticsController)
);

// ==================== تقارير سريعة ====================

/**
 * @route   GET /api/analytics/patients
 * @desc    تقرير المرضى
 * @access  Admin, Doctor
 */
router.get('/patients',
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
  AnalyticsController.getPatientReport.bind(AnalyticsController)
);

/**
 * @route   GET /api/analytics/appointments
 * @desc    تقرير المواعيد
 * @access  Admin, Doctor
 */
router.get('/appointments',
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
  AnalyticsController.getAppointmentReport.bind(AnalyticsController)
);

/**
 * @route   GET /api/analytics/revenue
 * @desc    تقرير الإيرادات
 * @access  Admin
 */
router.get('/revenue',
  roleMiddleware([UserRole.ADMIN]),
  AnalyticsController.getRevenueReport.bind(AnalyticsController)
);

/**
 * @route   GET /api/analytics/doctor-performance
 * @desc    تقرير أداء الأطباء
 * @access  Admin
 */
router.get('/doctor-performance',
  roleMiddleware([UserRole.ADMIN]),
  AnalyticsController.getDoctorPerformanceReport.bind(AnalyticsController)
);

// ==================== التقارير المحفوظة ====================

/**
 * @route   POST /api/analytics/reports
 * @desc    إنشاء تقرير جديد
 * @access  Admin, Doctor
 */
router.post('/reports',
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
  AnalyticsController.createReport.bind(AnalyticsController)
);

/**
 * @route   GET /api/analytics/reports
 * @desc    الحصول على جميع التقارير المحفوظة
 * @access  Admin, Doctor
 */
router.get('/reports',
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
  AnalyticsController.getReports.bind(AnalyticsController)
);

/**
 * @route   GET /api/analytics/reports/:id
 * @desc    الحصول على تقرير محفوظ
 * @access  Admin, Doctor
 */
router.get('/reports/:id',
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
  AnalyticsController.getReportById.bind(AnalyticsController)
);

/**
 * @route   POST /api/analytics/reports/:id/export
 * @desc    تصدير تقرير
 * @access  Admin, Doctor
 */
router.post('/reports/:id/export',
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
  AnalyticsController.exportReport.bind(AnalyticsController)
);

/**
 * @route   DELETE /api/analytics/reports/:id
 * @desc    حذف تقرير
 * @access  Admin
 */
router.delete('/reports/:id',
  roleMiddleware([UserRole.ADMIN]),
  AnalyticsController.deleteReport.bind(AnalyticsController)
);

export default router;