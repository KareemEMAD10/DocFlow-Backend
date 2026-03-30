// src/modules/doctors/controllers/doctors.controller.ts

import { Request, Response } from 'express';
import DoctorService from '../services/doctors.service.js';
import { AuditLogModel } from '../../audit/models/audit.log.model.js';

export class DoctorsController {
    
    /**
     * الحصول على قائمة الأطباء
     */
    async getDoctors(req: Request, res: Response) {
        try {
            const {
                specialization,
                status,
                search,
                minExperience,
                maxFee,
                available,
                page,
                limit,
                sortBy,
                sortOrder
            } = req.query;

            const result = await DoctorService.getDoctors({
                specialization: specialization as any,
                status: status as any,
                search: search as string,
                minExperience: minExperience ? Number(minExperience) : undefined,
                maxFee: maxFee ? Number(maxFee) : undefined,
                available: available === 'true',
                page: page ? Number(page) : undefined,
                limit: limit ? Number(limit) : undefined,
                sortBy: sortBy as string,
                sortOrder: sortOrder as 'ASC' | 'DESC'
            });

            res.json(result);
        } catch (error: any) {
            res.status(500).json({ error: error.message });
        }
    }

    /**
     * الحصول على طبيب بالـ ID
     */
    async getDoctorById(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const doctor = await DoctorService.getDoctorById(id as string);

            if (!doctor) {
                return res.status(404).json({ error: 'Doctor not found' });
            }

            res.json({ data: doctor });
        } catch (error: any) {
            res.status(500).json({ error: error.message });
        }
    }

    /**
     * إنشاء طبيب جديد
     */
    async createDoctor(req: Request, res: Response) {
        try {
            const userId = (req as any).user?.id;
            const doctor = await DoctorService.createDoctor(req.body);

            await AuditLogModel.create({
                userId,
                action: 'CREATE',
                entity: 'Doctor',
                entityId: doctor.id,
                newValues: req.body
            });

            res.status(201).json({
                message: 'Doctor created successfully',
                data: doctor
            });
        } catch (error: any) {
            res.status(500).json({ error: error.message });
        }
    }

    /**
     * تحديث بيانات طبيب
     */
    async updateDoctor(req: Request, res: Response) {
    try {
        const { id } = req.params;
        const userId = (req as any).user?.id;
        const doctor = await DoctorService.updateDoctor(id as string, req.body, userId);

        await AuditLogModel.create({
            userId,
            action: 'UPDATE',
            entity: 'Doctor',
            entityId: id,
            newValues: req.body
        });

        res.json({
            message: 'Doctor updated successfully',
            data: doctor
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
}

/**
 * تحديث حالة الطبيب
 */
async updateDoctorStatus(req: Request, res: Response) {
    try {
        const { id } = req.params;
        const { status } = req.body;
        const userId = (req as any).user?.id;
        
        const doctor = await DoctorService.updateDoctorStatus(id as string, status, userId);

        res.json({
            message: 'Doctor status updated successfully',
            data: doctor
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
}

/**
 * الحصول على مواعيد طبيب
 */
async getDoctorAppointments(req: Request, res: Response) {
    try {
        const { id } = req.params;
        const { fromDate, toDate, status, page, limit } = req.query;

        const appointments = await DoctorService.getDoctorAppointments(id as string, {
            fromDate: fromDate ? new Date(fromDate as string) : undefined,
            toDate: toDate ? new Date(toDate as string) : undefined,
            status: status as string,
            page: page ? Number(page) : undefined,
            limit: limit ? Number(limit) : undefined
        });

        res.json(appointments);
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
}

/**
 * الحصول على مرضى طبيب
 */
async getDoctorPatients(req: Request, res: Response) {
    try {
        const { id } = req.params;
        const { search, page, limit } = req.query;

        const patients = await DoctorService.getDoctorPatients(id as string, {
            search: search as string,
            page: page ? Number(page) : undefined,
            limit: limit ? Number(limit) : undefined
        });

        res.json(patients);
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
}

/**
 * تحديث مواعيد التوفر
 */
async updateAvailability(req: Request, res: Response) {
    try {
        const { id } = req.params;
        const { availability } = req.body;
        const userId = (req as any).user?.id;

        const doctor = await DoctorService.updateAvailability(
            id as string, 
            availability, 
            userId
        );

        res.json({
            message: 'Availability updated successfully',
            data: doctor
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
}

/**
 * التحقق من توفر طبيب
 */
async checkAvailability(req: Request, res: Response) {
    try {
        const { id } = req.params;
        const { date } = req.query;

        if (!date) {
            return res.status(400).json({ error: 'Date is required' });
        }

        const isAvailable = await DoctorService.checkAvailability(
            id as string, 
            new Date(date as string)
        );

        res.json({ available: isAvailable });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
}

/**
 * الحصول على إحصائيات الأطباء
 */
async getStatistics(req: Request, res: Response) {
    try {
        const { specialization } = req.query;
        const stats = await DoctorService.getStatistics({
            specialization: specialization as string
        });

        res.json({ data: stats });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
}

/**
 * الحصول على إحصائيات دكتور معين
 */
async getDoctorStatistics(req: Request, res: Response) {
    try {
        const { id } = req.params;
        const stats = await DoctorService.getDoctorStatistics(id as string);

        res.json({ data: stats });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
}

/**
 * البحث عن أطباء
 */
async searchDoctors(req: Request, res: Response) {
    try {
        const { q, ...filters } = req.query;

        if (!q) {
            return res.status(400).json({ error: 'Search query is required' });
        }

        const result = await DoctorService.searchDoctors(q as string, {
            specialization: filters.specialization as any,
            status: filters.status as any,
            minExperience: filters.minExperience ? Number(filters.minExperience) : undefined,
            maxFee: filters.maxFee ? Number(filters.maxFee) : undefined,
            page: filters.page ? Number(filters.page) : undefined,
            limit: filters.limit ? Number(filters.limit) : undefined
        });

        res.json(result);
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
}

/**
 * الحصول على أطباء حسب التخصص
 */
async getDoctorsBySpecialization(req: Request, res: Response) {
    try {
        const { specialization } = req.params;
        const doctors = await DoctorService.getDoctorsBySpecialization(specialization as string);

        res.json({ data: doctors });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
}

/**
 * الحصول على الأطباء المتاحين
 */
async getAvailableDoctors(req: Request, res: Response) {
    try {
        const { date, specialization } = req.query;

        if (!date) {
            return res.status(400).json({ error: 'Date is required' });
        }

        const doctors = await DoctorService.getAvailableDoctors(
            new Date(date as string),
            specialization as string
        );

        res.json({ data: doctors });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
}

/**
 * تصدير بيانات الأطباء
 */
async exportDoctors(req: Request, res: Response) {
    try {
        const { format = 'json' } = req.query;
        const data = await DoctorService.exportDoctors(format as 'json' | 'csv');

        if (format === 'csv') {
            res.setHeader('Content-Type', 'text/csv');
            res.setHeader('Content-Disposition', 'attachment; filename=doctors.csv');
            return res.send(data);
        }

        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', 'attachment; filename=doctors.json');
        res.json(data);
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
}
}

export default new DoctorsController();