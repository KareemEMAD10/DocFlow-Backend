// src/modules/departments/services/department.service.ts

import { Department } from "../models/departments.model"; // ✅ تأكد من اسم الموديل صحيح
import { Op } from "sequelize";
import { AuditLogModel } from "../../audit/models/audit.log.model";

export interface DepartmentFilter {
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
  includeDeleted?: boolean; // ✅ إضافة هذا الخيار
}

export class DepartmentService {
  
  /**
   * إنشاء قسم جديد
   */
  async createDepartment(data: { name: string; description?: string }, userId?: string) {
    // التحقق من عدم وجود قسم بنفس الاسم
    const existing = await Department.findOne({ where: { name: data.name } });
    if (existing) {
      throw new Error("Department with this name already exists");
    }
    
    const department = await Department.create(data);
    
    // تسجيل العملية
    if (userId) {
      await AuditLogModel.create({
        userId,
        action: 'CREATE',
        entity: 'Department',
        entityId: department.id,
        newValues: data
      });
    }
    
    return department;
  }

  /**
   * الحصول على جميع الأقسام مع فلترة
   */
  async getAllDepartments(filter: DepartmentFilter = {}) {
    const {
      search,
      page = 1,
      limit = 100,
      sortBy = 'name',
      sortOrder = 'ASC',
      includeDeleted = false
    } = filter;

    const offset = (page - 1) * limit;
    const whereClause: any = {};

    if (search) {
      whereClause[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { description: { [Op.iLike]: `%${search}%` } }
      ];
    }

    const options: any = {
      where: whereClause,
      limit,
      offset,
      order: [[sortBy, sortOrder]]
    };

    if (includeDeleted) {
      options.paranoid = false;
    }

    const { rows, count } = await Department.findAndCountAll(options);

    return {
      data: rows,
      pagination: {
        total: count,
        page,
        limit,
        totalPages: Math.ceil(count / limit)
      }
    };
  }

  /**
   * الحصول على قسم بالـ ID
   */
  async getDepartmentById(id: string, includeDeleted: boolean = false) {
    const options: any = {};
    if (includeDeleted) {
      options.paranoid = false;
    }
    return Department.findByPk(id, options);
  }

  /**
   * تحديث قسم
   */
  async updateDepartment(id: string, data: { name?: string; description?: string }, userId?: string) {
    const department = await Department.findByPk(id);
    if (!department) throw new Error("Department not found");

    const oldValues = { ...department.toJSON() };

    // إذا تم تغيير الاسم، تحقق من عدم وجود قسم آخر بنفس الاسم
    if (data.name && data.name !== department.name) {
      const existing = await Department.findOne({ 
        where: { 
          name: data.name,
          id: { [Op.ne]: id }
        } 
      });
      if (existing) {
        throw new Error("Another department with this name already exists");
      }
    }

    await department.update(data);
    
    // تسجيل العملية
    if (userId) {
      await AuditLogModel.create({
        userId,
        action: 'UPDATE',
        entity: 'Department',
        entityId: id,
        oldValues,
        newValues: data
      });
    }

    return department;
  }

  /**
   * حذف قسم (soft delete)
   */
  async deleteDepartment(id: string, userId?: string) {
    const department = await Department.findByPk(id);
    if (!department) throw new Error("Department not found");
    
    const oldValues = { ...department.toJSON() };
    
    await department.destroy();
    
    // تسجيل العملية
    if (userId) {
      await AuditLogModel.create({
        userId,
        action: 'DELETE',
        entity: 'Department',
        entityId: id,
        oldValues
      });
    }
    
    return { message: "Department deleted successfully" };
  }

  /**
   * استعادة قسم محذوف
   */
  async restoreDepartment(id: string, userId?: string) {
    const department = await Department.findByPk(id, { paranoid: false });
    if (!department) throw new Error("Department not found");
    
    if (!department.deletedAt) {
      throw new Error("Department is not deleted");
    }
    
    await department.restore();
    
    // تسجيل العملية
    if (userId) {
      await AuditLogModel.create({
        userId,
        action: 'RESTORE',
        entity: 'Department',
        entityId: id,
        newValues: { restored: true }
      });
    }
    
    return department;
  }

  /**
   * الحصول على إحصائيات الأقسام
   */
  async getDepartmentStats() {
    const total = await Department.count();
    const deleted = await Department.count({ paranoid: false, where: { deletedAt: { [Op.ne]: null } } });
    const active = total - deleted;
    const withDescriptions = await Department.count({
      where: {
        description: { [Op.ne]: null }
      }
    });

    return {
      total,
      active,
      deleted,
      withDescriptions,
      withoutDescriptions: total - withDescriptions
    };
  }
}