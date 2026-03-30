// src/modules/radiology/models/radiology.model.ts

import { Model, DataTypes } from 'sequelize';
import { sequelize } from '../../../database/connection.js';
import { v4 as uuidv4 } from 'uuid';
import { PatientModel } from '../../patients/models/patients.model.js';
import { UserModel } from '../../users/models/users.model.js';

// ==================== أنواع الأشعة ====================

export enum RadiologyType {
    X_RAY = 'x_ray',
    CT_SCAN = 'ct_scan',
    MRI = 'mri',
    ULTRASOUND = 'ultrasound',
    MAMMOGRAM = 'mammogram',
    DEXA = 'dexa',
    FLUOROSCOPY = 'fluoroscopy',
    PET_SCAN = 'pet_scan',
    ANGIOGRAPHY = 'angiography'
}

// ==================== حالة طلب الأشعة ====================

export enum RadiologyStatus {
    PENDING = 'pending',
    SCHEDULED = 'scheduled',
    IN_PROGRESS = 'in_progress',
    COMPLETED = 'completed',
    ANALYZING = 'analyzing',
    ANALYZED = 'analyzed',
    REVIEWED = 'reviewed',
    APPROVED = 'approved',
    REJECTED = 'rejected',
    CANCELLED = 'cancelled'
}

// ==================== أولوية الطلب ====================

export enum RadiologyPriority {
    ROUTINE = 'routine',
    URGENT = 'urgent',
    EMERGENCY = 'emergency'
}

// ==================== واجهة الخصائص ====================

export interface RadiologyAttributes {
    id: string;
    patientId: string;
    doctorId: string;
    radiologistId?: string;
    type: RadiologyType;
    status: RadiologyStatus;
    priority: RadiologyPriority;
    
    requestDate: Date;
    scheduledDate?: Date;
    completionDate?: Date;
    
    clinicalHistory?: string;
    symptoms?: string[];
    reasonForExam: string;
    region: string;
    
    imagePath?: string;
    imageUrls?: string[];
    dicomMetadata?: any;
    
    aiAnalysis?: string;
    aiConfidence?: number;
    aiWarnings?: string[];
    aiStatus?: string;
    aiAnalyzedAt?: Date;
    
    findings?: string;
    impression?: string;
    recommendations?: string;
    finalReport?: string;
    aiModifications?: string;
    
    reportReady: boolean;
    reportGeneratedAt?: Date;
    
    isApproved: boolean;
    approvedBy?: string;
    approvedAt?: Date;
    
    createdBy: string;
    updatedBy?: string;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}

// ==================== نموذج الأشعة ====================

export class RadiologyModel extends Model<RadiologyAttributes> {
    public id!: string;
    public patientId!: string;
    public doctorId!: string;
    public radiologistId?: string;
    public type!: RadiologyType;
    public status!: RadiologyStatus;
    public priority!: RadiologyPriority;
    
    public requestDate!: Date;
    public scheduledDate?: Date;
    public completionDate?: Date;
    
    public clinicalHistory?: string;
    public symptoms?: string[];
    public reasonForExam!: string;
    public region!: string;
    
    public imagePath?: string;
    public imageUrls?: string[];
    public dicomMetadata?: any;
    
    public aiAnalysis?: string;
    public aiConfidence?: number;
    public aiWarnings?: string[];
    public aiStatus?: string;
    public aiAnalyzedAt?: Date;
    
    public findings?: string;
    public impression?: string;
    public recommendations?: string;
    public finalReport?: string;
    public aiModifications?: string;
    
    public reportReady!: boolean;
    public reportGeneratedAt?: Date;
    
    public isApproved!: boolean;
    public approvedBy?: string;
    public approvedAt?: Date;
    
    public createdBy!: string;
    public updatedBy?: string;
    public createdAt!: Date;
    public updatedAt!: Date;
    public deletedAt?: Date;

    async updateStatus(newStatus: RadiologyStatus, userId: string): Promise<void> {
        this.status = newStatus;
        this.updatedBy = userId;
        
        if (newStatus === RadiologyStatus.COMPLETED) {
            this.completionDate = new Date();
        }
        
        await this.save();
    }

    async assignRadiologist(radiologistId: string, userId: string): Promise<void> {
        this.radiologistId = radiologistId;
        this.status = RadiologyStatus.SCHEDULED;
        this.updatedBy = userId;
        await this.save();
    }

    async setAIAnalysis(analysis: string, confidence: number, warnings?: string[]): Promise<void> {
        this.aiAnalysis = analysis;
        this.aiConfidence = confidence;
        this.aiWarnings = warnings;
        this.aiStatus = 'completed';
        this.aiAnalyzedAt = new Date();
        this.status = RadiologyStatus.ANALYZED;
        await this.save();
    }

