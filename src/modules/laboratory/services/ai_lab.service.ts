// src/modules/laboratory/services/ai_lab.service.ts

/**
 * خدمة الذكاء الاصطناعي للمختبر
 * مسؤولة عن تحليل نتائج المختبر واكتشاف النتائج غير الطبيعية
 */

// ==================== أنواع البيانات ====================

export interface LabResult {
    test: string;
    value: number;
    unit: string;
    flag?: 'normal' | 'abnormal' | 'critical';
    referenceRange?: {
        min: number;
        max: number;
    };
}

export interface AbnormalFlag {
    test: string;
    value: number;
    expectedRange: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    description: string;
    recommendation?: string;
}

export interface LabAnalysisResult {
    results: LabResult[];
    flags: AbnormalFlag[];
    criticalFlags: AbnormalFlag[];
    interpretation: string;
    summary: string;
    recommendations: string[];
    processedAt: Date;
}

export interface LabInterpretationOptions {
    includeRecommendations?: boolean;
    language?: 'ar' | 'en';
    simplifyForPatient?: boolean;
}

// ==================== خدمة AI للمختبر ====================

export class AILabService {
    
    /**
     * تحليل نتائج المختبر
     */
    async analyzeLabResults(data: {
        testType: string;
        results: any[];
        patientId?: string;
        patientAge?: number;
        patientGender?: string;
        referenceRanges?: any[];
    }): Promise<LabAnalysisResult> {
        
        const { testType, results, patientAge, patientGender, referenceRanges } = data;
        
        const processedResults: LabResult[] = [];
        const flags: AbnormalFlag[] = [];
        const criticalFlags: AbnormalFlag[] = [];
        
        // معالجة كل نتيجة
        if (results && Array.isArray(results)) {
            for (const result of results) {
                const processed = this.processSingleResult(result, referenceRanges, patientAge, patientGender);
                processedResults.push(processed.result);
                
                if (processed.flag) {
                    flags.push(processed.flag);
                    if (processed.flag.severity === 'critical') {
                        criticalFlags.push(processed.flag);
                    }
                }
            }
        }
        
        // توليد تفسير للنتائج
        const interpretation = this.generateInterpretation(testType, processedResults, flags, criticalFlags);
        
        // توليد توصيات
        const recommendations = this.generateRecommendations(testType, flags, criticalFlags);
        
        // ملخص سريع
        const summary = this.generateSummary(testType, processedResults.length, flags.length, criticalFlags.length);
        
        return {
            results: processedResults,
            flags,
            criticalFlags,
            interpretation,
            summary,
            recommendations,
            processedAt: new Date()
        };
    }

    /**
     * معالجة نتيجة واحدة
     */
    private processSingleResult(
        result: any, 
        referenceRanges?: any[],
        patientAge?: number,
        patientGender?: string
    ): { result: LabResult; flag?: AbnormalFlag } {
        
        const test = result.test || result.name || 'Unknown';
        const value = parseFloat(result.value) || 0;
        const unit = result.unit || '';
        
        // البحث عن النطاق المرجعي
        const range = referenceRanges?.find(r => r.test === test);
        
        const labResult: LabResult = {
            test,
            value,
            unit,
            flag: 'normal'
        };
        
        if (range) {
            const min = range.min;
            const max = range.max;
            
            labResult.referenceRange = { min, max };
            
            // تحديد إذا كانت النتيجة غير طبيعية
            if (value < min || value > max) {
                const deviation = value < min ? 'low' : 'high';
                const percentDeviation = value < min 
                    ? ((min - value) / min) * 100 
                    : ((value - max) / max) * 100;
                
                let severity: 'low' | 'medium' | 'high' | 'critical' = 'low';
                
                if (percentDeviation > 50) {
                    severity = 'critical';
                } else if (percentDeviation > 30) {
                    severity = 'high';
                } else if (percentDeviation > 10) {
                    severity = 'medium';
                }
                
                labResult.flag = severity === 'critical' ? 'critical' : 'abnormal';
                
                const flag: AbnormalFlag = {
                    test,
                    value,
                    expectedRange: `${min} - ${max} ${unit}`,
                    severity,
                    description: `${test} ${deviation === 'high' ? 'مرتفع' : 'منخفض'} عن المعدل الطبيعي`,
                    recommendation: this.getRecommendationForTest(test, deviation, severity)
                };
                
                return { result: labResult, flag };
            }
        }
        
        return { result: labResult };
    }

