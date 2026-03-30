// src/modules/appointments/models/appointment.model.ts

import { Model, DataTypes } from 'sequelize';
import { sequelize } from '../../../database/connection.js';
import { v4 as uuidv4 } from 'uuid';
import { PatientModel } from '../../patients/models/patients.model.js';
import { UserModel } from '../../users/models/users.model.js';

// ==================== حالة الموعد ====================

export enum AppointmentStatus {
    SCHEDULED = 'scheduled',           // موعد مجدول
    CONFIRMED = 'confirmed',            // تم التأكيد
    IN_PROGRESS = 'in_progress',        // جاري الكشف
    COMPLETED = 'completed',            // تم الكشف
    CANCELLED = 'cancelled',            // ملغي
    NO_SHOW = 'no_show',                 // لم يحضر
    RESCHEDULED = 'rescheduled'          // تم إعادة الجدولة
}

// ==================== نوع الموعد ====================

export enum AppointmentType {
    REGULAR = 'regular',                 // كشف عادي
    FOLLOW_UP = 'follow_up',             // متابعة
    EMERGENCY = 'emergency',              // طارئ
    CONSULTATION = 'consultation',        // استشارة
    PROCEDURE = 'procedure',               // إجراء طبي
    VACCINATION = 'vaccination',           // تطعيم
    CHECKUP = 'checkup'                    // فحص دوري
}

// ==================== أولوية الموعد ====================

export enum AppointmentPriority {
    LOW = 'low',
    NORMAL = 'normal',
    HIGH = 'high',
    URGENT = 'urgent'
}

// ==================== طريقة الدفع ====================

export enum PaymentMethod {
    CASH = 'cash',
    CARD = 'card',
    INSURANCE = 'insurance',
    ONLINE = 'online',
    BANK_TRANSFER = 'bank_transfer'
}

// ==================== واجهة الخصائص ====================

export interface AppointmentAttributes {
    id: string;
    patientId: string;
    doctorId: string;
    department?: string;
    
    // معلومات الموعد
    appointmentDate: Date;
    startTime: Date;
    endTime: Date;
    duration: number;  // بالدقائق
    
    // الحالة والنوع
    status: AppointmentStatus;
    type: AppointmentType;
    priority: AppointmentPriority;
    
    // معلومات إضافية
    reason: string;
    symptoms?: string[];
    notes?: string;
    
    // معلومات الاتصال
    contactPhone?: string;
    contactEmail?: string;
    reminderSent: boolean;
    reminderSentAt?: Date;
    
    // معلومات الطبيب
    doctorNotes?: string;
    prescription?: string;
    
    // معلومات الدفع
    fee: number;
    paymentMethod?: PaymentMethod;
    paymentStatus: boolean;
    paymentDate?: Date;
    insuranceProvider?: string;
    insurancePolicy?: string;
    
    // معلومات الحضور
    checkInTime?: Date;
    checkOutTime?: Date;
    waitingTime?: number;  // بالدقائق
    noShowReason?: string;
    
    // إعادة الجدولة
    originalAppointmentId?: string;
    rescheduledReason?: string;
    rescheduledBy?: string;
    rescheduledAt?: Date;
    
    // للتتبع
    createdBy: string;
    updatedBy?: string;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}

// ==================== نموذج الموعد ====================

export class AppointmentModel extends Model<AppointmentAttributes> {
    public id!: string;
    public patientId!: string;
    public doctorId!: string;
    public department?: string;
    
    public appointmentDate!: Date;
    public startTime!: Date;
    public endTime!: Date;
    public duration!: number;
    
    public status!: AppointmentStatus;
    public type!: AppointmentType;
    public priority!: AppointmentPriority;
    
    public reason!: string;
    public symptoms?: string[];
    public notes?: string;
    
    public contactPhone?: string;
    public contactEmail?: string;
    public reminderSent!: boolean;
    public reminderSentAt?: Date;
    
    public doctorNotes?: string;
    public prescription?: string;
    
    public fee!: number;
    public paymentMethod?: PaymentMethod;
    public paymentStatus!: boolean;
    public paymentDate?: Date;
    public insuranceProvider?: string;
    public insurancePolicy?: string;
    
    public checkInTime?: Date;
    public checkOutTime?: Date;
    public waitingTime?: number;
    public noShowReason?: string;
    
    public originalAppointmentId?: string;
    public rescheduledReason?: string;
    public rescheduledBy?: string;
    public rescheduledAt?: Date;
    
    public createdBy!: string;
    public updatedBy?: string;
    public createdAt!: Date;
    public updatedAt!: Date;
    public deletedAt?: Date;

    // العلاقات
    public readonly patient?: PatientModel;
    public readonly doctor?: UserModel;

    // ==================== دوال المساعدة ====================

    /**
     * تأكيد الموعد
     */
    async confirm(userId: string): Promise<void> {
        this.status = AppointmentStatus.CONFIRMED;
        this.updatedBy = userId;
        await this.save();
    }

