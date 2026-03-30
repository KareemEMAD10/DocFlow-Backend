import multer from 'multer';
import { Request } from 'express';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';

// ==================== أنواع الملفات المسموحة ====================

enum FileType {
    RADIOLOGY = 'radiology',
    LAB = 'lab',
    DOCUMENT = 'document',
    PROFILE = 'profile',
    PRESCRIPTION = 'prescription'
}

// ==================== إعدادات الملفات ====================

const ALLOWED_MIME_TYPES = {
    [FileType.RADIOLOGY]: ['image/jpeg', 'image/jpg', 'image/png', 'image/dicom', 'application/dicom', 'image/dcm'],
    [FileType.LAB]: ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'],
    [FileType.DOCUMENT]: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'image/jpeg', 'image/png'],
    [FileType.PROFILE]: ['image/jpeg', 'image/jpg', 'image/png', 'image/gif'],
    [FileType.PRESCRIPTION]: ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png']
};

const MAX_FILE_SIZES = {
    [FileType.RADIOLOGY]: 50 * 1024 * 1024,
    [FileType.LAB]: 20 * 1024 * 1024,
    [FileType.DOCUMENT]: 20 * 1024 * 1024,
    [FileType.PROFILE]: 5 * 1024 * 1024,
    [FileType.PRESCRIPTION]: 10 * 1024 * 1024
};

// ==================== إنشاء المجلدات ====================

const createUploadDirectories = () => {
    const dirs = [
        'uploads',
        'uploads/radiology',
        'uploads/lab',
        'uploads/documents',
        'uploads/profiles',
        'uploads/prescriptions',
        'uploads/temp'
    ];
    
    dirs.forEach(dir => {
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
            console.log(`✅ Created directory: ${dir}`);
        }
    });
};

createUploadDirectories();

// ==================== تكوين التخزين ====================

const storage = multer.diskStorage({
    destination: (req: Request, file: Express.Multer.File, cb) => {
        try {
            const fileType = req.body.fileType || FileType.DOCUMENT;
            const patientId = req.body.patientId || 'unknown';
            
            let uploadPath = 'uploads/temp';
            
            switch(fileType) {
                case FileType.RADIOLOGY:
                    uploadPath = `uploads/radiology/${patientId}`;
                    break;
                case FileType.LAB:
                    uploadPath = `uploads/lab/${patientId}`;
                    break;
                case FileType.DOCUMENT:
                    uploadPath = `uploads/documents/${patientId}`;
                    break;
                case FileType.PROFILE:
                    uploadPath = 'uploads/profiles';
                    break;
                case FileType.PRESCRIPTION:
                    uploadPath = `uploads/prescriptions/${patientId}`;
                    break;
            }
            
            if (!fs.existsSync(uploadPath)) {
                fs.mkdirSync(uploadPath, { recursive: true });
            }
            
            cb(null, uploadPath);
        } catch (error) {
            cb(error as Error, 'uploads/temp');
        }
    },
    
    filename: (req: Request, file: Express.Multer.File, cb) => {
        try {
            const uniqueId = uuidv4();
            const timestamp = Date.now();
            const patientId = req.body.patientId || 'unknown';
            const fileType = req.body.fileType || 'file';
            
            const ext = path.extname(file.originalname) || 
                       (file.mimetype === 'application/pdf' ? '.pdf' : '.jpg');
            
            const cleanOriginalName = file.originalname
                .replace(/[^a-zA-Z0-9\u0600-\u06FF.]/g, '_')
                .substring(0, 50);
            
            const filename = `${fileType}_${patientId}_${timestamp}_${uniqueId}${ext}`;
            
            cb(null, filename);
        } catch (error) {
            cb(error as Error, `error_${Date.now()}${path.extname(file.originalname)}`);
        }
    }
});

// ==================== فحص نوع الملف ====================

const fileFilter = (req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
    try {
        const fileType = req.body.fileType || FileType.DOCUMENT;
        const allowedMimeTypes = ALLOWED_MIME_TYPES[fileType as FileType] || ALLOWED_MIME_TYPES[FileType.DOCUMENT];
        
        if (allowedMimeTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            const ext = path.extname(file.originalname).toLowerCase();
            const allowedExts = ['.jpg', '.jpeg', '.png', '.pdf', '.dcm', '.doc', '.docx'];
            
            if (allowedExts.includes(ext)) {
                console.log(`⚠️ File with extension ${ext} allowed despite mime type ${file.mimetype}`);
                cb(null, true);
            } else {
                cb(new Error(`نوع الملف غير مسموح به. الأنواع المسموحة: ${allowedMimeTypes.join(', ')}`));
            }
        }
    } catch (error) {
        cb(error as Error);
    }
};

