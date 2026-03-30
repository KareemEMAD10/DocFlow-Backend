import { Router } from 'express';
import { MedicalRecordController } from '../controllers/medical_record.controller';
import { authMiddleware } from '../../../middlewares/auth.middleware';
import { roleMiddleware, UserRole, permissionMiddleware } from '../../../middlewares/role.middleware';
import { patientAccessMiddleware } from '../../../middlewares/role.middleware';

const router = Router();

// كل routes محمية بـ auth
router.use(authMiddleware);

// ==================== Routes أساسية ====================

// إنشاء سجل جديد (دكتور فقط)
router.post('/',
    roleMiddleware([UserRole.DOCTOR, UserRole.ADMIN]),
    MedicalRecordController.create
);

// البحث في السجلات
router.get('/search',
    roleMiddleware([UserRole.DOCTOR, UserRole.NURSE, UserRole.ADMIN]),
    MedicalRecordController.search
);

// إحصائيات السجلات
router.get('/statistics',
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
    MedicalRecordController.getStatistics
);

// ==================== Routes لسجل معين ====================

// الحصول على سجل بالـ ID
router.get('/:id',
    permissionMiddleware('medical_records', 'read'),
    MedicalRecordController.getById
);

// تحديث سجل
router.put('/:id',
    roleMiddleware([UserRole.DOCTOR, UserRole.ADMIN]),
    MedicalRecordController.update
);

// توقيع سجل
router.post('/:id/sign',
    roleMiddleware([UserRole.DOCTOR]),
    MedicalRecordController.sign
);

// تعديل على سجل (amendment)
router.post('/:id/amend',
    roleMiddleware([UserRole.DOCTOR, UserRole.ADMIN]),
    MedicalRecordController.amend
);

// إلغاء سجل
router.delete('/:id/void',
    roleMiddleware([UserRole.DOCTOR, UserRole.ADMIN]),
    MedicalRecordController.void
);

// تاريخ السجل (الإصدارات)
router.get('/:id/history',
    roleMiddleware([UserRole.DOCTOR, UserRole.ADMIN]),
    MedicalRecordController.getHistory
);

// ==================== Routes لمريض معين ====================

// سجلات مريض معين
router.get('/patient/:patientId',
    patientAccessMiddleware,
    MedicalRecordController.getByPatient
);

// تصدير سجلات مريض
router.get('/patient/:patientId/export',
    roleMiddleware([UserRole.DOCTOR, UserRole.ADMIN]),
    MedicalRecordController.exportPatientRecords
);

export default router;