import { Model, DataTypes } from 'sequelize';
import { sequelize } from '../../../database/connection.js';  // ✅ استيراد sequelize

export class AIAnalysis extends Model {
  public id!: string;
  public patientId!: string;
  public doctorId!: string;
  public encounterId?: string;
  public radiologyId?: string;
  public type!: string;
  public findings?: string;
  public confidence?: number;
  public status!: string;
  public doctorModifications?: string;
  public finalReport?: string;
  public approvedBy?: string;
  public approvedAt?: Date;
  public createdAt!: Date;
  public updatedAt!: Date;
}

AIAnalysis.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  patientId: { type: DataTypes.UUID, allowNull: false },
  doctorId: { type: DataTypes.UUID, allowNull: false },
  encounterId: { type: DataTypes.UUID },
  radiologyId: { type: DataTypes.UUID },
  type: { type: DataTypes.STRING, allowNull: false },
  findings: { type: DataTypes.TEXT },
  confidence: { type: DataTypes.FLOAT },
  status: { type: DataTypes.STRING, defaultValue: 'pending_review' },
  doctorModifications: { type: DataTypes.TEXT },
  finalReport: { type: DataTypes.TEXT },
  approvedBy: { type: DataTypes.UUID },
  approvedAt: { type: DataTypes.DATE }
}, {
  sequelize,  // ✅ استخدام sequelize مباشرة
  modelName: 'ai_analysis',
  tableName: 'ai_analyses',
  timestamps: true
});