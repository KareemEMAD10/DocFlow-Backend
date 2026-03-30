import { UserRole } from '../middlewares/role.middleware';

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        name: string;
        role: UserRole;
        specialization?: string;
        department?: string;
        iat?: number;
        exp?: number;
      };
      file?: any;
      files?: any;
      oldData?: any;
    }
  }
}
