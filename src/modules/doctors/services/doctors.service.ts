// src/modules/doctors/services/doctors.service.ts

import { DoctorModel } from '../models/doctors.model.js';
import { UserModel } from '../../users/models/users.model.js';
import { PatientModel } from '../../patients/models/patients.model.js';
import { AppointmentModel, AppointmentStatus } from '../../appointments/models/appointments.model.js';
import { MedicalRecordModel } from '../../medical_records/models/medical_record.model.js';
import { Op, Sequelize, Transaction } from 'sequelize';
import { sequelize } from '../../../database/connection.js';
import { v4 as uuidv4 } from 'uuid';
import { NotificationService } from '../../../services/notification.service.js';

export interface DoctorFilterOptions {
    specialization?: string | string[];
    status?: string | string[];
    search?: string;
    minExperience?: number;
    maxFee?: number;
    available?: boolean;
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: 'ASC' | 'DESC';
}

export interface DoctorStats {
    total: number;
    active: number;
    inactive: number;
    onLeave: number;
    bySpecialization: Array<{ specialization: string; count: number }>;
    averagePatientsPerDoctor: number;
    totalAppointments: number;
    completedAppointments: number;
    pendingAppointments: number;
}

export interface AvailabilitySlot {
    day: string; // 'monday', 'tuesday', etc.
    startTime: string; // '09:00'
    endTime: string; // '17:00'
    isAvailable: boolean;
    maxPatients?: number;
}

// ✅ تعريف نوع الإشعار المتوافق مع NotificationService
export interface NotificationData {
    type: string;
    title: string;
    message: string;
    data?: any;  // 👈 إبقاء data كما هو متوقع في NotificationService
    doctorId?: string;
}

export class DoctorService {
    
    // ==================== خدمات الأطباء الأساسية ====================

    /**
     * الحصول على قائمة الأطباء مع فلترة متقدمة
     */
    async getDoctors(options: DoctorFilterOptions = {}) {
        const {
            specialization,
            status,
            search,
            minExperience,
            maxFee,
            available,
            page = 1,
            limit = 20,
            sortBy = 'createdAt',
            sortOrder = 'DESC'
        } = options;

        const offset = (page - 1) * limit;
        const whereClause: any = {};

        if (specialization) {
            if (Array.isArray(specialization)) {
                whereClause.specialization = { [Op.in]: specialization };
            } else {
                whereClause.specialization = specialization;
            }
        }

        if (status) {
            if (Array.isArray(status)) {
                whereClause.status = { [Op.in]: status };
            } else {
                whereClause.status = status;
            }
        }

        if (minExperience !== undefined) {
            whereClause.yearsOfExperience = { [Op.gte]: minExperience };
        }

        if (maxFee !== undefined) {
            whereClause.consultationFee = { [Op.lte]: maxFee };
        }

        if (available) {
            // التحقق من التوفر - منطق بسيط
            whereClause.status = 'active';
        }

        const includeClause: any[] = [
            {
                model: UserModel,
                as: 'user',
                attributes: ['id', 'name', 'email', 'phone', 'profilePicture']
            }
        ];

        if (search) {
            includeClause[0].where = {
                [Op.or]: [
                    { name: { [Op.iLike]: `%${search}%` } },
                    { email: { [Op.iLike]: `%${search}%` } }
                ]
            };
        }

        const { rows, count } = await DoctorModel.findAndCountAll({
            where: whereClause,
            include: includeClause,
            limit,
            offset,
            order: [[sortBy, sortOrder]],
            distinct: true
        });

        return {
            data: rows,
            pagination: {
                total: count,
                page,
                limit,
                totalPages: Math.ceil(count / limit)
            }
        };
    }

    /**
     * الحصول على طبيب بالـ ID
     */
    async getDoctorById(id: string): Promise<DoctorModel | null> {
        return await DoctorModel.findByPk(id, {
            include: [
                {
                    model: UserModel,
                    as: 'user',
                    attributes: ['id', 'name', 'email', 'phone', 'profilePicture', 'role']
                },
                {
                    model: PatientModel,
                    as: 'patients',
                    through: { attributes: [] },
                    attributes: ['id', 'name', 'medicalRecordNumber'],
                    limit: 10
                },
                {
                    model: AppointmentModel,
                    as: 'appointments',
                    limit: 10,
                    order: [['appointmentDate', 'DESC']]
                }
            ]
        });
    }

