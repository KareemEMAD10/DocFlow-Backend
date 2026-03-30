// src/modules/pharmacy/controllers/pharmacy.controller.ts

import { Request, Response } from 'express';
import { Op } from 'sequelize';
import { PrescriptionModel, PrescriptionStatus, PrescriptionType } from '../models/prescription.model.js';
import { PatientModel } from '../../patients/models/patients.model.js';
import { UserModel } from '../../users/models/users.model.js';
import { AuditLogModel } from '../../audit/models/audit.log.model.js';
import { MedicationModel, MedicationStatus } from '../models/medication.model.js';
import { sequelize } from '../../../database/connection.js';
import pharmacyService from '../services/pharmacy.service.js';
import { NotificationService } from '../../../services/notification.service.js';
import RequestTrackingService from '../../requests/services/request-tracking.service.js';
import { RequestType, RequestStatus } from '../../requests/models/request-tracking.model.js';

export class PharmacyController {
  
  // ==================== الوصفات المعتمدة المنتظرة ====================
  async getApprovedPrescriptions(req: Request, res: Response) {
    try {
      const { page = 1, limit = 20, priority } = req.query;
      const offset = (Number(page) - 1) * Number(limit);

      const whereClause: any = { 
        status: PrescriptionStatus.APPROVED_BY_DOCTOR
      };

      if (priority) {
        whereClause.priority = priority;
      }

      const prescriptions = await PrescriptionModel.findAndCountAll({
        where: whereClause,
        include: [
          {
            model: PatientModel,
            as: 'patient',
            attributes: ['id', 'name', 'age', 'medicalRecordNumber', 'allergies']
          },
          {
            model: UserModel,
            as: 'doctor',
            attributes: ['id', 'name', 'department']
          }
        ],
        order: [['createdAt', 'ASC']],
        limit: Number(limit),
        offset
      });

      res.json({
        success: true,
        data: prescriptions.rows,
        total: prescriptions.count,
        page: Number(page),
        totalPages: Math.ceil(prescriptions.count / Number(limit))
      });

    } catch (error: any) {
      console.error('❌ Error in getApprovedPrescriptions:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في جلب الوصفات'
      });
    }
  }

  // ==================== جميع الوصفات مع فلترة ====================
  async getPrescriptions(req: Request, res: Response) {
    try {
      const { page = 1, limit = 20, patientId, doctorId, status, fromDate, toDate } = req.query;
      
      const result = await pharmacyService.getPrescriptions({
        page: Number(page),
        limit: Number(limit),
        patientId: patientId as string,
        doctorId: doctorId as string,
        status: status as any,
        fromDate: fromDate ? new Date(fromDate as string) : undefined,
        toDate: toDate ? new Date(toDate as string) : undefined
      });

      res.json(result);

    } catch (error: any) {
      console.error('❌ Error in getPrescriptions:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في جلب الوصفات'
      });
    }
  }

  // ==================== فحص تداخلات الأدوية ====================
  async checkDrugInteractions(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const pharmacistId = (req as any).user?.id;

      const prescription = await PrescriptionModel.findByPk(id as string, {
        include: [
          {
            model: PatientModel,
            as: 'patient'
          }
        ]
      });

      if (!prescription) {
        return res.status(404).json({ 
          success: false, 
          error: 'Prescription not found' 
        });
      }

      const result = await pharmacyService.checkDrugInteractions(
        id as string,
        pharmacistId
      );

      return res.json(result);

    } catch (error: any) {
      console.error('❌ Error in checkDrugInteractions:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في فحص التداخلات'
      });
    }
  }

  // ==================== صرف الدواء ====================
  async dispenseMedication(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { notes } = req.body;
      const pharmacistId = (req as any).user?.id;

      const result = await pharmacyService.dispensePrescription(
        id as string,
        pharmacistId,
        notes
      );

      if (result.success) {
        try {
          await RequestTrackingService.updateRequestStatus(
            id as string,
            RequestType.PRESCRIPTION,
            RequestStatus.COMPLETED,
            pharmacistId
          );
        } catch (trackingError) {
          console.error('⚠️ Error updating request tracking:', trackingError);
        }

        const prescription = await PrescriptionModel.findByPk(id as string, {
          include: ['patient', 'doctor']
        });

        if (prescription) {
          try {
            await NotificationService.sendToPatient(prescription.patientId, {
              type: 'prescription_ready',
              title: '💊 روشتة جاهزة',
              message: 'روشتك جاهزة للاستلام من الصيدلية',
              metadata: { prescriptionId: id }
            });

            await NotificationService.sendToDoctor(prescription.doctorId, {
              type: 'prescription_dispensed',
              title: '💊 تم صرف الدواء',
              message: `تم صرف الدواء للمريض ${(prescription as any).patient?.name}`,
              metadata: { prescriptionId: id, patientId: prescription.patientId }
            });
          } catch (notificationError) {
            console.error('⚠️ Error sending notifications:', notificationError);
          }
        }
      }

      res.json(result);

    } catch (error: any) {
      console.error('❌ Error in dispenseMedication:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في صرف الدواء'
      });
    }
  }

  // ==================== تأكيد استلام المريض للدواء ====================
  async confirmPatientReceipt(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const patientId = (req as any).user?.id;

      const prescription = await PrescriptionModel.findByPk(id as string, {
        include: ['patient', 'doctor', 'pharmacist']
      });

      if (!prescription) {
        return res.status(404).json({
          success: false,
          error: 'Prescription not found'
        });
      }

      if (prescription.patientId !== patientId) {
        return res.status(403).json({
          success: false,
          error: 'غير مصرح لك بتأكيد استلام هذه الروشتة'
        });
      }

      if (prescription.status !== PrescriptionStatus.DISPENSED) {
        return res.status(400).json({
          success: false,
          error: 'لا يمكن تأكيد الاستلام قبل صرف الدواء'
        });
      }

      await prescription.update({
        status: PrescriptionStatus.RECEIVED,
        patientConfirmedAt: new Date()
      });

      try {
        await NotificationService.sendToDoctor(prescription.doctorId, {
          type: 'patient_received_medication',
          title: '✅ المريض استلم الدواء',
          message: `المريض ${(prescription as any).patient?.name} استلم الدواء`,
          metadata: { prescriptionId: id, patientId: prescription.patientId }
        });

        if (prescription.pharmacistId) {
          await NotificationService.sendToUser(prescription.pharmacistId, {
            type: 'patient_received_medication',
            title: '✅ المريض استلم الدواء',
            message: `المريض ${(prescription as any).patient?.name} استلم الدواء`,
            metadata: { prescriptionId: id, patientId: prescription.patientId }
          });
        }
      } catch (notificationError) {
        console.error('⚠️ Error sending notifications:', notificationError);
      }

      res.json({
        success: true,
        message: '✅ تم تأكيد استلام الدواء بنجاح',
        data: { status: PrescriptionStatus.RECEIVED }
      });

    } catch (error: any) {
      console.error('❌ Error in confirmPatientReceipt:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'حدث خطأ في تأكيد استلام الدواء'
      });
    }
  }

  // ==================== تاريخ المريض الدوائي ====================
  async getPatientMedicationHistory(req: Request, res: Response) {
    try {
      const { patientId } = req.params;
      
      const prescriptions = await PrescriptionModel.findAll({
        where: { 
          patientId: patientId as string,
          status: PrescriptionStatus.RECEIVED
        },
        include: [
          {
            model: UserModel,
            as: 'doctor',
            attributes: ['id', 'name']
          },
          {
            model: UserModel,
            as: 'pharmacist',
            attributes: ['id', 'name']
          }
        ],
        order: [['dispensedAt', 'DESC']]
      });

      res.json({
        success: true,
        data: {
          patientId,
          totalPrescriptions: prescriptions.length,
          history: prescriptions
        }
      });

    } catch (error: any) {
      console.error('❌ Error in getPatientMedicationHistory:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في جلب التاريخ الدوائي'
      });
    }
  }

  // ==================== بدائل الدواء ====================
  async getMedicationAlternatives(req: Request, res: Response) {
    try {
      const { medicationId } = req.params;
      const { patientId } = req.query;

      const alternatives = await pharmacyService.findAlternatives(
        medicationId as string,
        patientId as string
      );

      res.json({
        success: true,
        data: alternatives
      });

    } catch (error: any) {
      console.error('❌ Error in getMedicationAlternatives:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في جلب البدائل'
      });
    }
  }

  // ==================== Dashboard الصيدلية ====================
  async getPharmacyDashboard(req: Request, res: Response) {
    try {
      const dashboardData = await pharmacyService.getDashboardStats();
      res.json(dashboardData);

    } catch (error: any) {
      console.error('❌ Error in getPharmacyDashboard:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في جلب لوحة التحكم'
      });
    }
  }

  // ==================== إلغاء الوصفة ====================
  async cancelPrescription(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { reason } = req.body;
      const pharmacistId = (req as any).user?.id;

      const result = await pharmacyService.cancelPrescription(
        id as string,
        reason,
        pharmacistId
      );

      try {
        await RequestTrackingService.updateRequestStatus(
          id as string,
          RequestType.PRESCRIPTION,
          RequestStatus.CANCELLED,
          pharmacistId
        );
      } catch (trackingError) {
        console.error('⚠️ Error updating request tracking:', trackingError);
      }

      res.json(result);

    } catch (error: any) {
      console.error('❌ Error in cancelPrescription:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في إلغاء الوصفة'
      });
    }
  }

  // ==================== تفاصيل الوصفة ====================
  async getPrescriptionDetails(req: Request, res: Response) {
    try {
      const { id } = req.params;
      
      const prescription = await PrescriptionModel.findByPk(id as string, {
        include: [
          {
            model: PatientModel,
            as: 'patient',
            attributes: ['id', 'name', 'age', 'medicalRecordNumber', 'allergies']
          },
          {
            model: UserModel,
            as: 'doctor',
            attributes: ['id', 'name', 'specialization']
          },
          {
            model: UserModel,
            as: 'pharmacist',
            attributes: ['id', 'name']
          },
          {
            model: UserModel,
            as: 'dispensedBy',
            attributes: ['id', 'name']
          }
        ]
      });

      if (!prescription) {
        return res.status(404).json({ 
          success: false, 
          error: 'Prescription not found' 
        });
      }

      res.json({
        success: true,
        data: prescription
      });

    } catch (error: any) {
      console.error('❌ Error in getPrescriptionDetails:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في جلب تفاصيل الوصفة'
      });
    }
  }

  // ==================== إنشاء وصفة جديدة ====================
  async createPrescription(req: Request, res: Response) {
    try {
      const doctorId = (req as any).user?.id;
      const prescription = await pharmacyService.createPrescription(req.body, doctorId);
      
      // ✅ تعليق tracking مؤقتاً حتى يتم إصلاحه
      // try {
      //   await RequestTrackingService.createPrescriptionRequestTracking(
      //     prescription.id,
      //     prescription.patientId,
      //     doctorId
      //   );
      // } catch (trackingError) {
      //   console.error('⚠️ Error creating request tracking:', trackingError);
      // }

      // إشعار للصيادلة بوصفة جديدة
      try {
        const pharmacistUsers = await UserModel.findAll({
          where: { role: 'pharmacist' }
        });

        for (const pharmacist of pharmacistUsers) {
          await NotificationService.sendToUser(pharmacist.id, {
            type: 'new_prescription',
            title: '💊 وصفة جديدة',
            message: `وصفة جديدة رقم ${prescription.prescriptionNumber}`,
            metadata: { prescriptionId: prescription.id },
            priority: 'medium'
          });
        }
      } catch (notificationError) {
        console.error('⚠️ Error sending notifications:', notificationError);
      }

      res.status(201).json({
        success: true,
        message: '✅ Prescription created successfully',
        data: prescription
      });

    } catch (error: any) {
      console.error('❌ Error in createPrescription:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في إنشاء الوصفة'
      });
    }
  }

  // ==================== تحديث وصفة ====================
  async updatePrescription(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const userId = (req as any).user?.id;
      const prescription = await pharmacyService.updatePrescription(id as string, req.body, userId);
      
      res.json({
        success: true,
        message: '✅ Prescription updated successfully',
        data: prescription
      });

    } catch (error: any) {
      console.error('❌ Error in updatePrescription:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في تحديث الوصفة'
      });
    }
  }

  // ==================== قائمة الأدوية ====================
  async getInventory(req: Request, res: Response) {
    try {
      const { page = 1, limit = 20, search, category, status } = req.query;
      const result = await pharmacyService.getMedications({
        page: Number(page),
        limit: Number(limit),
        search: search as string,
        category: category as string,
        status: status as string
      });
      
      res.json(result);

    } catch (error: any) {
      console.error('❌ Error in getInventory:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في جلب المخزون'
      });
    }
  }

  // ==================== دواء معين ====================
  async getMedicationById(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const medication = await MedicationModel.findByPk(id as string);
      
      if (!medication) {
        return res.status(404).json({ 
          success: false, 
          error: 'Medication not found' 
        });
      }
      
      res.json({ 
        success: true, 
        data: medication 
      });

    } catch (error: any) {
      console.error('❌ Error in getMedicationById:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في جلب الدواء'
      });
    }
  }

  // ==================== إنشاء دواء جديد ====================
  async createMedication(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const medication = await pharmacyService.createMedication(req.body, userId);
      
      res.status(201).json({
        success: true,
        message: '✅ Medication created successfully',
        data: medication
      });

    } catch (error: any) {
      console.error('❌ Error in createMedication:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في إنشاء الدواء'
      });
    }
  }

  // ==================== تحديث دواء ====================
  async updateMedication(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const userId = (req as any).user?.id;
      const medication = await pharmacyService.updateMedication(id as string, req.body, userId);
      
      res.json({
        success: true,
        message: '✅ Medication updated successfully',
        data: medication
      });

    } catch (error: any) {
      console.error('❌ Error in updateMedication:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في تحديث الدواء'
      });
    }
  }

  // ==================== تحديث المخزون ====================
  async updateStock(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { quantity } = req.body;
      const userId = (req as any).user?.id;
      
      const medication = await pharmacyService.updateStock(id as string, quantity, userId);
      
      res.json({
        success: true,
        message: '✅ Stock updated successfully',
        data: medication
      });

    } catch (error: any) {
      console.error('❌ Error in updateStock:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في تحديث المخزون'
      });
    }
  }

  // ==================== أدوية منخفضة المخزون ====================
  async getLowStock(req: Request, res: Response) {
    try {
      const medications = await MedicationModel.findAll({
        where: {
          stockQuantity: { [Op.lte]: sequelize.col('reorder_level') },
          status: MedicationStatus.ACTIVE
        },
        order: [['stockQuantity', 'ASC']]
      });
      
      res.json({ 
        success: true, 
        data: medications 
      });
    } catch (error: any) {
      console.error('❌ Error in getLowStock:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في جلب الأدوية منخفضة المخزون'
      });
    }
  }

  // ==================== أدوية منتهية الصلاحية ====================
  async getExpiredMedications(req: Request, res: Response) {
    try {
      const medications = await MedicationModel.findAll({
        where: {
          expiryDate: { [Op.lt]: new Date() },
          status: MedicationStatus.ACTIVE
        },
        order: [['expiryDate', 'ASC']]
      });
      
      res.json({ 
        success: true, 
        data: medications 
      });

    } catch (error: any) {
      console.error('❌ Error in getExpiredMedications:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || 'حدث خطأ في جلب الأدوية منتهية الصلاحية'
      });
    }
  }
}

export default new PharmacyController();