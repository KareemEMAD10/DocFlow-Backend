// src/app.ts

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import patientAiRoutes from './modules/ai_education/routes/ai_education.routes.js';
import clinicalAiRoutes from './modules/ai_education/routes/clinical_ai.routes.js';
import usersRoutes from './modules/users/routes/users.routes.js';
import patientRoutes from './modules/patients/routes/patients.routes.js';
import doctorRoutes from './modules/doctors/routes/doctors.routes.js';
import appointmentRoutes from './modules/appointments/routes/appointments.routes.js';
import encounterRoutes from './modules/encounters/routes/encounter.routes.js';
import pharmacyRoutes from './modules/pharmacy/routes/pharmacy.routes.js';
import laboratoryRoutes from './modules/laboratory/routes/laboratory.routes.js';
import radiologyRoutes from './modules/radiology/routes/radiology.routes.js';
import billingRoutes from './modules/billing/routes/billing.routes.js';
import analyticsRoutes from './modules/analytics/routes/analytics.routes.js';
import departmentRoutes from './modules/departments/routes/departments.routes.js';
import requestRoutes from './modules/requests/routes/request.routes.js';

const app = express();

app.use(helmet()); 
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// ==================== تسجيل جميع المسارات ====================
app.use('/api/v1/users', usersRoutes);
app.use('/api/v1/patients', patientRoutes);
app.use('/api/v1/doctors', doctorRoutes);
app.use('/api/v1/appointments', appointmentRoutes);
app.use('/api/v1/encounters', encounterRoutes);
app.use('/api/v1/pharmacy', pharmacyRoutes);
app.use('/api/v1/laboratory', laboratoryRoutes);
app.use('/api/v1/radiology', radiologyRoutes);
app.use('/api/v1/billing', billingRoutes);
app.use('/api/v1/analytics', analyticsRoutes);
app.use('/api/v1/departments', departmentRoutes);
app.use('/api/v1/requests', requestRoutes);
app.use('/api/v1/patient-education', patientAiRoutes);
app.use('/api/v1/clinical-support', clinicalAiRoutes);

// ==================== الصفحة الرئيسية ====================
app.get('/', (req, res) => {
  res.json({
    message: '🏥 Intelligent Hospital System API',
    version: '1.0.0',
    status: 'running',
    timestamp: new Date().toISOString(),
    endpoints: {
      users: '/api/v1/users',
      patients: '/api/v1/patients',
      doctors: '/api/v1/doctors',
      appointments: '/api/v1/appointments',
      encounters: '/api/v1/encounters',
      pharmacy: '/api/v1/pharmacy',
      laboratory: '/api/v1/laboratory',
      radiology: '/api/v1/radiology',
      billing: '/api/v1/billing',
      analytics: '/api/v1/analytics',
      departments: '/api/v1/departments',
      requests: '/api/v1/requests',
      'patient-education': '/api/v1/patient-education',
      'clinical-support': '/api/v1/clinical-support'
    }
  });
});

// ==================== معالجة الأخطاء ====================
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('❌ Error:', err.stack);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Something went wrong!',
    error: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

export default app;