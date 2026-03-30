// src/modules/pharmacy/models/medication.model.ts

import { Model, DataTypes } from 'sequelize';
import { sequelize } from '../../../database/connection.js';
import { v4 as uuidv4 } from 'uuid';

// ==================== فئة الدواء ====================

export enum DrugClass {
    ANTIBIOTIC = 'antibiotic',
    ANALGESIC = 'analgesic',
    ANTIHYPERTENSIVE = 'antihypertensive',
    ANTIDIABETIC = 'antidiabetic',
    ANTICOAGULANT = 'anticoagulant',
    ANTIDEPRESSANT = 'antidepressant',
    ANTIINFLAMMATORY = 'antiinflammatory',
    ANTIHISTAMINE = 'antihistamine',
    BRONCHODILATOR = 'bronchodilator',
    DIURETIC = 'diuretic',
    STATIN = 'statin',
    NSAID = 'nsaid',
    CORTICOSTEROID = 'corticosteroid',
    VITAMIN = 'vitamin',
    MINERAL = 'mineral',
    OTHER = 'other'
}

// ==================== شكل الدواء ====================

export enum MedicationForm {
    TABLET = 'tablet',
    CAPSULE = 'capsule',
    SYRUP = 'syrup',
    INJECTION = 'injection',
    CREAM = 'cream',
    OINTMENT = 'ointment',
    DROPS = 'drops',
    INHALER = 'inhaler',
    PATCH = 'patch',
    SUPPOSITORY = 'suppository',
    POWDER = 'powder',
    SOLUTION = 'solution'
}

// ==================== وحدة القياس ====================

export enum MedicationUnit {
    MG = 'mg',
    MCG = 'mcg',
    G = 'g',
    ML = 'ml',
    IU = 'iu',
    TABLET = 'tablet',
    CAPSULE = 'capsule',
    DROP = 'drop',
    PUFF = 'puff',
    PATCH = 'patch'
}

// ==================== حالة الدواء ====================

export enum MedicationStatus {
    ACTIVE = 'active',
    INACTIVE = 'inactive',
    DISCONTINUED = 'discontinued',
    OUT_OF_STOCK = 'out_of_stock'
}

// ==================== واجهة الخصائص ====================

export interface MedicationAttributes {
    id: string;
    code: string;
    name: string;
    genericName: string;
    drugClass: DrugClass;
    
    form: MedicationForm;
    strength: string;
    unit: MedicationUnit;
    manufacturer?: string;
    countryOfOrigin?: string;
    
    requiresPrescription: boolean;
    isControlled: boolean;
    isNarcotic: boolean;
    maxDosagePerDay?: number;
    minAge?: number;
    maxAge?: number;
    
    stockQuantity: number;
    minStockLevel: number;
    maxStockLevel: number;
    reorderLevel: number;
    expiryDate?: Date;
    batchNumber?: string;
    location?: string;
    
    unitPrice: number;
    wholesalePrice?: number;
    insuranceCoverage?: number;
    
    indications?: string;
    contraindications?: string;
    sideEffects?: string;
    warnings?: string;
    interactions?: string;
    
    description?: string;
    notes?: string;
    imageUrl?: string;
    
    status: MedicationStatus;
    
    createdBy: string;
    updatedBy?: string;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}

// ==================== نموذج الدواء ====================

export class MedicationModel extends Model<MedicationAttributes> {
    public id!: string;
    public code!: string;
    public name!: string;
    public genericName!: string;
    public drugClass!: DrugClass;
    
    public form!: MedicationForm;
    public strength!: string;
    public unit!: MedicationUnit;
    public manufacturer?: string;
    public countryOfOrigin?: string;
    
    public requiresPrescription!: boolean;
    public isControlled!: boolean;
    public isNarcotic!: boolean;
    public maxDosagePerDay?: number;
    public minAge?: number;
    public maxAge?: number;
    
    public stockQuantity!: number;
    public minStockLevel!: number;
    public maxStockLevel!: number;
    public reorderLevel!: number;
    public expiryDate?: Date;
    public batchNumber?: string;
    public location?: string;
    
    public unitPrice!: number;
    public wholesalePrice?: number;
    public insuranceCoverage?: number;
    
    public indications?: string;
    public contraindications?: string;
    public sideEffects?: string;
    public warnings?: string;
    public interactions?: string;
    
    public description?: string;
    public notes?: string;
    public imageUrl?: string;
    
    public status!: MedicationStatus;
    
    public createdBy!: string;
    public updatedBy?: string;
    public createdAt!: Date;
    public updatedAt!: Date;
    public deletedAt?: Date;

    isInStock(quantity: number = 1): boolean {
        return this.stockQuantity >= quantity;
    }

    needsReorder(): boolean {
        return this.stockQuantity <= this.reorderLevel;
    }

    async updateStock(quantity: number, userId: string): Promise<void> {
        this.stockQuantity = quantity;
        this.updatedBy = userId;
        await this.save();
    }

    async decreaseStock(quantity: number, userId: string): Promise<boolean> {
        if (this.stockQuantity < quantity) {
            return false;
        }
        this.stockQuantity -= quantity;
        this.updatedBy = userId;
        await this.save();
        return true;
    }

    async increaseStock(quantity: number, userId: string): Promise<void> {
        this.stockQuantity += quantity;
        this.updatedBy = userId;
        await this.save();
    }

    isExpired(): boolean {
        return this.expiryDate ? this.expiryDate < new Date() : false;
    }

