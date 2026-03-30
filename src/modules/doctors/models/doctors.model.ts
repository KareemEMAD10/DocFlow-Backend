// src/modules/doctors/models/doctors.model.ts

import { Model, DataTypes } from 'sequelize';
import { sequelize } from '../../../database/connection.js';
import { UserModel } from '../../users/models/users.model.js';

export class DoctorModel extends Model {
  public id!: string;
  public userId!: string;
  public specialization!: string;
  public licenseNumber!: string;
  public yearsOfExperience!: number;
  public consultationFee!: number;
  public availability!: any;
  public status!: string;
  public createdAt!: Date;
  public updatedAt!: Date;
  
  // ✅ العلاقة مع المستخدم
  public readonly user?: UserModel;
}

DoctorModel.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  userId: { 
    type: DataTypes.UUID, 
    allowNull: false, 
    unique: true,
    field: 'user_id',  // ✅ mapping للـ underscore
    references: { 
      model: 'users', 
      key: 'id' 
    }
  },
  specialization: { 
    type: DataTypes.STRING, 
    allowNull: false 
  },
  licenseNumber: { 
    type: DataTypes.STRING, 
    allowNull: false, 
    unique: true,
    field: 'license_number'  // ✅ mapping للـ underscore
  },
  yearsOfExperience: { 
    type: DataTypes.INTEGER, 
    defaultValue: 0,
    field: 'years_of_experience'  // ✅ mapping للـ underscore
  },
  consultationFee: { 
    type: DataTypes.FLOAT, 
    defaultValue: 0,
    field: 'consultation_fee'  // ✅ mapping للـ underscore
  },
  availability: { 
    type: DataTypes.JSONB, 
    defaultValue: {} 
  },
  status: { 
    type: DataTypes.STRING, 
    defaultValue: 'active' 
  }
}, {
  sequelize,
  modelName: 'doctor',
  tableName: 'doctors',
  timestamps: true,
  underscored: true,  // ✅ استخدام underscore في أسماء الأعمدة
  indexes: [
    { fields: ['user_id'], unique: true },
    { fields: ['license_number'], unique: true },
    { fields: ['specialization'] },
    { fields: ['status'] }
  ]
});

// ✅ إضافة العلاقة بعد التهيئة
DoctorModel.belongsTo(UserModel, { 
  as: 'user', 
  foreignKey: 'userId',
  foreignKeyConstraint: true
});

UserModel.hasOne(DoctorModel, { 
  as: 'doctor', 
  foreignKey: 'userId'
});

export default DoctorModel;