// src/modules/billing/services/billing.service.ts

import BillingModel, { BillingStatus, InvoiceType, PaymentMethod, InvoiceItem, TaxItem } from '../models/billing.model.js';
import { PatientModel } from '../../patients/models/patients.model.js';
import { UserModel } from '../../users/models/users.model.js';
import { EncounterModel } from '../../encounters/models/encounter.model.js';
import { AppointmentModel } from '../../appointments/models/appointments.model.js';
import { LabTestModel } from '../../laboratory/models/lab.test.model.js';
import { RadiologyModel } from '../../radiology/models/radiology.model.js';
import { AuditLogModel } from '../../audit/models/audit.log.model.js';
import { Op, Transaction } from 'sequelize';
import { sequelize } from '../../../database/connection.js';
import { v4 as uuidv4 } from 'uuid';

export interface BillingFilterOptions {
  patientId?: string;
  doctorId?: string;
  status?: BillingStatus | BillingStatus[];
  invoiceType?: InvoiceType | InvoiceType[];
  fromDate?: Date;
  toDate?: Date;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
  includeDeleted?: boolean;
}

export interface BillingStats {
  totalInvoices: number;
  totalRevenue: number;
  pendingPayments: number;
  paidInvoices: number;
  cancelledInvoices: number;
  averageInvoiceValue: number;
  byStatus: Array<{ status: BillingStatus; count: number; amount: number }>;
  byType: Array<{ type: InvoiceType; count: number; amount: number }>;
  byMonth: Array<{ month: string; count: number; amount: number }>;
}

export interface CreateInvoiceItem {
  type: InvoiceType;
  description: string;
  quantity: number;
  unitPrice: number;
  discount?: number;
  referenceId?: string;
  notes?: string;
}

export class BillingService {
  
  /**
   * إنشاء رقم فاتورة جديد
   * التنسيق: INV-YYYYMMDD-XXXX (مثال: INV-20250325-0001)
   */
  private async generateInvoiceNumber(): Promise<string> {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const datePrefix = `${year}${month}${day}`;
    
    try {
      const lastInvoice = await BillingModel.findOne({
        where: {
          invoiceNumber: { [Op.like]: `INV-${datePrefix}-%` }
        },
        order: [['invoiceNumber', 'DESC']]
      });

      let sequence = 1;
      if (lastInvoice && lastInvoice.invoiceNumber) {
        const parts = lastInvoice.invoiceNumber.split('-');
        if (parts.length === 3) {
          const lastSeq = parseInt(parts[2], 10);
          if (!isNaN(lastSeq)) {
            sequence = lastSeq + 1;
          }
        }
      }

      return `INV-${datePrefix}-${sequence.toString().padStart(4, '0')}`;
    } catch (error) {
      console.error('Error generating invoice number:', error);
      return `INV-${datePrefix}-${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`;
    }
  }

  /**
   * حساب إجمالي الفاتورة (تلقائياً)
   */
  private calculateTotals(items: CreateInvoiceItem[], taxRate: number = 0.15): {
    subtotal: number;
    discount: number;
    tax: number;
    total: number;
    processedItems: InvoiceItem[];
    taxes: TaxItem[];
  } {
    let subtotal = 0;
    let totalDiscount = 0;
    
    const processedItems: InvoiceItem[] = items.map((item, index) => {
      const itemDiscount = item.discount || 0;
      const itemTotal = item.quantity * item.unitPrice;
      const itemDiscountedTotal = itemTotal - itemDiscount;
      
      subtotal += itemTotal;
      totalDiscount += itemDiscount;
      
      return {
        id: uuidv4(),
        type: item.type,
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discount: itemDiscount,
        total: itemDiscountedTotal,
        referenceId: item.referenceId,
        notes: item.notes
      };
    });

    const taxAmount = (subtotal - totalDiscount) * taxRate;
    const total = (subtotal - totalDiscount) + taxAmount;

    const taxes: TaxItem[] = [{
      name: 'VAT',
      rate: taxRate * 100,
      amount: taxAmount
    }];

    return {
      subtotal,
      discount: totalDiscount,
      tax: taxAmount,
      total,
      processedItems,
      taxes
    };
  }

