import { Router } from 'express';
import { ClinicalAIController } from '../controllers/clinical_ai.controller.js';
import { authMiddleware } from '../../../middlewares/auth.middleware.js';

const router = Router();

// Endpoint لدعم التشخيص (أشعة وتحاليل)
router.post('/diagnostic-support', authMiddleware, ClinicalAIController.getDiagnosticSupport);

// Endpoint لدعم الصيدلي
router.post('/pharmacy-support', authMiddleware, ClinicalAIController.getPharmacySupport);

// Endpoint لاقتراح خطة العلاج
router.post('/treatment-plan', authMiddleware, ClinicalAIController.getTreatmentSuggestion);

export default router;