    /**
     * الحصول على توصية لنتيجة معينة
     */
    private getRecommendationForTest(test: string, deviation: 'low' | 'high', severity: string): string {
        const recommendations: Record<string, Record<string, string>> = {
            'WBC': {
                high: 'قد يشير إلى وجود التهاب أو عدوى. يوصى بمتابعة الطبيب.',
                low: 'قد يشير إلى ضعف المناعة. يوصى بمتابعة الطبيب.'
            },
            'Hemoglobin': {
                high: 'قد يشير إلى الجفاف أو كثرة الحمر. يوصى بشرب السوائل ومتابعة الطبيب.',
                low: 'قد يشير إلى فقر الدم. يوصى بتناول أغذية غنية بالحديد ومتابعة الطبيب.'
            },
            'Glucose': {
                high: 'قد يشير إلى ارتفاع السكر في الدم. يوصى بمراجعة نظام الغذاء ومتابعة الطبيب.',
                low: 'قد يشير إلى انخفاض السكر في الدم. يوصى بتناول وجبة خفيفة ومتابعة الطبيب.'
            }
        };
        
        return recommendations[test]?.[deviation] || 'يوصى بمتابعة الطبيب لتقييم النتيجة.';
    }

    /**
     * توليد تفسير للنتائج
     */
    private generateInterpretation(
        testType: string,
        results: LabResult[],
        flags: AbnormalFlag[],
        criticalFlags: AbnormalFlag[]
    ): string {
        
        if (criticalFlags.length > 0) {
            const criticalTests = criticalFlags.map(f => f.test).join('، ');
            return `⚠️ نتائج حرجة: يوجد ${criticalFlags.length} نتيجة حرجة في تحليل ${testType} (${criticalTests}). يجب التدخل الفوري.`;
        }
        
        if (flags.length > 0) {
            const abnormalTests = flags.map(f => f.test).join('، ');
            return `نتائج غير طبيعية: يوجد ${flags.length} نتيجة غير طبيعية في تحليل ${testType} (${abnormalTests}). يوصى بمتابعة الطبيب.`;
        }
        
        return `نتائج تحليل ${testType} طبيعية.`;
    }

    /**
     * توليد توصيات
     */
    private generateRecommendations(
        testType: string,
        flags: AbnormalFlag[],
        criticalFlags: AbnormalFlag[]
    ): string[] {
        
        const recommendations: string[] = [];
        
        if (criticalFlags.length > 0) {
            recommendations.push('⚠️ نتائج حرجة - يرجى إبلاغ الطبيب فوراً');
        }
        
        if (flags.length > 0) {
            recommendations.push('مراجعة النتائج غير الطبيعية مع الطبيب المختص');
        }
        
        flags.forEach(flag => {
            if (flag.recommendation) {
                recommendations.push(flag.recommendation);
            }
        });
        
        if (flags.length === 0 && criticalFlags.length === 0) {
            recommendations.push('جميع النتائج طبيعية');
            recommendations.push('يمكنك متابعة نمط الحياة الصحي');
        }
        
        return recommendations;
    }

    /**
     * توليد ملخص سريع
     */
    private generateSummary(
        testType: string,
        totalResults: number,
        abnormalCount: number,
        criticalCount: number
    ): string {
        
        const normalCount = totalResults - abnormalCount;
        
        if (criticalCount > 0) {
            return `تحليل ${testType}: ${criticalCount} نتائج حرجة، ${abnormalCount - criticalCount} غير طبيعية، ${normalCount} طبيعية.`;
        }
        
        if (abnormalCount > 0) {
            return `تحليل ${testType}: ${abnormalCount} نتائج غير طبيعية، ${normalCount} طبيعية.`;
        }
        
        return `تحليل ${testType}: جميع النتائج طبيعية (${normalCount}).`;
    }

