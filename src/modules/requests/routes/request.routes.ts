// src/modules/requests/routes/request.routes.ts

import { Router } from 'express';
import RequestController from '../controllers/request.controller.js';
import { authMiddleware } from '../../../middlewares/auth.middleware.js';
import { roleMiddleware, UserRole } from '../../../middlewares/role.middleware.js';

const router = Router();

// كل المسارات محمية
router.use(authMiddleware);

// ========== للدكتور المتخصص ==========
router.get('/doctor/my-requests',
    roleMiddleware([UserRole.DOCTOR]),
    RequestController.getDoctorRequests
);

// ========== لدكتور المختبر ==========
router.get('/lab/pending',
    roleMiddleware([UserRole.LAB_DOCTOR]),
    RequestController.getPendingLabRequests
);

router.put('/lab/:requestId/status',
    roleMiddleware([UserRole.LAB_DOCTOR]),
    RequestController.updateRequestStatus
);

router.post('/lab/:requestId/result',
    roleMiddleware([UserRole.LAB_DOCTOR]),
    RequestController.addResult
);

// ========== لدكتور الأشعة ==========
router.get('/radiology/pending',
    roleMiddleware([UserRole.RADIOLOGIST]),
    RequestController.getPendingRadiologyRequests
);

router.put('/radiology/:requestId/status',
    roleMiddleware([UserRole.RADIOLOGIST]),
    RequestController.updateRequestStatus
);

router.post('/radiology/:requestId/result',
    roleMiddleware([UserRole.RADIOLOGIST]),
    RequestController.addResult
);

export default router;