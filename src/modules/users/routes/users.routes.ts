// src/modules/users/routes/users.routes.ts

import { Router } from 'express';
import { UsersController } from '../controllers/users.controller.js';
import { authMiddleware } from '../../../middlewares/auth.middleware.js';
import { roleMiddleware, UserRole } from '../../../middlewares/role.middleware.js';

const router = Router();

// ==================== Routes عامة (بدون مصادقة) ====================
router.post('/register', UsersController.register);
router.post('/login', UsersController.login);

// ==================== Routes محمية (بعد المصادقة) ====================
router.use(authMiddleware);

// الملف الشخصي
router.get('/profile', UsersController.getProfile);
router.put('/profile', UsersController.updateProfile);
router.post('/change-password', UsersController.changePassword);
router.post('/enable-2fa', UsersController.enable2FA);
router.post('/disable-2fa', UsersController.disable2FA);

// ==================== Routes للأدمن فقط ====================
router.get('/all', 
    roleMiddleware([UserRole.ADMIN]), 
    UsersController.getAllUsers
);

router.get('/:id', 
    roleMiddleware([UserRole.ADMIN]), 
    UsersController.getUserById
);

router.post('/', 
    roleMiddleware([UserRole.ADMIN]), 
    UsersController.createUser
);

router.put('/:id', 
    roleMiddleware([UserRole.ADMIN]), 
    UsersController.updateUser
);

router.delete('/:id', 
    roleMiddleware([UserRole.ADMIN]), 
    UsersController.deleteUser
);

router.patch('/:id/status', 
    roleMiddleware([UserRole.ADMIN]), 
    UsersController.changeUserStatus
);

router.post('/:id/reset-password', 
    roleMiddleware([UserRole.ADMIN]), 
    UsersController.resetPassword
);

// إحصائيات المستخدمين
router.get('/statistics/overview', 
    roleMiddleware([UserRole.ADMIN]), 
    UsersController.getUserStatistics
);

// البحث عن المستخدمين
router.get('/search/advanced', 
    roleMiddleware([UserRole.ADMIN]), 
    UsersController.searchUsers
);

// ==================== Routes للمشرفين ====================
router.get('/department/:department', 
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]), 
    UsersController.getUsersByDepartment
);

router.get('/role/:role', 
    roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR]), 
    UsersController.getUsersByRole
);

export default router;