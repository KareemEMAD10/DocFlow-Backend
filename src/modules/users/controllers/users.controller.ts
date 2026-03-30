// src/modules/users/controllers/users.controller.ts

import { Request, Response } from 'express';
import { UserModel, UserRole, UserStatus } from '../models/users.model.js';
import { Op } from 'sequelize';
import { sequelize } from '../../../database/connection.js';
import { AuditLogModel } from '../../audit/models/audit.log.model.js';
import { JWTUtil } from '../../../utils/jwt.js';
import { HashUtil } from '../../../utils/hash.js';

export class UsersController {
    
    // ==================== المصادقة (Auth) ====================
    
    /**
     * تسجيل مستخدم جديد
     * POST /api/v1/users/register
     */
    static async register(req: Request, res: Response) {
        try {
            const { email, password, name, role, phone, specialization, department } = req.body;

            // التحقق من المدخلات
            if (!email || !password || !name) {
                return res.status(400).json({
                    success: false,
                    error: "البريد الإلكتروني وكلمة المرور والاسم مطلوبون"
                });
            }

            // التحقق من قوة كلمة المرور
            const strengthCheck = HashUtil.validatePasswordStrength(password);
            if (!strengthCheck.valid) {
                return res.status(400).json({
                    success: false,
                    error: "كلمة المرور ضعيفة",
                    messages: strengthCheck.messages
                });
            }

            // التحقق من عدم وجود المستخدم
            const existingUser = await UserModel.findOne({ where: { email } });
            if (existingUser) {
                return res.status(400).json({
                    success: false,
                    error: "البريد الإلكتروني مستخدم بالفعل"
                });
            }

            // إنشاء المستخدم
            const user = await UserModel.create({
                email,
                password,
                name,
                role: role || UserRole.PATIENT,
                phone,
                specialization,
                department,
                is_active: true,
                status: UserStatus.ACTIVE
            });

            // إنشاء التوكن
            const token = JWTUtil.generateToken({
                id: user.id,
                email: user.email,
                role: user.role,
                name: user.name
            });

            return res.status(201).json({
                success: true,
                message: "✅ تم إنشاء الحساب بنجاح",
                data: {
                    token,
                    user: user.getSafeUser()
                }
            });

        } catch (error: any) {
            console.error('❌ Register error:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في إنشاء الحساب"
            });
        }
    }

    /**
     * تسجيل دخول المستخدم
     * POST /api/v1/users/login
     */
    static async login(req: Request, res: Response) {
        try {
            const { email, password } = req.body;
            console.log('\n🔐 ===== LOGIN ATTEMPT =====');
            console.log('📧 Email:', email);

            if (!email || !password) {
                console.log('❌ Missing email or password');
                return res.status(400).json({
                    success: false,
                    error: "البريد الإلكتروني وكلمة المرور مطلوبان"
                });
            }

            // البحث عن المستخدم
            console.log('🔍 Searching for user...');
            const user = await UserModel.findOne({ where: { email } });

            if (!user) {
                console.log('❌ User not found');
                return res.status(401).json({
                    success: false,
                    error: "البريد الإلكتروني أو كلمة المرور غير صحيحة"
                });
            }

            console.log('✅ User found:', user.id);

            // ✅ طباعة كل بيانات المستخدم للتشخيص
            console.log('\n📊 User data from DB:');
            console.log('   - ID:', user.id);
            console.log('   - Email:', user.email);
            console.log('   - Role:', user.role);
            
            // ✅ تجربة عدة طرق للوصول إلى is_active
            const isActiveValue1 = user.getDataValue('is_active');
            const isActiveValue2 = user.getDataValue('isActive');
            const isActiveValue3 = (user as any).isActive;
            const userJSON = user.toJSON();
            
            console.log('   - is_active (getDataValue):', isActiveValue1);
            console.log('   - isActive (getDataValue):', isActiveValue2);
            console.log('   - isActive (property):', isActiveValue3);
            console.log('   - userJSON.isActive:', userJSON.isActive);
            console.log('   - userJSON.is_active:', userJSON.is_active);
            console.log('   - status:', user.getDataValue('status'));
            console.log('   - Raw JSON:', JSON.stringify(userJSON, null, 2));

            // ✅ تحديد القيمة الصحيحة لـ is_active
            let isActive = false;
            
            // تجربة جميع الاحتمالات الممكنة
            if (userJSON.is_active !== undefined) {
                isActive = userJSON.is_active === true || userJSON.is_active === 't' || userJSON.is_active === 'true' || userJSON.is_active === 1;
                console.log('📌 Using userJSON.is_active:', userJSON.is_active);
            } else if (userJSON.isActive !== undefined) {
                isActive = userJSON.isActive === true || userJSON.isActive === 't' || userJSON.isActive === 'true' || userJSON.isActive === 1;
                console.log('📌 Using userJSON.isActive:', userJSON.isActive);
            } else if (isActiveValue1 !== undefined) {
                isActive = isActiveValue1 === true || isActiveValue1 === 't' || isActiveValue1 === 'true' || isActiveValue1 === 1;
                console.log('📌 Using getDataValue is_active:', isActiveValue1);
            } else if (isActiveValue2 !== undefined) {
                isActive = isActiveValue2 === true || isActiveValue2 === 't' || isActiveValue2 === 'true' || isActiveValue2 === 1;
                console.log('📌 Using getDataValue isActive:', isActiveValue2);
            } else if (isActiveValue3 !== undefined) {
                isActive = isActiveValue3 === true || isActiveValue3 === 't' || isActiveValue3 === 'true' || isActiveValue3 === 1;
                console.log('📌 Using property isActive:', isActiveValue3);
            }

            console.log('🔄 Final isActive value:', isActive);

            if (!isActive) {
                console.log('❌ User is inactive, access denied');
                return res.status(403).json({
                    success: false,
                    error: "هذا الحساب غير نشط. يرجى التواصل مع المسؤول"
                });
            }

            // التحقق من كلمة المرور
            console.log('\n🔑 Checking password...');
            const isPasswordValid = await user.comparePassword(password);
            console.log('✅ Password valid:', isPasswordValid);

            if (!isPasswordValid) {
                console.log('❌ Invalid password');
                return res.status(401).json({
                    success: false,
                    error: "البريد الإلكتروني أو كلمة المرور غير صحيحة"
                });
            }

            // تحديث آخر تسجيل دخول
            console.log('📝 Updating last_login...');
            await user.update({ last_login: new Date() });

            // إنشاء التوكن
            console.log('🎫 Generating token...');
            const token = JWTUtil.generateToken({
                id: user.id,
                email: user.email,
                role: user.role,
                name: user.name
            });

            console.log('✅ Login successful for:', user.email);
            console.log('===== LOGIN COMPLETE =====\n');

            return res.status(200).json({
                success: true,
                message: "تم تسجيل الدخول بنجاح",
                data: {
                    token,
                    user: user.getSafeUser()
                }
            });

        } catch (error: any) {
            console.error('❌ Login error:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في تسجيل الدخول"
            });
        }
    }

    // ==================== الملف الشخصي ====================
    
    /**
     * الحصول على الملف الشخصي للمستخدم الحالي
     */
    static async getProfile(req: Request, res: Response) {
        try {
            const userId = (req as any).user?.id;
            
            const user = await UserModel.findByPk(userId, {
                attributes: { 
                    exclude: ['password', 'two_factor_secret', 'login_attempts', 'lock_until'] 
                }
            });

            if (!user) {
                return res.status(404).json({
                    success: false,
                    error: "المستخدم غير موجود"
                });
            }

            return res.status(200).json({
                success: true,
                data: user
            });

        } catch (error: any) {
            console.error('❌ Error getting profile:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في جلب الملف الشخصي"
            });
        }
    }

    /**
     * تحديث الملف الشخصي
     */
    static async updateProfile(req: Request, res: Response) {
        try {
            const userId = (req as any).user?.id;
            const updates = req.body;

            // منع تحديث الحقول الحساسة
            const allowedUpdates = ['name', 'phone', 'address', 'specialization', 'department'];
            const filteredUpdates: any = {};
            
            allowedUpdates.forEach(field => {
                if (updates[field] !== undefined) {
                    filteredUpdates[field] = updates[field];
                }
            });

            const user = await UserModel.findByPk(userId);

            if (!user) {
                return res.status(404).json({
                    success: false,
                    error: "المستخدم غير موجود"
                });
            }

            await user.update(filteredUpdates);

            return res.status(200).json({
                success: true,
                message: "✅ تم تحديث الملف الشخصي بنجاح",
                data: user.getSafeUser()
            });

        } catch (error: any) {
            console.error('❌ Error updating profile:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في تحديث الملف الشخصي"
            });
        }
    }

    /**
     * تغيير كلمة المرور
     */
    static async changePassword(req: Request, res: Response) {
        try {
            const userId = (req as any).user?.id;
            const { currentPassword, newPassword } = req.body;

            const user = await UserModel.findByPk(userId);

            if (!user) {
                return res.status(404).json({
                    success: false,
                    error: "المستخدم غير موجود"
                });
            }

            // التحقق من كلمة المرور الحالية
            const isValid = await user.comparePassword(currentPassword);
            if (!isValid) {
                return res.status(401).json({
                    success: false,
                    error: "كلمة المرور الحالية غير صحيحة"
                });
            }

            // التحقق من قوة كلمة المرور الجديدة
            const strengthCheck = HashUtil.validatePasswordStrength(newPassword);
            if (!strengthCheck.valid) {
                return res.status(400).json({
                    success: false,
                    error: "كلمة المرور ضعيفة",
                    messages: strengthCheck.messages
                });
            }

            // تحديث كلمة المرور
            user.password = newPassword;
            await user.save();

            return res.status(200).json({
                success: true,
                message: "✅ تم تغيير كلمة المرور بنجاح"
            });

        } catch (error: any) {
            console.error('❌ Error changing password:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في تغيير كلمة المرور"
            });
        }
    }

    /**
     * تفعيل المصادقة الثنائية
     */
    static async enable2FA(req: Request, res: Response) {
        try {
            const userId = (req as any).user?.id;
            
            const user = await UserModel.findByPk(userId);

            if (!user) {
                return res.status(404).json({
                    success: false,
                    error: "المستخدم غير موجود"
                });
            }

            // توليد secret للمصادقة الثنائية
            const secret = HashUtil.generateRandomToken(20);
            
            await user.update({
                two_factor_enabled: true,
                two_factor_secret: secret
            });

            return res.status(200).json({
                success: true,
                message: "✅ تم تفعيل المصادقة الثنائية",
                data: { secret }
            });

        } catch (error: any) {
            console.error('❌ Error enabling 2FA:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في تفعيل المصادقة الثنائية"
            });
        }
    }

    /**
     * إلغاء المصادقة الثنائية
     */
    static async disable2FA(req: Request, res: Response) {
        try {
            const userId = (req as any).user?.id;
            
            const user = await UserModel.findByPk(userId);

            if (!user) {
                return res.status(404).json({
                    success: false,
                    error: "المستخدم غير موجود"
                });
            }

            await user.update({
                two_factor_enabled: false,
                two_factor_secret: null
            });

            return res.status(200).json({
                success: true,
                message: "✅ تم إلغاء المصادقة الثنائية"
            });

        } catch (error: any) {
            console.error('❌ Error disabling 2FA:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في إلغاء المصادقة الثنائية"
            });
        }
    }

    // ==================== إدارة المستخدمين (للأدمن) ====================

    /**
     * الحصول على جميع المستخدمين
     */
    static async getAllUsers(req: Request, res: Response) {
        try {
            const { page = 1, limit = 20, role, status, search } = req.query;
            const offset = (Number(page) - 1) * Number(limit);

            const whereClause: any = {};

            if (role) whereClause.role = role;
            if (status) whereClause.status = status;

            if (search) {
                whereClause[Op.or] = [
                    { name: { [Op.iLike]: `%${search}%` } },
                    { email: { [Op.iLike]: `%${search}%` } },
                    { phone: { [Op.iLike]: `%${search}%` } }
                ];
            }

            const users = await UserModel.findAndCountAll({
                where: whereClause,
                attributes: { exclude: ['password', 'two_factor_secret', 'login_attempts', 'lock_until'] },
                limit: Number(limit),
                offset,
                order: [['created_at', 'DESC']]
            });

            return res.status(200).json({
                success: true,
                data: users.rows,
                pagination: {
                    total: users.count,
                    page: Number(page),
                    totalPages: Math.ceil(users.count / Number(limit))
                }
            });

        } catch (error: any) {
            console.error('❌ Error fetching users:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في جلب المستخدمين"
            });
        }
    }

    /**
     * الحصول على مستخدم بالـ ID
     */
    static async getUserById(req: Request, res: Response) {
        try {
            const { id } = req.params;

            const user = await UserModel.findByPk(id as string, {
                attributes: { exclude: ['password', 'two_factor_secret'] }
            });

            if (!user) {
                return res.status(404).json({
                    success: false,
                    error: "المستخدم غير موجود"
                });
            }

            return res.status(200).json({
                success: true,
                data: user
            });

        } catch (error: any) {
            console.error('❌ Error fetching user:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في جلب المستخدم"
            });
        }
    }

    /**
     * إنشاء مستخدم جديد
     */
    static async createUser(req: Request, res: Response) {
        try {
            const adminId = (req as any).user?.id;
            const { email, password, name, role, phone, specialization, department } = req.body;

            // التحقق من وجود المستخدم
            const existingUser = await UserModel.findOne({ where: { email } });
            if (existingUser) {
                return res.status(400).json({
                    success: false,
                    error: "البريد الإلكتروني مستخدم بالفعل"
                });
            }

            // إنشاء المستخدم
            const user = await UserModel.create({
                email,
                password,
                name,
                role: role || UserRole.STAFF,
                phone,
                specialization,
                department,
                is_active: true,
                created_by: adminId
            });

            // تسجيل العملية
            await AuditLogModel.create({
                userId: adminId,
                action: 'CREATE_USER',
                entity: 'User',
                entityId: user.id,
                newValues: { email, name, role }
            });

            return res.status(201).json({
                success: true,
                message: "✅ تم إنشاء المستخدم بنجاح",
                data: user.getSafeUser()
            });

        } catch (error: any) {
            console.error('❌ Error creating user:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في إنشاء المستخدم"
            });
        }
    }

    /**
     * تحديث مستخدم
     */
    static async updateUser(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const adminId = (req as any).user?.id;
            const updates = req.body;

            // منع تحديث الحقول الحساسة
            delete updates.password;
            delete updates.id;

            const user = await UserModel.findByPk(id as string);

            if (!user) {
                return res.status(404).json({
                    success: false,
                    error: "المستخدم غير موجود"
                });
            }

            const oldValues = { ...user.getSafeUser() };
            await user.update({ ...updates, updated_by: adminId });

            // تسجيل العملية
            await AuditLogModel.create({
                userId: adminId,
                action: 'UPDATE_USER',
                entity: 'User',
                entityId: id,
                oldValues,
                newValues: updates
            });

            return res.status(200).json({
                success: true,
                message: "✅ تم تحديث المستخدم بنجاح",
                data: user.getSafeUser()
            });

        } catch (error: any) {
            console.error('❌ Error updating user:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في تحديث المستخدم"
            });
        }
    }

    /**
     * حذف مستخدم
     */
    static async deleteUser(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const adminId = (req as any).user?.id;

            const user = await UserModel.findByPk(id as string);

            if (!user) {
                return res.status(404).json({
                    success: false,
                    error: "المستخدم غير موجود"
                });
            }

            // منع حذف آخر أدمن
            if (user.role === UserRole.ADMIN) {
                const adminCount = await UserModel.count({ where: { role: UserRole.ADMIN } });
                if (adminCount <= 1) {
                    return res.status(400).json({
                        success: false,
                        error: "لا يمكن حذف آخر أدمن في النظام"
                    });
                }
            }

            await user.destroy();

            // تسجيل العملية
            await AuditLogModel.create({
                userId: adminId,
                action: 'DELETE_USER',
                entity: 'User',
                entityId: id,
                oldValues: user.getSafeUser()
            });

            return res.status(200).json({
                success: true,
                message: "✅ تم حذف المستخدم بنجاح"
            });

        } catch (error: any) {
            console.error('❌ Error deleting user:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في حذف المستخدم"
            });
        }
    }

    /**
     * تغيير حالة المستخدم
     */
    static async changeUserStatus(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const { status } = req.body;
            const adminId = (req as any).user?.id;

            const user = await UserModel.findByPk(id as string);

            if (!user) {
                return res.status(404).json({
                    success: false,
                    error: "المستخدم غير موجود"
                });
            }

            // استخدام getDataValue للوصول للقيمة القديمة
            const oldStatus = user.getDataValue('is_active');
            await user.update({ is_active: status, updated_by: adminId });

            // تسجيل العملية
            await AuditLogModel.create({
                userId: adminId,
                action: 'CHANGE_STATUS',
                entity: 'User',
                entityId: id,
                oldValues: { is_active: oldStatus },
                newValues: { is_active: status }
            });

            return res.status(200).json({
                success: true,
                message: `✅ تم ${status ? 'تفعيل' : 'تعطيل'} المستخدم بنجاح`
            });

        } catch (error: any) {
            console.error('❌ Error changing user status:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في تغيير حالة المستخدم"
            });
        }
    }

    /**
     * إعادة تعيين كلمة المرور
     */
    static async resetPassword(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const adminId = (req as any).user?.id;

            const user = await UserModel.findByPk(id as string);

            if (!user) {
                return res.status(404).json({
                    success: false,
                    error: "المستخدم غير موجود"
                });
            }

            // توليد كلمة مرور مؤقتة
            const tempPassword = HashUtil.generateStrongPassword(10);
            user.password = tempPassword;
            await user.save();

            // تسجيل العملية
            await AuditLogModel.create({
                userId: adminId,
                action: 'RESET_PASSWORD',
                entity: 'User',
                entityId: id
            });

            return res.status(200).json({
                success: true,
                message: "✅ تم إعادة تعيين كلمة المرور",
                data: { tempPassword }
            });

        } catch (error: any) {
            console.error('❌ Error resetting password:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في إعادة تعيين كلمة المرور"
            });
        }
    }

    /**
     * البحث المتقدم عن المستخدمين
     */
    static async searchUsers(req: Request, res: Response) {
        try {
            const { q, role, department, isActive } = req.query;

            const whereClause: any = {};

            if (q) {
                whereClause[Op.or] = [
                    { name: { [Op.iLike]: `%${q}%` } },
                    { email: { [Op.iLike]: `%${q}%` } },
                    { phone: { [Op.iLike]: `%${q}%` } }
                ];
            }

            if (role) whereClause.role = role;
            if (department) whereClause.department = department;
            
            // تعديل اسم الحقل إلى is_active
            if (isActive !== undefined) {
                whereClause.is_active = isActive === 'true';
            }

            const users = await UserModel.findAll({
                where: whereClause,
                attributes: { exclude: ['password', 'two_factor_secret'] },
                limit: 50,
                order: [['name', 'ASC']]
            });

            return res.status(200).json({
                success: true,
                data: users,
                total: users.length
            });

        } catch (error: any) {
            console.error('❌ Error searching users:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في البحث"
            });
        }
    }

    /**
     * الحصول على مستخدمين حسب القسم
     */
    static async getUsersByDepartment(req: Request, res: Response) {
        try {
            const { department } = req.params;

            const users = await UserModel.findAll({
                where: { department },
                attributes: { exclude: ['password', 'two_factor_secret'] },
                order: [['name', 'ASC']]
            });

            return res.status(200).json({
                success: true,
                data: users
            });

        } catch (error: any) {
            console.error('❌ Error fetching users by department:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في جلب المستخدمين"
            });
        }
    }

    /**
     * الحصول على مستخدمين حسب الدور
     */
    static async getUsersByRole(req: Request, res: Response) {
        try {
            const { role } = req.params;

            const users = await UserModel.findAll({
                where: { role },
                attributes: { exclude: ['password', 'two_factor_secret'] },
                order: [['name', 'ASC']]
            });

            return res.status(200).json({
                success: true,
                data: users
            });

        } catch (error: any) {
            console.error('❌ Error fetching users by role:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في جلب المستخدمين"
            });
        }
    }

    /**
     * إحصائيات المستخدمين
     */
    static async getUserStatistics(req: Request, res: Response) {
        try {
            const total = await UserModel.count();
            
            // تعديل اسم الحقل إلى is_active
            const active = await UserModel.count({ where: { is_active: true } });
            const inactive = await UserModel.count({ where: { is_active: false } });

            const byRole = await UserModel.findAll({
                attributes: [
                    'role',
                    [sequelize.fn('COUNT', sequelize.col('role')), 'count']
                ],
                group: ['role']
            });

            const recentUsers = await UserModel.findAll({
                attributes: ['id', 'name', 'email', 'role', 'created_at'],
                limit: 10,
                order: [['created_at', 'DESC']]
            });

            return res.status(200).json({
                success: true,
                data: {
                    total,
                    active,
                    inactive,
                    byRole,
                    recentUsers
                }
            });

        } catch (error: any) {
            console.error('❌ Error getting user statistics:', error);
            return res.status(500).json({
                success: false,
                error: error.message || "حدث خطأ في جلب الإحصائيات"
            });
        }
    }
}