// ==================== إنشاء middleware ====================

const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: {
        fileSize: 10 * 1024 * 1024,
        files: 5
    }
});

const uploadRadiology = multer({
    storage: storage,
    fileFilter: (req, file, cb) => {
        req.body.fileType = FileType.RADIOLOGY;
        return fileFilter(req, file, cb);
    },
    limits: {
        fileSize: MAX_FILE_SIZES[FileType.RADIOLOGY],
        files: 10
    }
});

const uploadLab = multer({
    storage: storage,
    fileFilter: (req, file, cb) => {
        req.body.fileType = FileType.LAB;
        return fileFilter(req, file, cb);
    },
    limits: {
        fileSize: MAX_FILE_SIZES[FileType.LAB],
        files: 5
    }
});

const uploadProfile = multer({
    storage: storage,
    fileFilter: (req, file, cb) => {
        req.body.fileType = FileType.PROFILE;
        return fileFilter(req, file, cb);
    },
    limits: {
        fileSize: MAX_FILE_SIZES[FileType.PROFILE],
        files: 1
    }
});

const uploadDocument = multer({
    storage: storage,
    fileFilter: (req, file, cb) => {
        req.body.fileType = FileType.DOCUMENT;
        return fileFilter(req, file, cb);
    },
    limits: {
        fileSize: MAX_FILE_SIZES[FileType.DOCUMENT],
        files: 5
    }
});

const uploadPrescription = multer({
    storage: storage,
    fileFilter: (req, file, cb) => {
        req.body.fileType = FileType.PRESCRIPTION;
        return fileFilter(req, file, cb);
    },
    limits: {
        fileSize: MAX_FILE_SIZES[FileType.PRESCRIPTION],
        files: 3
    }
});

// ==================== دوال مساعدة ====================

const getFileUrl = (filename: string, fileType: FileType = FileType.DOCUMENT): string => {
    const baseUrl = process.env.API_URL || 'http://localhost:5000';
    const paths = {
        [FileType.RADIOLOGY]: 'radiology',
        [FileType.LAB]: 'lab',
        [FileType.DOCUMENT]: 'documents',
        [FileType.PROFILE]: 'profiles',
        [FileType.PRESCRIPTION]: 'prescriptions'
    };
    
    return `${baseUrl}/uploads/${paths[fileType]}/${filename}`;
};

const deleteFile = async (filePath: string): Promise<boolean> => {
    try {
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
            return true;
        }
        return false;
    } catch (error) {
        console.error('Error deleting file:', error);
        return false;
    }
};

const getFileInfo = (file: Express.Multer.File, fileType: FileType = FileType.DOCUMENT) => {
    return {
        filename: file.filename,
        originalName: file.originalname,
        size: file.size,
        sizeMB: (file.size / (1024 * 1024)).toFixed(2),
        mimeType: file.mimetype,
        path: file.path,
        url: getFileUrl(file.filename, fileType),
        uploadedAt: new Date().toISOString()
    };
};

const handleUploadError = (err: any, req: Request, res: any, next: any) => {
    if (err instanceof multer.MulterError) {
        switch(err.code) {
            case 'LIMIT_FILE_SIZE':
                return res.status(400).json({
                    success: false,
                    error: 'حجم الملف كبير جداً.'
                });
            case 'LIMIT_FILE_COUNT':
                return res.status(400).json({
                    success: false,
                    error: 'عدد الملفات كبير جداً.'
                });
            case 'LIMIT_UNEXPECTED_FILE':
                return res.status(400).json({
                    success: false,
                    error: 'نوع الملف غير متوقع.'
                });
            default:
                return res.status(400).json({
                    success: false,
                    error: `خطأ في رفع الملف: ${err.message}`
                });
        }
    } else if (err) {
        return res.status(400).json({
            success: false,
            error: err.message || 'حدث خطأ أثناء رفع الملف'
        });
    }
    
    next();
};

// ==================== التصدير النهائي ====================

export {
    upload,
    uploadRadiology,
    uploadLab,
    uploadProfile,
    uploadDocument,
    uploadPrescription,
    getFileUrl,
    deleteFile,
    getFileInfo,
    handleUploadError,
    FileType
};