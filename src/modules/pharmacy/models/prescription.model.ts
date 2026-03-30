// src/modules/pharmacy/models/prescription.model.ts

import { Model, DataTypes } from 'sequelize';
import { sequelize } from '../../../database/connection.js';
import { v4 as uuidv4 } from 'uuid';
import { PatientModel } from '../../patients/models/patients.model.js';
import { UserModel } from '../../users/models/users.model.js';

// ==================== حالة الوصفة ====================

export enum PrescriptionStatus {
    DRAFT = 'draft',
    PENDING = 'pending',
    APPROVED_BY_DOCTOR = 'approved_by_doctor',
    CHECKED_SAFE = 'checked_safe',
    REQUIRES_REVIEW = 'requires_review',
    DISPENSED = 'dispensed',
    PARTIALLY_DISPENSED = 'partially_dispensed',
    CANCELLED = 'cancelled',
    EXPIRED = 'expired',
    RECEIVED = 'received'
}

// ==================== نوع الوصفة ====================

export enum PrescriptionType {
    REGULAR = 'regular',
    NARCOTIC = 'narcotic',
    ANTIBIOTIC = 'antibiotic',
    CONTROLLED = 'controlled',
    EMERGENCY = 'emergency',
    REPEAT = 'repeat'
}

// ==================== تكرار الوصفة ====================

export enum PrescriptionFrequency {
    ONCE = 'once',
    DAILY = 'daily',
    WEEKLY = 'weekly',
    MONTHLY = 'monthly',
    AS_NEEDED = 'as_needed'
}

// ==================== واجهة دواء في الوصفة ====================

export interface MedicationItem {
    id: string;
    name: string;
    genericName?: string;
    strength: string;
    form: string;
    quantity: number;
    dosage: string;
    frequency: string;
    duration: number;
    instructions?: string;
    refills?: number;
    substituteAllowed: boolean;
    route?: string;
    timing?: string[];
    warnings?: string[];
}

// ==================== واجهة الخصائص ====================

export interface PrescriptionAttributes {
    id: string;
    patientId: string;
    doctorId: string;
    pharmacistId?: string;
    encounterId?: string;
    
    prescriptionNumber: string;
    type: PrescriptionType;
    status: PrescriptionStatus;
    frequency: PrescriptionFrequency;
    
    issueDate: Date;
    expiryDate: Date;
    dispensedDate?: Date;
    
    diagnosis?: string;
    clinicalNotes?: string;
    
    medications: MedicationItem[];
    
    totalItems: number;
    dispensedItems?: number;
    
    doctorSignature?: string;
    doctorLicenseNumber?: string;
    
    pharmacistNotes?: string;
    dispensedBy?: string;
    dispensedAt?: Date;
    
    interactionWarnings?: string;
    interactionSeverity?: 'low' | 'medium' | 'high';
    checkedBy?: string;
    checkedAt?: Date;
    
    insuranceClaim?: string;
    insuranceApproved?: boolean;
    copay?: number;
    
    patientAllergies?: string[];
    patientConditions?: string[];
    currentMedications?: string[];
    
    patientConfirmedAt?: Date;
    
    createdBy: string;
    updatedBy?: string;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}

// ==================== نموذج الوصفة ====================

export class PrescriptionModel extends Model<PrescriptionAttributes> {
    public id!: string;
    public patientId!: string;
    public doctorId!: string;
    public pharmacistId?: string;
    public encounterId?: string;
    
    public prescriptionNumber!: string;
    public type!: PrescriptionType;
    public status!: PrescriptionStatus;
    public frequency!: PrescriptionFrequency;
    
    public issueDate!: Date;
    public expiryDate!: Date;
    public dispensedDate?: Date;
    
    public diagnosis?: string;
    public clinicalNotes?: string;
    
    public medications!: MedicationItem[];
    
    public totalItems!: number;
    public dispensedItems?: number;
    
    public doctorSignature?: string;
    public doctorLicenseNumber?: string;
    
    public pharmacistNotes?: string;
    public dispensedBy?: string;
    public dispensedAt?: Date;
    
    public interactionWarnings?: string;
    public interactionSeverity?: 'low' | 'medium' | 'high';
    public checkedBy?: string;
    public checkedAt?: Date;
    
    public insuranceClaim?: string;
    public insuranceApproved?: boolean;
    public copay?: number;
    
