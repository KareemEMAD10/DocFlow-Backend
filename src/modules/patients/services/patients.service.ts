import { PatientModel } from '../models/patients.model.js';
import { UserModel } from '../../users/models/users.model.js';
import { EncounterModel } from '../../encounters/models/encounter.model.js';
import { MedicalRecordModel } from '../../medical_records/models/medical_record.model.js';
import { Op } from 'sequelize';
import { sequelize } from '../../../database/connection.js';

export class PatientService {
    
    /**
     * توليد رقم طبي فريد
     */
    async generateMedicalRecordNumber(): Promise<string> {
        const prefix = 'MRN';
        const timestamp = Date.now().toString(36).toUpperCase();
        const random = Math.random().toString(36).substring(2, 7).toUpperCase();
        return `${prefix}-${timestamp}-${random}`;
    }

    /**
     * الحصول على ملخص المريض
     */
    async getPatientSummary(patientId: string): Promise<any> {
        const patient = await PatientModel.findByPk(patientId, {
            include: [
                {
                    model: UserModel,
                    as: 'primaryDoctor',
                    attributes: ['id', 'name', 'specialization']
                }
            ]
        });

        if (!patient) {
            throw new Error('Patient not found');
        }

        // آخر زيارة
        const lastEncounter = await EncounterModel.findOne({
            where: { patientId },
            order: [['createdAt', 'DESC']]
        });

        // عدد الزيارات
        const encountersCount = await EncounterModel.count({
            where: { patientId }
        });

        // عدد السجلات الطبية
        const recordsCount = await MedicalRecordModel.count({
            where: { patientId }
        });

        return {
            patient: patient.getFullInfo(),
            summary: {
                lastEncounterDate: lastEncounter?.createdAt,
                encountersCount,
                recordsCount,
                admitted: patient.status === 'admitted',
                primaryDoctor: patient.primaryDoctor // ✅ هذا يعمل الآن
            }
        };
    }

    /**
     * الحصول على تاريخ المريض الكامل (Timeline)
     */
    async getPatientTimeline(patientId: string): Promise<any[]> {
        const encounters = await EncounterModel.findAll({
            where: { patientId },
            include: [
                {
                    model: UserModel,
                    as: 'doctor',
                    attributes: ['id', 'name']
                }
            ],
            order: [['createdAt', 'DESC']]
        });

        const medicalRecords = await MedicalRecordModel.findAll({
            where: { patientId },
            include: [
                {
                    model: UserModel,
                    as: 'doctor',
                    attributes: ['id', 'name']
                }
            ],
            order: [['createdAt', 'DESC']]
        });

        const timeline = [
            ...encounters.map(e => ({
                id: e.id,
                type: 'encounter',
                date: e.createdAt,
                title: 'زيارة طبية',
                description: e.diagnosis || 'كشف طبي',
                doctor: (e as any).doctor?.name, // ✅ استخدام as any
                icon: '🩺'
            })),
            ...medicalRecords.map(r => ({
                id: r.id,
                type: 'medical_record',
                date: r.createdAt,
                title: r.title,
                description: r.description,
                doctor: (r as any).doctor?.name, // ✅ استخدام as any
                icon: '📋'
            }))
        ];

        return timeline.sort((a, b) => b.date.getTime() - a.date.getTime());
    }

    /**
     * نقل مريض لطبيب آخر
     */
    async transferPatient(patientId: string, newDoctorId: string, userId: string): Promise<PatientModel> {
        const patient = await PatientModel.findByPk(patientId);

        if (!patient) {
            throw new Error('Patient not found');
        }

        await patient.update({
            primaryDoctorId: newDoctorId
        });

        return patient;
    }