    /**
     * الحصول على طبيب بواسطة User ID
     */
    async getDoctorByUserId(userId: string): Promise<DoctorModel | null> {
        return await DoctorModel.findOne({
            where: { userId },
            include: [
                {
                    model: UserModel,
                    as: 'user'
                }
            ]
        });
    }

    /**
     * إنشاء سجل طبيب جديد
     */
    async createDoctor(data: any, transaction?: Transaction): Promise<DoctorModel> {
        const {
            userId,
            specialization,
            licenseNumber,
            yearsOfExperience = 0,
            consultationFee = 0,
            availability = {}
        } = data;

        // التحقق من وجود المستخدم
        const user = await UserModel.findByPk(userId);
        if (!user) {
            throw new Error('User not found');
        }

        // التحقق من عدم وجود سجل طبيب مسبق
        const existingDoctor = await DoctorModel.findOne({ where: { userId } });
        if (existingDoctor) {
            throw new Error('Doctor already exists for this user');
        }

        // إنشاء سجل الطبيب
        const doctor = await DoctorModel.create({
            id: uuidv4(),
            userId,
            specialization,
            licenseNumber,
            yearsOfExperience,
            consultationFee,
            availability,
            status: 'active'
        }, { transaction });

        // تحديث دور المستخدم
        await user.update({ role: 'doctor' }, { transaction });

        return doctor;
    }

    /**
     * تحديث بيانات طبيب
     */
    async updateDoctor(id: string, updates: any, userId: string, transaction?: Transaction): Promise<DoctorModel> {
        const doctor = await DoctorModel.findByPk(id);
        if (!doctor) {
            throw new Error('Doctor not found');
        }

        const oldValues = { ...doctor.toJSON() };

        await doctor.update({
            ...updates,
            updatedBy: userId,
            updatedAt: new Date()
        }, { transaction });

        return doctor;
    }

    /**
     * تحديث حالة الطبيب - ✅ تم التعديل هنا
     */
    async updateDoctorStatus(id: string, status: string, userId: string): Promise<DoctorModel> {
        const doctor = await DoctorModel.findByPk(id);
        if (!doctor) {
            throw new Error('Doctor not found');
        }

        const oldStatus = doctor.status;

        await doctor.update({
            status,
            updatedBy: userId
        });

        // إرسال إشعار - ✅ استخدام data بدل metadata
        await this.sendNotification({
            type: 'STATUS_CHANGED',
            title: 'تحديث الحالة',
            message: `تم تغيير حالتك إلى ${status}`,
            doctorId: doctor.userId,
            data: { oldStatus, newStatus: status }  // 👈 data مباشرة
        });

        return doctor;
    }

    // ==================== خدمات المواعيد ====================

    /**
     * الحصول على مواعيد طبيب معين
     */
    async getDoctorAppointments(doctorId: string, options: any = {}) {
        const {
            fromDate,
            toDate,
            status,
            page = 1,
            limit = 20
        } = options;

        const offset = (page - 1) * limit;
        const whereClause: any = { doctorId };

        if (fromDate || toDate) {
            whereClause.appointmentDate = {};
            if (fromDate) whereClause.appointmentDate[Op.gte] = fromDate;
            if (toDate) whereClause.appointmentDate[Op.lte] = toDate;
        }

        if (status) {
            whereClause.status = status;
        }

        const appointments = await AppointmentModel.findAndCountAll({
            where: whereClause,
            include: [
                {
                    model: PatientModel,
                    as: 'patient',
                    attributes: ['id', 'name', 'medicalRecordNumber', 'phone']
                }
            ],
            limit,
            offset,
            order: [['appointmentDate', 'ASC']]
        });

        return {
            data: appointments.rows,
            pagination: {
                total: appointments.count,
                page,
                limit,
                totalPages: Math.ceil(appointments.count / limit)
            }
        };
    }

    /**
     * الحصول على مرضى طبيب معين
     */
    async getDoctorPatients(doctorId: string, options: any = {}) {
        const {
            search,
            page = 1,
            limit = 20
        } = options;

        const offset = (page - 1) * limit;
        const whereClause: any = { primaryDoctorId: doctorId };

        if (search) {
            whereClause[Op.or] = [
                { name: { [Op.iLike]: `%${search}%` } },
                { medicalRecordNumber: { [Op.iLike]: `%${search}%` } }
            ];
        }

        const patients = await PatientModel.findAndCountAll({
            where: whereClause,
            include: [
                {
                    model: AppointmentModel,
                    as: 'appointments',
                    where: { doctorId },
                    required: false,
                    limit: 1,
                    order: [['appointmentDate', 'DESC']]
                }
            ],
            limit,
            offset,
            order: [['name', 'ASC']]
        });

        return {
            data: patients.rows,
            pagination: {
                total: patients.count,
                page,
                limit,
                totalPages: Math.ceil(patients.count / limit)
            }
        };
    }

