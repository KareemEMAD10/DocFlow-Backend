// src/modules/users/services/users.service.ts

import { UserModel } from '../models/users.model.js';
import { Op } from 'sequelize';

export class UserService {
  
  async getUsersCountByRole(): Promise<any> {
    const doctors = await UserModel.count({ where: { role: 'doctor' } });
    const patients = 0; // patients في جدول منفصل
    const staff = await UserModel.count({ where: { role: ['admin', 'nurse', 'staff'] } });
    
    return {
      doctors,
      patients,
      staff,
      total: doctors + patients + staff
    };
  }

  static async countStaff(): Promise<number> {
    return await UserModel.count({ 
      where: { role: ['admin', 'nurse', 'staff'] } 
    });
  }

  static getUserModel(): typeof UserModel {
    return UserModel;
  }
}