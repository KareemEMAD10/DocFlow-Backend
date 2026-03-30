// src/modules/laboratory/routes/laboratory.routes.ts

import { Router } from 'express';
import { LaboratoryController } from '../controllers/laboratory.controller.js';
import { authMiddleware } from '../../../middlewares/auth.middleware.js';
import { roleMiddleware, UserRole } from '../../../middlewares/role.middleware.js';
import { ETLProcessor } from '../../../utils/etl_processor.js';
import { AILabService } from '../services/ai_lab.service.js';  // ✅ استيراد خدمة AI للمختبر

const router = Router();

// إنشاء instance من الخدمات المطلوبة
const etlProcessor = new ETLProcessor();
const aiLabService = new AILabService();  // ✅ استخدام الخدمة المخصصة

// تمرير الخدمات للـ controller
const controller = new LaboratoryController(etlProcessor, aiLabService);

// Middlewares
router.use(authMiddleware);
router.use(roleMiddleware([UserRole.LAB_DOCTOR]));

// Routes
router.get('/pending-samples', controller.getPendingSamples.bind(controller));
router.post('/process/:testId', controller.processLabResults.bind(controller));
router.get('/quick-analysis/:testId', controller.getQuickAnalysis.bind(controller));
router.put('/review/:testId', controller.reviewAndModify.bind(controller));
router.get('/statistics', controller.getLabStatistics.bind(controller));

export default router;