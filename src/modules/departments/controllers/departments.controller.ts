// src/modules/departments/controllers/department.controller.ts

import { Request, Response } from "express";
import { DepartmentService } from "../services/departments.service.js";

const service = new DepartmentService();

export class DepartmentController {


  
  
  /**
   * إنشاء قسم جديد
   */
  async create(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const department = await service.createDepartment(req.body, userId);

      res.status(201).json({
        success: true,
        message: "✅ Department created successfully",
        data: department
      });
    } catch (error: any) {
      res.status(400).json({ 
        success: false,
        message: error.message 
      });
    }
  }

  /**
   * الحصول على جميع الأقسام
   */
  async getAll(req: Request, res: Response) {
    try {
      const { search, page, limit, sortBy, sortOrder, includeDeleted } = req.query;
      
      const result = await service.getAllDepartments({
        search: search as string,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
        sortBy: sortBy as string,
        sortOrder: sortOrder as 'ASC' | 'DESC',
        includeDeleted: includeDeleted === 'true'
      });

      res.json({
        success: true,
        ...result
      });
    } catch (error: any) {
      res.status(500).json({ 
        success: false,
        message: error.message 
      });
    }
  }

  /**
   * الحصول على قسم بالـ ID
   */
  async getById(req: Request, res: Response) {
    try {
      const { includeDeleted } = req.query;
      const id = req.params.id as string;
      
      const department = await service.getDepartmentById(
        id, 
        includeDeleted === 'true'
      );
      
      if (!department) {
        return res.status(404).json({ 
          success: false,
          message: "Department not found" 
        });
      }
      
      res.json({
        success: true,
        data: department
      });
    } catch (error: any) {
      res.status(400).json({ 
        success: false,
        message: error.message 
      });
    }
  }

  /**
   * تحديث قسم
   */
  async update(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const id = req.params.id as string;
      
      const department = await service.updateDepartment(id, req.body, userId);

      res.json({
        success: true,
        message: "✅ Department updated successfully",
        data: department
      });
    } catch (error: any) {
      res.status(400).json({ 
        success: false,
        message: error.message 
      });
    }
  }

  /**
   * حذف قسم
   */
  async delete(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const id = req.params.id as string;
      
      await service.deleteDepartment(id, userId);

      res.json({ 
        success: true,
        message: "✅ Department deleted successfully" 
      });
    } catch (error: any) {
      res.status(400).json({ 
        success: false,
        message: error.message 
      });
    }
  }

  /**
   * استعادة قسم محذوف
   */
  async restore(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const id = req.params.id as string;
      
      const department = await service.restoreDepartment(id, userId);

      res.json({ 
        success: true,
        message: "✅ Department restored successfully",
        data: department
      });
    } catch (error: any) {
      res.status(400).json({ 
        success: false,
        message: error.message 
      });
    }
  }

  /**
   * إحصائيات الأقسام
   */
  async getStats(req: Request, res: Response) {
    try {
      const stats = await service.getDepartmentStats();
      res.json({
        success: true,
        data: stats
      });
    } catch (error: any) {
      res.status(500).json({ 
        success: false,
        message: error.message 
      });
    }
  }
}