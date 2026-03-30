// src/modules/medical_records/models/medical_record.model.ts

import { Model, DataTypes, Optional } from 'sequelize';
import { sequelize } from '../../../database/connection';
import { v4 as uuidv4 } from 'uuid';
import { PatientModel } from '../../patients/models/patients.model';
import { UserModel } from '../../users/models/users.model';
import { EncounterModel } from '../../encounters/models/encounter.model';

// أنواع السجلات الطبية
export enum MedicalRecordType {
    DIAGNOSIS = 'diagnosis',
    TREATMENT = 'treatment',
    PRESCRIPTION = 'prescription',
    LAB_RESULT = 'lab_result',
    RADIOLOGY = 'radiology',
    SURGERY = 'surgery',
    VACCINATION = 'vaccination',
    ALLERGY = 'allergy',
    CHRONIC_CONDITION = 'chronic_condition',
    FAMILY_HISTORY = 'family_history',
    SOCIAL_HISTORY = 'social_history',
    PHYSICAL_EXAM = 'physical_exam',
    PROGRESS_NOTE = 'progress_note',
    DISCHARGE_SUMMARY = 'discharge_summary',
    CONSULTATION = 'consultation',
    EMERGENCY = 'emergency'
}

// مستوى السرية
export enum RecordConfidentiality {
    NORMAL = 'normal',
    SENSITIVE = 'sensitive',
    CONFIDENTIAL = 'confidential',
    RESTRICTED = 'restricted'
}

// حالة السجل
export enum RecordStatus {
    DRAFT = 'draft',
    FINAL = 'final',
    AMENDED = 'amended',
    CORRECTED = 'corrected',
    VOIDED = 'voided',
    ENTERED_IN_ERROR = 'entered_in_error'
}

// واجهة الخصائص
export interface MedicalRecordAttributes {
    id: string;
    patientId: string;
    encounterId?: string;
    doctorId: string;
    type: MedicalRecordType;
    title: string;
    description: string;
    content: any;
    attachments?: string[];
    diagnosis?: string[];
    medications?: any[];
    procedures?: string[];
    vitalSigns?: any;
    labResults?: any;
    radiologyResults?: any;
    
    recordDate: Date;
    effectiveDate?: Date;
    expiryDate?: Date;
    
    confidentiality: RecordConfidentiality;
    status: RecordStatus;
    
    isSigned: boolean;
    signedBy?: string;
    signedAt?: Date;
    
    version: number;
    previousVersionId?: string;
    amendmentReason?: string;
    
    source: 'manual' | 'ai_generated' | 'imported' | 'lab_interface' | 'radiology_interface';
    aiGenerated?: boolean;
    aiReviewed?: boolean;
    aiConfidence?: number;
    
    createdBy: string;
    updatedBy?: string;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}

export interface MedicalRecordCreationAttributes extends Optional<MedicalRecordAttributes, 
    'id' | 'version' | 'isSigned' | 'status' | 'confidentiality' | 'recordDate' | 'createdAt' | 'updatedAt' | 'attachments'
> {}

export class MedicalRecordModel extends Model<MedicalRecordAttributes, MedicalRecordCreationAttributes> {
    public id!: string;
    public patientId!: string;
    public encounterId?: string;
    public doctorId!: string;
    public type!: MedicalRecordType;
    public title!: string;
    public description!: string;
    public content!: any;
    public attachments?: string[];
    public diagnosis?: string[];
    public medications?: any[];
    public procedures?: string[];
    public vitalSigns?: any;
    public labResults?: any;
    public radiologyResults?: any;
    
    public recordDate!: Date;
    public effectiveDate?: Date;
    public expiryDate?: Date;
    
    public confidentiality!: RecordConfidentiality;
    public status!: RecordStatus;
    
    public isSigned!: boolean;
    public signedBy?: string;
    public signedAt?: Date;
    
    public version!: number;
    public previousVersionId?: string;
    public amendmentReason?: string;
    
    public source!: 'manual' | 'ai_generated' | 'imported' | 'lab_interface' | 'radiology_interface';
    public aiGenerated!: boolean;
    public aiReviewed?: boolean;
    public aiConfidence?: number;
    
    public createdBy!: string;
    public updatedBy?: string;
    public createdAt!: Date;
    public updatedAt!: Date;
    public deletedAt?: Date;

    public readonly patient?: PatientModel;
    public readonly doctor?: UserModel;
    public readonly encounter?: EncounterModel;
    public readonly signedByUser?: UserModel;
    public readonly createdByUser?: UserModel;
    public readonly updatedByUser?: UserModel;

    public async sign(doctorId: string): Promise<void> {
        this.isSigned = true;
        this.signedBy = doctorId;
        this.signedAt = new Date();
        this.status = RecordStatus.FINAL;
        await this.save();
    }

    public async amend(content: any, reason: string, doctorId: string): Promise<MedicalRecordModel> {
        const newRecord = await MedicalRecordModel.create({
            ...this.toJSON(),
            id: uuidv4(),
            version: this.version + 1,
            previousVersionId: this.id,
            amendmentReason: reason,
            content,
            status: RecordStatus.AMENDED,
            isSigned: false,
            createdBy: doctorId
        });

        this.status = RecordStatus.AMENDED;
        await this.save();

        return newRecord;
    }