    /**
     * البحث المتقدم عن المرضى
     */
    async advancedSearch(criteria: any): Promise<PatientModel[]> {
        const whereClause: any = {};

        if (criteria.name) {
            whereClause.name = { [Op.iLike]: `%${criteria.name}%` };
        }

        if (criteria.ageMin || criteria.ageMax) {
            whereClause.age = {};
            if (criteria.ageMin) whereClause.age[Op.gte] = criteria.ageMin;
            if (criteria.ageMax) whereClause.age[Op.lte] = criteria.ageMax;
        }

        if (criteria.gender) {
            whereClause.gender = criteria.gender;
        }

        if (criteria.status) {
            whereClause.status = criteria.status;
        }

        if (criteria.doctorId) {
            whereClause.primaryDoctorId = criteria.doctorId;
        }

        if (criteria.hasAllergy) {
            whereClause.allergies = { [Op.contains]: [criteria.hasAllergy] };
        }

        return await PatientModel.findAll({
            where: whereClause,
            include: [
                {
                    model: UserModel,
                    as: 'primaryDoctor',
                    attributes: ['id', 'name', 'specialization']
                }
            ],
            order: [['name', 'ASC']]
        });
    }

    /**
     * الحصول على مرضى طبيب معين
     */
    async getDoctorPatients(doctorId: string, options?: {
        status?: string;
        limit?: number;
        offset?: number;
    }): Promise<{ rows: PatientModel[]; count: number }> {
        const whereClause: any = { primaryDoctorId: doctorId };

        if (options?.status) {
            whereClause.status = options.status;
        }

        return await PatientModel.findAndCountAll({
            where: whereClause,
            limit: options?.limit || 20,
            offset: options?.offset || 0,
            order: [['name', 'ASC']]
        });
    }

    /**
     * تصدير بيانات المرضى
     */
    async exportPatients(format: 'csv' | 'json' = 'json', filters?: any): Promise<any> {
        const whereClause: any = {};

        if (filters?.status) whereClause.status = filters.status;
        if (filters?.doctorId) whereClause.primaryDoctorId = filters.doctorId;

        const patients = await PatientModel.findAll({
            where: whereClause,
            include: [
                {
                    model: UserModel,
                    as: 'primaryDoctor',
                    attributes: ['id', 'name']
                }
            ],
            order: [['name', 'ASC']]
        });

        if (format === 'csv') {
            const csvData = patients.map(p => ({
                ID: p.id,
                الاسم: p.name,
                البريد: p.email,
                الهاتف: p.phone,
                العمر: p.age,
                الجنس: p.gender,
                'الرقم الطبي': p.medicalRecordNumber,
                الحالة: p.status,
                'الطبيب المعالج': p.primaryDoctor?.name // ✅ هذا يعمل الآن
            }));
            return csvData;
        }

        return patients;
    }

    /**
     * إحصائيات متقدمة
     */
    async getAdvancedStats(): Promise<any> {
        const total = await PatientModel.count();

        // المرضى المسجلين كل شهر
        const monthlyRegistrations = await PatientModel.findAll({
            attributes: [
                [sequelize.fn('DATE_TRUNC', 'month', sequelize.col('createdAt')), 'month'],
                [sequelize.fn('COUNT', sequelize.col('id')), 'count']
            ],
            group: [sequelize.fn('DATE_TRUNC', 'month', sequelize.col('createdAt'))],
            order: [[sequelize.fn('DATE_TRUNC', 'month', sequelize.col('createdAt')), 'DESC']],
            limit: 12
        });

        // أكثر 10 حساسية شيوعاً
        const commonAllergies = await PatientModel.findAll({
            attributes: [
                [sequelize.fn('unnest', sequelize.col('allergies')), 'allergy'],
                [sequelize.fn('COUNT', sequelize.col('allergies')), 'count']
            ],
            where: {
                allergies: { [Op.ne]: [] }
            },
            group: [sequelize.fn('unnest', sequelize.col('allergies'))],
            order: [[sequelize.literal('count'), 'DESC']],
            limit: 10
        });

        return {
            total,
            monthlyRegistrations,
            commonAllergies
        };
    }
}

export default new PatientService();