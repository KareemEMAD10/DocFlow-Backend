import { Sequelize, Model, DataTypes } from 'sequelize';
import { v4 as uuidv4 } from 'uuid';
import { env } from './env';  // ✅ استيراد env من ملف env.ts

// ✅ استخدام env بدلاً من process.env
export const timeSeriesDb = new Sequelize(
  env.TS_DB_NAME || 'intelligent_hospital_ts',
  env.TS_DB_USER || 'postgres',
  env.TS_DB_PASSWORD || '12345',
  {
    host: env.TS_DB_HOST || 'localhost',
    port: env.TS_DB_PORT || 5433,
    dialect: 'postgres',
    logging: false,
    dialectOptions: {
      application_name: 'hospital_timeseries'
    }
  }
);

// نموذج العلامات الحيوية (Vital Signs)
export class VitalSign extends Model {
  public id!: string;
  public patientId!: string;
  public encounterId?: string;
  public time!: Date;
  public heartRate?: number;
  public bloodPressureSystolic?: number;
  public bloodPressureDiastolic?: number;
  public temperature?: number;
  public respirationRate?: number;
  public oxygenSaturation?: number;
  public painLevel?: number;
  public deviceId?: string;
}

VitalSign.init({
  id: { 
    type: DataTypes.UUID, 
    defaultValue: DataTypes.UUIDV4, 
    primaryKey: true 
  },
  patientId: { type: DataTypes.UUID, allowNull: false },
  encounterId: { type: DataTypes.UUID },
  time: { 
    type: DataTypes.DATE, 
    allowNull: false,
    defaultValue: DataTypes.NOW 
  },
  heartRate: { type: DataTypes.INTEGER },
  bloodPressureSystolic: { type: DataTypes.INTEGER },
  bloodPressureDiastolic: { type: DataTypes.INTEGER },
  temperature: { type: DataTypes.FLOAT },
  respirationRate: { type: DataTypes.INTEGER },
  oxygenSaturation: { type: DataTypes.FLOAT },
  painLevel: { type: DataTypes.INTEGER, validate: { min: 0, max: 10 } },
  deviceId: { type: DataTypes.STRING }
}, {
  sequelize: timeSeriesDb,
  modelName: 'vital_sign',
  tableName: 'vital_signs',
  timestamps: false
});

// نموذج نتائج المختبر الزمنية
export class LabResultTimeSeries extends Model {
  public id!: string;
  public patientId!: string;
  public testId?: string;
  public time!: Date;
  public testType!: string;
  public value!: number;
  public unit!: string;
  public isAbnormal!: boolean;
}

LabResultTimeSeries.init({
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  patientId: { type: DataTypes.UUID, allowNull: false },
  testId: { type: DataTypes.UUID },
  time: { type: DataTypes.DATE, allowNull: false },
  testType: { type: DataTypes.STRING, allowNull: false },
  value: { type: DataTypes.FLOAT, allowNull: false },
  unit: { type: DataTypes.STRING },
  isAbnormal: { type: DataTypes.BOOLEAN, defaultValue: false }
}, {
  sequelize: timeSeriesDb,
  modelName: 'lab_result_ts',
  tableName: 'lab_result_ts',
  timestamps: false
});

// نموذج إشغال الأسرة
export class BedOccupancy extends Model {
  public id!: string;
  public department!: string;
  public time!: Date;
  public totalBeds!: number;
  public occupiedBeds!: number;
  public availableBeds!: number;
  public occupancyRate!: number;
}

BedOccupancy.init({
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  department: { type: DataTypes.STRING, allowNull: false },
  time: { type: DataTypes.DATE, allowNull: false },
  totalBeds: { type: DataTypes.INTEGER, allowNull: false },
  occupiedBeds: { type: DataTypes.INTEGER, allowNull: false },
  availableBeds: { type: DataTypes.INTEGER, allowNull: false },
  occupancyRate: { 
    type: DataTypes.VIRTUAL,
    get() {
      return (this.getDataValue('occupiedBeds') / this.getDataValue('totalBeds')) * 100;
    }
  }
}, {
  sequelize: timeSeriesDb,
  modelName: 'bed_occupancy',
  tableName: 'bed_occupancies',
  timestamps: false
});

