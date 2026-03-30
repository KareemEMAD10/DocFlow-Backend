// src/modules/departments/routes/department.routes.ts

import { Router } from "express";
import { DepartmentController } from "../controllers/departments.controller.js";
import { authMiddleware } from "../../../middlewares/auth.middleware.js";
import { roleMiddleware, UserRole } from "../../../middlewares/role.middleware.js";

const router = Router();
const controller = new DepartmentController();

// جميع المسارات محمية
router.use(authMiddleware);

// ==================== Routes عامة (للقراءة فقط) ====================

// الحصول على جميع الأقسام
router.get("/", 
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE, UserRole.PHARMACIST]),
  controller.getAll.bind(controller)
);

// الحصول على إحصائيات الأقسام
router.get("/stats",
  roleMiddleware([UserRole.ADMIN]),
  controller.getStats.bind(controller)
);

// الحصول على قسم معين
router.get("/:id", 
  roleMiddleware([UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE, UserRole.PHARMACIST]),
  controller.getById.bind(controller)
);

// ==================== Routes للمسؤولين فقط (تعديل) ====================

// إنشاء قسم جديد
router.post("/", 
  roleMiddleware([UserRole.ADMIN]),
  controller.create.bind(controller)
);

// تحديث قسم
router.put("/:id", 
  roleMiddleware([UserRole.ADMIN]),
  controller.update.bind(controller)
);

// حذف قسم
router.delete("/:id", 
  roleMiddleware([UserRole.ADMIN]),
  controller.delete.bind(controller)
);

// استعادة قسم محذوف
router.post("/:id/restore", 
  roleMiddleware([UserRole.ADMIN]),
  controller.restore.bind(controller)
);

export default router;