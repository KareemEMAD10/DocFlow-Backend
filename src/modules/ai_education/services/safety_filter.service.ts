// src/modules/ai_education/services/safety_filter.service.ts

/**
 * خدمة فحص الأمان الدوائي
 * مسؤولة عن فحص التفاعلات الدوائية والجرعات والتحذيرات
 */

// ==================== أنواع البيانات ====================

export interface MedicationInfo {
    id: string;
    name: string;
    genericName?: string;
    drugClass?: string;
    dosage?: string;
    frequency?: string;
    route?: string;
    strength?: string;
    quantity?: number;
}

export interface PatientInfo {
    id: string;
    age?: number;
    weight?: number;
    height?: number;
    gender?: string;
    allergies?: string[];
    conditions?: string[];
    currentMedications?: MedicationInfo[];
    renalFunction?: {
        gfr?: number;
        creatinine?: number;
    };
    liverFunction?: {
        alt?: number;
        ast?: number;
    };
    pregnancy?: {
        isPregnant: boolean;
        trimester?: number;
    };
    breastfeeding?: boolean;
}

export interface InteractionWarning {
    type: 'interaction' | 'dosage' | 'allergy' | 'contraindication' | 'duplicate' | 'age' | 'pregnancy' | 'renal' | 'hepatic';
    severity: 'low' | 'medium' | 'high' | 'critical';
    medications: string[];
    description: string;
    recommendation?: string;
    mechanism?: string;
    evidence?: string;
}

export interface DosageCheck {
    medicationId: string;
    medicationName: string;
    prescribedDosage: string;
    recommendedDosage?: string;
    maxDosage?: string;
    safe: boolean;
    warning?: string;
    severity?: 'low' | 'medium' | 'high';
}

export interface AllergyCheck {
    medicationId: string;
    medicationName: string;
    allergen: string;
    severity: 'mild' | 'moderate' | 'severe';
    reaction?: string;
}

export interface ContraindicationCheck {
    medicationId: string;
    medicationName: string;
    condition: string;
    severity: 'low' | 'medium' | 'high';
    reason: string;
}

export interface DuplicateTherapyCheck {
    medications: string[];
    drugClass: string;
    description: string;
    severity: 'low' | 'medium' | 'high';
}

export interface RenalDosageAdjustment {
    medicationId: string;
    medicationName: string;
    gfr: number;
    recommendedDosage: string;
    originalDosage: string;
    adjusted: boolean;
}

// ==================== قاعدة بيانات التفاعلات الدوائية (مصغرة) ====================

interface InteractionRule {
    drugClass1: string;
    drugClass2: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    description: string;
    mechanism?: string;
    recommendation?: string;
}

interface DosageRule {
    drugClass: string;
    minAge?: number;
    maxAge?: number;
    minWeight?: number;
    maxWeight?: number;
    renalThreshold?: number; // GFR أقل من هذا الرقم تحتاج تعديل
    hepaticThreshold?: string; // 'severe', 'moderate', 'mild'
    maxDosagePerDay?: number;
    maxDosagePerKg?: number;
    standardDosage?: string;
}

interface ContraindicationRule {
    drugClass: string;
    condition: string;
    severity: 'low' | 'medium' | 'high';
    reason: string;
}

interface AllergyRule {
    drugClass: string;
    allergen: string;
    severity: 'mild' | 'moderate' | 'severe';
    reaction?: string;
}

// ==================== خدمة فحص الأمان ====================

export class SafetyFilterService {
    
