// src/modules/encounters/routes/encounter.routes.ts

import { Router } from 'express';
import { EncounterController } from '../controllers/encounter.controller.js';
import { authMiddleware } from '../../../middlewares/auth.middleware.js';
import { roleMiddleware, UserRole } from '../../../middlewares/role.middleware.js';
import { ClinicalAIService } from '../../ai_education/services/clinical_ai.service.js';

const router = Router();

// إنشاء service وتمريره للـ controller
const clinicalAIService = new ClinicalAIService();
const controller = new EncounterController(clinicalAIService);

// Middlewares
router.use(authMiddleware);
router.use(roleMiddleware([UserRole.DOCTOR]));

// Routes
router.get('/my-patients', controller.getMyPatients.bind(controller));
router.get('/pending-ai-drafts', controller.getPendingAIDrafts.bind(controller));
router.put('/approve-ai-draft/:analysisId', controller.approveAIDraft.bind(controller));
router.get('/treatment-plan/:encounterId', controller.getAITreatmentPlan.bind(controller));
router.put('/approve-treatment/:encounterId', controller.approveTreatmentPlan.bind(controller));
router.get('/dashboard', controller.getDoctorDashboard.bind(controller));

export default router;