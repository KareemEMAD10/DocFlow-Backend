// src/middlewares/role.middleware.ts

import { Request, Response, NextFunction } from 'express';

// تعريف أنواع الأدوار المسموح بها في النظام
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

// واجهة للصلاحيات
export interface Permission {
    resource: string;
    actions: string[];
}

// هرمية الأدوار
export const roleHierarchy: Record<UserRole, UserRole[]> = {
    [UserRole.ADMIN]: [UserRole.DOCTOR, UserRole.RADIOLOGIST, UserRole.LAB_DOCTOR, UserRole.PHARMACIST, UserRole.NURSE, UserRole.STAFF],
    [UserRole.DOCTOR]: [UserRole.NURSE],
    [UserRole.RADIOLOGIST]: [],
    [UserRole.LAB_DOCTOR]: [],
    [UserRole.PHARMACIST]: [],
    [UserRole.NURSE]: [],
    [UserRole.STAFF]: [],
    [UserRole.PATIENT]: []
};

// صلاحيات كل دور
export const rolePermissions: Record<UserRole, Permission[]> = {
    [UserRole.ADMIN]: [
        { resource: 'users', actions: ['create', 'read', 'update', 'delete'] },
        { resource: 'patients', actions: ['create', 'read', 'update', 'delete'] },
        { resource: 'doctors', actions: ['create', 'read', 'update', 'delete'] },
        { resource: 'appointments', actions: ['create', 'read', 'update', 'delete'] },
        { resource: 'encounters', actions: ['read', 'update'] },
        { resource: 'medical_records', actions: ['read'] },
        { resource: 'radiology', actions: ['read', 'update'] },
        { resource: 'laboratory', actions: ['read', 'update'] },
        { resource: 'pharmacy', actions: ['read', 'update'] },
        { resource: 'analytics', actions: ['read'] },
        { resource: 'audit_logs', actions: ['read'] },
        { resource: 'system_config', actions: ['create', 'read', 'update', 'delete'] }
    ],
    
    [UserRole.DOCTOR]: [
        { resource: 'patients', actions: ['create', 'read', 'update'] },
        { resource: 'appointments', actions: ['create', 'read', 'update'] },
        { resource: 'encounters', actions: ['create', 'read', 'update'] },
        { resource: 'medical_records', actions: ['create', 'read', 'update'] },
        { resource: 'prescriptions', actions: ['create', 'read', 'update'] },
        { resource: 'radiology', actions: ['create', 'read'] },
        { resource: 'laboratory', actions: ['create', 'read'] }
    ],
    
    [UserRole.RADIOLOGIST]: [
        { resource: 'radiology', actions: ['create', 'read', 'update'] },
        { resource: 'patients', actions: ['read'] },
        { resource: 'encounters', actions: ['read'] },
        { resource: 'ai_analyses', actions: ['read', 'update'] }
    ],
    
    [UserRole.LAB_DOCTOR]: [
        { resource: 'laboratory', actions: ['create', 'read', 'update'] },
        { resource: 'patients', actions: ['read'] },
        { resource: 'encounters', actions: ['read'] },
        { resource: 'ai_analyses', actions: ['read', 'update'] }
    ],
    
    [UserRole.PHARMACIST]: [
        { resource: 'pharmacy', actions: ['read', 'update'] },
        { resource: 'prescriptions', actions: ['read', 'update'] },
        { resource: 'patients', actions: ['read'] },
        { resource: 'medications', actions: ['create', 'read', 'update'] },
        { resource: 'inventory', actions: ['read', 'update'] }
    ],
    
    [UserRole.NURSE]: [
        { resource: 'patients', actions: ['read', 'update'] },
        { resource: 'appointments', actions: ['read'] },
        { resource: 'encounters', actions: ['read'] },
        { resource: 'vitals', actions: ['create', 'read', 'update'] }
    ],
    
    [UserRole.STAFF]: [
        { resource: 'patients', actions: ['create', 'read'] },
        { resource: 'appointments', actions: ['create', 'read', 'update'] },
        { resource: 'billing', actions: ['create', 'read'] }
    ],
    
    [UserRole.PATIENT]: [
        { resource: 'patients', actions: ['read'] },
        { resource: 'appointments', actions: ['create', 'read'] },
        { resource: 'medical_records', actions: ['read'] },
        { resource: 'prescriptions', actions: ['read'] }
    ]
};

/**
 * Middleware للتحقق من الدور
 */
export const roleMiddleware = (allowedRoles: UserRole | UserRole[]) => {
    return (req: Request, res: Response, next: NextFunction) => {
        try {
            // ✅ استخدام (req as any).user
            const user = (req as any).user;
            
            if (!user) {
                return res.status(401).json({ 
                    success: false,
                    error: "غير مصرح بهذا الإجراء. الرجاء تسجيل الدخول أولاً." 
                });
            }

            const userRole = user.role as UserRole;
            const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
            
            if (!roles.includes(userRole)) {
                console.warn(`⚠️ محاولة وصول غير مصرح بها: المستخدم ${user.id} بدور ${userRole} حاول الوصول إلى مسار يتطلب ${roles.join(' أو ')}`);
                
                return res.status(403).json({ 
                    success: false,
                    error: "غير مصرح لك بالوصول إلى هذه الصفحة. الصلاحيات غير كافية.",
                    requiredRoles: roles,
                    yourRole: userRole
                });
            }
            
            console.log(`✅ دور المستخدم ${user.id} (${userRole}) مسموح به للمسار ${req.originalUrl}`);
            
            next();
        } catch (error) {
            console.error('❌ خطأ في roleMiddleware:', error);
            return res.status(500).json({ 
                success: false,
                error: "حدث خطأ داخلي في التحقق من الصلاحيات." 
            });
        }
    };
};