// تهيئة TimescaleDB
export const initializeTimescaleDB = async () => {
  try {
    await timeSeriesDb.authenticate();
    console.log('✅ TimescaleDB connected successfully');

    // مزامنة الجداول (فقط في development)
    if (process.env.NODE_ENV === 'development') {
      await timeSeriesDb.sync({ alter: true });
      console.log('✅ TimescaleDB tables synchronized');
    }

    // تحويل الجداول لـ hypertables
    try {
      await timeSeriesDb.query(`
        SELECT create_hypertable('vital_signs', 'time', if_not_exists => TRUE);
      `);
      await timeSeriesDb.query(`
        SELECT create_hypertable('lab_result_ts', 'time', if_not_exists => TRUE);
      `);
      await timeSeriesDb.query(`
        SELECT create_hypertable('bed_occupancies', 'time', if_not_exists => TRUE);
      `);
      console.log('✅ TimescaleDB hypertables created');
    } catch (hypertableError: any) {
      console.warn('⚠️ Hypertable creation warning (tables might already exist):', hypertableError.message);
    }

    // إنشاء indices للتسريع
    try {
      await timeSeriesDb.query(`
        CREATE INDEX IF NOT EXISTS idx_vitals_patient_time ON vital_signs (patient_id, time DESC);
      `);
      await timeSeriesDb.query(`
        CREATE INDEX IF NOT EXISTS idx_labs_patient_time ON lab_result_ts (patient_id, time DESC);
      `);
      console.log('✅ TimescaleDB indexes created');
    } catch (indexError: any) {
      console.warn('⚠️ Index creation warning:', indexError.message);
    }

  } catch (error) {
    console.error('❌ TimescaleDB initialization failed:', error);
    throw error;
  }
};

// خدمة TimescaleDB
export class TimescaleService {
  
  // إضافة علامات حيوية
  async addVitalSigns(data: Partial<VitalSign>) {
    try {
      return await VitalSign.create(data);
    } catch (error) {
      console.error('❌ Error adding vital signs:', error);
      throw error;
    }
  }

  // الحصول على آخر العلامات الحيوية لمريض
  async getLatestVitals(patientId: string, limit: number = 10) {
    try {
      return await VitalSign.findAll({
        where: { patientId },
        order: [['time', 'DESC']],
        limit
      });
    } catch (error) {
      console.error('❌ Error getting latest vitals:', error);
      return [];
    }
  }

  // متوسط العلامات الحيوية في فترة زمنية
  async getAverageVitals(patientId: string, startTime: Date, endTime: Date) {
    try {
      const result = await timeSeriesDb.query(`
        SELECT 
          AVG(heart_rate) as avg_heart_rate,
          AVG(temperature) as avg_temperature,
          AVG(oxygen_saturation) as avg_oxygen,
          MIN(heart_rate) as min_heart_rate,
          MAX(heart_rate) as max_heart_rate
        FROM vital_signs
        WHERE patient_id = :patientId
          AND time BETWEEN :startTime AND :endTime
      `, {
        replacements: { 
          patientId, 
          startTime: startTime.toISOString(), 
          endTime: endTime.toISOString() 
        }
      });

      return result[0][0];
    } catch (error) {
      console.error('❌ Error getting average vitals:', error);
      return null;
    }
  }

  // إحصائيات إشغال الأسرة
  async getOccupancyStats(department?: string, timeRange?: { start: Date; end: Date }) {
    try {
      let query = `
        SELECT 
          time_bucket('1 hour', time) as bucket,
          department,
          AVG(occupancy_rate) as avg_occupancy,
          MAX(occupancy_rate) as peak_occupancy,
          MIN(occupancy_rate) as min_occupancy
        FROM bed_occupancies
        WHERE 1=1
      `;

      const params: any = {};

      if (department) {
        query += ` AND department = :department`;
        params.department = department;
      }

      if (timeRange) {
        query += ` AND time BETWEEN :startTime AND :endTime`;
        params.startTime = timeRange.start.toISOString();
        params.endTime = timeRange.end.toISOString();
      }

      query += ` GROUP BY bucket, department ORDER BY bucket DESC`;

      const result = await timeSeriesDb.query(query, { replacements: params });
      return result[0];
    } catch (error) {
      console.error('❌ Error getting occupancy stats:', error);
      return [];
    }
  }

  // الكشف عن الأنماط الشاذة في العلامات الحيوية
  async detectAnomalies(patientId: string, timeWindow: number = 24) {
    try {
      const result = await timeSeriesDb.query(`
        WITH stats AS (
          SELECT 
            AVG(heart_rate) as avg_hr,
            STDDEV(heart_rate) as stddev_hr,
            AVG(temperature) as avg_temp,
            STDDEV(temperature) as stddev_temp
          FROM vital_signs
          WHERE patient_id = :patientId
            AND time > NOW() - INTERVAL '30 days'
        )
        SELECT 
          v.time,
          v.heart_rate,
          v.temperature,
          CASE 
            WHEN v.heart_rate > (SELECT avg_hr + 2 * stddev_hr FROM stats) 
              OR v.heart_rate < (SELECT avg_hr - 2 * stddev_hr FROM stats)
            THEN true ELSE false 
          END as is_hr_anomaly,
          CASE 
            WHEN v.temperature > (SELECT avg_temp + 2 * stddev_temp FROM stats) 
              OR v.temperature < (SELECT avg_temp - 2 * stddev_temp FROM stats)
            THEN true ELSE false 
          END as is_temp_anomaly
        FROM vital_signs v
        WHERE v.patient_id = :patientId
          AND v.time > NOW() - INTERVAL '${timeWindow} hours'
        ORDER BY v.time DESC
      `, {
        replacements: { patientId }
      });

      return result[0];
    } catch (error) {
      console.error('❌ Error detecting anomalies:', error);
      return [];
    }
  }
}

export const timescaleService = new TimescaleService();