    public async correct(content: any, reason: string, doctorId: string): Promise<MedicalRecordModel> {
        const newRecord = await MedicalRecordModel.create({
            ...this.toJSON(),
            id: uuidv4(),
            version: this.version + 1,
            previousVersionId: this.id,
            amendmentReason: `تصحيح: ${reason}`,
            content,
            status: RecordStatus.CORRECTED,
            isSigned: false,
            createdBy: doctorId
        });

        this.status = RecordStatus.CORRECTED;
        await this.save();

        return newRecord;
    }

    public async void(reason: string, doctorId: string): Promise<void> {
        this.status = RecordStatus.VOIDED;
        this.amendmentReason = `إلغاء: ${reason}`;
        this.updatedBy = doctorId;
        await this.save();
    }

    public getSummary(): string {
        return `${this.type}: ${this.title} - ${this.description.substring(0, 100)}...`;
    }

    public isConfidential(): boolean {
        return [RecordConfidentiality.CONFIDENTIAL, RecordConfidentiality.RESTRICTED].includes(this.confidentiality);
    }

    public isActive(): boolean {
        return this.status === RecordStatus.FINAL && 
               (!this.expiryDate || this.expiryDate > new Date());
    }
}

MedicalRecordModel.init({
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    patientId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'patient_id', // ✅ إضافة mapping
        references: {
            model: 'patients',
            key: 'id'
        }
    },
    encounterId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'encounter_id', // ✅ إضافة mapping
        references: {
            model: 'encounters',
            key: 'id'
        }
    },
    doctorId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'doctor_id', // ✅ إضافة mapping
        references: {
            model: 'users',
            key: 'id'
        }
    },
    type: {
        type: DataTypes.ENUM(...Object.values(MedicalRecordType)),
        allowNull: false
    },
    title: {
        type: DataTypes.STRING(200),
        allowNull: false
    },
    description: {
        type: DataTypes.TEXT,
        allowNull: false
    },
    content: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: {}
    },
    attachments: {
        type: DataTypes.ARRAY(DataTypes.STRING),
        allowNull: true
    },
    diagnosis: {
        type: DataTypes.ARRAY(DataTypes.STRING),
        allowNull: true
    },
    medications: {
        type: DataTypes.JSONB,
        allowNull: true
    },
    procedures: {
        type: DataTypes.ARRAY(DataTypes.STRING),
        allowNull: true
    },
    vitalSigns: {
        type: DataTypes.JSONB,
        allowNull: true
    },
    labResults: {
        type: DataTypes.JSONB,
        allowNull: true
    },
    radiologyResults: {
        type: DataTypes.JSONB,
        allowNull: true
    },
    recordDate: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
        field: 'record_date' // ✅ إضافة mapping
    },
    effectiveDate: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'effective_date' // ✅ إضافة mapping
    },
    expiryDate: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'expiry_date' // ✅ إضافة mapping
    },
    confidentiality: {
        type: DataTypes.ENUM(...Object.values(RecordConfidentiality)),
        allowNull: false,
        defaultValue: RecordConfidentiality.NORMAL
    },
    status: {
        type: DataTypes.ENUM(...Object.values(RecordStatus)),
        allowNull: false,
        defaultValue: RecordStatus.DRAFT
    },
    isSigned: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
        field: 'is_signed' // ✅ إضافة mapping
    },
    signedBy: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'signed_by', // ✅ إضافة mapping
        references: {
            model: 'users',
            key: 'id'
        }
    },
    signedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'signed_at' // ✅ إضافة mapping
    },
    version: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1
    },
    previousVersionId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'previous_version_id', // ✅ إضافة mapping
        references: {
            model: 'medical_records',
            key: 'id'
        }
    },
    amendmentReason: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: 'amendment_reason' // ✅ إضافة mapping
    },
    source: {
        type: DataTypes.ENUM('manual', 'ai_generated', 'imported', 'lab_interface', 'radiology_interface'),
        allowNull: false,
        defaultValue: 'manual'
    },
    aiGenerated: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
        field: 'ai_generated' // ✅ إضافة mapping
    },
    aiReviewed: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        field: 'ai_reviewed' // ✅ إضافة mapping
    },
    aiConfidence: {
        type: DataTypes.FLOAT,
        allowNull: true,
        field: 'ai_confidence', // ✅ إضافة mapping
        validate: { min: 0, max: 1 }
    },
    createdBy: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'created_by', // ✅ إضافة mapping
        references: {
            model: 'users',
            key: 'id'
        }
    },
    updatedBy: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'updated_by', // ✅ إضافة mapping
        references: {
            model: 'users',
            key: 'id'
        }
    },
    createdAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
        field: 'created_at' // ✅ إضافة mapping
    },
    updatedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
        field: 'updated_at' // ✅ إضافة mapping
    },
    deletedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'deleted_at' // ✅ إضافة mapping
    }
}, {
    sequelize,
    modelName: 'medical_record',
    tableName: 'medical_records',
    timestamps: true,
    paranoid: true,
    underscored: true, // ✅ إضافة هذا السطر المهم
    indexes: [
        { fields: ['patient_id'] },      // ✅ تم التعديل
        { fields: ['doctor_id'] },       // ✅ تم التعديل
        { fields: ['encounter_id'] },    // ✅ تم التعديل
        { fields: ['type'] },
        { fields: ['status'] },
        { fields: ['record_date'] },     // ✅ تم التعديل
        { fields: ['patient_id', 'type'] },      // ✅ تم التعديل
        { fields: ['patient_id', 'record_date'] } // ✅ تم التعديل
    ]
});