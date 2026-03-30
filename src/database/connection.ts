import { Sequelize } from 'sequelize';
import { config } from '../config/env.js';

export const sequelize = new Sequelize(config.db_url, {
    dialect: 'postgres',
    logging: false, 
    define: {
        timestamps: true,
        underscored: true 
    },
    pool: { max: 10, min: 0, acquire: 30000, idle: 10000 }
});

export const connectDB = async () => {
    try {
        await sequelize.authenticate();
        console.log('✅ PostgreSQL Connection established.');
    } catch (error) {
        console.error('❌ DB Connection Error:', error);
        process.exit(1);
    }
};