    // قواعد التفاعلات الدوائية
    private interactionRules: InteractionRule[] = [
        {
            drugClass1: 'ANTIBIOTIC',
            drugClass2: 'ANTICOAGULANT',
            severity: 'high',
            description: 'زيادة خطر النزيف عند استخدام المضادات الحيوية مع مميعات الدم',
            mechanism: 'تأثير على البكتيريا المعوية المنتجة لفيتامين K',
            recommendation: 'مراقبة INR عن كثب وضبط جرعة مميع الدم حسب الحاجة'
        },
        {
            drugClass1: 'NSAID',
            drugClass2: 'ANTICOAGULANT',
            severity: 'high',
            description: 'زيادة خطر النزيف المعدي المعوي',
            mechanism: 'تثبيط إنزيم COX-1 وتقليل إنتاج البروستاجلاندين الواقي للمعدة',
            recommendation: 'تجنب الاستخدام المتزامن أو استخدام واقي معدة'
        },
        {
            drugClass1: 'NSAID',
            drugClass2: 'DIURETIC',
            severity: 'medium',
            description: 'انخفاض فعالية مدرات البول وزيادة خطر الفشل الكلوي',
            mechanism: 'تأثير مضادات الالتهاب على تدفق الدم الكلوي',
            recommendation: 'مراقبة وظائف الكلى وضغط الدم'
        },
        {
            drugClass1: 'ACE_INHIBITOR',
            drugClass2: 'DIURETIC',
            severity: 'medium',
            description: 'انخفاض ضغط الدم الشديد عند بدء العلاج',
            mechanism: 'تأثير مضاف على الجهاز العصبي',
            recommendation: 'بدء بجرعات منخفضة ومراقبة ضغط الدم'
        },
        {
            drugClass1: 'STATIN',
            drugClass2: 'ANTIFUNGAL',
            severity: 'high',
            description: 'زيادة خطر تسمم العضلات (رابدوميوليز)',
            mechanism: 'تثبيط استقلاب الستاتين في الكبد',
            recommendation: 'تجنب الاستخدام المتزامن أو استخدام بديل'
        },
        {
            drugClass1: 'SSRI',
            drugClass2: 'MAOI',
            severity: 'critical',
            description: 'متلازمة السيروتونين (ارتفاع ضغط الدم، تسارع القلب، تشنجات)',
            mechanism: 'تراكم السيروتونين',
            recommendation: 'يمنع منعاً باتاً الاستخدام المتزامن'
        },
        {
            drugClass1: 'OPIOID',
            drugClass2: 'BENZODIAZEPINE',
            severity: 'high',
            description: 'تثبيط الجهاز التنفسي وزيادة خطر الوفاة',
            mechanism: 'تأثير مضاف على الجهاز العصبي المركزي',
            recommendation: 'تجنب الاستخدام المتزامن أو استخدام بأقل جرعة ممكنة'
        },
        {
            drugClass1: 'METFORMIN',
            drugClass2: 'IODINATED_CONTRAST',
            severity: 'high',
            description: 'زيادة خطر الحماض اللاكتيكي',
            mechanism: 'تأثير على وظائف الكلى',
            recommendation: 'إيقاف الميتفورمين قبل وبعد الصبغة بـ 48 ساعة'
        }
    ];

    // قواعد الجرعات
    private dosageRules: DosageRule[] = [
        {
            drugClass: 'ANTIBIOTIC',
            maxDosagePerDay: 4000, // mg
            renalThreshold: 30,
            standardDosage: '250-500mg كل 8 ساعات'
        },
        {
            drugClass: 'PARACETAMOL',
            maxDosagePerDay: 4000, // mg
            maxDosagePerKg: 15, // mg/kg
            minAge: 0,
            renalThreshold: 30,
            standardDosage: '500-1000mg كل 4-6 ساعات'
        },
        {
            drugClass: 'IBUPROFEN',
            maxDosagePerDay: 3200, // mg
            maxDosagePerKg: 10, // mg/kg
            minAge: 6, // شهور
            renalThreshold: 30,
            standardDosage: '200-400mg كل 6-8 ساعات'
        },
        {
            drugClass: 'METFORMIN',
            maxDosagePerDay: 2550, // mg
            renalThreshold: 45,
            standardDosage: '500-1000mg مرتين يومياً'
        }
    ];

    // قواعد موانع الاستعمال
    private contraindicationRules: ContraindicationRule[] = [
        {
            drugClass: 'NSAID',
            condition: 'peptic_ulcer',
            severity: 'high',
            reason: 'زيادة خطر النزيف وتفاقم القرحة'
        },
        {
            drugClass: 'NSAID',
            condition: 'renal_failure',
            severity: 'high',
            reason: 'تفاقم الفشل الكلوي'
        },
        {
            drugClass: 'METFORMIN',
            condition: 'renal_failure',
            severity: 'high',
            reason: 'زيادة خطر الحماض اللاكتيكي'
        },
        {
            drugClass: 'STATIN',
            condition: 'liver_failure',
            severity: 'high',
            reason: 'زيادة خطر تسمم الكبد'
        }
    ];

    // قواعد الحساسية
    private allergyRules: AllergyRule[] = [
        {
            drugClass: 'PENICILLIN',
            allergen: 'penicillin',
            severity: 'severe',
            reaction: 'طفح جلدي، صدمة تحسسية'
        },
        {
            drugClass: 'SULFA',
            allergen: 'sulfa',
            severity: 'severe',
            reaction: 'طفح جلدي، متلازمة ستيفنز جونسون'
        },
        {
            drugClass: 'ASPIRIN',
            allergen: 'aspirin',
            severity: 'moderate',
            reaction: 'ربو، طفح جلدي'
        },
        {
            drugClass: 'NSAID',
            allergen: 'nsaid',
            severity: 'moderate',
            reaction: 'طفح جلدي، حكة'
        }
    ];