  /**
   * إنشاء فاتورة جديدة
   */
  async createInvoice(data: {
    patientId: string;
    doctorId?: string;
    encounterId?: string;
    appointmentId?: string;
    invoiceType: InvoiceType;
    items: CreateInvoiceItem[];
    paymentMethod?: PaymentMethod;
    dueDate?: Date;
    notes?: string;
    insuranceProvider?: string;
    insurancePolicyNumber?: string;
    taxRate?: number;
    subtotal?: number;
    discount?: number;
    tax?: number;
    total?: number;
  }, userId: string, transaction?: Transaction): Promise<BillingModel> {
    
    const {
      patientId,
      doctorId,
      encounterId,
      appointmentId,
      invoiceType,
      items,
      paymentMethod,
      dueDate,
      notes,
      insuranceProvider,
      insurancePolicyNumber,
      taxRate = 0.15,
      subtotal: providedSubtotal,
      discount: providedDiscount,
      tax: providedTax,
      total: providedTotal
    } = data;

    // التحقق من وجود المريض
    const patient = await PatientModel.findByPk(patientId);
    if (!patient) {
      throw new Error('Patient not found');
    }

    let totals;
    let processedItems: InvoiceItem[];

    // ✅ إذا تم توفير subtotal و total، استخدمها مباشرة
    if (providedSubtotal !== undefined && providedTotal !== undefined) {
      console.log('✅ Using provided totals:', { providedSubtotal, providedDiscount, providedTax, providedTotal });
      
      processedItems = items.map((item) => ({
        id: uuidv4(),
        type: item.type,
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discount: item.discount || 0,
        total: (item.quantity * item.unitPrice) - (item.discount || 0),
        referenceId: item.referenceId,
        notes: item.notes
      }));

      totals = {
        subtotal: Number(providedSubtotal) || 0,
        discount: Number(providedDiscount) || 0,
        tax: Number(providedTax) || 0,
        total: Number(providedTotal) || 0,
        processedItems: processedItems,
        taxes: (providedTax && providedTax > 0) ? [{
          name: 'VAT',
          rate: (Number(providedTax) / Number(providedSubtotal)) * 100,
          amount: Number(providedTax)
        }] : []
      };
    } else {
      // حساب المجاميع تلقائياً
      totals = this.calculateTotals(items, taxRate);
    }
    
    // إنشاء رقم فاتورة
    const invoiceNumber = await this.generateInvoiceNumber();
    
    // إنشاء ID يدوي
    const invoiceId = uuidv4();

    // تحديد حالة الفاتورة
    let status = BillingStatus.PENDING;
    if (insuranceProvider) {
      status = BillingStatus.INSURANCE_PENDING;
    }

    // ✅ تأكد من أن جميع القيم أرقام صالحة
    const safeSubtotal = Number(totals.subtotal) || 0;
    const safeDiscount = Number(totals.discount) || 0;
    const safeTax = Number(totals.tax) || 0;
    const safeTotal = Number(totals.total) || 0;
    const safeRemaining = safeTotal;

    console.log('📝 Creating invoice with data:', {
      id: invoiceId,
      invoiceNumber,
      patientId,
      subtotal: safeSubtotal,
      discount: safeDiscount,
      tax: safeTax,
      total: safeTotal,
      itemsCount: totals.processedItems.length
    });

    try {
      const invoice = await BillingModel.create({
        id: invoiceId,
        invoiceNumber,
        patientId,
        doctorId,
        encounterId,
        appointmentId,
        invoiceType,
        status,
        issueDate: new Date(),
        dueDate: dueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        subtotal: safeSubtotal,
        discount: safeDiscount,
        tax: safeTax,
        total: safeTotal,
        paidAmount: 0,
        remainingAmount: safeRemaining,
        paymentMethod,
        insuranceProvider,
        insurancePolicyNumber,
        items: totals.processedItems,
        taxes: totals.taxes,
        notes,
        createdBy: userId
      }, { transaction });

      console.log('✅ Invoice created successfully:', invoice.id);

      await AuditLogModel.create({
        userId,
        action: 'CREATE',
        entity: 'Billing',
        entityId: invoiceId,
        oldValues: null,
        newValues: { invoiceNumber, patientId, total: safeTotal }
      }, { transaction });

      return invoice;
    } catch (error) {
      console.error('❌ Sequelize error details:', error);
      throw error;
    }
  }

