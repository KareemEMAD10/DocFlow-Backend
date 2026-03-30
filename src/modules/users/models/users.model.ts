// src/modules/users/models/users.model.ts

import { Model, DataTypes } from 'sequelize';
import { sequelize } from '../../../database/connection.js';
import bcrypt from 'bcryptjs';

// ✅ تعريف أنواع الأدوار
export enum UserRole {
    ADMIN = 'admin',
    DOCTOR = 'doctor',
    RADIOLOGIST = 'radiologist',
    LAB_DOCTOR = 'lab_doctor',
    PHARMACIST = 'pharmacist',
    NURSE = 'nurse',
    STAFF = 'staff',
    PATIENT = 'patient'
}

// ✅ تعريف حالات المستخدم
export enum UserStatus {
    ACTIVE = 'active',
    INACTIVE = 'inactive',
    SUSPENDED = 'suspended',
    PENDING = 'pending'
}

export class UserModel extends Model {
    // ✅ استخدام declare لمنع shadowing للخصائص
    declare id: string;
    declare email: string;
    declare password: string;
    declare name: string;
    declare role: UserRole;
    declare status: UserStatus;
    declare specialization?: string;
    declare department?: string;
    declare phone?: string;
    declare isActive: boolean;
    declare lastLogin?: Date;
    declare twoFactorEnabled?: boolean;
    declare twoFactorSecret?: string;
    declare loginAttempts?: number;
    declare lockUntil?: Date;
    declare createdBy?: string;
    declare updatedBy?: string;
    declare createdAt: Date;
    declare updatedAt: Date;
    declare profilePicture?: string;  // ✅ أضف هذا

    async comparePassword(candidatePassword: string): Promise<boolean> {
        if (!candidatePassword || !this.password) {
            console.log('❌ comparePassword: missing arguments', {
                hasCandidate: !!candidatePassword,
                hasPassword: !!this.password
            });
            return false;
        }
        
        try {
            const result = await bcrypt.compare(candidatePassword, this.password);
            console.log('🔐 comparePassword result:', result);
            return result;
        } catch (error) {
            console.error('❌ comparePassword error:', error);
            return false;
        }
    }

    // ✅ دالة لإرجاع المستخدم بدون بيانات حساسة
    getSafeUser() {
        const data = this.toJSON();
        const { password, twoFactorSecret, loginAttempts, lockUntil, ...safeUser } = data;
        return safeUser;
    }
}

UserModel.init({
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    email: { 
        type: DataTypes.STRING, 
        allowNull: false, 
        unique: true,
        validate: { isEmail: true }
    },
    password: { 
        type: DataTypes.STRING, 
        allowNull: false 
    },
    name: { 
        type: DataTypes.STRING, 
        allowNull: false 
    },
    role: { 
        type: DataTypes.ENUM(...Object.values(UserRole)), 
        allowNull: false,
        defaultValue: UserRole.STAFF
    },
    status: {
        type: DataTypes.ENUM(...Object.values(UserStatus)),
        defaultValue: UserStatus.PENDING
    },
    specialization: { 
        type: DataTypes.STRING,
        allowNull: true 
    },
    department: { 
        type: DataTypes.STRING,
        allowNull: true 
    },
    phone: { 
        type: DataTypes.STRING,
        allowNull: true 
    },
    isActive: { 
        type: DataTypes.BOOLEAN, 
        defaultValue: true,
        field: 'is_active'
    },
    lastLogin: { 
        type: DataTypes.DATE,
        allowNull: true,
        field: 'last_login'
    },
    twoFactorEnabled: { 
        type: DataTypes.BOOLEAN, 
        defaultValue: false,
        field: 'two_factor_enabled'
    },
    twoFactorSecret: { 
        type: DataTypes.STRING,
        allowNull: true,
        field: 'two_factor_secret'
    },
    loginAttempts: { 
        type: DataTypes.INTEGER, 
        defaultValue: 0,
        field: 'login_attempts'
    },
    lockUntil: { 
        type: DataTypes.DATE,
        allowNull: true,
        field: 'lock_until'
    },
    createdBy: { 
        type: DataTypes.UUID,
        allowNull: true,
        field: 'created_by'
    },
    updatedBy: { 
        type: DataTypes.UUID,
        allowNull: true,
        field: 'updated_by'
    },
    profilePicture: {  // ✅ أضف هذا
        type: DataTypes.STRING,
        allowNull: true,
        field: 'profile_picture'
    }
}, {
    sequelize,
    modelName: 'user',
    tableName: 'users',
    timestamps: true,
    underscored: true,
    hooks: {
        beforeCreate: async (user: UserModel) => {
            console.log('\n🔐 ===== BEFORE CREATE HOOK =====');
            console.log('📧 Email:', user.email);
            console.log('🔑 Password before hash:', user.password ? 'exists' : 'missing');
            
            if (user.password) {
                try {
                    const salt = await bcrypt.genSalt(10);
                    console.log('🧂 Salt generated');
                    
                    const hashedPassword = await bcrypt.hash(user.password, salt);
                    console.log('🔒 Password hashed successfully');
                    console.log('   - Hash length:', hashedPassword.length);
                    
                    user.password = hashedPassword;
                } catch (error) {
                    console.error('❌ Error hashing password:', error);
                }
            } else {
                console.log('❌ No password provided');
            }
            console.log('🔐 ===== BEFORE CREATE HOOK END =====\n');
        },
        beforeUpdate: async (user: UserModel) => {
            if (user.changed('password')) {
                console.log('\n🔐 ===== BEFORE UPDATE HOOK =====');
                console.log('📧 Email:', user.email);
                console.log('🔑 Password changed, hashing...');
                
                try {
                    const salt = await bcrypt.genSalt(10);
                    const hashedPassword = await bcrypt.hash(user.password, salt);
                    user.password = hashedPassword;
                    console.log('✅ Password updated and hashed');
                } catch (error) {
                    console.error('❌ Error hashing password on update:', error);
                }
                console.log('🔐 ===== BEFORE UPDATE HOOK END =====\n');
            }
        }
    },
    indexes: [
        { fields: ['email'], unique: true },
        { fields: ['role'] },
        { fields: ['status'] },
        { fields: ['department'] }
    ]
});