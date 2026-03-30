import { Model, DataTypes } from 'sequelize';
import { sequelize } from '../../../database/connection.js';

export interface SpecializationDiagnosisAttributes {
    id: string;
    specialization: string;
    diagnosisCode: string;
    diagnosisName: string;
    description?: string;
    createdBy?: string;
    createdAt?: Date;
    updatedAt?: Date;
}

export class SpecializationDiagnosisModel extends Model<SpecializationDiagnosisAttributes> {
    public id!: string;
    public specialization!: string;
    public diagnosisCode!: string;
    public diagnosisName!: string;
    public description?: string;
    public createdBy?: string;
    public readonly createdAt!: Date;
    public readonly updatedAt!: Date;
}

SpecializationDiagnosisModel.init({
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    specialization: {
        type: DataTypes.STRING(100),
        allowNull: false,
        validate: {
            isIn: [['cardiology', 'orthopedic', 'pediatrics', 'neurology', 'dermatology', 'general']]
        }
    },
    diagnosisCode: {
        type: DataTypes.STRING(20),
        allowNull: false,
        unique: true
    },
    diagnosisName: {
        type: DataTypes.STRING(200),
        allowNull: false
    },
    description: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    createdBy: {
        type: DataTypes.UUID,
        allowNull: true,
        references: { model: 'users', key: 'id' }
    }
}, {
    sequelize,
    modelName: 'specialization_diagnosis',
    tableName: 'specialization_diagnoses',
    timestamps: true,
    indexes: [
        { fields: ['specialization'] },
        { fields: ['diagnosisCode'], unique: true }
    ]
});

export default SpecializationDiagnosisModel;
