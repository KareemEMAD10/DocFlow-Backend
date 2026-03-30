// src/modules/doctors/routes/doctors.routes.ts

import { Router } from 'express';
import DoctorsController from '../controllers/doctors.controller.js';
import { authMiddleware } from '../../../middlewares/auth.middleware.js';
import { roleMiddleware, UserRole } from '../../../middlewares/role.middleware.js';
import { DoctorModel } from '../models/doctors.model.js';

const router = Router();

// جميع المسارات محمية
router.use(authMiddleware);

// ==================== مسارات الاختبار المؤقتة ====================

/**
 * @route   GET /api/v1/doctors/test
 * @desc    اختبار جلب الأطباء مباشرة (بدون service)
 * @access  Private
 */
router.get('/test', async (req, res) => {
    try {
        const doctors = await DoctorModel.findAll();
        console.log('📋 Test route: Found', doctors.length, 'doctors');
        res.json({ 
            success: true, 
            data: doctors, 
            count: doctors.length,
            message: 'Test route working'
        });
    } catch (error: any) {
        console.error('❌ Test route error:', error);
        res.status(500).json({ 
            success: false, 
            error: error.message 
        });
    }
});

/**
 * @route   GET /api/v1/doctors/simple
 * @desc    اختبار جلب الأطباء بحقول محدودة
 * @access  Private
 */
router.get('/simple', async (req, res) => {
    try {
        const doctors = await DoctorModel.findAll({
            attributes: ['id', 'userId', 'specialization', 'licenseNumber', 'status']
        });
        console.log('📋 Simple route: Found', doctors.length, 'doctors');
        res.json({ 
            success: true, 
            data: doctors,
            count: doctors.length
        });
    } catch (error: any) {
        console.error('❌ Simple route error:', error);
        res.status(500).json({ 
            success: false, 
            error: error.message 
        });
    }
});

/**
 * @route   GET /api/v1/doctors/with-user
 * @desc    اختبار جلب الأطباء مع بيانات المستخدم
 * @access  Private
 */
router.get('/with-user', async (req, res) => {
    try {
        const { UserModel } = await import('../../users/models/users.model.js');
        const doctors = await DoctorModel.findAll({
            include: [{
                model: UserModel,
                as: 'user',
                attributes: ['id', 'name', 'email']
            }]
        });
        console.log('📋 With-user route: Found', doctors.length, 'doctors');
        res.json({ 
            success: true, 
            data: doctors,
            count: doctors.length
        });
    } catch (error: any) {
        console.error('❌ With-user route error:', error);
        res.status(500).json({ 
            success: false, 
            error: error.message 
        });
    }
});

// ==================== المسارات العامة (للمسؤولين) ====================

/**
 * @route   GET /api/v1/doctors
 * @desc    قائمة الأطباء
 * @access  Admin, Doctor, Nurse
 */
router.get('/', 
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE]),
    DoctorsController.getDoctors
);

/**
 * @route   GET /api/v1/doctors/statistics
 * @desc    إحصائيات الأطباء
 * @access  Admin
 */
router.get('/statistics',
    roleMiddleware([UserRole.ADMIN]),
    DoctorsController.getStatistics
);

/**
 * @route   GET /api/v1/doctors/export
 * @desc    تصدير بيانات الأطباء
 * @access  Admin
 */
router.get('/export',
    roleMiddleware([UserRole.ADMIN]),
    DoctorsController.exportDoctors
);

/**
 * @route   GET /api/v1/doctors/search
 * @desc    البحث عن أطباء
 * @access  Admin, Doctor, Nurse
 */
router.get('/search',
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE]),
    DoctorsController.searchDoctors
);

/**
 * @route   GET /api/v1/doctors/available
 * @desc    الأطباء المتاحين
 * @access  Admin, Doctor, Nurse
 */
router.get('/available',
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE]),
    DoctorsController.getAvailableDoctors
);

// ==================== مسارات طبيب معين ====================

/**
 * @route   GET /api/v1/doctors/:id
 * @desc    تفاصيل طبيب
 * @access  Admin, Doctor, Nurse
 */
router.get('/:id',
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE]),
    DoctorsController.getDoctorById
);

/**
 * @route   POST /api/v1/doctors
 * @desc    إنشاء طبيب جديد
 * @access  Admin
 */
router.post('/',
    roleMiddleware([UserRole.ADMIN]),
    DoctorsController.createDoctor
);

/**
 * @route   PUT /api/v1/doctors/:id
 * @desc    تحديث طبيب
 * @access  Admin, Doctor
 */
router.put('/:id',
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
    DoctorsController.updateDoctor
);

/**
 * @route   PATCH /api/v1/doctors/:id/status
 * @desc    تحديث حالة الطبيب
 * @access  Admin
 */
router.patch('/:id/status',
    roleMiddleware([UserRole.ADMIN]),
    DoctorsController.updateDoctorStatus
);

/**
 * @route   GET /api/v1/doctors/:id/appointments
 * @desc    مواعيد طبيب
 * @access  Admin, Doctor
 */
router.get('/:id/appointments',
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
    DoctorsController.getDoctorAppointments
);

/**
 * @route   GET /api/v1/doctors/:id/patients
 * @desc    مرضى طبيب
 * @access  Admin, Doctor
 */
router.get('/:id/patients',
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
    DoctorsController.getDoctorPatients
);

/**
 * @route   GET /api/v1/doctors/:id/statistics
 * @desc    إحصائيات طبيب معين
 * @access  Admin, Doctor
 */
router.get('/:id/statistics',
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
    DoctorsController.getDoctorStatistics
);

/**
 * @route   PUT /api/v1/doctors/:id/availability
 * @desc    تحديث مواعيد التوفر
 * @access  Admin, Doctor
 */
router.put('/:id/availability',
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]),
    DoctorsController.updateAvailability
);

/**
 * @route   GET /api/v1/doctors/:id/check-availability
 * @desc    التحقق من توفر طبيب
 * @access  Admin, Doctor, Nurse
 */
router.get('/:id/check-availability',
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE]),
    DoctorsController.checkAvailability
);

// ==================== مسارات التخصص ====================

/**
 * @route   GET /api/v1/doctors/specialization/:specialization
 * @desc    أطباء حسب التخصص
 * @access  Admin, Doctor, Nurse
 */
router.get('/specialization/:specialization',
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE]),
    DoctorsController.getDoctorsBySpecialization
);

export default router;