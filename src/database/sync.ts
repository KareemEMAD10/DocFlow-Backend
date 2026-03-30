// src/database/sync.ts

import { sequelize } from './connection.js';

// استيراد جميع الموديلات
import '../modules/users/models/users.model';
import '../modules/patients/models/patients.model';
import '../modules/doctors/models/doctors.model';
import '../modules/appointments/models/appointments.model';
import '../modules/departments/models/departments.model';
import '../modules/encounters/models/encounter.model';
import '../modules/medical_records/models/medical_record.model';
import '../modules/pharmacy/models/prescription.model';
import '../modules/pharmacy/models/medication.model';
import '../modules/laboratory/models/lab.test.model';
import '../modules/radiology/models/radiology.model';
import '../modules/billing/models/billing.model';
import '../modules/audit/models/audit.log.model';
import '../modules/ai_education/models/ai_analysis.model';
import '../modules/analytics/models/analytics.model';

const syncDatabase = async () => {
    try {
        console.log('🔄 Syncing database models...');
        await sequelize.sync({ alter: true });
        console.log('✅ All models synchronized successfully.');
        
        const tables = await sequelize.getQueryInterface().showAllTables();
        console.log('📊 Tables created:');
        tables.forEach(table => console.log(`   - ${table}`));
        
    } catch (error) {
        console.error('❌ Synchronization Error:', error);
    }
};

// تنفيذ المزامنة مباشرة
syncDatabase().then(() => {
    console.log('✨ Database sync completed');
    process.exit(0);
}).catch((error) => {
    console.error('💥 Fatal error:', error);
    process.exit(1);
});