import { Request, Response } from 'express';
import { PatientModel } from '../models/patients.model';
import { UserModel } from '../../users/models/users.model';
import { EncounterModel } from '../../encounters/models/encounter.model';
import { MedicalRecordModel } from '../../medical_records/models/medical_record.model';
import { Op } from 'sequelize';
import { sequelize } from '../../../database/connection';
import { v4 as uuidv4 } from 'uuid';
import { AuditLogModel } from '../../audit/models/audit.log.model';

export class PatientController {
    
    // ==================== إنشاء مريض جديد ====================
    static async create(req: Request, res: Response) {
        try {
            const userId = (req as any).user?.id;
            const {
                name,
                email,
                phone,
                age,
                gender,
                medicalRecordNumber,
                primaryDoctorId,
                allergies,
                medicalHistory
            } = req.body;

            const existingPatient = await PatientModel.findOne({
                where: {
                    [Op.or]: [
                        { email },
                        { medicalRecordNumber }
                    ]
                }
            });

            if (existingPatient) {
                return res.status(400).json({
                    success: false,
                    error: "المريض موجود بالفعل"
                });
            }

            const patient = await PatientModel.create({
                id: uuidv4(),
                name,
                email,
                phone,
                age,
                gender,
                medicalRecordNumber,
                primaryDoctorId,
                allergies: allergies || [],
                medicalHistory: medicalHistory || {},
                status: 'active'
            });

            await AuditLogModel.create({
                userId,
                action: 'CREATE',
                entity: 'Patient',
                entityId: patient.id,
                newValues: { name, email, medicalRecordNumber }
            });

            return res.status(201).json({
                success: true,
                message: "✅ تم إنشاء المريض بنجاح",
                data: patient.getFullInfo()
            });

        } catch (error: any) {
            console.error('❌ Error creating patient:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ أثناء إنشاء المريض"
            });
        }
    }

    // ==================== الحصول على جميع المرضى ====================
    static async getAll(req: Request, res: Response) {
        try {
            const { 
                page = 1, 
                limit = 20, 
                search, 
                status,
                doctorId,
                fromDate,
                toDate 
            } = req.query;

            const offset = (Number(page) - 1) * Number(limit);
            const whereClause: any = {};

            if (search) {
                whereClause[Op.or] = [
                    { name: { [Op.iLike]: `%${search}%` } },
                    { email: { [Op.iLike]: `%${search}%` } },
                    { phone: { [Op.iLike]: `%${search}%` } },
                    { medicalRecordNumber: { [Op.iLike]: `%${search}%` } }
                ];
            }

            if (status) whereClause.status = status;
            if (doctorId) whereClause.primaryDoctorId = doctorId;

            if (fromDate || toDate) {
                whereClause.createdAt = {};
                if (fromDate) whereClause.createdAt[Op.gte] = new Date(fromDate as string);
                if (toDate) whereClause.createdAt[Op.lte] = new Date(toDate as string);
            }

            const patients = await PatientModel.findAndCountAll({
                where: whereClause,
                include: [
                    {
                        model: UserModel,
                        as: 'primaryDoctor',
                        attributes: ['id', 'name', 'specialization']
                    }
                ],
                limit: Number(limit),
                offset,
                order: [['createdAt', 'DESC']]
            });

            return res.status(200).json({
                success: true,
                data: patients.rows.map(p => p.getFullInfo()),
                pagination: {
                    total: patients.count,
                    page: Number(page),
                    limit: Number(limit),
                    totalPages: Math.ceil(patients.count / Number(limit))
                }
            });

        } catch (error: any) {
            console.error('❌ Error fetching patients:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في جلب المرضى"
            });
        }
    }

    // ==================== الحصول على مريض بالـ ID ====================
    static async getById(req: Request, res: Response) {
        try {
            const { id } = req.params;

            const patient = await PatientModel.findByPk(id as string, {
                include: [
                    {
                        model: UserModel,
                        as: 'primaryDoctor',
                        attributes: ['id', 'name', 'specialization', 'phone', 'email']
                    },
                    {
                        model: EncounterModel,
                        as: 'encounters',
                        limit: 5,
                        order: [['createdAt', 'DESC']]
                    }
                ]
            });

            if (!patient) {
                return res.status(404).json({
                    success: false,
                    error: "المريض غير موجود"
                });
            }

            return res.status(200).json({
                success: true,
                data: patient
            });

        } catch (error: any) {
            console.error('❌ Error fetching patient:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في جلب المريض"
            });
        }
    }

    // ==================== تحديث بيانات المريض ====================
    static async update(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const userId = (req as any).user?.id;
            const updates = req.body;

            const patient = await PatientModel.findByPk(id as string);

            if (!patient) {
                return res.status(404).json({
                    success: false,
                    error: "المريض غير موجود"
                });
            }

            const oldValues = patient.getFullInfo();
            await patient.update(updates);

            await AuditLogModel.create({
                userId,
                action: 'UPDATE',
                entity: 'Patient',
                entityId: id,
                oldValues,
                newValues: updates
            });

            return res.status(200).json({
                success: true,
                message: "✅ تم تحديث بيانات المريض بنجاح",
                data: patient.getFullInfo()
            });

        } catch (error: any) {
            console.error('❌ Error updating patient:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في تحديث المريض"
            });
        }
    }

    // ==================== حذف مريض ====================
    static async delete(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const userId = (req as any).user?.id;

            const patient = await PatientModel.findByPk(id as string);

            if (!patient) {
                return res.status(404).json({
                    success: false,
                    error: "المريض غير موجود"
                });
            }

            await patient.destroy();

            await AuditLogModel.create({
                userId,
                action: 'DELETE',
                entity: 'Patient',
                entityId: id,
                oldValues: patient.getFullInfo()
            });

            return res.status(200).json({
                success: true,
                message: "✅ تم حذف المريض بنجاح"
            });

        } catch (error: any) {
            console.error('❌ Error deleting patient:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في حذف المريض"
            });
        }
    }

    // ==================== البحث عن المرضى ====================
    static async search(req: Request, res: Response) {
        try {
            const { q, page = 1, limit = 20 } = req.query;
            const offset = (Number(page) - 1) * Number(limit);

            if (!q) {
                return res.status(400).json({
                    success: false,
                    error: "يرجى إدخال كلمة البحث"
                });
            }

            const patients = await PatientModel.findAndCountAll({
                where: {
                    [Op.or]: [
                        { name: { [Op.iLike]: `%${q}%` } },
                        { email: { [Op.iLike]: `%${q}%` } },
                        { phone: { [Op.iLike]: `%${q}%` } },
                        { medicalRecordNumber: { [Op.iLike]: `%${q}%` } }
                    ]
                },
                include: [
                    {
                        model: UserModel,
                        as: 'primaryDoctor',
                        attributes: ['id', 'name']
                    }
                ],
                limit: Number(limit),
                offset,
                order: [['name', 'ASC']]
            });

            return res.status(200).json({
                success: true,
                data: patients.rows.map(p => p.getFullInfo()),
                total: patients.count,
                page: Number(page),
                totalPages: Math.ceil(patients.count / Number(limit))
            });

        } catch (error: any) {
            console.error('❌ Error searching patients:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في البحث"
            });
        }
    }

    // ==================== إحصائيات المرضى ====================
    static async getStatistics(req: Request, res: Response) {
        try {
            const total = await PatientModel.count();
            const active = await PatientModel.count({ where: { status: 'active' } });
            const admitted = await PatientModel.count({ where: { status: 'admitted' } });
            const discharged = await PatientModel.count({ where: { status: 'discharged' } });

            // المرضى حسب الجنس
            const byGender = await PatientModel.findAll({
                attributes: [
                    'gender',
                    [sequelize.fn('COUNT', sequelize.col('gender')), 'count']
                ],
                where: { gender: { [Op.ne]: null } },
                group: ['gender']
            });

            // المرضى حسب الفئة العمرية - ✅ تعديل هنا
            const ageGroups = await PatientModel.findAll({
                attributes: [
                    [
                        sequelize.literal(`
                            CASE 
                                WHEN age < 18 THEN 'طفل (0-17)'
                                WHEN age BETWEEN 18 AND 40 THEN 'شاب (18-40)'
                                WHEN age BETWEEN 41 AND 65 THEN 'بالغ (41-65)'
                                ELSE 'كبير (>65)'
                            END
                        `),
                        'ageGroup'
                    ],
                    [sequelize.fn('COUNT', sequelize.col('id')), 'count']
                ],
                where: { age: { [Op.ne]: null } },
                group: ['ageGroup']
            });

            const recentPatients = await PatientModel.findAll({
                attributes: ['id', 'name', 'email', 'status', 'createdAt'],
                limit: 10,
                order: [['createdAt', 'DESC']]
            });

            return res.status(200).json({
                success: true,
                data: {
                    total,
                    active,
                    admitted,
                    discharged,
                    byGender: byGender.map(g => ({
                        gender: g.get('gender'),
                        count: parseInt(g.get('count') as string)
                    })),
                    ageGroups: ageGroups.map(a => ({
                        group: a.get('ageGroup'),
                        count: parseInt(a.get('count') as string)
                    })),
                    recentPatients
                }
            });

        } catch (error: any) {
            console.error('❌ Error getting patient statistics:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في جلب الإحصائيات"
            });
        }
    }

    // ==================== تحديث حالة المريض ====================
    static async updateStatus(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const { status } = req.body;
            const userId = (req as any).user?.id;

            const patient = await PatientModel.findByPk(id as string);

            if (!patient) {
                return res.status(404).json({
                    success: false,
                    error: "المريض غير موجود"
                });
            }

            const oldStatus = patient.status;
            await patient.update({ status });

            await AuditLogModel.create({
                userId,
                action: 'UPDATE_STATUS',
                entity: 'Patient',
                entityId: id,
                oldValues: { status: oldStatus },
                newValues: { status }
            });

            return res.status(200).json({
                success: true,
                message: `✅ تم تغيير حالة المريض إلى ${status}`,
                data: { id: patient.id, status: patient.status }
            });

        } catch (error: any) {
            console.error('❌ Error updating patient status:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في تحديث الحالة"
            });
        }
    }

    // ==================== إضافة حساسية ====================
    static async addAllergy(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const { allergy } = req.body;
            const userId = (req as any).user?.id;

            const patient = await PatientModel.findByPk(id as string);

            if (!patient) {
                return res.status(404).json({
                    success: false,
                    error: "المريض غير موجود"
                });
            }

            const allergies = patient.allergies || [];
            if (!allergies.includes(allergy)) {
                allergies.push(allergy);
                await patient.update({ allergies });
            }

            return res.status(200).json({
                success: true,
                message: "✅ تم إضافة الحساسية بنجاح",
                data: { allergies: patient.allergies }
            });

        } catch (error: any) {
            console.error('❌ Error adding allergy:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في إضافة الحساسية"
            });
        }
    }
}