  /**
   * إنشاء فاتورة من استشارة
   */
  async createInvoiceFromEncounter(encounterId: string, userId: string): Promise<BillingModel> {
    const encounter = await EncounterModel.findByPk(encounterId, {
      include: ['patient', 'doctor']
    });

    if (!encounter) {
      throw new Error('Encounter not found');
    }

    const existingInvoice = await BillingModel.findOne({
      where: { encounterId }
    });

    if (existingInvoice) {
      throw new Error('Invoice already exists for this encounter');
    }

    const items: CreateInvoiceItem[] = [
      {
        type: InvoiceType.CONSULTATION,
        description: `Consultation with Dr. ${(encounter as any).doctor?.name || 'Doctor'}`,
        quantity: 1,
        unitPrice: 200,
        notes: encounter.diagnosis
      }
    ];

    return this.createInvoice({
      patientId: encounter.patientId,
      doctorId: encounter.doctorId,
      encounterId: encounter.id,
      invoiceType: InvoiceType.CONSULTATION,
      items
    }, userId);
  }

  /**
   * تسجيل الدفع
   */
  async processPayment(
    id: string, 
    data: {
      amount: number;
      paymentMethod: PaymentMethod;
      paymentReference?: string;
    },
    userId: string,
    transaction?: Transaction
  ): Promise<BillingModel> {
    
    const invoice = await BillingModel.findByPk(id);
    if (!invoice) {
      throw new Error('Invoice not found');
    }

    if (invoice.status === BillingStatus.PAID) {
      throw new Error('Invoice already paid');
    }
    if (invoice.status === BillingStatus.CANCELLED) {
      throw new Error('Invoice is cancelled');
    }
    if (invoice.status === BillingStatus.REFUNDED) {
      throw new Error('Invoice is refunded');
    }

    const oldValues = { ...invoice.toJSON() };
    const newPaidAmount = invoice.paidAmount + data.amount;
    
    let newStatus: BillingStatus = invoice.status;
    let paidAt = invoice.paidAt;

    if (newPaidAmount >= invoice.total) {
      newStatus = BillingStatus.PAID;
      paidAt = new Date();
    } else if (newPaidAmount > 0) {
      newStatus = BillingStatus.PARTIALLY_PAID;
    }

    await invoice.update({
      paidAmount: newPaidAmount,
      remainingAmount: invoice.total - newPaidAmount,
      status: newStatus,
      paymentMethod: data.paymentMethod,
      paymentReference: data.paymentReference,
      paidAt,
      updatedBy: userId
    }, { transaction });

    await AuditLogModel.create({
      userId,
      action: 'PAYMENT',
      entity: 'Billing',
      entityId: id,
      oldValues,
      newValues: { paidAmount: data.amount, status: newStatus }
    }, { transaction });

    return invoice;
  }

  /**
   * إلغاء فاتورة
   */
  async cancelInvoice(id: string, reason: string, userId: string, transaction?: Transaction): Promise<BillingModel> {
    const invoice = await BillingModel.findByPk(id);
    if (!invoice) {
      throw new Error('Invoice not found');
    }

    if (invoice.status === BillingStatus.PAID) {
      throw new Error('Cannot cancel paid invoice. Use refund instead.');
    }

    if (invoice.status === BillingStatus.CANCELLED) {
      throw new Error('Invoice already cancelled');
    }

    const oldValues = { ...invoice.toJSON() };

    await invoice.update({
      status: BillingStatus.CANCELLED,
      cancelledAt: new Date(),
      notes: invoice.notes 
        ? `${invoice.notes}\nCancelled: ${reason}`
        : `Cancelled: ${reason}`,
      updatedBy: userId
    }, { transaction });

    await AuditLogModel.create({
      userId,
      action: 'CANCEL',
      entity: 'Billing',
      entityId: id,
      oldValues,
      newValues: { status: BillingStatus.CANCELLED, reason }
    }, { transaction });

    return invoice;
  }