    isAgeAppropriate(patientAge: number): boolean {
        if (this.minAge && patientAge < this.minAge) return false;
        if (this.maxAge && patientAge > this.maxAge) return false;
        return true;
    }

    getSummary(): any {
        return {
            id: this.id,
            code: this.code,
            name: this.name,
            genericName: this.genericName,
            form: this.form,
            strength: this.strength,
            unit: this.unit,
            stockQuantity: this.stockQuantity,
            unitPrice: this.unitPrice,
            status: this.status
        };
    }
}

// ==================== تهيئة النموذج ====================

MedicationModel.init({
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    code: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true
    },
    name: {
        type: DataTypes.STRING,
        allowNull: false
    },
    genericName: {
        type: DataTypes.STRING,
        allowNull: false,
        field: 'generic_name' // ✅ إضافة mapping
    },
    drugClass: {
        type: DataTypes.ENUM(...Object.values(DrugClass)),
        allowNull: false,
        field: 'drug_class' // ✅ إضافة mapping
    },
    form: {
        type: DataTypes.ENUM(...Object.values(MedicationForm)),
        allowNull: false
    },
    strength: {
        type: DataTypes.STRING,
        allowNull: false
    },
    unit: {
        type: DataTypes.ENUM(...Object.values(MedicationUnit)),
        allowNull: false
    },
    manufacturer: {
        type: DataTypes.STRING,
        allowNull: true
    },
    countryOfOrigin: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'country_of_origin' // ✅ إضافة mapping
    },
    requiresPrescription: {
        type: DataTypes.BOOLEAN,
        defaultValue: true,
        field: 'requires_prescription' // ✅ إضافة mapping
    },
    isControlled: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        field: 'is_controlled' // ✅ إضافة mapping
    },
    isNarcotic: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        field: 'is_narcotic' // ✅ إضافة mapping
    },
    maxDosagePerDay: {
        type: DataTypes.FLOAT,
        allowNull: true,
        field: 'max_dosage_per_day' // ✅ إضافة mapping
    },
    minAge: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'min_age' // ✅ إضافة mapping
    },
    maxAge: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'max_age' // ✅ إضافة mapping
    },
    stockQuantity: {
        type: DataTypes.INTEGER,
        defaultValue: 0,
        field: 'stock_quantity' // ✅ إضافة mapping
    },
    minStockLevel: {
        type: DataTypes.INTEGER,
        defaultValue: 10,
        field: 'min_stock_level' // ✅ إضافة mapping
    },
    maxStockLevel: {
        type: DataTypes.INTEGER,
        defaultValue: 100,
        field: 'max_stock_level' // ✅ إضافة mapping
    },
    reorderLevel: {
        type: DataTypes.INTEGER,
        defaultValue: 20,
        field: 'reorder_level' // ✅ إضافة mapping
    },
    expiryDate: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'expiry_date' // ✅ إضافة mapping
    },
    batchNumber: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'batch_number' // ✅ إضافة mapping
    },
    location: {
        type: DataTypes.STRING,
        allowNull: true
    },
    unitPrice: {
        type: DataTypes.FLOAT,
        defaultValue: 0,
        field: 'unit_price' // ✅ إضافة mapping
    },
    wholesalePrice: {
        type: DataTypes.FLOAT,
        allowNull: true,
        field: 'wholesale_price' // ✅ إضافة mapping
    },
    insuranceCoverage: {
        type: DataTypes.FLOAT,
        allowNull: true,
        field: 'insurance_coverage' // ✅ إضافة mapping
    },
    indications: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    contraindications: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    sideEffects: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: 'side_effects' // ✅ إضافة mapping
    },
    warnings: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    interactions: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    description: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    notes: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    imageUrl: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'image_url' // ✅ إضافة mapping
    },
    status: {
        type: DataTypes.ENUM(...Object.values(MedicationStatus)),
        defaultValue: MedicationStatus.ACTIVE
    },
    createdBy: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'created_by', // ✅ إضافة mapping
        references: {
            model: 'users',
            key: 'id'
        }
    },
    updatedBy: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'updated_by', // ✅ إضافة mapping
        references: {
            model: 'users',
            key: 'id'
        }
    },
    createdAt: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW,
        field: 'created_at' // ✅ إضافة mapping
    },
    updatedAt: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW,
        field: 'updated_at' // ✅ إضافة mapping
    },
    deletedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'deleted_at' // ✅ إضافة mapping
    }
}, {
    sequelize,
    modelName: 'medication',
    tableName: 'medications',
    timestamps: true,
    paranoid: true,
    underscored: true, // ✅ إضافة هذا السطر المهم
    hooks: {
        beforeCreate: (medication: MedicationModel) => {
            if (!medication.code) {
                const timestamp = Date.now().toString(36);
                const random = Math.random().toString(36).substring(2, 7);
                medication.code = `MED-${timestamp}-${random}`.toUpperCase();
            }
        }
    },
    indexes: [
        { fields: ['code'], unique: true },
        { fields: ['name'] },
        { fields: ['generic_name'] },      // ✅ تم التعديل
        { fields: ['drug_class'] },         // ✅ تم التعديل
        { fields: ['status'] },
        { fields: ['expiry_date'] },        // ✅ تم التعديل
        { fields: ['stock_quantity'] },     // ✅ تم التعديل
        { fields: ['requires_prescription'] }, // ✅ تم التعديل
        { fields: ['is_controlled'] },       // ✅ تم التعديل
        { fields: ['is_narcotic'] }          // ✅ تم التعديل
    ]
});

export default MedicationModel;