// src/modules/radiology/routes/radiology.routes.ts

import { Router } from 'express';
import { RadiologyController } from '../controllers/radiology.controller.js';
import { authMiddleware } from '../../../middlewares/auth.middleware.js';
import { roleMiddleware, UserRole } from '../../../middlewares/role.middleware.js';
import { uploadRadiology } from '../../../middlewares/upload.middleware.js';
import { auditMiddleware } from '../../../middlewares/audit.middleware.js';

const router = Router();

// إنشاء instance من RadiologyController
const controller = new RadiologyController();

// ==================== Middlewares العامة ====================
router.use(authMiddleware);
router.use(roleMiddleware([UserRole.RADIOLOGIST, UserRole.ADMIN, UserRole.DOCTOR])); // ✅ أضف DOCTOR

// ==================== Routes ====================

/**
 * POST /api/radiology/requests
 * @desc إنشاء طلب أشعة جديد
 * @access Doctor, Radiologist, Admin
 */
router.post('/requests',
  roleMiddleware([UserRole.DOCTOR, UserRole.RADIOLOGIST, UserRole.ADMIN]),
  controller.createRequest.bind(controller)
);

/**
 * GET /api/radiology/pending
 * @desc طلبات التصوير المنتظرة
 * @access Radiologist, Admin
 */
router.get('/pending', controller.getPendingRequests.bind(controller));

/**
 * POST /api/radiology/:radiologyId/analyze
 * @desc رفع صورة أشعة وتحليلها
 * @access Radiologist, Admin
 * @body multipart/form-data - image
 */
router.post(
  '/:radiologyId/analyze',
  uploadRadiology.single('image'),
  auditMiddleware('Radiology'),
  controller.uploadAndAnalyze.bind(controller)
);

/**
 * GET /api/radiology/:radiologyId/status
 * @desc الحصول على حالة تقرير الأشعة
 * @access Radiologist, Admin
 */
router.get('/:radiologyId/status', controller.getReportStatus.bind(controller));

/**
 * PUT /api/radiology/:radiologyId/approve
 * @desc اعتماد تقرير الأشعة
 * @access Radiologist, Admin
 * @body { modifications, finalReport, findings, impression }
 */
router.put(
  '/:radiologyId/approve',
  auditMiddleware('Radiology'),
  controller.approveReport.bind(controller)
);

/**
 * POST /api/radiology/:radiologyId/multiple
 * @desc رفع صور متعددة للأشعة
 * @access Radiologist, Admin
 * @body multipart/form-data - images[]
 */
router.post(
  '/:radiologyId/multiple',
  uploadRadiology.array('images', 10),
  auditMiddleware('Radiology'),
  controller.uploadMultipleImages.bind(controller)
);

/**
 * PUT /api/radiology/:radiologyId/schedule
 * @desc جدولة موعد أشعة
 * @access Radiologist, Admin
 * @body { scheduledDate, notes }
 */
router.put(
  '/:radiologyId/schedule',
  auditMiddleware('Radiology'),
  controller.scheduleRadiology.bind(controller)
);

/**
 * DELETE /api/radiology/:radiologyId/cancel
 * @desc إلغاء طلب أشعة
 * @access Radiologist, Admin
 * @body { reason }
 */
router.delete(
  '/:radiologyId/cancel',
  auditMiddleware('Radiology'),
  controller.cancelRadiology.bind(controller)
);

/**
 * GET /api/radiology/:radiologyId/detailed
 * @desc الحصول على تقرير مفصل للأشعة
 * @access Radiologist, Admin
 */
router.get('/:radiologyId/detailed', controller.getDetailedReport.bind(controller));

export default router;