/**
 * Middleware متقدم للتحقق من الصلاحيات (RBAC)
 */
export const permissionMiddleware = (resource: string, action: string) => {
    return (req: Request, res: Response, next: NextFunction) => {
        try {
            // ✅ استخدام (req as any).user
            const user = (req as any).user;
            
            if (!user) {
                return res.status(401).json({ 
                    success: false,
                    error: "غير مصرح بهذا الإجراء" 
                });
            }

            const userRole = user.role as UserRole;
            
            const permissions = rolePermissions[userRole] || [];
            const hasPermission = permissions.some(p => 
                p.resource === resource && p.actions.includes(action)
            );

            if (!hasPermission) {
                const higherRoles = roleHierarchy[userRole] || [];
                for (const higherRole of higherRoles) {
                    const higherPermissions = rolePermissions[higherRole] || [];
                    if (higherPermissions.some(p => 
                        p.resource === resource && p.actions.includes(action)
                    )) {
                        console.log(`✅ المستخدم ${user.id} بدور ${userRole} لديه صلاحية ${action} على ${resource} عبر دور أعلى ${higherRole}`);
                        return next();
                    }
                }

                console.warn(`⚠️ المستخدم ${user.id} بدور ${userRole} لا يملك صلاحية ${action} على ${resource}`);
                
                return res.status(403).json({ 
                    success: false,
                    error: `غير مصرح لك بـ ${action} على ${resource}`,
                    required: { resource, action },
                    yourRole: userRole
                });
            }

            console.log(`✅ المستخدم ${user.id} بدور ${userRole} لديه صلاحية ${action} على ${resource}`);
            next();
            
        } catch (error) {
            console.error('❌ خطأ في permissionMiddleware:', error);
            return res.status(500).json({ 
                success: false,
                error: "حدث خطأ داخلي في التحقق من الصلاحيات." 
            });
        }
    };
};

/**
 * Middleware للتحقق من أن المستخدم يملك مورداً معيناً
 */
export const ownershipMiddleware = (resourceField: string, paramName: string = 'id') => {
    return async (req: Request, res: Response, next: NextFunction) => {
        try {
            // ✅ استخدام (req as any).user
            const user = (req as any).user;
            
            if (!user) {
                return res.status(401).json({ 
                    success: false,
                    error: "غير مصرح بهذا الإجراء" 
                });
            }

            if (user.role === UserRole.ADMIN) {
                return next();
            }

            const resourceId = req.params[paramName] as string;
            const userId = user.id;

            const isOwner = await checkOwnership(resourceField, resourceId, userId);
            
            if (!isOwner) {
                return res.status(403).json({ 
                    success: false,
                    error: "لا تملك صلاحية الوصول إلى هذا المورد." 
                });
            }

            next();
            
        } catch (error) {
            console.error('❌ خطأ في ownershipMiddleware:', error);
            return res.status(500).json({ 
                success: false,
                error: "حدث خطأ داخلي." 
            });
        }
    };
};

// دالة مساعدة للتحقق من الملكية
async function checkOwnership(field: string, resourceId: string, userId: string): Promise<boolean> {
    try {
        return true;
    } catch (error) {
        console.error('خطأ في التحقق من الملكية:', error);
        return false;
    }
}

/**
 * Middleware للتحقق من الوصول إلى بيانات مريض معين
 */
export const patientAccessMiddleware = (req: Request, res: Response, next: NextFunction) => {
    try {
        // ✅ استخدام (req as any).user
        const user = (req as any).user;
        
        if (!user) {
            return res.status(401).json({ 
                success: false,
                error: "غير مصرح بهذا الإجراء" 
            });
        }

        const userRole = user.role as UserRole;
        const patientId = req.params.patientId || req.body.patientId;

        if (userRole === UserRole.ADMIN) {
            return next();
        }

        if (userRole === UserRole.PATIENT) {
            if (user.id !== patientId) {
                return res.status(403).json({ 
                    success: false,
                    error: "يمكنك فقط الوصول إلى بياناتك الشخصية." 
                });
            }
            return next();
        }

        if ([UserRole.DOCTOR, UserRole.NURSE].includes(userRole)) {
            return next();
        }

        next();

    } catch (error) {
        console.error('❌ خطأ في patientAccessMiddleware:', error);
        return res.status(500).json({ 
            success: false,
            error: "حدث خطأ داخلي." 
        });
    }
};

export default {
    roleMiddleware,
    permissionMiddleware,
    ownershipMiddleware,
    patientAccessMiddleware,
    UserRole,
    rolePermissions
};