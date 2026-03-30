import { Model, DataTypes } from 'sequelize';
import { sequelize } from '../../../database/connection.js';  // تم التعديل

export class EncounterModel extends Model {
  public id!: string;
  public patientId!: string;
  public doctorId!: string;
  public department!: string;
  public diagnosis?: string;
  public symptoms?: string[];
  public treatment?: string;
  public vitals?: any;
  public status!: string;
  public aiTreatmentPlan?: string;
  public aiPlanGeneratedAt?: Date;
  public treatmentPlanApproved!: boolean;
  public patientExplanation?: string;
  public explanationStatus?: string;
  public createdAt!: Date;
  public updatedAt!: Date;
}

EncounterModel.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  patientId: { type: DataTypes.UUID, allowNull: false },
  doctorId: { type: DataTypes.UUID, allowNull: false },
  department: { type: DataTypes.STRING },
  diagnosis: { type: DataTypes.TEXT },
  symptoms: { type: DataTypes.ARRAY(DataTypes.STRING) },
  treatment: { type: DataTypes.TEXT },
  vitals: { type: DataTypes.JSONB },
  status: { type: DataTypes.STRING, defaultValue: 'active' },
  aiTreatmentPlan: { type: DataTypes.TEXT },
  aiPlanGeneratedAt: { type: DataTypes.DATE },
  treatmentPlanApproved: { type: DataTypes.BOOLEAN, defaultValue: false },
  patientExplanation: { type: DataTypes.TEXT },
  explanationStatus: { type: DataTypes.STRING }
}, {
  sequelize: sequelize,  // تم التعديل
  modelName: 'encounter',
  tableName: 'encounters',
  timestamps: true
});