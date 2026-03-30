// src/modules/patients/models/patients.model.ts

import { Model, DataTypes } from 'sequelize';
import { sequelize } from '../../../database/connection.js';
import { UserModel } from '../../users/models/users.model.js';
import { EncounterModel } from '../../encounters/models/encounter.model.js';

export class PatientModel extends Model {
  // ✅ استخدام declare لمنع shadowing
  declare id: string;
  declare name: string;
  declare email: string;
  declare phone: string;
  declare address?: string;
  declare age: number;
  declare gender: string;
  declare medicalRecordNumber: string;
  declare primaryDoctorId?: string;
  declare status: string;
  declare allergies?: string[];
  declare medicalHistory?: any;
  declare createdAt: Date;
  declare updatedAt: Date;

  declare readonly primaryDoctor?: UserModel;
  declare readonly encounters?: EncounterModel[];
  declare readonly medicalRecords?: any[];

  getFullInfo() {
    return {
      id: this.id,
      name: this.name,
      email: this.email,
      phone: this.phone,
      address: this.address,
      age: this.age,
      gender: this.gender,
      medicalRecordNumber: this.medicalRecordNumber,
      primaryDoctorId: this.primaryDoctorId,
      status: this.status,
      primaryDoctor: this.primaryDoctor
    };
  }

  isActive(): boolean {
    return this.status === 'active';
  }

  hasAllergy(allergy: string): boolean {
    return this.allergies?.includes(allergy) || false;
  }
}

PatientModel.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  name: { 
    type: DataTypes.STRING, 
    allowNull: false 
  },
  email: { 
    type: DataTypes.STRING, 
    allowNull: false, 
    unique: true,
    validate: { isEmail: true }
  },
  phone: { 
    type: DataTypes.STRING,
    validate: {
      is: /^[\+]?[(]?[0-9]{1,4}[)]?[-\s\.]?[0-9]{1,4}[-\s\.]?[0-9]{1,9}$/
    }
  },
  address: { 
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'address'
  },
  age: { 
    type: DataTypes.INTEGER,
    validate: { min: 0, max: 150 }
  },
  gender: { 
    type: DataTypes.STRING,
    validate: {
      isIn: [['male', 'female', 'other']]
    }
  },
  medicalRecordNumber: { 
    type: DataTypes.STRING, 
    unique: true,
    allowNull: false,
    field: 'medical_record_number'
  },
  primaryDoctorId: { 
    type: DataTypes.UUID,
    field: 'primary_doctor_id',
    references: {
      model: 'users',
      key: 'id'
    }
  },
  status: { 
    type: DataTypes.STRING, 
    defaultValue: 'active',
    validate: {
      isIn: [['active', 'inactive', 'admitted', 'discharged']]
    }
  },
  allergies: { 
    type: DataTypes.ARRAY(DataTypes.STRING),
    defaultValue: []
  },
  medicalHistory: { 
    type: DataTypes.JSONB,
    defaultValue: {}
  }
}, {
  sequelize,
  modelName: 'patient',
  tableName: 'patients',
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['email'], unique: true },
    { fields: ['medical_record_number'], unique: true },
    { fields: ['primary_doctor_id'] },
    { fields: ['status'] }
  ]
});

PatientModel.belongsTo(UserModel, { as: 'primaryDoctor', foreignKey: 'primaryDoctorId' });
PatientModel.hasMany(EncounterModel, { as: 'encounters', foreignKey: 'patientId' });

export default PatientModel;