  /**
   * استرداد مبلغ
   */
  async refundInvoice(
    id: string, 
    data: {
      amount: number;
      reason: string;
      paymentMethod: PaymentMethod;
    },
    userId: string,
    transaction?: Transaction
  ): Promise<BillingModel> {
    
    const invoice = await BillingModel.findByPk(id);
    if (!invoice) {
      throw new Error('Invoice not found');
    }

    if (invoice.status !== BillingStatus.PAID) {
      throw new Error('Only paid invoices can be refunded');
    }

    if (data.amount > invoice.paidAmount) {
      throw new Error('Refund amount cannot exceed paid amount');
    }

    const oldValues = { ...invoice.toJSON() };
    const newPaidAmount = invoice.paidAmount - data.amount;
    
    let newStatus: BillingStatus;
    if (newPaidAmount === 0) {
      newStatus = BillingStatus.REFUNDED;
    } else {
      newStatus = BillingStatus.PARTIALLY_PAID;
    }

    await invoice.update({
      paidAmount: newPaidAmount,
      remainingAmount: invoice.total - newPaidAmount,
      status: newStatus,
      notes: invoice.notes 
        ? `${invoice.notes}\nRefund: ${data.amount} - ${data.reason}`
        : `Refund: ${data.amount} - ${data.reason}`,
      updatedBy: userId
    }, { transaction });

    await AuditLogModel.create({
      userId,
      action: 'REFUND',
      entity: 'Billing',
      entityId: id,
      oldValues,
      newValues: { refundAmount: data.amount, reason: data.reason }
    }, { transaction });

    return invoice;
  }

  /**
   * الموافقة على فاتورة تأمين
   */
  async approveInsuranceInvoice(id: string, approvalCode: string, userId: string): Promise<BillingModel> {
    const invoice = await BillingModel.findByPk(id);
    if (!invoice) {
      throw new Error('Invoice not found');
    }

    if (invoice.status !== BillingStatus.INSURANCE_PENDING) {
      throw new Error('Invoice is not pending insurance approval');
    }

    await invoice.update({
      status: BillingStatus.INSURANCE_APPROVED,
      insuranceApprovalCode: approvalCode,
      updatedBy: userId
    });

    return invoice;
  }

  /**
   * الحصول على الفواتير مع فلترة
   */
  async getInvoices(filter: BillingFilterOptions = {}) {
    const {
      patientId,
      doctorId,
      status,
      invoiceType,
      fromDate,
      toDate,
      search,
      page = 1,
      limit = 20,
      sortBy = 'issueDate',
      sortOrder = 'DESC',
      includeDeleted = false
    } = filter;

    const offset = (page - 1) * limit;
    const whereClause: any = {};

    if (patientId) whereClause.patientId = patientId;
    if (doctorId) whereClause.doctorId = doctorId;
    
    if (status) {
      if (Array.isArray(status)) {
        whereClause.status = { [Op.in]: status };
      } else {
        whereClause.status = status;
      }
    }

    if (invoiceType) {
      if (Array.isArray(invoiceType)) {
        whereClause.invoiceType = { [Op.in]: invoiceType };
      } else {
        whereClause.invoiceType = invoiceType;
      }
    }

    if (fromDate || toDate) {
      whereClause.issueDate = {};
      if (fromDate) whereClause.issueDate[Op.gte] = fromDate;
      if (toDate) whereClause.issueDate[Op.lte] = toDate;
    }

    if (search) {
      whereClause[Op.or] = [
        { invoiceNumber: { [Op.iLike]: `%${search}%` } },
        { '$patient.name$': { [Op.iLike]: `%${search}%` } }
      ];
    }

    const options: any = {
      where: whereClause,
      include: [
        {
          model: PatientModel,
          as: 'patient',
          attributes: ['id', 'name', 'medicalRecordNumber', 'phone']
        },
        {
          model: UserModel,
          as: 'doctor',
          attributes: ['id', 'name', 'specialization']
        }
      ],
      limit,
      offset,
      order: [[sortBy, sortOrder]],
      distinct: true
    };

    if (includeDeleted) {
      options.paranoid = false;
    }

    const { rows, count } = await BillingModel.findAndCountAll(options);

    return {
      data: rows,
      pagination: {
        total: count,
        page,
        limit,
        totalPages: Math.ceil(count / limit)
      }
    };
  }

  /**
   * الحصول على فاتورة بالـ ID
   */
  async getInvoiceById(id: string, includeDeleted: boolean = false): Promise<BillingModel | null> {
    const options: any = {
      include: [
        {
          model: PatientModel,
          as: 'patient',
          attributes: ['id', 'name', 'medicalRecordNumber', 'phone', 'address']
        },
        {
          model: UserModel,
          as: 'doctor',
          attributes: ['id', 'name', 'specialization']
        },
        {
          model: EncounterModel,
          as: 'encounter'
        },
        {
          model: AppointmentModel,
          as: 'appointment'
        }
      ]
    };

    if (includeDeleted) {
      options.paranoid = false;
    }

    return BillingModel.findByPk(id, options);
  }

