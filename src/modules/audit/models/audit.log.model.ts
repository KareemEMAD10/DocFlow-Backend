// src/modules/audit/models/audit.log.model.ts

import { Model, DataTypes } from 'sequelize';
import { sequelize } from '../../../database/connection.js';

export class AuditLogModel extends Model {
  // ✅ استخدام declare لمنع shadowing مع Sequelize
  declare id: string;          // UUID
  declare userId: string;       // UUID
  declare action: string;
  declare entity: string;
  declare entityId: string;     // UUID
  declare oldValues?: object;
  declare newValues?: object;
  declare ipAddress: string;
  declare userAgent: string;
  declare createdAt: Date;
}

AuditLogModel.init({
  id: { 
    type: DataTypes.UUID, 
    defaultValue: DataTypes.UUIDV4, 
    primaryKey: true 
  },
  userId: { 
    type: DataTypes.UUID, 
    allowNull: false,
    field: 'user_id'
  },
  action: { 
    type: DataTypes.STRING, 
    allowNull: false 
  },
  entity: { 
    type: DataTypes.STRING, 
    allowNull: false 
  },
  entityId: { 
    type: DataTypes.UUID, 
    allowNull: false,
    field: 'entity_id'
  },
  oldValues: { 
    type: DataTypes.JSON,
    field: 'old_values'
  },
  newValues: { 
    type: DataTypes.JSON,
    field: 'new_values'
  },
  ipAddress: { 
    type: DataTypes.STRING,
    field: 'ip_address'
  },
  userAgent: { 
    type: DataTypes.TEXT,
    field: 'user_agent'
  },
  createdAt: { 
    type: DataTypes.DATE, 
    defaultValue: DataTypes.NOW,
    field: 'created_at'
  }
}, {
  sequelize,
  modelName: 'audit_log',
  tableName: 'audit_logs',
  timestamps: false,
  underscored: true
});

export default AuditLogModel;