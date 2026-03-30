// src/modules/encounters/controllers/encounter.controller.ts

import { Request, Response } from 'express';
import { Op } from 'sequelize';
import { PatientModel } from '../../patients/models/patients.model.js';
import { EncounterModel } from '../models/encounter.model.js';
import { AIAnalysis } from '../../ai_education/models/ai_analysis.model.js';
import { ClinicalAIService } from '../../ai_education/services/clinical_ai.service.js';
import { MedicalRecordModel } from '../../medical_records/models/medical_record.model.js';
import { AuditLogModel } from '../../audit/models/audit.log.model.js';
import { RadiologyModel, RadiologyStatus } from '../../radiology/models/radiology.model.js';
import { AppointmentModel } from '../../appointments/models/appointments.model.js';

export class EncounterController {
  constructor(private clinicalAIService: ClinicalAIService) {}

  // 1. قائمة المرضى الخاصين بالدكتور
  async getMyPatients(req: Request, res: Response) {
    try {
      const doctorId = (req as any).user?.id;
      const { search, page = 1, limit = 20, status } = req.query;
      const offset = (Number(page) - 1) * Number(limit);

      const whereClause: any = { 
        primaryDoctorId: doctorId 
      };

      if (search) {
        whereClause[Op.or] = [
          { name: { [Op.like]: `%${search}%` } },
          { medicalRecordNumber: { [Op.like]: `%${search}%` } }
        ];
      }

      if (status) {
        whereClause.status = status;
      }

      const patients = await PatientModel.findAndCountAll({
        where: whereClause,
        include: [
          {
            model: EncounterModel,
            as: 'encounters',
            limit: 1,
            order: [['createdAt', 'DESC']]
          },
          {
            model: MedicalRecordModel,
            as: 'medicalRecords',
            limit: 5,
            order: [['createdAt', 'DESC']]
          }
        ],
        limit: Number(limit),
        offset,
        order: [['updatedAt', 'DESC']]
      });

      res.json({
        data: patients.rows,
        total: patients.count,
        page: Number(page),
        totalPages: Math.ceil(patients.count / Number(limit))
      });

    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  // 2. مسودات الـ AI المنتظرة للموافقة
  async getPendingAIDrafts(req: Request, res: Response) {
    try {
      const doctorId = (req as any).user?.id;
      
      const pendingDrafts = await AIAnalysis.findAll({
        where: { 
          doctorId: doctorId,
          status: 'pending_review',
          type: ['radiology', 'laboratory']
        },
        include: [
          {
            model: PatientModel,
            as: 'patient',
            attributes: ['id', 'name', 'age', 'medicalRecordNumber']
          },
          {
            model: EncounterModel,
            as: 'encounter',
            attributes: ['id', 'diagnosis', 'createdAt']
          }
        ],
        order: [['createdAt', 'ASC']]
      });

      const grouped = {
        radiology: pendingDrafts.filter(d => d.type === 'radiology'),
        laboratory: pendingDrafts.filter(d => d.type === 'laboratory'),
        total: pendingDrafts.length
      };

      res.json(grouped);

    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  // 3. الموافقة على مسودة AI
  async approveAIDraft(req: Request, res: Response) {
    try {
      const { analysisId } = req.params;
      const { modifications, finalReport } = req.body;
      const doctorId = (req as any).user?.id;

      // ✅ تم التعديل: إضافة as string
      const analysis = await AIAnalysis.findByPk(analysisId as string, {
        include: ['patient', 'encounter']
      });

      if (!analysis) {
        return res.status(404).json({ error: 'Analysis not found' });
      }

      await analysis.update({
        status: 'approved',
        doctorModifications: modifications,
        finalReport: finalReport || analysis.findings,
        approvedBy: doctorId,
        approvedAt: new Date()
      });

      if (analysis.type === 'radiology' && analysis.radiologyId) {
        await RadiologyModel.update(
          { 
            status: RadiologyStatus.APPROVED,
            reportReady: true,
            finalReport: finalReport || analysis.findings,
            approvedBy: doctorId 
          },
          { where: { id: analysis.radiologyId } }
        );
      }

      await AuditLogModel.create({
        userId: doctorId,
        action: 'APPROVE',
        entity: 'AIAnalysis',
        entityId: analysisId,
        newValues: { status: 'approved', modifications }
      });

      res.json({
        message: 'AI draft approved successfully',
        analysisId,
        patientId: analysis.patientId
      });

    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  // 4. خطة العلاج المقترحة من الـ AI
  async getAITreatmentPlan(req: Request, res: Response) {
    try {
      const { encounterId } = req.params;
      const doctorId = (req as any).user?.id;

      // ✅ تم التعديل: إضافة as string
      const encounter = await EncounterModel.findOne({
        where: { 
          id: encounterId as string,
          doctorId: doctorId 
        },
        include: [
          { model: PatientModel, as: 'patient' }
        ]
      });

      if (!encounter) {
        return res.status(404).json({ error: 'Encounter not found' });
      }

      const patient = await PatientModel.findByPk(encounter.patientId as string);
      
      const treatmentPlan = `خطة علاج مقترحة للمريض بناءً على التشخيص: ${encounter.diagnosis || 'غير محدد'}`;

      await encounter.update({
        aiTreatmentPlan: treatmentPlan,
        aiPlanGeneratedAt: new Date()
      });

      res.json({
        encounterId,
        patientName: patient?.name,
        diagnosis: encounter.diagnosis,
        suggestedPlan: treatmentPlan,
        disclaimer: 'This is an AI-generated suggestion. Please review before prescribing.'
      });

    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  // 5. الموافقة على خطة العلاج
  async approveTreatmentPlan(req: Request, res: Response) {
    try {
      const { encounterId } = req.params;
      const { modifications, finalPlan } = req.body;
      const doctorId = (req as any).user?.id;

      // ✅ تم التعديل: إضافة as string
      const encounter = await EncounterModel.findOne({
        where: { id: encounterId as string, doctorId }
      });

      if (!encounter) {
        return res.status(404).json({ error: 'Encounter not found' });
      }

      await encounter.update({
        treatmentPlan: finalPlan || encounter.aiTreatmentPlan,
        treatmentPlanApproved: true
      });

      res.json({
        message: 'Treatment plan approved',
        encounterId
      });

    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  // 6. Dashboard الرئيسي للدكتور
  async getDoctorDashboard(req: Request, res: Response) {
    try {
      const doctorId = (req as any).user?.id;

      const today = new Date();
      const startOfDay = new Date(today.setHours(0, 0, 0, 0));
      const endOfDay = new Date(today.setHours(23, 59, 59, 999));

      const [
        todayAppointments,
        pendingAIDrafts,
        admittedPatients,
        recentActivities
      ] = await Promise.all([
        AppointmentModel.count({
          where: {
            doctorId,
            appointmentDate: {
              [Op.gte]: startOfDay,
              [Op.lte]: endOfDay
            }
          }
        }),
        
        AIAnalysis.count({
          where: { doctorId, status: 'pending_review' }
        }),

        PatientModel.count({
          where: { 
            primaryDoctorId: doctorId,
            status: 'admitted'
          }
        }),

        AuditLogModel.findAll({
          where: { 
            userId: doctorId,
            createdAt: {
              [Op.gte]: new Date(new Date().setDate(new Date().getDate() - 7))
            }
          },
          limit: 10,
          order: [['createdAt', 'DESC']]
        })
      ]);

      res.json({
        summary: {
          todayAppointments,
          pendingAIDrafts,
          admittedPatients,
          totalPatients: await PatientModel.count({ where: { primaryDoctorId: doctorId } })
        },
        recentActivities
      });

    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
}