// src/modules/ai_education/services/clinical_ai.service.ts

import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold, GenerativeModel } from "@google/generative-ai";
import { env } from "../../../config/env.js";
import { DeIdentifier } from "../../../utils/deidentification.js";  // ✅ استخدام DeIdentifier بدلاً من DeidentificationUtil
import fs from "fs";
import path from "path";

// أنواع التحليل المختلفة
export enum AnalysisType {
    RADIOLOGY = 'RADIOLOGY',
    LAB = 'LAB',
    CLINICAL = 'CLINICAL'
}

// واجهة للنتيجة
export interface AIAnalysisResult {
    success: boolean;
    text: string;
    confidence?: number;
    warnings?: string[];
    structuredData?: any;
    processingTime: number;
}

export class ClinicalAIService {
    private genAI: GoogleGenerativeAI;
    private model: GenerativeModel;
    private readonly MAX_RETRIES = 3;
    private readonly RETRY_DELAY = 1000;

    constructor() {
        // التحقق من وجود API key
        if (!env.AI_API_KEY) {
            throw new Error("❌ AI_API_KEY is missing in environment configuration");
        }
        
        this.genAI = new GoogleGenerativeAI(env.AI_API_KEY);
        
        // تهيئة النموذج مع إعدادات أمان
        this.model = this.genAI.getGenerativeModel({ 
            model: env.AI_MODEL || "gemini-1.5-flash",
            safetySettings: [
                {
                    category: HarmCategory.HARM_CATEGORY_HARASSMENT,
                    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
                },
                {
                    category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
                    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
                },
                {
                    category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
                    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
                },
                {
                    category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
                    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
                },
            ],
            generationConfig: {
                temperature: 0.3,
                topK: 32,
                topP: 1,
                maxOutputTokens: 2048,
            }
        });
        
        console.log('✅ ClinicalAIService initialized with Gemini AI');
    }

    /**
     * وظيفة داخلية لتحويل الصور لتنسيق يفهمه AI
     */
    private fileToGenerativePart(path: string, mimeType: string) {
        try {
            const fileBuffer = fs.readFileSync(path);
            return {
                inlineData: {
                    data: fileBuffer.toString("base64"),
                    mimeType,
                },
            };
        } catch (error) {
            console.error(`Error reading file ${path}:`, error);
            throw new Error(`Failed to read image file: ${path}`);
        }
    }

    /**
     * تنفيذ الطلب مع إعادة المحاولة
     */
    private async executeWithRetry<T>(fn: () => Promise<T>, context: string): Promise<T> {
        let lastError: Error;
        
        for (let attempt = 1; attempt <= this.MAX_RETRIES; attempt++) {
            try {
                return await fn();
            } catch (error) {
                lastError = error as Error;
                console.error(`❌ AI attempt ${attempt} failed for ${context}:`, error.message);
                
                if (attempt < this.MAX_RETRIES) {
                    await new Promise(resolve => setTimeout(resolve, this.RETRY_DELAY * attempt));
                }
            }
        }
        
        throw lastError!;
    }

