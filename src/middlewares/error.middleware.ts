import { Request, Response, NextFunction } from 'express';

export const errorMiddleware = (err: any, req: Request, res: Response, next: NextFunction) => {
    const statusCode = err.statusCode || 500;
    const message = err.message || 'Internal Server Error';

    // تسجيل الخطأ في الـ Console للـ Developer
    console.error(`[ERROR]: ${message}`, {
        stack: err.stack,
        path: req.path,
        method: req.method
    });

    // الرد على العميل بشكل نظيف
    res.status(statusCode).json({
        success: false,
        error: {
            message: message,
            // اظهر الـ Stack فقط في بيئة التطوير
            ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
        }
    });
};