    /**
     * اكتشاف النتائج غير الطبيعية
     */
    async detectAbnormalResults(data: {
        testId: string;
        patientId: string;
        testType: string;
        results: any[];
        patientAge?: number;
        patientGender?: string;
        referenceRanges?: any[];
    }): Promise<{
        flags: AbnormalFlag[];
        criticalFlags: AbnormalFlag[];
        interpretation: string;
    }> {
        
        const analysis = await this.analyzeLabResults({
            testType: data.testType,
            results: data.results,
            patientAge: data.patientAge,
            patientGender: data.patientGender,
            referenceRanges: data.referenceRanges
        });
        
        return {
            flags: analysis.flags,
            criticalFlags: analysis.criticalFlags,
            interpretation: analysis.interpretation
        };
    }

    /**
     * توليد تفسير للمختبر
     */
    async generateLabInterpretation(data: {
        testType: string;
        results: any[];
        abnormalFlags?: any[];
        patientHistory?: string;
        options?: LabInterpretationOptions;
    }): Promise<string> {
        
        const { testType, results, abnormalFlags, options } = data;
        
        const analysis = await this.analyzeLabResults({
            testType,
            results
        });
        
        if (options?.simplifyForPatient) {
            return this.simplifyInterpretation(analysis.interpretation);
        }
        
        return analysis.interpretation;
    }

    /**
     * تبسيط التفسير للمريض
     */
    private simplifyInterpretation(interpretation: string): string {
        // تبسيط المصطلحات الطبية
        return interpretation
            .replace('نتيجة حرجة', 'نتيجة تحتاج عناية سريعة')
            .replace('غير طبيعية', 'مختلفة عن المعدل الطبيعي')
            .replace('طبيعية', 'جيدة');
    }

    /**
     * تحليل سريع للمختبر
     */
    async quickLabAnalysis(data: {
        testType: string;
        results: any[];
        patientId?: string;
    }): Promise<string> {
        
        const analysis = await this.analyzeLabResults({
            testType: data.testType,
            results: data.results
        });
        
        return analysis.summary;
    }

    /**
     * مقارنة نتائج معملية
     */
    async compareLabResults(data: {
        currentResults: any[];
        previousResults: any[];
        patientId: string;
    }): Promise<{
        changes: Array<{
            test: string;
            previousValue: number;
            currentValue: number;
            change: number;
            percentageChange: number;
            trend: 'improved' | 'worsened' | 'stable';
        }>;
        summary: string;
    }> {
        
        const changes: any[] = [];
        
        // مقارنة النتائج
        for (const current of data.currentResults) {
            const previous = data.previousResults.find(p => p.test === current.test);
            
            if (previous) {
                const change = current.value - previous.value;
                const percentageChange = (change / previous.value) * 100;
                
                let trend: 'improved' | 'worsened' | 'stable' = 'stable';
                
                if (Math.abs(percentageChange) < 5) {
                    trend = 'stable';
                } else if (current.flag === 'normal' && previous.flag !== 'normal') {
                    trend = 'improved';
                } else if (current.flag !== 'normal' && previous.flag === 'normal') {
                    trend = 'worsened';
                }
                
                changes.push({
                    test: current.test,
                    previousValue: previous.value,
                    currentValue: current.value,
                    change,
                    percentageChange,
                    trend
                });
            }
        }
        
        const improvedCount = changes.filter(c => c.trend === 'improved').length;
        const worsenedCount = changes.filter(c => c.trend === 'worsened').length;
        
        let summary = `مقارنة النتائج: ${improvedCount} تحسن، ${worsenedCount} تدهور، ${changes.length - improvedCount - worsenedCount} ثابت.`;
        
        return { changes, summary };
    }
}

export default new AILabService();