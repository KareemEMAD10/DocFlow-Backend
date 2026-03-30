// src/modules/laboratory/models/lab.test.model.ts

import { Model, DataTypes } from 'sequelize';
import { sequelize } from '../../../database/connection.js';
import { v4 as uuidv4 } from 'uuid';
import { PatientModel } from '../../patients/models/patients.model.js';
import { UserModel } from '../../users/models/users.model.js';

export enum LabTestStatus {
    PENDING = 'pending',
    SAMPLE_COLLECTED = 'sample_collected',
    PROCESSING = 'processing',
    COMPLETED = 'completed',
    REVIEWED = 'reviewed',
    CANCELLED = 'cancelled'
}

export enum LabTestPriority {
    ROUTINE = 'routine',
    URGENT = 'urgent',
    STAT = 'stat'
}

export class LabTestModel extends Model {
    public id!: string;
    public patientId!: string;
    public doctorId!: string;
    public testType!: string;
    public status!: LabTestStatus;
    public priority!: LabTestPriority;
    public requestDate!: Date;
    public collectionTime?: Date;
    public completionTime?: Date;
    public sampleId?: string;
    public results?: any;
    public referenceRanges?: any;
    public abnormalFlags?: string[];
    public interpretation?: string;
    public parameters?: any;
    public notes?: string;
    public machineData?: any;
    public turnaroundTime?: number;
    public completedBy?: string;
    public reviewedBy?: string;
    public reviewedAt?: Date;
    public modificationNotes?: string;
    public createdAt!: Date;
    public updatedAt!: Date;
}

LabTestModel.init({
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    patientId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'patient_id',
        references: { model: 'patients', key: 'id' }
    },
    doctorId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'doctor_id',
        references: { model: 'users', key: 'id' }
    },
    testType: {
        type: DataTypes.STRING,
        allowNull: false,
        field: 'test_type'
    },
    status: {
        type: DataTypes.ENUM(...Object.values(LabTestStatus)),
        defaultValue: LabTestStatus.PENDING
    },
    priority: {
        type: DataTypes.ENUM(...Object.values(LabTestPriority)),
        defaultValue: LabTestPriority.ROUTINE
    },
    requestDate: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW,
        field: 'request_date'
    },
    collectionTime: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'collection_time'
    },
    completionTime: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'completion_time'
    },
    sampleId: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'sample_id'
    },
    results: {
        type: DataTypes.JSONB,
        allowNull: true
    },
    referenceRanges: {
        type: DataTypes.JSONB,
        allowNull: true,
        field: 'reference_ranges'
    },
    abnormalFlags: {
        type: DataTypes.ARRAY(DataTypes.STRING),
        allowNull: true,
        field: 'abnormal_flags'
    },
    interpretation: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    parameters: {
        type: DataTypes.JSONB,
        allowNull: true
    },
    notes: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    machineData: {
        type: DataTypes.JSONB,
        allowNull: true,
        field: 'machine_data'
    },
    turnaroundTime: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'turnaround_time'
    },
    completedBy: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'completed_by',
        references: { model: 'users', key: 'id' }
    },
    reviewedBy: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'reviewed_by',
        references: { model: 'users', key: 'id' }
    },
    reviewedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'reviewed_at'
    },
    modificationNotes: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: 'modification_notes'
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
    }
}, {
    sequelize,
    modelName: 'lab_test',
    tableName: 'lab_tests',
    timestamps: true,
    underscored: true,
    indexes: [
        { fields: ['patient_id'] },
        { fields: ['doctor_id'] },
        { fields: ['status'] },
        { fields: ['test_type'] }
    ]
});

// ==================== إضافة العلاقات ====================

LabTestModel.belongsTo(PatientModel, {
    as: 'patient',
    foreignKey: 'patientId'
});

LabTestModel.belongsTo(UserModel, {
    as: 'requestingDoctor',
    foreignKey: 'doctorId'
});

LabTestModel.belongsTo(UserModel, {
    as: 'completedByDoctor',
    foreignKey: 'completedBy'
});

LabTestModel.belongsTo(UserModel, {
    as: 'reviewedByDoctor',
    foreignKey: 'reviewedBy'
});

PatientModel.hasMany(LabTestModel, {
    as: 'labTests',
    foreignKey: 'patientId'
});

UserModel.hasMany(LabTestModel, {
    as: 'requestedLabTests',
    foreignKey: 'doctorId'
});

UserModel.hasMany(LabTestModel, {
    as: 'completedLabTests',
    foreignKey: 'completedBy'
});

UserModel.hasMany(LabTestModel, {
    as: 'reviewedLabTests',
    foreignKey: 'reviewedBy'
});

export default LabTestModel;