// src/modules/billing/models/billing.model.ts

import { Model, DataTypes } from 'sequelize';
import { sequelize } from '../../../database/connection.js';
import { PatientModel } from '../../patients/models/patients.model.js';
import { UserModel } from '../../users/models/users.model.js';
import { AppointmentModel } from '../../appointments/models/appointments.model.js';
import { EncounterModel } from '../../encounters/models/encounter.model.js';

export enum BillingStatus {
  PENDING = 'pending',
  PAID = 'paid',
  PARTIALLY_PAID = 'partially_paid',
  CANCELLED = 'cancelled',
  REFUNDED = 'refunded',
  INSURANCE_PENDING = 'insurance_pending',
  INSURANCE_APPROVED = 'insurance_approved',
  INSURANCE_REJECTED = 'insurance_rejected'
}

export enum PaymentMethod {
  CASH = 'cash',
  CARD = 'card',
  BANK_TRANSFER = 'bank_transfer',
  INSURANCE = 'insurance',
  ONLINE = 'online',
  CHEQUE = 'cheque'
}

export enum InvoiceType {
  CONSULTATION = 'consultation',
  LABORATORY = 'laboratory',
  RADIOLOGY = 'radiology',
  PHARMACY = 'pharmacy',
  SURGERY = 'surgery',
  ROOM = 'room',
  PACKAGE = 'package',
  OTHER = 'other'
}

export interface InvoiceItem {
  id: string;
  type: InvoiceType;
  description: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  total: number;
  referenceId?: string;
  notes?: string;
}

export interface TaxItem {
  name: string;
  rate: number;
  amount: number;
}

export class BillingModel extends Model {
  // ✅ استخدام declare لمنع shadowing
  declare id: string;
  declare invoiceNumber: string;
  declare patientId: string;
  declare doctorId?: string;
  declare encounterId?: string;
  declare appointmentId?: string;
  
  declare invoiceType: InvoiceType;
  declare status: BillingStatus;
  declare issueDate: Date;
  declare dueDate: Date;
  declare paidAt?: Date;
  declare cancelledAt?: Date;
  
  declare subtotal: number;
  declare discount: number;
  declare tax: number;
  declare total: number;
  declare paidAmount: number;
  declare remainingAmount: number;
  
  declare paymentMethod?: PaymentMethod;
  declare paymentReference?: string;
  declare insuranceProvider?: string;
  declare insurancePolicyNumber?: string;
  declare insuranceApprovalCode?: string;
  
  declare items: InvoiceItem[];
  declare taxes: TaxItem[];
  
  declare notes?: string;
  declare terms?: string;
  
  declare createdBy: string;
  declare updatedBy?: string;
  declare createdAt: Date;
  declare updatedAt: Date;
  declare deletedAt?: Date;
}

BillingModel.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  invoiceNumber: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: true,
    field: 'invoice_number'
  },
  patientId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'patient_id',
    references: { model: 'patients', key: 'id' }
  },
  doctorId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'doctor_id',
    references: { model: 'users', key: 'id' }
  },
  encounterId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'encounter_id',
    references: { model: 'encounters', key: 'id' }
  },
  appointmentId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'appointment_id',
    references: { model: 'appointments', key: 'id' }
  },
  invoiceType: {
    type: DataTypes.ENUM(...Object.values(InvoiceType)),
    allowNull: false,
    field: 'invoice_type'
  },
  status: {
    type: DataTypes.ENUM(...Object.values(BillingStatus)),
    defaultValue: BillingStatus.PENDING
  },
  issueDate: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    field: 'issue_date'
  },
  dueDate: {
    type: DataTypes.DATE,
    allowNull: false,
    field: 'due_date'
  },
  paidAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'paid_at'
  },
  cancelledAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'cancelled_at'
  },
  subtotal: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  discount: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0
  },
  tax: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0
  },
  total: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  paidAmount: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0,
    field: 'paid_amount'
  },
  remainingAmount: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0,
    field: 'remaining_amount'
  },
  paymentMethod: {
    type: DataTypes.ENUM(...Object.values(PaymentMethod)),
    allowNull: true,
    field: 'payment_method'
  },
  paymentReference: {
    type: DataTypes.STRING,
    allowNull: true,
    field: 'payment_reference'
  },
  insuranceProvider: {
    type: DataTypes.STRING,
    allowNull: true,
    field: 'insurance_provider'
  },
  insurancePolicyNumber: {
    type: DataTypes.STRING,
    allowNull: true,
    field: 'insurance_policy_number'
  },
  insuranceApprovalCode: {
    type: DataTypes.STRING,
    allowNull: true,
    field: 'insurance_approval_code'
  },
  items: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: []
  },
  taxes: {
    type: DataTypes.JSONB,
    defaultValue: []
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  terms: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  createdBy: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'created_by',
    references: { model: 'users', key: 'id' }
  },
  updatedBy: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'updated_by',
    references: { model: 'users', key: 'id' }
  },
  createdAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    field: 'created_at'
  },
  updatedAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    field: 'updated_at'
  },
  deletedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'deleted_at'
  }
}, {
  sequelize,
  modelName: 'billing',
  tableName: 'bills',
  timestamps: true,
  paranoid: true,
  underscored: true,
  hooks: {
    beforeCreate: (bill: BillingModel) => {
      console.log('🔍 beforeCreate hook - raw values:', {
        total: bill.total,
        paidAmount: bill.paidAmount,
        invoiceNumber: bill.invoiceNumber
      });
      
      if (!bill.invoiceNumber) {
        const date = new Date();
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
        bill.invoiceNumber = `INV-${year}${month}-${random}`;
        console.log('🔍 Generated invoice number:', bill.invoiceNumber);
      }
      
      const total = parseFloat(String(bill.total)) || 0;
      const paidAmount = parseFloat(String(bill.paidAmount)) || 0;
      bill.remainingAmount = total - paidAmount;
      
      console.log('🔍 after beforeCreate - remainingAmount:', bill.remainingAmount);
    },
    beforeUpdate: (bill: BillingModel) => {
      const total = parseFloat(String(bill.total)) || 0;
      const paidAmount = parseFloat(String(bill.paidAmount)) || 0;
      bill.remainingAmount = total - paidAmount;
    }
  },
  indexes: [
    { fields: ['invoice_number'], unique: true },
    { fields: ['patient_id'] },
    { fields: ['doctor_id'] },
    { fields: ['status'] },
    { fields: ['issue_date'] },
    { fields: ['patient_id', 'status'] }
  ]
});

// ==================== إضافة العلاقات ====================

BillingModel.belongsTo(PatientModel, {
    as: 'patient',
    foreignKey: 'patientId'
});

BillingModel.belongsTo(UserModel, {
    as: 'doctor',
    foreignKey: 'doctorId'
});

BillingModel.belongsTo(AppointmentModel, {
    as: 'appointment',
    foreignKey: 'appointmentId'
});

BillingModel.belongsTo(EncounterModel, {
    as: 'encounter',
    foreignKey: 'encounterId'
});

BillingModel.belongsTo(UserModel, {
    as: 'createdByUser',
    foreignKey: 'createdBy'
});

PatientModel.hasMany(BillingModel, {
    as: 'bills',
    foreignKey: 'patientId'
});

UserModel.hasMany(BillingModel, {
    as: 'doctorBills',
    foreignKey: 'doctorId'
});

AppointmentModel.hasOne(BillingModel, {
    as: 'bill',
    foreignKey: 'appointmentId'
});

EncounterModel.hasOne(BillingModel, {
    as: 'bill',
    foreignKey: 'encounterId'
});

export default BillingModel;