    /**
     * تحليل الصور الطبية (أشعة / تحاليل)
     * تستخدم من قبل RadiologyController و LaboratoryController
     */
    async analyzeMedicalImage(imagePath: string, type: AnalysisType): Promise<AIAnalysisResult> {
        const startTime = Date.now();
        const fileName = path.basename(imagePath);
        
        // التحقق من وجود الملف
        if (!fs.existsSync(imagePath)) {
            return {
                success: false,
                text: `ملف الصورة غير موجود: ${fileName}`,
                processingTime: Date.now() - startTime
            };
        }

        // التحقق من حجم الملف (Gemini limit ~20MB)
        const stats = fs.statSync(imagePath);
        if (stats.size > 20 * 1024 * 1024) {
            return {
                success: false,
                text: "حجم الصورة كبير جداً (أكبر من 20MB). يرجى ضغط الصورة.",
                processingTime: Date.now() - startTime
            };
        }

        const prompts = {
            [AnalysisType.RADIOLOGY]: `
                أنت خبير أشعة متخصص في المستشفى. قم بتحليل هذه الصورة الطبية بدقة.
                
                المطلوب منك:
                1. وصف ما تراه في الصورة (سواء أشعة عادية، مقطعية، رنين مغناطيسي)
                2. تحديد أي علامات غير طبيعية (أورام، كسور، التهابات، تكلسات)
                3. اقتراح تشخيص مبدئي بناءً على ما تراه
                4. تحديد درجة الثقة في التشخيص (عالية/متوسطة/منخفضة)
                5. اقتراح فحوصات إضافية إذا لزم الأمر
                
                قدم الإجابة باللغة العربية مع المصطلحات الطبية بالعربية والإنجليزية بين قوسين.
            `,
            
            [AnalysisType.LAB]: `
                أنت خبير تحاليل طبية متخصص. قم بتحليل صورة تقرير التحليل هذا.
                
                المطلوب منك:
                1. استخراج جميع النتائج الرقمية من التقرير
                2. تحديد القيم الطبيعية وغير الطبيعية (مرتفع/منخفض)
                3. اقتراح تفسير سريري للنتائج غير الطبيعية
                4. تحديد نسبة الانحراف عن المعدل الطبيعي
                5. تحذير من أي نتائج حرجة تحتاج تدخل فوري
                
                قدم الإجابة باللغة العربية مع جدول بسيط للنتائج.
            `,
            
            [AnalysisType.CLINICAL]: `
                أنت استشاري سريري. قم بتحليل هذه الصورة الطبية (مخطط قلب، رسم تنفس، إلخ).
                
                المطلوب منك:
                1. تحليل النمط البياني في الصورة
                2. تحديد أي انحرافات عن الطبيعي
                3. اقتراح تشخيص محتمل
                4. تقييم الحالة (مستقرة/حرجة/طارئة)
            `
        };

        try {
            const prompt = prompts[type] || prompts[AnalysisType.CLINICAL];
            const imagePart = this.fileToGenerativePart(imagePath, this.getMimeType(imagePath));

            const result = await this.executeWithRetry(
                () => this.model.generateContent([prompt, imagePart]),
                `analyzeMedicalImage-${type}`
            );

            const responseText = result.response.text();
            
            // محاولة استخراج درجة الثقة من النص
            const confidenceMatch = responseText.match(/(ثقة|دقة|confidence)[:\s]*(\d+[.,]?\d*%?)/i);
            const confidence = confidenceMatch ? parseFloat(confidenceMatch[2]) : undefined;

            // البحث عن تحذيرات
            const warnings = [];
            if (responseText.includes('حرج') || responseText.includes('طارئ')) {
                warnings.push('نتائج حرجة تحتاج تدخل فوري');
            }
            if (responseText.includes('ورم') || responseText.includes('mass')) {
                warnings.push('تم اكتشاف ورم محتمل - يحتاج متابعة');
            }

            return {
                success: true,
                text: responseText,
                confidence,
                warnings: warnings.length > 0 ? warnings : undefined,
                structuredData: {
                    type,
                    fileName,
                    analyzedAt: new Date().toISOString()
                },
                processingTime: Date.now() - startTime
            };

        } catch (error) {
            console.error("❌ AI Analysis Error:", error);
            
            return {
                success: false,
                text: `فشل الـ AI في تحليل الصورة الطبية. الرجاء المحاولة مرة أخرى أو استخدام التحليل اليدوي. (الخطأ: ${error.message})`,
                processingTime: Date.now() - startTime
            };
        }
    }

    /**
     * مساعدة الصيدلي في فحص التداخلات الدوائية
     */
    async assistPharmacist(
        diagnosis: string, 
        medications: any[], 
        patientHistory: string,
        patientAge?: number,
        patientWeight?: number,
        allergies?: string[]
    ): Promise<AIAnalysisResult> {
        const startTime = Date.now();

        // ✅ استخدام DeIdentifier بدلاً من DeidentificationUtil
        const safeHistory = DeIdentifier.scrubText(patientHistory);

        const prompt = `
            أنت خبير صيدلة إكلينيكية في مستشفى ذكي. قم بمراجعة هذه الوصفة الطبية بدقة.

            بيانات الحالة:
            - التشخيص: ${diagnosis}
            - عمر المريض: ${patientAge || 'غير محدد'} سنة
            - الوزن: ${patientWeight || 'غير محدد'} كجم
            - الحساسية المعروفة: ${allergies?.join(', ') || 'لا توجد حساسية مسجلة'}
            
            الأدوية المطلوب صرفها:
            ${medications.map((med, i) => {
                return `${i + 1}. ${med.name} - جرعة: ${med.dosage} - تكرار: ${med.frequency}`;
            }).join('\n')}

            التاريخ المرضي للمريض (مبسط):
            ${safeHistory}

            المطلوب منك كخبير صيدلة:
            1. فحص التداخلات الدوائية الخطيرة بين الأدوية المذكورة
            2. التأكد من مناسبة الجرعات للعمر والوزن
            3. التحقق من عدم وجود تعارض مع الحساسية المسجلة
            4. التحقق من عدم وجود تعارض مع التاريخ المرضي
            5. اقتراح جرعات بديلة إذا لزم الأمر
            6. تحذير من أي أدوية محظورة في هذه الحالة

            قدم الإجابة بالشكل التالي:
            ✅ آمن: (اذكر الأدوية الآمنة)
            ⚠️ تحذيرات: (اذكر أي تداخلات أو مشاكل)
            🚫 ممنوع: (اذكر أي أدوية لا يجب صرفها)
            💊 نصائح: (نصائح للصيدلي والمريض)
        `;

        try {
            const result = await this.executeWithRetry(
                () => this.model.generateContent(prompt),
                'assistPharmacist'
            );

            const responseText = result.response.text();

            return {
                success: true,
                text: responseText,
                warnings: responseText.includes('⚠️') ? ['تحذيرات دوائية موجودة'] : undefined,
                processingTime: Date.now() - startTime
            };

        } catch (error) {
            console.error("❌ Pharmacist AI Error:", error);
            
            return {
                success: false,
                text: "حدث خطأ أثناء مراجعة البيانات الصيدلانية. يرجى مراجعة الوصفة يدوياً.",
                processingTime: Date.now() - startTime
            };
        }
    }

