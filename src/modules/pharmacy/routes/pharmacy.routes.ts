// src/modules/pharmacy/routes/pharmacy.routes.ts

import { Router } from 'express';
import PharmacyController from '../controllers/pharmacy.controller.js';
import { authMiddleware } from '../../../middlewares/auth.middleware.js';
import { roleMiddleware, UserRole } from '../../../middlewares/role.middleware.js';

const router = Router();

// جميع routes محمية
router.use(authMiddleware);

// ==================== Dashboard ====================
router.get('/dashboard',
  roleMiddleware([UserRole.PHARMACIST, UserRole.ADMIN]),
  PharmacyController.getPharmacyDashboard
);

// ==================== الوصفات الطبية ====================

// الوصفات المعتمدة المنتظرة
router.get('/prescriptions/pending',
  roleMiddleware([UserRole.PHARMACIST, UserRole.ADMIN]),
  PharmacyController.getApprovedPrescriptions
);

// جميع الوصفات
router.get('/prescriptions',
  roleMiddleware([UserRole.PHARMACIST, UserRole.ADMIN, UserRole.DOCTOR]),
  PharmacyController.getPrescriptions
);

// إنشاء وصفة جديدة
router.post('/prescriptions',
  roleMiddleware([UserRole.DOCTOR, UserRole.ADMIN]),
  PharmacyController.createPrescription
);

// تفاصيل وصفة
router.get('/prescriptions/:id',
  roleMiddleware([UserRole.PHARMACIST, UserRole.ADMIN, UserRole.DOCTOR]),
  PharmacyController.getPrescriptionDetails
);

// تحديث وصفة
router.put('/prescriptions/:id',
  roleMiddleware([UserRole.DOCTOR, UserRole.ADMIN]),
  PharmacyController.updatePrescription
);

// فحص تداخلات
router.post('/prescriptions/:id/check-interactions',
  roleMiddleware([UserRole.PHARMACIST, UserRole.ADMIN]),
  PharmacyController.checkDrugInteractions
);

// صرف وصفة
router.post('/prescriptions/:id/dispense',
  roleMiddleware([UserRole.PHARMACIST, UserRole.ADMIN]),
  PharmacyController.dispenseMedication
);

// إلغاء وصفة
router.post('/prescriptions/:id/cancel',
  roleMiddleware([UserRole.PHARMACIST, UserRole.ADMIN, UserRole.DOCTOR]),
  PharmacyController.cancelPrescription
);

// ==================== المخزون ====================

// ✅ المسارات المحددة أولاً
// أدوية منخفضة المخزون
router.get('/inventory/low-stock',
  roleMiddleware([UserRole.PHARMACIST, UserRole.ADMIN]),
  PharmacyController.getLowStock
);

// أدوية منتهية الصلاحية
router.get('/inventory/expired',
  roleMiddleware([UserRole.PHARMACIST, UserRole.ADMIN]),
  PharmacyController.getExpiredMedications
);

// قائمة الأدوية
router.get('/inventory',
  roleMiddleware([UserRole.PHARMACIST, UserRole.ADMIN, UserRole.DOCTOR]),
  PharmacyController.getInventory
);

// ✅ ثم المسار العام مع :id
// دواء معين
router.get('/inventory/:id',
  roleMiddleware([UserRole.PHARMACIST, UserRole.ADMIN, UserRole.DOCTOR]),
  PharmacyController.getMedicationById
);

// إنشاء دواء جديد
router.post('/inventory',
  roleMiddleware([UserRole.PHARMACIST, UserRole.ADMIN]),
  PharmacyController.createMedication
);

// تحديث دواء
router.put('/inventory/:id',
  roleMiddleware([UserRole.PHARMACIST, UserRole.ADMIN]),
  PharmacyController.updateMedication
);

// تحديث المخزون
router.patch('/inventory/:id/stock',
  roleMiddleware([UserRole.PHARMACIST, UserRole.ADMIN]),
  PharmacyController.updateStock
);

// بدائل دواء
router.get('/alternatives/:medicationId',
  roleMiddleware([UserRole.PHARMACIST, UserRole.ADMIN, UserRole.DOCTOR]),
  PharmacyController.getMedicationAlternatives
);

// ==================== المرضى ====================

// تاريخ المريض الدوائي
router.get('/patients/:patientId/history',
  roleMiddleware([UserRole.PHARMACIST, UserRole.ADMIN, UserRole.DOCTOR]),
  PharmacyController.getPatientMedicationHistory
);

export default router;