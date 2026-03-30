// src/middlewares/auth.middleware.ts

import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';

export const authMiddleware = (req: Request, res: Response, next: NextFunction) => {
    const token = req.headers.authorization?.split(' ')[1];
    console.log('🔐 authMiddleware - token exists:', !!token);

    if (!token) {
        console.log('❌ No token');
        return res.status(401).json({ 
            success: false,
            message: "غير مصرح لك بالدخول - التوكن مفقود" 
        });
    }

    try {
        const decoded = jwt.verify(token, config.JWT_SECRET as string);
        console.log('🔐 authMiddleware - decoded user:', JSON.stringify(decoded, null, 2));
        (req as any).user = decoded; 
        next();
    } catch (error) {
        console.error('❌ authMiddleware - verification error:', error);
        return res.status(401).json({ 
            success: false,
            message: "توكن غير صالح أو انتهت صلاحيته" 
        });
    }
};

export const authorize = (roles: string[]) => {
    return (req: any, res: Response, next: NextFunction) => {
        if (!req.user) {
            return res.status(401).json({ 
                success: false,
                message: "غير مصرح لك بالدخول - الرجاء تسجيل الدخول أولاً" 
            });
        }

        if (!roles.includes(req.user.role)) {
            return res.status(403).json({ 
                success: false,
                message: "خطأ في الصلاحيات: لا يمكنك الوصول لهذا الجزء من النظام." 
            });
        }
        
        next();
    };
};