  /**
   * الحصول على فواتير مريض
   */
  async getPatientInvoices(patientId: string, filter: BillingFilterOptions = {}): Promise<any> {
    return this.getInvoices({
      ...filter,
      patientId
    });
  }

  /**
   * الحصول على إحصائيات الفواتير
   */
  async getStatistics(filter: BillingFilterOptions = {}): Promise<BillingStats> {
    const whereClause: any = {};

    if (filter.patientId) whereClause.patientId = filter.patientId;
    if (filter.doctorId) whereClause.doctorId = filter.doctorId;
    if (filter.fromDate || filter.toDate) {
      whereClause.issueDate = {};
      if (filter.fromDate) whereClause.issueDate[Op.gte] = filter.fromDate;
      if (filter.toDate) whereClause.issueDate[Op.lte] = filter.toDate;
    }

    const totalInvoices = await BillingModel.count({ where: whereClause });
    
    const revenueResult = await BillingModel.findAll({
      where: { ...whereClause, status: { [Op.in]: [BillingStatus.PAID, BillingStatus.PARTIALLY_PAID] } },
      attributes: [
        [sequelize.fn('SUM', sequelize.col('paid_amount')), 'totalRevenue']
      ],
      raw: true
    });
    const totalRevenue = parseFloat((revenueResult[0] as any)?.totalRevenue || 0);

    const pendingResult = await BillingModel.findAll({
      where: { ...whereClause, status: { [Op.in]: [BillingStatus.PENDING, BillingStatus.PARTIALLY_PAID] } },
      attributes: [
        [sequelize.fn('SUM', sequelize.col('remaining_amount')), 'pendingPayments']
      ],
      raw: true
    });
    const pendingPayments = parseFloat((pendingResult[0] as any)?.pendingPayments || 0);

    const paidInvoices = await BillingModel.count({ 
      where: { ...whereClause, status: BillingStatus.PAID } 
    });

    const cancelledInvoices = await BillingModel.count({ 
      where: { ...whereClause, status: BillingStatus.CANCELLED } 
    });

    const avgResult = await BillingModel.findAll({
      where: whereClause,
      attributes: [
        [sequelize.fn('AVG', sequelize.col('total')), 'averageValue']
      ],
      raw: true
    });
    const averageInvoiceValue = parseFloat((avgResult[0] as any)?.averageValue || 0);

    const byStatus = await BillingModel.findAll({
      where: whereClause,
      attributes: [
        'status',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
        [sequelize.fn('SUM', sequelize.col('total')), 'amount']
      ],
      group: ['status']
    });

    const byType = await BillingModel.findAll({
      where: whereClause,
      attributes: [
        'invoiceType',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
        [sequelize.fn('SUM', sequelize.col('total')), 'amount']
      ],
      group: ['invoiceType']
    });

    const byMonth = await BillingModel.findAll({
      where: whereClause,
      attributes: [
        [sequelize.fn('DATE_TRUNC', 'month', sequelize.col('issue_date')), 'month'],
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
        [sequelize.fn('SUM', sequelize.col('total')), 'amount']
      ],
      group: [sequelize.fn('DATE_TRUNC', 'month', sequelize.col('issue_date'))],
      order: [[sequelize.fn('DATE_TRUNC', 'month', sequelize.col('issue_date')), 'DESC']],
      limit: 12
    });

    return {
      totalInvoices,
      totalRevenue,
      pendingPayments,
      paidInvoices,
      cancelledInvoices,
      averageInvoiceValue,
      byStatus: byStatus.map(item => ({
        status: item.get('status') as BillingStatus,
        count: parseInt(item.get('count') as string),
        amount: parseFloat(item.get('amount') as string)
      })),
      byType: byType.map(item => ({
        type: item.get('invoiceType') as InvoiceType,
        count: parseInt(item.get('count') as string),
        amount: parseFloat(item.get('amount') as string)
      })),
      byMonth: byMonth.map(item => ({
        month: (item.get('month') as Date).toISOString().slice(0, 7),
        count: parseInt(item.get('count') as string),
        amount: parseFloat(item.get('amount') as string)
      }))
    };
  }
}

export default new BillingService();