    // ==================== خدمات التوفر ====================

    /**
     * تحديث مواعيد التوفر
     */
    async updateAvailability(id: string, availability: AvailabilitySlot[], userId: string): Promise<DoctorModel> {
        const doctor = await DoctorModel.findByPk(id);
        if (!doctor) {
            throw new Error('Doctor not found');
        }

        await doctor.update({
            availability,
            updatedBy: userId
        });

        return doctor;
    }

    /**
     * التحقق من توفر الطبيب في وقت معين
     */
    async checkAvailability(doctorId: string, date: Date): Promise<boolean> {
        const doctor = await DoctorModel.findByPk(doctorId);
        if (!doctor) {
            throw new Error('Doctor not found');
        }

        // التحقق من حالة الطبيب
        if (doctor.status !== 'active') {
            return false;
        }

        // التحقق من المواعيد الموجودة
        const dayOfWeek = date.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
        const timeStr = date.toTimeString().slice(0, 5);

        // التحقق من جدول التوفر
        const availability = doctor.availability || {};
        const daySchedule = availability[dayOfWeek];

        if (!daySchedule || !daySchedule.isAvailable) {
            return false;
        }

        if (timeStr < daySchedule.startTime || timeStr > daySchedule.endTime) {
            return false;
        }

        // التحقق من عدد المواعيد في هذا اليوم
        const startOfDay = new Date(date);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(date);
        endOfDay.setHours(23, 59, 59, 999);

        const appointmentCount = await AppointmentModel.count({
            where: {
                doctorId,
                appointmentDate: {
                    [Op.between]: [startOfDay, endOfDay]
                },
                status: {
                    [Op.notIn]: [AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW]
                }
            }
        });

        const maxPatients = daySchedule.maxPatients || 20;
        return appointmentCount < maxPatients;
    }

    // ==================== إحصائيات ====================

    /**
     * الحصول على إحصائيات الأطباء
     */
    async getStatistics(options: any = {}): Promise<DoctorStats> {
        const whereClause: any = {};

        if (options.specialization) {
            whereClause.specialization = options.specialization;
        }

        // إحصائيات عامة
        const total = await DoctorModel.count({ where: whereClause });
        const active = await DoctorModel.count({ where: { ...whereClause, status: 'active' } });
        const inactive = await DoctorModel.count({ where: { ...whereClause, status: 'inactive' } });
        const onLeave = await DoctorModel.count({ where: { ...whereClause, status: 'on_leave' } });

        // إحصائيات حسب التخصص
        const bySpecialization = await DoctorModel.findAll({
            where: whereClause,
            attributes: [
                'specialization',
                [sequelize.fn('COUNT', sequelize.col('id')), 'count']
            ],
            group: ['specialization']
        });

        // متوسط عدد المرضى لكل دكتور
        const patientCount = await PatientModel.count();
        const averagePatientsPerDoctor = total > 0 ? patientCount / total : 0;

        // إحصائيات المواعيد
        const totalAppointments = await AppointmentModel.count();
        const completedAppointments = await AppointmentModel.count({ 
            where: { status: AppointmentStatus.COMPLETED } 
        });
        const pendingAppointments = await AppointmentModel.count({ 
            where: { status: AppointmentStatus.SCHEDULED } 
        });

        return {
            total,
            active,
            inactive,
            onLeave,
            bySpecialization: bySpecialization.map(item => ({
                specialization: item.get('specialization') as string,
                count: parseInt(item.get('count') as string)
            })),
            averagePatientsPerDoctor,
            totalAppointments,
            completedAppointments,
            pendingAppointments
        };
    }