    public patientAllergies?: string[];
    public patientConditions?: string[];
    public currentMedications?: string[];
    
    public patientConfirmedAt?: Date;
    
    public createdBy!: string;
    public updatedBy?: string;
    public createdAt!: Date;
    public updatedAt!: Date;
    public deletedAt?: Date;

    /**
     * حساب إجمالي عدد الأصناف في الوصفة
     */
    calculateTotalItems(): number {
        if (!this.medications || !Array.isArray(this.medications)) {
            return 0;
        }
        return this.medications.reduce((total, med) => total + (med.quantity || 0), 0);
    }

    isValid(): boolean {
        return this.status !== PrescriptionStatus.EXPIRED && 
               this.status !== PrescriptionStatus.CANCELLED &&
               this.expiryDate > new Date();
    }

    hasNarcotics(): boolean {
        if (!this.medications || !Array.isArray(this.medications)) {
            return false;
        }
        return this.type === PrescriptionType.NARCOTIC ||
               this.medications.some(med => med.warnings?.includes('narcotic'));
    }

    async dispense(pharmacistId: string, notes?: string): Promise<void> {
        this.status = PrescriptionStatus.DISPENSED;
        this.dispensedDate = new Date();
        this.dispensedBy = pharmacistId;
        this.pharmacistNotes = notes;
        this.updatedBy = pharmacistId;
        await this.save();
    }

    async partialDispense(pharmacistId: string, itemsDispensed: number, notes?: string): Promise<void> {
        this.status = PrescriptionStatus.PARTIALLY_DISPENSED;
        this.dispensedItems = itemsDispensed;
        this.pharmacistNotes = notes;
        this.updatedBy = pharmacistId;
        await this.save();
    }

    async cancel(reason: string, userId: string): Promise<void> {
        this.status = PrescriptionStatus.CANCELLED;
        this.pharmacistNotes = reason;
        this.updatedBy = userId;
        await this.save();
    }

    async approve(userId: string): Promise<void> {
        this.status = PrescriptionStatus.APPROVED_BY_DOCTOR;
        this.updatedBy = userId;
        await this.save();
    }

    async setInteractionCheck(warnings: string, severity: 'low' | 'medium' | 'high', pharmacistId: string): Promise<void> {
        this.interactionWarnings = warnings;
        this.interactionSeverity = severity;
        this.checkedBy = pharmacistId;
        this.checkedAt = new Date();
        this.status = severity === 'high' ? PrescriptionStatus.REQUIRES_REVIEW : PrescriptionStatus.CHECKED_SAFE;
        this.updatedBy = pharmacistId;
        await this.save();
    }

    getSummary(): any {
        return {
            id: this.id,
            prescriptionNumber: this.prescriptionNumber,
            patientId: this.patientId,
            doctorId: this.doctorId,
            status: this.status,
            type: this.type,
            issueDate: this.issueDate,
            expiryDate: this.expiryDate,
            medicationCount: this.medications?.length || 0,
            totalItems: this.totalItems,
            isValid: this.isValid()
        };
    }
}

// ==================== تهيئة النموذج ====================

