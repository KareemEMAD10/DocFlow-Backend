import { Router } from 'express';
import { AIController } from '../controllers/ai_education.controller.js';
import { authMiddleware } from '../../../middlewares/auth.middleware.js';
import { roleMiddleware, UserRole } from '../../../middlewares/role.middleware.js';
import { upload } from '../../../middlewares/upload.middleware.js';

const router = Router();

// ==================== Routes للجميع ====================
router.use(authMiddleware);

// ==================== Routes للدكتور العادي ====================
router.post('/draft', roleMiddleware([UserRole.DOCTOR]), AIController.requestDraft);
router.post('/approve', roleMiddleware([UserRole.DOCTOR]), AIController.approveAndSend);
router.get('/pending-drafts', roleMiddleware([UserRole.DOCTOR]), AIController.getPendingDrafts);
router.get('/treatment-plan/:encounterId', roleMiddleware([UserRole.DOCTOR]), AIController.generateTreatmentPlan);

// ==================== Routes لدكتور الأشعة ====================
router.post(
    '/radiology/:radiologyId/analyze', 
    roleMiddleware([UserRole.RADIOLOGIST]), 
    upload.single('image'),
    AIController.analyzeRadiologyImage
);
router.put(
    '/radiology/:radiologyId/approve', 
    roleMiddleware([UserRole.RADIOLOGIST]), 
    AIController.approveRadiologyReport
);

// ==================== Routes لدكتور التحاليل ====================
router.post(
    '/lab/:testId/analyze', 
    roleMiddleware([UserRole.LAB_DOCTOR]), 
    AIController.analyzeLabResults
);

// ==================== Routes لدكتور الصيدلية ====================
router.post(
    '/pharmacy/:prescriptionId/check', 
    roleMiddleware([UserRole.PHARMACIST]), 
    AIController.checkDrugInteractions
);

// ==================== Routes للأدمن ====================
router.get(
    '/statistics', 
    roleMiddleware([UserRole.ADMIN]), 
    AIController.getAIStatistics
);

// ==================== Routes للاستقبال ====================
router.post(
    '/suggest-diagnosis', 
    roleMiddleware([UserRole.DOCTOR, UserRole.NURSE]), 
    AIController.suggestDiagnosis
);

export default router;