    /**
     * فحص التفاعلات الدوائية
     */
    async checkDrugInteractions(data: {
        patientId: string;
        newMedications: MedicationInfo[];
        currentMedications?: MedicationInfo[];
        patientAllergies?: string[];
        patientAge?: number;
        patientConditions?: string[];
    }): Promise<InteractionWarning[]> {
        const warnings: InteractionWarning[] = [];
        const allMedications = [...(data.currentMedications || []), ...data.newMedications];

        // فحص التفاعلات بين الأدوية
        for (let i = 0; i < allMedications.length; i++) {
            for (let j = i + 1; j < allMedications.length; j++) {
                const med1 = allMedications[i];
                const med2 = allMedications[j];

                const interaction = this.interactionRules.find(rule => 
                    (rule.drugClass1 === med1.drugClass && rule.drugClass2 === med2.drugClass) ||
                    (rule.drugClass1 === med2.drugClass && rule.drugClass2 === med1.drugClass)
                );

                if (interaction) {
                    warnings.push({
                        type: 'interaction',
                        severity: interaction.severity,
                        medications: [med1.name, med2.name],
                        description: interaction.description,
                        mechanism: interaction.mechanism,
                        recommendation: interaction.recommendation
                    });
                }
            }
        }

        return warnings;
    }

    /**
     * فحص الجرعات
     */
    async checkDosages(data: {
        medications: MedicationInfo[];
        patientAge?: number;
        patientWeight?: number;
        renalFunction?: { gfr?: number };
    }): Promise<DosageCheck[]> {
        const checks: DosageCheck[] = [];

        for (const med of data.medications) {
            const rule = this.dosageRules.find(r => r.drugClass === med.drugClass);
            
            if (rule) {
                const check: DosageCheck = {
                    medicationId: med.id,
                    medicationName: med.name,
                    prescribedDosage: med.dosage || 'غير محدد',
                    safe: true
                };

                // فحص الجرعة بناءً على العمر
                if (rule.minAge !== undefined && data.patientAge !== undefined) {
                    if (data.patientAge < rule.minAge) {
                        check.safe = false;
                        check.warning = 'الدواء غير مناسب لهذا العمر';
                        check.severity = 'high';
                    }
                }

                // فحص الجرعة بناءً على وظائف الكلى
                if (rule.renalThreshold !== undefined && data.renalFunction?.gfr !== undefined) {
                    if (data.renalFunction.gfr < rule.renalThreshold) {
                        check.safe = false;
                        check.warning = 'يحتاج تعديل الجرعة حسب وظائف الكلى';
                        check.severity = 'medium';
                    }
                }

                checks.push(check);
            }
        }

        return checks;
    }

    /**
     * فحص الحساسية
     */
    async checkAllergies(data: {
        medications: MedicationInfo[];
        patientAllergies: string[];
    }): Promise<AllergyCheck[]> {
        const checks: AllergyCheck[] = [];

        for (const med of data.medications) {
            for (const allergen of data.patientAllergies) {
                const rule = this.allergyRules.find(r => 
                    r.allergen.toLowerCase() === allergen.toLowerCase() ||
                    r.drugClass.toLowerCase() === med.drugClass?.toLowerCase()
                );

                if (rule) {
                    checks.push({
                        medicationId: med.id,
                        medicationName: med.name,
                        allergen: allergen,
                        severity: rule.severity,
                        reaction: rule.reaction
                    });
                }
            }
        }

        return checks;
    }

    /**
     * فحص موانع الاستعمال
     */
    async checkContraindications(data: {
        medications: MedicationInfo[];
        patientConditions: string[];
    }): Promise<ContraindicationCheck[]> {
        const checks: ContraindicationCheck[] = [];

        for (const med of data.medications) {
            for (const condition of data.patientConditions) {
                const rule = this.contraindicationRules.find(r => 
                    r.condition.toLowerCase() === condition.toLowerCase() &&
                    r.drugClass === med.drugClass
                );

                if (rule) {
                    checks.push({
                        medicationId: med.id,
                        medicationName: med.name,
                        condition: condition,
                        severity: rule.severity,
                        reason: rule.reason
                    });
                }
            }
        }

        return checks;
    }

    /**
     * فحص العلاج المكرر
     */
    async checkDuplicateTherapy(data: {
        medications: MedicationInfo[];
    }): Promise<DuplicateTherapyCheck[]> {
        const checks: DuplicateTherapyCheck[] = [];
        const classMap: Map<string, string[]> = new Map();

        for (const med of data.medications) {
            if (med.drugClass) {
                const existing = classMap.get(med.drugClass) || [];
                classMap.set(med.drugClass, [...existing, med.name]);
            }
        }

        classMap.forEach((medications, drugClass) => {
            if (medications.length > 1) {
                checks.push({
                    medications,
                    drugClass,
                    description: `تكرار علاج في نفس الفئة: ${drugClass}`,
                    severity: 'medium'
                });
            }
        });

        return checks;
    }