PrescriptionModel.init({
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    patientId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'patient_id',
        references: {
            model: 'patients',
            key: 'id'
        }
    },
    doctorId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'doctor_id',
        references: {
            model: 'users',
            key: 'id'
        }
    },
    pharmacistId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'pharmacist_id',
        references: {
            model: 'users',
            key: 'id'
        }
    },
    encounterId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'encounter_id',
        references: {
            model: 'encounters',
            key: 'id'
        }
    },
    prescriptionNumber: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
        field: 'prescription_number'
    },
    type: {
        type: DataTypes.ENUM(...Object.values(PrescriptionType)),
        defaultValue: PrescriptionType.REGULAR
    },
    status: {
        type: DataTypes.ENUM(...Object.values(PrescriptionStatus)),
        defaultValue: PrescriptionStatus.DRAFT
    },
    frequency: {
        type: DataTypes.ENUM(...Object.values(PrescriptionFrequency)),
        defaultValue: PrescriptionFrequency.ONCE
    },
    issueDate: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW,
        field: 'issue_date'
    },
    expiryDate: {
        type: DataTypes.DATE,
        allowNull: false,
        field: 'expiry_date'
    },
    dispensedDate: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'dispensed_date'
    },
    diagnosis: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    clinicalNotes: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: 'clinical_notes'
    },
    medications: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: []
    },
    totalItems: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: 'total_items'
    },
    dispensedItems: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'dispensed_items'
    },
    doctorSignature: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: 'doctor_signature'
    },
    doctorLicenseNumber: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'doctor_license_number'
    },
    pharmacistNotes: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: 'pharmacist_notes'
    },
    dispensedBy: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'dispensed_by',
        references: {
            model: 'users',
            key: 'id'
        }
    },
    dispensedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'dispensed_at'
    },
    interactionWarnings: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: 'interaction_warnings'
    },
    interactionSeverity: {
        type: DataTypes.ENUM('low', 'medium', 'high'),
        allowNull: true,
        field: 'interaction_severity'
    },
    checkedBy: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'checked_by',
        references: {
            model: 'users',
            key: 'id'
        }
    },
    checkedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'checked_at'
    },
    insuranceClaim: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'insurance_claim'
    },
    insuranceApproved: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        field: 'insurance_approved'
    },
    copay: {
        type: DataTypes.FLOAT,
        allowNull: true
    },
    patientAllergies: {
        type: DataTypes.ARRAY(DataTypes.STRING),
        allowNull: true,
        field: 'patient_allergies'
    },
    patientConditions: {
        type: DataTypes.ARRAY(DataTypes.STRING),
        allowNull: true,
        field: 'patient_conditions'
    },
    currentMedications: {
        type: DataTypes.ARRAY(DataTypes.STRING),
        allowNull: true,
        field: 'current_medications'
    },
    patientConfirmedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'patient_confirmed_at'
    },
    createdBy: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'created_by',
        references: {
            model: 'users',
            key: 'id'
        }
    },
    updatedBy: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'updated_by',
        references: {
            model: 'users',
            key: 'id'
        }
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
    modelName: 'prescription',
    tableName: 'prescriptions',
    timestamps: true,
    paranoid: true,
    underscored: true,
    hooks: {
        beforeCreate: (prescription: PrescriptionModel) => {
            if (!prescription.prescriptionNumber) {
                const timestamp = Date.now().toString(36);
                const random = Math.random().toString(36).substring(2, 7);
                prescription.prescriptionNumber = `RX-${timestamp}-${random}`.toUpperCase();
            }
            if (prescription.medications && Array.isArray(prescription.medications)) {
                prescription.totalItems = prescription.calculateTotalItems();
            } else {
                prescription.totalItems = 0;
            }
        },
        beforeUpdate: (prescription: PrescriptionModel) => {
            if (prescription.changed('medications') && 
                prescription.medications && 
                Array.isArray(prescription.medications)) {
                prescription.totalItems = prescription.calculateTotalItems();
            }
        }
    },
    indexes: [
        { fields: ['patient_id'] },
        { fields: ['doctor_id'] },
        { fields: ['pharmacist_id'] },
        { fields: ['prescription_number'], unique: true },
        { fields: ['status'] },
        { fields: ['type'] },
        { fields: ['issue_date'] },
        { fields: ['expiry_date'] },
        { fields: ['patient_id', 'status'] },
        { fields: ['doctor_id', 'status'] }
    ]
});

// ==================== إضافة العلاقات ====================

// العلاقة مع المريض
PrescriptionModel.belongsTo(PatientModel, {
    as: 'patient',
    foreignKey: 'patientId'
});

// العلاقة مع الطبيب
PrescriptionModel.belongsTo(UserModel, {
    as: 'doctor',
    foreignKey: 'doctorId'
});

// العلاقة مع الصيدلي
PrescriptionModel.belongsTo(UserModel, {
    as: 'pharmacist',
    foreignKey: 'pharmacistId'
});

// العلاقة مع الصيدلي الذي صرف الدواء (تم تغيير الاسم لتجنب التعارض)
PrescriptionModel.belongsTo(UserModel, {
    as: 'dispenser',
    foreignKey: 'dispensedBy'
});

// العلاقات العكسية من PatientModel
PatientModel.hasMany(PrescriptionModel, {
    as: 'prescriptions',
    foreignKey: 'patientId'
});

// العلاقات العكسية من UserModel (للأطباء)
UserModel.hasMany(PrescriptionModel, {
    as: 'prescriptions',
    foreignKey: 'doctorId'
});

export default PrescriptionModel;