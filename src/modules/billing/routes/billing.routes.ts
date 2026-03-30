// src/modules/billing/routes/billing.routes.ts

import { Router } from 'express';
import BillingController from '../controllers/billing.controller.js';
import { authMiddleware } from '../../../middlewares/auth.middleware.js';
import { roleMiddleware, UserRole } from '../../../middlewares/role.middleware.js';

const router = Router();

// جميع المسارات محمية
router.use(authMiddleware);

// ==================== Routes عامة (للقراءة) ====================

// الحصول على جميع الفواتير
router.get('/',
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]), // 👈 استبدلنا ACCOUNTANT بـ ADMIN
  BillingController.getInvoices.bind(BillingController)
);

// إحصائيات الفواتير
router.get('/statistics',
  roleMiddleware([UserRole.ADMIN]), // 👈 ADMIN فقط
  BillingController.getStatistics.bind(BillingController)
);

// الحصول على فاتورة بالـ ID
router.get('/:id',
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
  BillingController.getInvoiceById.bind(BillingController)
);

// فواتير مريض معين
router.get('/patient/:patientId',
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
  BillingController.getPatientInvoices.bind(BillingController)
);

// ==================== Routes للمسؤولين فقط ====================

// إنشاء فاتورة جديدة
router.post('/',
  roleMiddleware([UserRole.ADMIN]), // 👈 ADMIN فقط
  BillingController.createInvoice.bind(BillingController)
);

// إنشاء فاتورة من استشارة
router.post('/from-encounter/:encounterId',
  roleMiddleware([UserRole.ADMIN]),
  BillingController.createFromEncounter.bind(BillingController)
);

// تسجيل دفع
router.post('/:id/payment',
  roleMiddleware([UserRole.ADMIN]),
  BillingController.processPayment.bind(BillingController)
);

// إلغاء فاتورة
router.post('/:id/cancel',
  roleMiddleware([UserRole.ADMIN]),
  BillingController.cancelInvoice.bind(BillingController)
);

// استرداد مبلغ
router.post('/:id/refund',
  roleMiddleware([UserRole.ADMIN]),
  BillingController.refundInvoice.bind(BillingController)
);

// الموافقة على فاتورة تأمين
router.post('/:id/approve-insurance',
  roleMiddleware([UserRole.ADMIN]),
  BillingController.approveInsurance.bind(BillingController)
);

export default router;