    /**
     * إلغاء الموعد
     */
    async cancel(reason: string, userId: string): Promise<void> {
        this.status = AppointmentStatus.CANCELLED;
        this.noShowReason = reason;
        this.updatedBy = userId;
        await this.save();
    }

    /**
     * تسجيل الحضور
     */
    async checkIn(userId: string): Promise<void> {
        this.checkInTime = new Date();
        this.status = AppointmentStatus.IN_PROGRESS;
        this.updatedBy = userId;
        
        // حساب وقت الانتظار
        if (this.checkInTime && this.appointmentDate) {
            const waitTime = Math.floor(
                (this.checkInTime.getTime() - this.appointmentDate.getTime()) / (1000 * 60)
            );
            this.waitingTime = waitTime > 0 ? waitTime : 0;
        }
        
        await this.save();
    }

    /**
     * تسجيل انتهاء الكشف
     */
    async checkOut(userId: string): Promise<void> {
        this.checkOutTime = new Date();
        this.status = AppointmentStatus.COMPLETED;
        this.updatedBy = userId;
        await this.save();
    }

    /**
     * إعادة جدولة الموعد
     */
    async reschedule(
        newDate: Date, 
        newStartTime: Date, 
        newEndTime: Date, 
        reason: string, 
        userId: string
    ): Promise<AppointmentModel> {
        // إنشاء موعد جديد
        const newAppointment = await AppointmentModel.create({
            id: uuidv4(),
            patientId: this.patientId,
            doctorId: this.doctorId,
            department: this.department,
            appointmentDate: newDate,
            startTime: newStartTime,
            endTime: newEndTime,
            duration: this.duration,
            status: AppointmentStatus.SCHEDULED,
            type: this.type,
            priority: this.priority,
            reason: this.reason,
            symptoms: this.symptoms,
            notes: this.notes,
            contactPhone: this.contactPhone,
            contactEmail: this.contactEmail,
            reminderSent: false,
            fee: this.fee,
            paymentMethod: this.paymentMethod,
            paymentStatus: this.paymentStatus,
            insuranceProvider: this.insuranceProvider,
            insurancePolicy: this.insurancePolicy,
            originalAppointmentId: this.id,
            rescheduledReason: reason,
            rescheduledBy: userId,
            rescheduledAt: new Date(),
            createdBy: userId
        });

        // تحديث الموعد القديم
        this.status = AppointmentStatus.RESCHEDULED;
        this.rescheduledReason = reason;
        this.rescheduledBy = userId;
        this.rescheduledAt = new Date();
        this.updatedBy = userId;
        await this.save();

        return newAppointment;
    }

    /**
     * تحديث معلومات الدفع
     */
    async updatePayment(method: PaymentMethod, userId: string): Promise<void> {
        this.paymentMethod = method;
        this.paymentStatus = true;
        this.paymentDate = new Date();
        this.updatedBy = userId;
        await this.save();
    }

    /**
     * إرسال تذكير
     */
    async markReminderSent(): Promise<void> {
        this.reminderSent = true;
        this.reminderSentAt = new Date();
        await this.save();
    }

    /**
     * هل الموعد اليوم؟
     */
    isToday(): boolean {
        const today = new Date();
        return this.appointmentDate.toDateString() === today.toDateString();
    }

    /**
     * هل الموعد في المستقبل؟
     */
    isFuture(): boolean {
        return this.appointmentDate > new Date();
    }

    /**
     * هل الموعد في الماضي؟
     */
    isPast(): boolean {
        return this.appointmentDate < new Date() && 
               this.status !== AppointmentStatus.COMPLETED;
    }

    /**
     * هل يحتاج تذكير؟
     */
    needsReminder(): boolean {
        if (this.reminderSent) return false;
        
        const now = new Date();
        const diffHours = (this.appointmentDate.getTime() - now.getTime()) / (1000 * 60 * 60);
        
        return diffHours > 0 && diffHours <= 24; // خلال 24 ساعة
    }

    /**
     * الحصول على ملخص سريع
     */
    getSummary(): any {
        return {
            id: this.id,
            patientId: this.patientId,
            doctorId: this.doctorId,
            appointmentDate: this.appointmentDate,
            startTime: this.startTime,
            endTime: this.endTime,
            status: this.status,
            type: this.type,
            reason: this.reason,
            fee: this.fee,
            paymentStatus: this.paymentStatus
        };
    }
}

// ==================== تهيئة النموذج ====================