    /**
     * فحص شامل للدواء
     */
    async comprehensiveCheck(data: {
        patientId: string;
        newMedications: MedicationInfo[];
        currentMedications?: MedicationInfo[];
        patientInfo?: PatientInfo;
    }): Promise<{
        safe: boolean;
        warnings: InteractionWarning[];
        dosageChecks: DosageCheck[];
        allergyChecks: AllergyCheck[];
        contraindicationChecks: ContraindicationCheck[];
        duplicateChecks: DuplicateTherapyCheck[];
        recommendations: string[];
    }> {
        const warnings: InteractionWarning[] = [];
        const recommendations: string[] = [];

        // 1. فحص التفاعلات
        const interactions = await this.checkDrugInteractions({
            patientId: data.patientId,
            newMedications: data.newMedications,
            currentMedications: data.currentMedications,
            patientAllergies: data.patientInfo?.allergies,
            patientAge: data.patientInfo?.age,
            patientConditions: data.patientInfo?.conditions
        });
        warnings.push(...interactions);

        // 2. فحص الجرعات
        const dosageChecks = await this.checkDosages({
            medications: data.newMedications,
            patientAge: data.patientInfo?.age,
            patientWeight: data.patientInfo?.weight,
            renalFunction: data.patientInfo?.renalFunction
        });

        // 3. فحص الحساسية
        const allergyChecks = data.patientInfo?.allergies ? 
            await this.checkAllergies({
                medications: data.newMedications,
                patientAllergies: data.patientInfo.allergies
            }) : [];

        // 4. فحص موانع الاستعمال
        const contraindicationChecks = data.patientInfo?.conditions ?
            await this.checkContraindications({
                medications: data.newMedications,
                patientConditions: data.patientInfo.conditions
            }) : [];

        // 5. فحص العلاج المكرر
        const duplicateChecks = await this.checkDuplicateTherapy({
            medications: data.newMedications
        });

        // 6. توليد التوصيات
        const hasHighRisk = [
            ...interactions.filter(i => i.severity === 'high' || i.severity === 'critical'),
            ...allergyChecks.filter(a => a.severity === 'severe'),
            ...contraindicationChecks.filter(c => c.severity === 'high')
        ].length > 0;

        if (hasHighRisk) {
            recommendations.push('يوجد تفاعلات خطيرة - يرجى مراجعة الطبيب');
        }

        if (dosageChecks.some(d => !d.safe)) {
            recommendations.push('يوجد مشاكل في الجرعات - يرجى تعديل الجرعات');
        }

        if (duplicateChecks.length > 0) {
            recommendations.push('يوجد تكرار في العلاج - يرجى مراجعة الأدوية');
        }

        return {
            safe: !hasHighRisk && dosageChecks.every(d => d.safe),
            warnings: interactions,
            dosageChecks,
            allergyChecks,
            contraindicationChecks,
            duplicateChecks,
            recommendations
        };
    }

    /**
     * تحليل الالتزام بالعلاج
     */
    async analyzeMedicationAdherence(data: {
        patientId: string;
        prescriptions: any[];
    }): Promise<{
        rate: number;
        gaps: any[];
        suggestions: string[];
    }> {
        // محاكاة تحليل الالتزام
        return {
            rate: 85,
            gaps: [],
            suggestions: [
                'تذكير المريض بتناول الدواء في مواعيده',
                'تبسيط نظام الدواء إذا كان معقداً',
                'متابعة أسبوعية لتحسين الالتزام'
            ]
        };
    }

    /**
     * البحث عن بدائل للدواء
     */
    async findAlternatives(data: {
        medicationId: string;
        drugClass: string;
        patientId?: string;
        includeGenerics: boolean;
    }): Promise<any[]> {
        // محاكاة البحث عن بدائل
        return [
            {
                id: 'alt1',
                name: 'بديل 1',
                genericName: 'الاسم العلمي 1',
                drugClass: data.drugClass,
                strength: '500mg',
                unitPrice: 50,
                insuranceCoverage: 70
            },
            {
                id: 'alt2',
                name: 'بديل 2',
                genericName: 'الاسم العلمي 2',
                drugClass: data.drugClass,
                strength: '500mg',
                unitPrice: 45,
                insuranceCoverage: 80
            }
        ];
    }

    /**
     * الحصول على معلومات دواء
     */
    async getMedicationInfo(medicationId: string): Promise<any> {
        // محاكاة الحصول على معلومات الدواء
        return {
            id: medicationId,
            name: 'دواء تجريبي',
            drugClass: 'ANTIBIOTIC',
            contraindications: ['فرط الحساسية', 'فشل كلوي'],
            sideEffects: ['غثيان', 'إسهال'],
            interactions: ['مميعات الدم', 'مضادات الحموضة']
        };
    }
}

export default new SafetyFilterService();