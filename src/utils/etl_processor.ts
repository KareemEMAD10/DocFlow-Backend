// src/utils/etl_processor.ts

import fs from 'fs';
import { parse } from 'csv-parse';
import { EncounterModel } from '../modules/encounters/models/encounter.model.js';

export class ETLProcessor {
    
    /**
     * وظيفة ديناميكية لمعالجة أي ملف CSV ورفعه لجدول اللقاءات الطبية
     */
    async importEncountersFromCSV(filePath: string) {
        const results: any[] = [];
        
        return new Promise((resolve, reject) => {
            fs.createReadStream(filePath)
                .pipe(parse({ columns: true, skip_empty_lines: true }))
                .on('data', (data) => {
                    // تحويل البيانات (Transform) لتناسب قاعدة البيانات
                    results.push({
                        patientId: data.patient_uuid,
                        doctorId: data.doctor_uuid,
                        diagnosis: data.clinical_diagnosis,
                        treatment: data.plan
                    });
                })
                .on('end', async () => {
                    try {
                        // رفع البيانات جملة واحدة (Bulk Load) لسرعة Big Data
                        await EncounterModel.bulkCreate(results);
                        resolve(`Processed ${results.length} records successfully.`);
                    } catch (err) { 
                        reject(err); 
                    }
                })
                .on('error', (err) => {
                    reject(err);
                });
        });
    }

    /**
     * معالجة بيانات المختبر
     */
    async processLabData(data: {
        rawData: any;
        testType: string;
        parameters?: any;
    }): Promise<{
        results: any[];
        referenceRanges: any[];
        metadata: any;
    }> {
        const { rawData, testType, parameters } = data;
        
        console.log(`🔄 Processing lab data for test type: ${testType}`);
        
        // إذا كانت rawData تحتوي على نتائج، استخدمها
        if (rawData && rawData.results && Array.isArray(rawData.results)) {
            return {
                results: rawData.results,
                referenceRanges: parameters?.ranges || this.getDefaultRanges(testType),
                metadata: {
                    processedAt: new Date(),
                    source: 'machine',
                    testType
                }
            };
        }
        
        // نتائج افتراضية إذا لم تكن هناك بيانات حقيقية
        const defaultResults = this.getDefaultResults(testType);
        const defaultRanges = this.getDefaultRanges(testType);
        
        return {
            results: defaultResults,
            referenceRanges: defaultRanges,
            metadata: {
                processedAt: new Date(),
                source: 'simulated',
                testType,
                warning: 'Using simulated data - no real input provided'
            }
        };
    }

    /**
     * الحصول على نتائج افتراضية حسب نوع التحليل
     */
    private getDefaultResults(testType: string): any[] {
        const defaultResults: Record<string, any[]> = {
            'CBC': [
                { test: 'WBC', value: 7.5, unit: 'K/uL' },
                { test: 'RBC', value: 5.2, unit: 'M/uL' },
                { test: 'Hemoglobin', value: 14.5, unit: 'g/dL' },
                { test: 'Hematocrit', value: 42, unit: '%' },
                { test: 'Platelets', value: 250, unit: 'K/uL' }
            ],
            'LIPID': [
                { test: 'Cholesterol', value: 180, unit: 'mg/dL' },
                { test: 'Triglycerides', value: 150, unit: 'mg/dL' },
                { test: 'HDL', value: 45, unit: 'mg/dL' },
                { test: 'LDL', value: 100, unit: 'mg/dL' }
            ],
            'LIVER': [
                { test: 'ALT', value: 25, unit: 'U/L' },
                { test: 'AST', value: 28, unit: 'U/L' },
                { test: 'ALP', value: 85, unit: 'U/L' },
                { test: 'Bilirubin', value: 0.8, unit: 'mg/dL' }
            ],
            'KIDNEY': [
                { test: 'Creatinine', value: 0.9, unit: 'mg/dL' },
                { test: 'BUN', value: 15, unit: 'mg/dL' },
                { test: 'Uric Acid', value: 5.5, unit: 'mg/dL' }
            ]
        };
        
        return defaultResults[testType] || defaultResults['CBC'];
    }

    /**
     * الحصول على النطاقات المرجعية الافتراضية
     */
    private getDefaultRanges(testType: string): any[] {
        const defaultRanges: Record<string, any[]> = {
            'CBC': [
                { test: 'WBC', min: 4.0, max: 11.0, unit: 'K/uL' },
                { test: 'RBC', min: 4.5, max: 5.9, unit: 'M/uL' },
                { test: 'Hemoglobin', min: 13.5, max: 17.5, unit: 'g/dL' },
                { test: 'Hematocrit', min: 41, max: 53, unit: '%' },
                { test: 'Platelets', min: 150, max: 450, unit: 'K/uL' }
            ],
            'LIPID': [
                { test: 'Cholesterol', min: 125, max: 200, unit: 'mg/dL' },
                { test: 'Triglycerides', min: 0, max: 150, unit: 'mg/dL' },
                { test: 'HDL', min: 40, max: 60, unit: 'mg/dL' },
                { test: 'LDL', min: 0, max: 100, unit: 'mg/dL' }
            ],
            'LIVER': [
                { test: 'ALT', min: 7, max: 56, unit: 'U/L' },
                { test: 'AST', min: 10, max: 40, unit: 'U/L' },
                { test: 'ALP', min: 44, max: 147, unit: 'U/L' },
                { test: 'Bilirubin', min: 0.3, max: 1.2, unit: 'mg/dL' }
            ],
            'KIDNEY': [
                { test: 'Creatinine', min: 0.6, max: 1.2, unit: 'mg/dL' },
                { test: 'BUN', min: 7, max: 20, unit: 'mg/dL' },
                { test: 'Uric Acid', min: 3.5, max: 7.2, unit: 'mg/dL' }
            ]
        };
        
        return defaultRanges[testType] || defaultRanges['CBC'];
    }
}

export default ETLProcessor;