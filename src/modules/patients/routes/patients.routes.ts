import { Router } from 'express';
import { PatientController } from '../controllers/patients.controller.js';
import { authMiddleware } from '../../../middlewares/auth.middleware.js';
import { roleMiddleware, UserRole } from '../../../middlewares/role.middleware.js';
import { auditMiddleware } from '../../../middlewares/audit.middleware.js';

const router = Router();

// جميع routes محمية
router.use(authMiddleware);

// ==================== Routes عامة (للكل حسب الصلاحية) ====================

// البحث عن المرضى
router.get('/search',
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE]),
    PatientController.search
);

// إحصائيات المرضى
router.get('/statistics',
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
    PatientController.getStatistics
);

// الحصول على جميع المرضى
router.get('/',
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE]),
    PatientController.getAll
);

// إنشاء مريض جديد
router.post('/',
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
    auditMiddleware('Patient'),
    PatientController.create
);

// ==================== Routes لمرضى محددين ====================

// الحصول على مريض بالـ ID
router.get('/:id',
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE]),
    PatientController.getById
);

// تحديث بيانات مريض
router.put('/:id',
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
    auditMiddleware('Patient'),
    PatientController.update
);

// حذف مريض
router.delete('/:id',
    roleMiddleware([UserRole.ADMIN]),
    auditMiddleware('Patient'),
    PatientController.delete
);

// تحديث حالة المريض
router.patch('/:id/status',
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
    PatientController.updateStatus
);

// إضافة حساسية للمريض
router.post('/:id/allergies',
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
    PatientController.addAllergy
);

export default router;