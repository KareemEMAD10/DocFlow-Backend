// src/modules/system/models/system.config.model.ts

import { Model, DataTypes } from 'sequelize';
import { sequelize } from '../../../database/connection.js';

export class SystemConfigModel extends Model {
  public id!: string;
  public type!: string;
  public name!: string;
  public description!: string;
  public enabled!: boolean;
  public settings!: any;
  public createdAt!: Date;
  public updatedAt!: Date;
}

SystemConfigModel.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  type: { type: DataTypes.STRING, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT },
  enabled: { type: DataTypes.BOOLEAN, defaultValue: true },
  settings: { type: DataTypes.JSONB, defaultValue: {} }
}, {
  sequelize,
  modelName: 'system_config',
  tableName: 'system_configs',
  timestamps: true
});

export default SystemConfigModel;