    async approveReport(doctorId: string, modifications?: string): Promise<void> {
        this.isApproved = true;
        this.approvedBy = doctorId;
        this.approvedAt = new Date();
        this.status = RadiologyStatus.APPROVED;
        if (modifications) {
            this.aiModifications = modifications;
        }
        await this.save();
    }

    async generateFinalReport(doctorId: string, report: string): Promise<void> {
        this.finalReport = report;
        this.reportReady = true;
        this.reportGeneratedAt = new Date();
        this.updatedBy = doctorId;
        this.status = RadiologyStatus.REVIEWED;
        await this.save();
    }

    isReportReady(): boolean {
        return this.reportReady && this.finalReport !== undefined;
    }

    needsReview(): boolean {
        return this.status === RadiologyStatus.ANALYZED || 
               (this.aiAnalysis !== undefined && !this.isApproved);
    }

    getSummary(): any {
        return {
            id: this.id,
            patientId: this.patientId,
            type: this.type,
            status: this.status,
            priority: this.priority,
            region: this.region,
            requestDate: this.requestDate,
            reportReady: this.reportReady
        };
    }
}

// ==================== تهيئة النموذج ====================

RadiologyModel.init({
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
    radiologistId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'radiologist_id',
        references: {
            model: 'users',
            key: 'id'
        }
    },
    type: {
        type: DataTypes.ENUM(...Object.values(RadiologyType)),
        allowNull: false
    },
    status: {
        type: DataTypes.ENUM(...Object.values(RadiologyStatus)),
        defaultValue: RadiologyStatus.PENDING
    },
    priority: {
        type: DataTypes.ENUM(...Object.values(RadiologyPriority)),
        defaultValue: RadiologyPriority.ROUTINE
    },
    requestDate: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW,
        field: 'request_date'
    },
    scheduledDate: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'scheduled_date'
    },
    completionDate: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'completion_date'
    },
    clinicalHistory: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: 'clinical_history'
    },
    symptoms: {
        type: DataTypes.ARRAY(DataTypes.STRING),
        allowNull: true
    },
    reasonForExam: {
        type: DataTypes.TEXT,
        allowNull: false,
        field: 'reason_for_exam'
    },
    region: {
        type: DataTypes.STRING,
        allowNull: false
    },
    imagePath: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'image_path'
    },
    imageUrls: {
        type: DataTypes.ARRAY(DataTypes.STRING),
        allowNull: true,
        field: 'image_urls'
    },
    dicomMetadata: {
        type: DataTypes.JSONB,
        allowNull: true,
        field: 'dicom_metadata'
    },
    aiAnalysis: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: 'ai_analysis'
    },
    aiConfidence: {
        type: DataTypes.FLOAT,
        allowNull: true,
        field: 'ai_confidence',
        validate: {
            min: 0,
            max: 1
        }
    },
    aiWarnings: {
        type: DataTypes.ARRAY(DataTypes.STRING),
        allowNull: true,
        field: 'ai_warnings'
    },
    aiStatus: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'ai_status'
    },
    aiAnalyzedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'ai_analyzed_at'
    },
    findings: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    impression: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    recommendations: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    finalReport: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: 'final_report'
    },
    aiModifications: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: 'ai_modifications'
    },
    reportReady: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        field: 'report_ready'
    },
    reportGeneratedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'report_generated_at'
    },
    isApproved: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        field: 'is_approved'
    },
    approvedBy: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'approved_by',
        references: {
            model: 'users',
            key: 'id'
        }
    },
    approvedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'approved_at'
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
    modelName: 'radiology',
    tableName: 'radiology_requests',
    timestamps: true,
    paranoid: true,
    underscored: true,
    indexes: [
        { fields: ['patient_id'] },
        { fields: ['doctor_id'] },
        { fields: ['radiologist_id'] },
        { fields: ['status'] },
        { fields: ['priority'] },
        { fields: ['type'] },
        { fields: ['request_date'] },
        { fields: ['patient_id', 'status'] }
    ]
});

// ==================== إضافة العلاقات ====================

RadiologyModel.belongsTo(PatientModel, {
    as: 'patient',
    foreignKey: 'patientId'
});

RadiologyModel.belongsTo(UserModel, {
    as: 'requestingDoctor',
    foreignKey: 'doctorId'
});

RadiologyModel.belongsTo(UserModel, {
    as: 'radiologist',
    foreignKey: 'radiologistId'
});

RadiologyModel.belongsTo(UserModel, {
    as: 'approvedByDoctor',
    foreignKey: 'approvedBy'
});

PatientModel.hasMany(RadiologyModel, {
    as: 'radiologyRequests',
    foreignKey: 'patientId'
});

UserModel.hasMany(RadiologyModel, {
    as: 'requestedRadiology',
    foreignKey: 'doctorId'
});

UserModel.hasMany(RadiologyModel, {
    as: 'performedRadiology',
    foreignKey: 'radiologistId'
});

UserModel.hasMany(RadiologyModel, {
    as: 'approvedRadiology',
    foreignKey: 'approvedBy'
});

export default RadiologyModel;