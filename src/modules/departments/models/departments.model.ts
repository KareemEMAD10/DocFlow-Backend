// src/modules/departments/models/department.model.ts

import { DataTypes, Model } from "sequelize";
import { sequelize } from "../../../database/connection.js";

export class Department extends Model {
  public id!: string; // UUID
  public name!: string;
  public description?: string;
  public createdAt!: Date;
  public updatedAt!: Date;
  public deletedAt?: Date;
}

Department.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: "departments",
    sequelize,
    timestamps: true,
    paranoid: true, // soft delete
    createdAt: "created_at",
    updatedAt: "updated_at",
    deletedAt: "deleted_at",
  }
);

export default Department;