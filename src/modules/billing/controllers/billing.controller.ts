// src/modules/billing/controllers/billing.controller.ts

import { Request, Response } from 'express';
import BillingService from '../services/billing.service.js';
import { BillingStatus, PaymentMethod } from '../models/billing.model.js';
import { AuditLogModel } from '../../audit/models/audit.log.model.js';

export class BillingController {
  
  /**
   * إنشاء فاتورة جديدة
   */
  async createInvoice(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      
      // ✅ معالجة البيانات قبل الإرسال إلى الـ Service
      const items = (req.body.items || []).map((item: any) => ({
        type: item.type,
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discount: item.discount || 0
      }));
      
      // حساب subtotal إذا لم يتم توفيره
      const calculatedSubtotal = items.reduce((sum: number, item: any) => 
        sum + (item.quantity * item.unitPrice), 0);
      
      const invoiceData = {
        patientId: req.body.patientId,
        doctorId: req.body.doctorId,
        encounterId: req.body.encounterId,
        appointmentId: req.body.appointmentId,
        invoiceType: req.body.invoiceType,
        items: items,
        paymentMethod: req.body.paymentMethod,
        dueDate: req.body.dueDate ? new Date(req.body.dueDate) : undefined,
        notes: req.body.notes,
        insuranceProvider: req.body.insuranceProvider,
        insurancePolicyNumber: req.body.insurancePolicyNumber,
        taxRate: req.body.taxRate !== undefined ? req.body.taxRate : 0.15,
        // ✅ تمرير القيم المحسوبة إذا لم تكن موجودة
        subtotal: req.body.subtotal !== undefined ? req.body.subtotal : calculatedSubtotal,
        total: req.body.total !== undefined ? req.body.total : calculatedSubtotal,
        discount: req.body.discount || 0,
        tax: req.body.tax || 0
      };
      
      console.log('📝 Creating invoice with data:', {
        ...invoiceData,
        itemsCount: items.length
      });
      
      const invoice = await BillingService.createInvoice(invoiceData, userId);

      if (!invoice.id) {
        throw new Error('Failed to create invoice: ID is missing');
      }

      await AuditLogModel.create({
        userId,
        action: 'CREATE',
        entity: 'Billing',
        entityId: invoice.id,
        oldValues: null,
        newValues: { 
          patientId: invoice.patientId,
          invoiceType: invoice.invoiceType,
          total: invoice.total,
          dueDate: invoice.dueDate
        }
      });

      res.status(201).json({
        success: true,
        message: '✅ Invoice created successfully',
        data: invoice
      });
    } catch (error: any) {
      console.error('❌ Error in createInvoice:', error);
      res.status(400).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * إنشاء فاتورة من استشارة
   */
  async createFromEncounter(req: Request, res: Response) {
    try {
      const { encounterId } = req.params;
      const userId = (req as any).user?.id;
      
      const invoice = await BillingService.createInvoiceFromEncounter(encounterId as string, userId);

      if (!invoice.id) {
        throw new Error('Failed to create invoice from encounter: ID is missing');
      }

      await AuditLogModel.create({
        userId,
        action: 'CREATE_FROM_ENCOUNTER',
        entity: 'Billing',
        entityId: invoice.id,
        oldValues: null,
        newValues: { 
          encounterId,
          patientId: invoice.patientId,
          total: invoice.total
        }
      });

      res.status(201).json({
        success: true,
        message: '✅ Invoice created from encounter',
        data: invoice
      });
    } catch (error: any) {
      console.error('❌ Error in createFromEncounter:', error);
      res.status(400).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * الحصول على جميع الفواتير
   */
  async getInvoices(req: Request, res: Response) {
    try {
      const {
        patientId,
        doctorId,
        status,
        invoiceType,
        fromDate,
        toDate,
        search,
        page,
        limit,
        sortBy,
        sortOrder,
        includeDeleted
      } = req.query;

      const result = await BillingService.getInvoices({
        patientId: patientId as string,
        doctorId: doctorId as string,
        status: status as any,
        invoiceType: invoiceType as any,
        fromDate: fromDate ? new Date(fromDate as string) : undefined,
        toDate: toDate ? new Date(toDate as string) : undefined,
        search: search as string,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
        sortBy: sortBy as string,
        sortOrder: sortOrder as 'ASC' | 'DESC',
        includeDeleted: includeDeleted === 'true'
      });

      res.json({
        success: true,
        ...result
      });
    } catch (error: any) {
      console.error('❌ Error in getInvoices:', error);
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * الحصول على فاتورة بالـ ID
   */
  async getInvoiceById(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { includeDeleted } = req.query;
      
      const invoice = await BillingService.getInvoiceById(
        id as string,
        includeDeleted === 'true'
      );

      if (!invoice) {
        return res.status(404).json({
          success: false,
          message: 'Invoice not found'
        });
      }

      res.json({
        success: true,
        data: invoice
      });
    } catch (error: any) {
      console.error('❌ Error in getInvoiceById:', error);
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * الحصول على فواتير مريض
   */
  async getPatientInvoices(req: Request, res: Response) {
    try {
      const { patientId } = req.params;
      const {
        status,
        fromDate,
        toDate,
        page,
        limit
      } = req.query;

      const result = await BillingService.getPatientInvoices(patientId as string, {
        status: status as any,
        fromDate: fromDate ? new Date(fromDate as string) : undefined,
        toDate: toDate ? new Date(toDate as string) : undefined,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined
      });

      res.json({
        success: true,
        ...result
      });
    } catch (error: any) {
      console.error('❌ Error in getPatientInvoices:', error);
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * تسجيل دفع
   */
  async processPayment(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const userId = (req as any).user?.id;
      
      const invoice = await BillingService.processPayment(
        id as string,
        req.body,
        userId
      );

      await AuditLogModel.create({
        userId,
        action: 'PAYMENT',
        entity: 'Billing',
        entityId: id,
        oldValues: null,
        newValues: { 
          amount: req.body.amount,
          method: req.body.method,
          paymentReference: req.body.reference
        }
      });

      res.json({
        success: true,
        message: '✅ Payment processed successfully',
        data: invoice
      });
    } catch (error: any) {
      console.error('❌ Error in processPayment:', error);
      res.status(400).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * إلغاء فاتورة
   */
  async cancelInvoice(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { reason } = req.body;
      const userId = (req as any).user?.id;
      
      const invoice = await BillingService.cancelInvoice(
        id as string,
        reason,
        userId
      );

      await AuditLogModel.create({
        userId,
        action: 'CANCEL',
        entity: 'Billing',
        entityId: id,
        oldValues: null,
        newValues: { 
          status: invoice.status,
          cancelReason: reason
        }
      });

      res.json({
        success: true,
        message: '✅ Invoice cancelled successfully',
        data: invoice
      });
    } catch (error: any) {
      console.error('❌ Error in cancelInvoice:', error);
      res.status(400).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * استرداد مبلغ
   */
  async refundInvoice(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const userId = (req as any).user?.id;
      
      const invoice = await BillingService.refundInvoice(
        id as string,
        req.body,
        userId
      );

      await AuditLogModel.create({
        userId,
        action: 'REFUND',
        entity: 'Billing',
        entityId: id,
        oldValues: null,
        newValues: { 
          amount: req.body.amount,
          reason: req.body.reason
        }
      });

      res.json({
        success: true,
        message: '✅ Refund processed successfully',
        data: invoice
      });
    } catch (error: any) {
      console.error('❌ Error in refundInvoice:', error);
      res.status(400).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * الموافقة على فاتورة تأمين
   */
  async approveInsurance(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { approvalCode } = req.body;
      const userId = (req as any).user?.id;
      
      const invoice = await BillingService.approveInsuranceInvoice(
        id as string,
        approvalCode,
        userId
      );

      await AuditLogModel.create({
        userId,
        action: 'APPROVE_INSURANCE',
        entity: 'Billing',
        entityId: id,
        oldValues: null,
        newValues: { 
          status: invoice.status,
          insuranceApprovalCode: approvalCode
        }
      });

      res.json({
        success: true,
        message: '✅ Insurance approved successfully',
        data: invoice
      });
    } catch (error: any) {
      console.error('❌ Error in approveInsurance:', error);
      res.status(400).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * إحصائيات الفواتير
   */
  async getStatistics(req: Request, res: Response) {
    try {
      const {
        patientId,
        doctorId,
        fromDate,
        toDate
      } = req.query;

      const stats = await BillingService.getStatistics({
        patientId: patientId as string,
        doctorId: doctorId as string,
        fromDate: fromDate ? new Date(fromDate as string) : undefined,
        toDate: toDate ? new Date(toDate as string) : undefined
      });

      res.json({
        success: true,
        data: stats
      });
    } catch (error: any) {
      console.error('❌ Error in getStatistics:', error);
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  }
}

export default new BillingController();