AppointmentModel.init({
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    patientId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'patient_id', // ✅ إضافة mapping للـ underscore
        references: {
            model: 'patients',
            key: 'id'
        }
    },
    doctorId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'doctor_id', // ✅ إضافة mapping للـ underscore
        references: {
            model: 'users',
            key: 'id'
        }
    },
    department: {
        type: DataTypes.STRING,
        allowNull: true
    },
    appointmentDate: {
        type: DataTypes.DATEONLY,
        allowNull: false,
        field: 'appointment_date' // ✅ إضافة mapping للـ underscore
    },
    startTime: {
        type: DataTypes.DATE,
        allowNull: false,
        field: 'start_time' // ✅ إضافة mapping للـ underscore
    },
    endTime: {
        type: DataTypes.DATE,
        allowNull: false,
        field: 'end_time' // ✅ إضافة mapping للـ underscore
    },
    duration: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 30
    },
    status: {
        type: DataTypes.ENUM(...Object.values(AppointmentStatus)),
        defaultValue: AppointmentStatus.SCHEDULED
    },
    type: {
        type: DataTypes.ENUM(...Object.values(AppointmentType)),
        defaultValue: AppointmentType.REGULAR
    },
    priority: {
        type: DataTypes.ENUM(...Object.values(AppointmentPriority)),
        defaultValue: AppointmentPriority.NORMAL
    },
    reason: {
        type: DataTypes.TEXT,
        allowNull: false
    },
    symptoms: {
        type: DataTypes.ARRAY(DataTypes.STRING),
        allowNull: true
    },
    notes: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    contactPhone: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'contact_phone' // ✅ إضافة mapping للـ underscore
    },
    contactEmail: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'contact_email', // ✅ إضافة mapping للـ underscore
        validate: {
            isEmail: true
        }
    },
    reminderSent: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        field: 'reminder_sent' // ✅ إضافة mapping للـ underscore
    },
    reminderSentAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'reminder_sent_at' // ✅ إضافة mapping للـ underscore
    },
    doctorNotes: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: 'doctor_notes' // ✅ إضافة mapping للـ underscore
    },
    prescription: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    fee: {
        type: DataTypes.FLOAT,
        allowNull: false,
        defaultValue: 0
    },
    paymentMethod: {
        type: DataTypes.ENUM(...Object.values(PaymentMethod)),
        allowNull: true,
        field: 'payment_method' // ✅ إضافة mapping للـ underscore
    },
    paymentStatus: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        field: 'payment_status' // ✅ إضافة mapping للـ underscore
    },
    paymentDate: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'payment_date' // ✅ إضافة mapping للـ underscore
    },
    insuranceProvider: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'insurance_provider' // ✅ إضافة mapping للـ underscore
    },
    insurancePolicy: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'insurance_policy' // ✅ إضافة mapping للـ underscore
    },
    checkInTime: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'check_in_time' // ✅ إضافة mapping للـ underscore
    },
    checkOutTime: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'check_out_time' // ✅ إضافة mapping للـ underscore
    },
    waitingTime: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'waiting_time' // ✅ إضافة mapping للـ underscore
    },
    noShowReason: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: 'no_show_reason' // ✅ إضافة mapping للـ underscore
    },
    originalAppointmentId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'original_appointment_id', // ✅ إضافة mapping للـ underscore
        references: {
            model: 'appointments',
            key: 'id'
        }
    },
    rescheduledReason: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: 'rescheduled_reason' // ✅ إضافة mapping للـ underscore
    },
    rescheduledBy: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'rescheduled_by', // ✅ إضافة mapping للـ underscore
        references: {
            model: 'users',
            key: 'id'
        }
    },
    rescheduledAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'rescheduled_at' // ✅ إضافة mapping للـ underscore
    },
    createdBy: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'created_by', // ✅ إضافة mapping للـ underscore
        references: {
            model: 'users',
            key: 'id'
        }
    },
    updatedBy: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'updated_by', // ✅ إضافة mapping للـ underscore
        references: {
            model: 'users',
            key: 'id'
        }
    },
    createdAt: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW,
        field: 'created_at' // ✅ إضافة mapping للـ underscore
    },
    updatedAt: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW,
        field: 'updated_at' // ✅ إضافة mapping للـ underscore
    },
    deletedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'deleted_at' // ✅ إضافة mapping للـ underscore
    }
}, {
    sequelize,
    modelName: 'appointment',
    tableName: 'appointments',
    timestamps: true,
    paranoid: true,  // soft delete
    underscored: true, // ✅ إضافة هذا السطر المهم
    indexes: [
        { fields: ['patient_id'] },      // ✅ تم التعديل ليتوافق مع underscored
        { fields: ['doctor_id'] },       // ✅ تم التعديل ليتوافق مع underscored
        { fields: ['appointment_date'] },
        { fields: ['status'] },
        { fields: ['type'] },
        { fields: ['priority'] },
        { fields: ['patient_id', 'status'] },  // ✅ تم التعديل ليتوافق مع underscored
        { fields: ['doctor_id', 'appointment_date'] }  // ✅ تم التعديل ليتوافق مع underscored
    ]
});

// ==================== إضافة العلاقات ====================

AppointmentModel.belongsTo(PatientModel, { 
    as: 'patient', 
    foreignKey: 'patientId',
    foreignKeyConstraint: true
});

AppointmentModel.belongsTo(UserModel, { 
    as: 'doctor', 
    foreignKey: 'doctorId',
    foreignKeyConstraint: true
});

PatientModel.hasMany(AppointmentModel, { 
    as: 'appointments', 
    foreignKey: 'patientId' 
});

UserModel.hasMany(AppointmentModel, { 
    as: 'appointments', 
    foreignKey: 'doctorId' 
});

export default AppointmentModel;