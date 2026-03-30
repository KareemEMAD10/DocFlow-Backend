// src/middlewares/audit.middleware.ts

import { Request, Response, NextFunction } from 'express';

export const auditMiddleware = (entity: string) => {
    return (req: any, res: Response, next: NextFunction) => {
        const start = Date.now();

        res.on('finish', () => {
            const duration = Date.now() - start;
            const log = {
                timestamp: new Date(),
                userId: req.user?.id || 'ANONYMOUS',
                role: req.user?.role || 'NONE',
                method: req.method,
                url: req.originalUrl,
                status: res.statusCode,
                duration: `${duration}ms`,
                ip: req.ip,
                entity: entity  // ✅ إضافة entity
            };

            console.log(`[AUDIT LOG - ${entity}]: ${JSON.stringify(log)}`);
        });

        next();
    };
};