// src/utils/jwt.ts

import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export class JWTUtil {
    static generateToken(payload: any): string {
        return jwt.sign(payload, env.JWT_SECRET, { expiresIn: '7d' });
    }

    static verifyToken(token: string): any {
        return jwt.verify(token, env.JWT_SECRET);
    }

    static extractTokenFromHeader(authHeader?: string): string | null {
        if (!authHeader) return null;
        const [type, token] = authHeader.split(' ');
        return type === 'Bearer' ? token : null;
    }
}

// ✅ إضافة دالة منفصلة للـ WebSocket
export const verifyToken = (token: string): any => {
    try {
        return jwt.verify(token, env.JWT_SECRET);
    } catch (error) {
        throw new Error('Invalid token');
    }
};

// ✅ اختياري: تصدير الدوال الأخرى للاستخدام المباشر
export const generateToken = (payload: any): string => {
    return jwt.sign(payload, env.JWT_SECRET, { expiresIn: '7d' });
};

export const extractTokenFromHeader = (authHeader?: string): string | null => {
    if (!authHeader) return null;
    const [type, token] = authHeader.split(' ');
    return type === 'Bearer' ? token : null;
};