// src/modules/requests/models/request-tracking.model.ts

import { Model, DataTypes } from 'sequelize';
import { sequelize } from '../../../database/connection.js';

export enum RequestType {
    LAB = 'lab',
    RADIOLOGY = 'radiology',
    PRESCRIPTION = 'prescription'  // ✅ أضف هذا السطر
}

export enum RequestStatus {
    PENDING = 'pending',           // الدكتور طلب
    IN_PROGRESS = 'in_progress',    // المختبر بيشتغل
    COMPLETED = 'completed',        // النتيجة ظهرت
    REVIEWED = 'reviewed',           // الدكتور شافها
    RECEIVED = 'received',           // ✅ المريض استلم
    CANCELLED = 'cancelled'          // ✅ ملغي
}

export interface RequestTrackingAttributes {
    id: string;
    requestType: RequestType;
    requestId: string;
    patientId: string;
    requestedBy: string;
    assignedTo?: string;
    status: RequestStatus;
    resultData?: any;
    completedAt?: Date;
    reviewedAt?: Date;
    patientNotified: boolean;
    createdAt?: Date;
    updatedAt?: Date;
}

export class RequestTrackingModel extends Model<RequestTrackingAttributes> {
    public id!: string;
    public requestType!: RequestType;
    public requestId!: string;
    public patientId!: string;
    public requestedBy!: string;
    public assignedTo?: string;
    public status!: RequestStatus;
    public resultData?: any;
    public completedAt?: Date;
    public reviewedAt?: Date;
    public patientNotified!: boolean;
    public readonly createdAt!: Date;
    public readonly updatedAt!: Date;
}

RequestTrackingModel.init({
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    requestType: {
        type: DataTypes.ENUM(...Object.values(RequestType)),
        allowNull: false
    },
    requestId: {
        type: DataTypes.UUID,
        allowNull: false
    },
    patientId: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'patients', key: 'id' }
    },
    requestedBy: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' }
    },
    assignedTo: {
        type: DataTypes.UUID,
        allowNull: true,
        references: { model: 'users', key: 'id' }
    },
    status: {
        type: DataTypes.ENUM(...Object.values(RequestStatus)),
        defaultValue: RequestStatus.PENDING
    },
    resultData: {
        type: DataTypes.JSONB,
        allowNull: true
    },
    completedAt: {
        type: DataTypes.DATE,
        allowNull: true
    },
    reviewedAt: {
        type: DataTypes.DATE,
        allowNull: true
    },
    patientNotified: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
    }
}, {
    sequelize,
    modelName: 'request_tracking',
    tableName: 'request_tracking',
    timestamps: true,
    indexes: [
        { fields: ['patientId'] },
        { fields: ['requestedBy'] },
        { fields: ['assignedTo'] },
        { fields: ['status'] },
        { fields: ['requestType'] }
    ]
});

export default RequestTrackingModel;