import { Request, Response, NextFunction } from 'express';
import { DoctorModel } from '../modules/doctors/models/doctors.model';
import { EncounterModel } from '../modules/encounters/models/encounter.model';
import SpecializationDiagnosisModel from '../modules/specializations/models/specialization-diagnosis.model';

export const specializationMiddleware = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const doctorId = (req as any).user?.id;
        const patientId = req.params.patientId || req.body.patientId;

        if (!doctorId || !patientId) {
            return next();
        }

        // جلب بيانات الدكتور
        const doctor = await DoctorModel.findOne({ where: { userId: doctorId } });
        if (!doctor) {
            return next();
        }

        // جلب آخر تشخيص للمريض
        const lastEncounter = await EncounterModel.findOne({
            where: { patientId },
            order: [['createdAt', 'DESC']]
        });

        if (!lastEncounter?.diagnosis) {
            return next();
        }

        // البحث عن التخصص المطلوب لهذا التشخيص
        const diagnosisSpecialization = await SpecializationDiagnosisModel.findOne({
            where: { diagnosisCode: lastEncounter.diagnosis }
        });

        if (!diagnosisSpecialization) {
            return next();
        }

        // هل الدكتور له نفس التخصص؟
        if (doctor.specialization !== diagnosisSpecialization.specialization) {
            return res.status(403).json({
                success: false,
                error: `غير مسموح: هذا المريض يتبع تخصص ${diagnosisSpecialization.specialization}`
            });
        }

        next();
    } catch (error) {
        console.error('❌ Specialization middleware error:', error);
        next();
    }
};