    /**
     * اقتراح خطة علاج شاملة للطبيب المعالج
     */
    async suggestTreatmentPlan(
        diagnosis: string, 
        clinicalNotes: string,
        patientVitals?: any,
        labResults?: any[]
    ): Promise<AIAnalysisResult> {
        const startTime = Date.now();

        // ✅ استخدام DeIdentifier بدلاً من DeidentificationUtil
        const prompt = `
            أنت استشاري علاجي في المستشفى. بناءً على البيانات التالية، اقترح خطة علاجية مفصلة:

            التشخيص: ${diagnosis}

            ملاحظات سريرية:
            ${DeIdentifier.scrubText(clinicalNotes)}

            العلامات الحيوية الأخيرة:
            ${patientVitals ? JSON.stringify(patientVitals) : 'غير متوفرة'}

            نتائج التحاليل:
            ${labResults ? JSON.stringify(labResults) : 'غير متوفرة'}

            المطلوب منك اقتراح خطة علاجية تشمل:
            1. الأدوية الموصى بها (الاسم، الجرعة، المدة)
            2. العلاجات غير الدوائية (نظام غذائي، علاج طبيعي، إلخ)
            3. الفحوصات المطلوب إجراؤها
            4. مواعيد المتابعة (بعد كام يوم)
            5. العلامات التحذيرية التي تستدعي العودة الفورية
            6. نصائح للمريض

            قدم الخطة بشكل منظم وواضح ليسهل على الطبيب مراجعتها واعتمادها.
        `;

        try {
            const result = await this.executeWithRetry(
                () => this.model.generateContent(prompt),
                'suggestTreatmentPlan'
            );

            return {
                success: true,
                text: result.response.text(),
                processingTime: Date.now() - startTime
            };

        } catch (error) {
            console.error("❌ Treatment Plan AI Error:", error);
            
            return {
                success: false,
                text: "خطأ في توليد مقترح خطة العلاج. يرجى كتابة الخطة يدوياً.",
                processingTime: Date.now() - startTime
            };
        }
    }

    /**
     * تشخيص مبدئي بناءً على الأعراض
     */
    async suggestDiagnosis(symptoms: string[], vitals: any): Promise<AIAnalysisResult> {
        const startTime = Date.now();

        const prompt = `
            كطبيب تشخيص، ما هو التشخيص المبدئي المحتمل بناءً على:

            الأعراض: ${symptoms.join(', ')}

            العلامات الحيوية: ${JSON.stringify(vitals)}

            قدم:
            1. أهم 3 تشخيصات محتملة (مرتبة حسب الاحتمالية)
            2. الفحوصات اللازمة لتأكيد التشخيص
            3. علامات الخطر التي تستدعي التدخل الفوري
        `;

        try {
            const result = await this.model.generateContent(prompt);
            
            return {
                success: true,
                text: result.response.text(),
                processingTime: Date.now() - startTime
            };
        } catch (error) {
            return {
                success: false,
                text: "فشل في توليد التشخيص المبدئي",
                processingTime: Date.now() - startTime
            };
        }
    }

    /**
     * تحديد نوع الملف
     */
    private getMimeType(filePath: string): string {
        const ext = path.extname(filePath).toLowerCase();
        const mimeTypes: Record<string, string> = {
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.png': 'image/png',
            '.gif': 'image/gif',
            '.bmp': 'image/bmp',
            '.webp': 'image/webp',
            '.dcm': 'application/dicom',
            '.dicom': 'application/dicom'
        };
        return mimeTypes[ext] || 'image/jpeg';
    }
}

// Export singleton instance
export const clinicalAIService = new ClinicalAIService();