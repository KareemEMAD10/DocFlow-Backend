// src/modules/analytics/models/analytics.model.ts

import { Model, DataTypes } from 'sequelize';
import { sequelize } from '../../../database/connection.js';

export enum ReportType {
  PATIENT = 'patient',
  DOCTOR = 'doctor',
  APPOINTMENT = 'appointment',
  REVENUE = 'revenue',
  PRESCRIPTION = 'prescription',
  LABORATORY = 'laboratory',
  RADIOLOGY = 'radiology',
  PHARMACY = 'pharmacy',
  INVENTORY = 'inventory',
  PERFORMANCE = 'performance'
}

export enum ReportFormat {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly',
  CUSTOM = 'custom'
}

export enum ReportStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed'
}

export interface ReportAttributes {
  id: string;
  name: string;
  type: ReportType;
  format: ReportFormat;
  status: ReportStatus;
  
  filters: any;
  dateRange: {
    startDate: Date;
    endDate: Date;
  };
  
  data?: any;
  summary?: any;
  charts?: any;
  
  filePath?: string;
  fileUrl?: string;
  
  recordCount: number;
  processingTime?: number;
  
  isScheduled: boolean;
  schedule?: string;
  lastRunAt?: Date;
  nextRunAt?: Date;
  
  sharedWith?: string[];
  isPublic: boolean;
  
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

export class AnalyticsReportModel extends Model<ReportAttributes> {
  public id!: string;
  public name!: string;
  public type!: ReportType;
  public format!: ReportFormat;
  public status!: ReportStatus;
  public filters!: any;
  public dateRange!: { startDate: Date; endDate: Date };
  public data?: any;
  public summary?: any;
  public charts?: any;
  public filePath?: string;
  public fileUrl?: string;
  public recordCount!: number;
  public processingTime?: number;
  public isScheduled!: boolean;
  public schedule?: string;
  public lastRunAt?: Date;
  public nextRunAt?: Date;
  public sharedWith?: string[];
  public isPublic!: boolean;
  public createdBy!: string;
  public createdAt!: Date;
  public updatedAt!: Date;
  public deletedAt?: Date;

  async updateStatus(status: ReportStatus, data?: any): Promise<void> {
    this.status = status;
    if (data) {
      this.data = data;
      this.recordCount = Array.isArray(data) ? data.length : 0;
    }
    if (status === ReportStatus.COMPLETED) {
      this.processingTime = (new Date().getTime() - this.createdAt.getTime()) / 1000;
    }
    await this.save();
  }

  async setResults(data: any, summary?: any, charts?: any): Promise<void> {
    this.data = data;
    this.summary = summary;
    this.charts = charts;
    this.recordCount = Array.isArray(data) ? data.length : 0;
    this.status = ReportStatus.COMPLETED;
    this.processingTime = (new Date().getTime() - this.createdAt.getTime()) / 1000;
    await this.save();
  }

  async shareWith(userIds: string[]): Promise<void> {
    this.sharedWith = [...(this.sharedWith || []), ...userIds];
    await this.save();
  }

  async unshareFrom(userId: string): Promise<void> {
    this.sharedWith = (this.sharedWith || []).filter(id => id !== userId);
    await this.save();
  }

  async scheduleReport(cronExpression: string): Promise<void> {
    this.isScheduled = true;
    this.schedule = cronExpression;
    await this.save();
  }

  async unscheduleReport(): Promise<void> {
    this.isScheduled = false;
    this.schedule = undefined;
    this.nextRunAt = undefined;
    await this.save();
  }

  async updateNextRun(nextRun: Date): Promise<void> {
    this.nextRunAt = nextRun;
    await this.save();
  }

  canAccess(userId: string, userRole: string): boolean {
    if (userRole === 'ADMIN') return true;
    if (this.isPublic) return true;
    if (this.createdBy === userId) return true;
    if (this.sharedWith?.includes(userId)) return true;
    return false;
  }

  getSummary(): any {
    return {
      id: this.id,
      name: this.name,
      type: this.type,
      format: this.format,
      status: this.status,
      recordCount: this.recordCount,
      createdAt: this.createdAt,
      createdBy: this.createdBy
    };
  }
}

AnalyticsReportModel.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true
    },
    name: {
      type: DataTypes.STRING(200),
      allowNull: false
    },
    type: {
      type: DataTypes.ENUM(...Object.values(ReportType)),
      allowNull: false
    },
    format: {
      type: DataTypes.ENUM(...Object.values(ReportFormat)),
      allowNull: false,
      defaultValue: ReportFormat.MONTHLY
    },
    status: {
      type: DataTypes.ENUM(...Object.values(ReportStatus)),
      defaultValue: ReportStatus.PENDING
    },
    filters: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: {}
    },
    dateRange: {
      type: DataTypes.JSONB,
      allowNull: false
    },
    data: {
      type: DataTypes.JSONB,
      allowNull: true
    },
    summary: {
      type: DataTypes.JSONB,
      allowNull: true
    },
    charts: {
      type: DataTypes.JSONB,
      allowNull: true
    },
    filePath: {
      type: DataTypes.STRING,
      allowNull: true,
      field: 'file_path' // ✅ إضافة mapping
    },
    fileUrl: {
      type: DataTypes.STRING,
      allowNull: true,
      field: 'file_url' // ✅ إضافة mapping
    },
    recordCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      field: 'record_count' // ✅ إضافة mapping
    },
    processingTime: {
      type: DataTypes.FLOAT,
      allowNull: true,
      field: 'processing_time' // ✅ إضافة mapping
    },
    isScheduled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'is_scheduled' // ✅ إضافة mapping
    },
    schedule: {
      type: DataTypes.STRING,
      allowNull: true
    },
    lastRunAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'last_run_at' // ✅ إضافة mapping
    },
    nextRunAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'next_run_at' // ✅ إضافة mapping
    },
    sharedWith: {
      type: DataTypes.ARRAY(DataTypes.UUID),
      allowNull: true,
      defaultValue: [],
      field: 'shared_with' // ✅ إضافة mapping
    },
    isPublic: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'is_public' // ✅ إضافة mapping
    },
    createdBy: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'created_by', // ✅ إضافة mapping
      references: {
        model: 'users',
        key: 'id'
      }
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: 'created_at' // ✅ إضافة mapping
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: 'updated_at' // ✅ إضافة mapping
    },
    deletedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'deleted_at' // ✅ إضافة mapping
    }
  },
  {
    sequelize,
    modelName: 'analytics_report',
    tableName: 'analytics_reports',
    timestamps: true,
    paranoid: true,
    underscored: true, // ✅ إضافة هذا السطر المهم
    indexes: [
      { fields: ['type'] },
      { fields: ['status'] },
      { fields: ['created_by'] }, // ✅ تم التعديل
      { fields: ['created_at'] }   // ✅ تم التعديل
    ]
  }
);

export default AnalyticsReportModel;