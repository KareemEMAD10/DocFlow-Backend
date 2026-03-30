// src/modules/ai_education/controllers/clinical_ai.controller.ts

import { Request, Response } from 'express';
import { ClinicalAIService } from '../services/clinical_ai.service.js';

const clinicalAiService = new ClinicalAIService();

export class ClinicalAIController {
    
    // دعم طبيب الأشعة والتحاليل
    static async getDiagnosticSupport(req: Request, res: Response) {
        try {
            const { labResults, radiologyReport } = req.body;
            // ✅ استخدم suggestDiagnosis بدلاً من assistDiagnosis
            const analysis = await clinicalAiService.suggestDiagnosis(labResults, radiologyReport);
            return res.status(200).json({ success: true, role: "Diagnostic Assistant", analysis });
        } catch (error: any) {
            return res.status(500).json({ error: error.message });
        }
    }

    // دعم الصيدلي
    static async getPharmacySupport(req: Request, res: Response) {
        try {
            const { diagnosis, currentMedications, patientHistory } = req.body;
            const advice = await clinicalAiService.assistPharmacist(diagnosis, currentMedications, patientHistory);
            return res.status(200).json({ success: true, role: "Pharmacy Assistant", advice });
        } catch (error: any) {
            return res.status(500).json({ error: error.message });
        }
    }

    // دعم الطبيب في خطة العلاج
    static async getTreatmentSuggestion(req: Request, res: Response) {
        try {
            const { diagnosis, clinicalNotes } = req.body;
            const suggestion = await clinicalAiService.suggestTreatmentPlan(diagnosis, clinicalNotes);
            return res.status(200).json({ success: true, suggestion });
        } catch (error: any) {
            return res.status(500).json({ error: error.message });
        }
    }
}