    /**
     * الحصول على إحصائيات دكتور معين
     */
    async getDoctorStatistics(doctorId: string): Promise<any> {
        const today = new Date();
        const startOfDay = new Date(today.setHours(0, 0, 0, 0));
        const endOfDay = new Date(today.setHours(23, 59, 59, 999));

        const [
            totalPatients,
            todayAppointments,
            totalAppointments,
            completedAppointments,
            pendingAppointments,
            cancelledAppointments
        ] = await Promise.all([
            PatientModel.count({ where: { primaryDoctorId: doctorId } }),
            AppointmentModel.count({
                where: {
                    doctorId,
                    appointmentDate: { [Op.between]: [startOfDay, endOfDay] }
                }
            }),
            AppointmentModel.count({ where: { doctorId } }),
            AppointmentModel.count({ where: { doctorId, status: AppointmentStatus.COMPLETED } }),
            AppointmentModel.count({ where: { doctorId, status: AppointmentStatus.SCHEDULED } }),
            AppointmentModel.count({ where: { doctorId, status: AppointmentStatus.CANCELLED } })
        ]);

        return {
            totalPatients,
            todayAppointments,
            totalAppointments,
            completedAppointments,
            pendingAppointments,
            cancelledAppointments,
            completionRate: totalAppointments > 0 
                ? (completedAppointments / totalAppointments) * 100 
                : 0
        };
    }

    // ==================== البحث ====================

    /**
     * البحث عن أطباء
     */
    async searchDoctors(query: string, options: DoctorFilterOptions = {}): Promise<any> {
        return this.getDoctors({
            ...options,
            search: query
        });
    }

    /**
     * البحث عن أطباء حسب التخصص
     */
    async getDoctorsBySpecialization(specialization: string): Promise<DoctorModel[]> {
        return await DoctorModel.findAll({
            where: { 
                specialization,
                status: 'active'
            },
            include: [
                {
                    model: UserModel,
                    as: 'user',
                    attributes: ['id', 'name', 'email', 'phone']
                }
            ]
        });
    }

    // ==================== خدمات إضافية ====================

    /**
     * إرسال إشعار للطبيب
     */
 private async sendNotification(data: NotificationData): Promise<void> {
    try {
        if (data.doctorId) {
            // إنشاء كائن الإشعار بالشكل الذي تتوقعه NotificationService
            const notificationPayload = {
                type: data.type,
                title: data.title,
                message: data.message,
                ...(data.data && { data: data.data }) // إضافة data فقط إذا كانت موجودة
            };
            
            await NotificationService.sendToDoctor(data.doctorId, notificationPayload);
        }
    } catch (error) {
        console.error('Error sending notification:', error);
    }
}

    /**
     * التحقق من صحة رخصة الطبيب
     */
    async validateLicense(licenseNumber: string): Promise<boolean> {
        // يمكن إضافة منطق التحقق من الرخصة هنا
        // مثلاً: الاتصال بخدمة خارجية للتحقق
        return true;
    }

    /**
     * الحصول على الأطباء المتاحين
     */
    async getAvailableDoctors(date: Date, specialization?: string): Promise<DoctorModel[]> {
        const whereClause: any = { status: 'active' };
        
        if (specialization) {
            whereClause.specialization = specialization;
        }

        const doctors = await DoctorModel.findAll({
            where: whereClause,
            include: [
                {
                    model: UserModel,
                    as: 'user',
                    attributes: ['id', 'name']
                }
            ]
        });

        // فلترة الأطباء المتاحين
        const availableDoctors = [];
        for (const doctor of doctors) {
            const isAvailable = await this.checkAvailability(doctor.id, date);
            if (isAvailable) {
                availableDoctors.push(doctor);
            }
        }

        return availableDoctors;
    }

    /**
     * تصدير بيانات الأطباء
     */
    async exportDoctors(format: 'json' | 'csv' = 'json'): Promise<any> {
        const doctors = await DoctorModel.findAll({
            include: [
                {
                    model: UserModel,
                    as: 'user',
                    attributes: ['name', 'email', 'phone']
                }
            ]
        });

        if (format === 'csv') {
            return this.convertToCSV(doctors);
        }

        return doctors;
    }

    /**
     * تحويل إلى CSV
     */
    private convertToCSV(doctors: DoctorModel[]): string {
        const headers = ['الاسم', 'البريد', 'التخصص', 'سنوات الخبرة', 'رسوم الكشف', 'الحالة'];
        const rows = doctors.map(d => [
            (d as any).user?.name || '',
            (d as any).user?.email || '',
            d.specialization,
            d.yearsOfExperience,
            d.consultationFee,
            d.status
        ]);
        
        return [headers.join(','), ...rows.map(row => row.join(','))].join('\n');
    }
}

export default new DoctorService();