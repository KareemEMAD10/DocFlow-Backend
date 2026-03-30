// src/config/elasticsearch.ts

import { Client } from '@elastic/elasticsearch';
import { env } from './env';

// ==================== أنواع المؤشرات (Indices) ====================

export enum ESIndex {
    PATIENTS = 'hospital_patients',
    ENCOUNTERS = 'hospital_encounters',
    LAB_RESULTS = 'hospital_lab_results',
    RADIOLOGY = 'hospital_radiology',
    PRESCRIPTIONS = 'hospital_prescriptions',
    AUDIT_LOGS = 'hospital_audit_logs',
    AI_ANALYSES = 'hospital_ai_analyses',
    SEARCH_LOGS = 'hospital_search_logs'
}

// ==================== تعريفات الـ Mappings (مع استخدام any) ====================

const MAPPINGS: any = {
    [ESIndex.PATIENTS]: {
        properties: {
            id: { type: 'keyword' },
            name: { 
                type: 'text',
                fields: { 
                    keyword: { type: 'keyword' },
                    arabic: { type: 'text', analyzer: 'arabic' }
                }
            },
            email: { type: 'keyword' },
            phone: { type: 'keyword' },
            age: { type: 'integer' },
            gender: { type: 'keyword' },
            medicalRecordNumber: { type: 'keyword' },
            primaryDoctorId: { type: 'keyword' },
            status: { type: 'keyword' },
            allergies: { type: 'text' },
            medicalHistory: { type: 'text' },
            createdAt: { type: 'date' },
            updatedAt: { type: 'date' }
        }
    },
    [ESIndex.ENCOUNTERS]: {
        properties: {
            id: { type: 'keyword' },
            patientId: { type: 'keyword' },
            doctorId: { type: 'keyword' },
            department: { type: 'keyword' },
            diagnosis: { 
                type: 'text',
                fields: { 
                    keyword: { type: 'keyword' },
                    arabic: { type: 'text', analyzer: 'arabic' }
                }
            },
            symptoms: { type: 'text' },
            treatment: { type: 'text' },
            vitals: { type: 'object' },
            status: { type: 'keyword' },
            createdAt: { type: 'date' },
            updatedAt: { type: 'date' }
        }
    },
    [ESIndex.LAB_RESULTS]: {
        properties: {
            id: { type: 'keyword' },
            patientId: { type: 'keyword' },
            doctorId: { type: 'keyword' },
            testType: { type: 'keyword' },
            testName: { type: 'text' },
            results: { type: 'object' },
            referenceRanges: { type: 'object' },
            abnormalFlags: { type: 'keyword' },
            interpretation: { type: 'text' },
            status: { type: 'keyword' },
            completedAt: { type: 'date' },
            createdAt: { type: 'date' }
        }
    },
    [ESIndex.RADIOLOGY]: {
        properties: {
            id: { type: 'keyword' },
            patientId: { type: 'keyword' },
            doctorId: { type: 'keyword' },
            radiologistId: { type: 'keyword' },
            type: { type: 'keyword' },
            region: { type: 'keyword' },
            findings: { type: 'text' },
            impression: { type: 'text' },
            recommendations: { type: 'text' },
            finalReport: { type: 'text' },
            status: { type: 'keyword' },
            aiAnalysis: { type: 'text' },
            aiConfidence: { type: 'float' },
            completedAt: { type: 'date' },
            createdAt: { type: 'date' }
        }
    },
    [ESIndex.AUDIT_LOGS]: {
        properties: {
            id: { type: 'keyword' },
            userId: { type: 'keyword' },
            action: { type: 'keyword' },
            entity: { type: 'keyword' },
            entityId: { type: 'keyword' },
            oldValues: { type: 'object' },
            newValues: { type: 'object' },
            ipAddress: { type: 'ip' },
            userAgent: { type: 'text' },
            createdAt: { type: 'date' }
        }
    }
};

// ==================== إعدادات الـ Index (مع استخدام any) ====================

const INDEX_SETTINGS: any = {
    number_of_shards: 3,
    number_of_replicas: 1,
    analysis: {
        analyzer: {
            arabic_analyzer: {
                type: 'arabic'
            },
            standard_arabic: {
                type: 'custom',
                tokenizer: 'standard',
                filter: ['lowercase', 'arabic_normalization', 'arabic_stop', 'arabic_stem']
            }
        },
        filter: {
            arabic_stop: {
                type: 'stop',
                stopwords: '_arabic_'
            },
            arabic_stem: {
                type: 'stemmer',
                language: 'arabic'
            }
        }
    }
};

// ==================== خدمة Elasticsearch ====================

export class ElasticsearchService {
    private client: Client;
    private static instance: ElasticsearchService;
    private isConnected: boolean = false;

    private constructor() {
        const auth = (env.ELASTICSEARCH_USER && env.ELASTICSEARCH_PASSWORD) 
            ? { username: env.ELASTICSEARCH_USER, password: env.ELASTICSEARCH_PASSWORD }
            : undefined;

        this.client = new Client({
            node: env.ELASTICSEARCH_URL || 'http://localhost:9200',
            maxRetries: 5,
            requestTimeout: 60000,
            auth
        });
    }

    static getInstance(): ElasticsearchService {
        if (!ElasticsearchService.instance) {
            ElasticsearchService.instance = new ElasticsearchService();
        }
        return ElasticsearchService.instance;
    }

    /**
     * تهيئة الـ Indices
     */
    async initializeIndices(): Promise<void> {
        try {
            // التحقق من الاتصال
            const health = await this.client.cluster.health();
            this.isConnected = true;
            console.log('✅ Elasticsearch connected - Cluster health:', health.status);

            // إنشاء الـ indices
            for (const [indexName, mapping] of Object.entries(MAPPINGS)) {
                try {
                    const exists = await this.client.indices.exists({ index: indexName });
                    
                    if (!exists) {
                        // استخدام as any للتغلب على مشاكل الأنواع
                        await this.client.indices.create({
                            index: indexName,
                            settings: INDEX_SETTINGS,
                            mappings: mapping
                        } as any);
                        console.log(`✅ Created index: ${indexName}`);
                    } else {
                        console.log(`ℹ️ Index already exists: ${indexName}`);
                    }
                } catch (indexError) {
                    console.warn(`⚠️ Error creating index ${indexName}:`, indexError);
                }
            }

            console.log('✅ Elasticsearch indices initialized');
        } catch (error) {
            this.isConnected = false;
            console.warn('⚠️ Elasticsearch connection failed:', error);
            console.log('ℹ️ Continuing without Elasticsearch...');
        }
    }

    /**
     * فهرسة مستند
     */
    async indexDocument(index: ESIndex, document: any): Promise<boolean> {
        if (!this.isConnected) {
            console.warn('⚠️ Elasticsearch not connected, skipping index operation');
            return false;
        }

        try {
            await this.client.index({
                index,
                id: document.id,
                document: {
                    ...document,
                    indexedAt: new Date().toISOString()
                },
                refresh: false
            });
            return true;
        } catch (error) {
            console.error(`❌ Error indexing document in ${index}:`, error);
            return false;
        }
    }

    /**
     * فهرسة مجموعة مستندات (Bulk)
     */
    async bulkIndex(index: ESIndex, documents: any[]): Promise<{
        success: boolean;
        indexed: number;
        errors: any[];
    }> {
        if (!this.isConnected || documents.length === 0) {
            return { success: false, indexed: 0, errors: [] };
        }

        const operations = documents.flatMap(doc => [
            { index: { _index: index, _id: doc.id } },
            doc
        ]);

        try {
            const response = await this.client.bulk({
                refresh: false,
                operations
            });

            const errors = response.errors ? response.items
                .filter(item => item.index?.error)
                .map(item => item.index?.error) : [];

            if (errors.length > 0) {
                console.warn(`⚠️ Bulk indexing errors:`, errors);
            }

            return {
                success: errors.length === 0,
                indexed: documents.length - errors.length,
                errors
            };
        } catch (error) {
            console.error(`❌ Error in bulk indexing:`, error);
            return { success: false, indexed: 0, errors: [error] };
        }
    }

    /**
     * بحث بسيط
     */
    async search(index: ESIndex, query: string, fields: string[] = ['*'], size: number = 20) {
        if (!this.isConnected) {
            return { total: 0, hits: [] };
        }

        try {
            const response = await this.client.search({
                index,
                query: {
                    multi_match: {
                        query,
                        fields,
                        type: 'best_fields',
                        fuzziness: 'AUTO'
                    }
                },
                size,
                highlight: {
                    fields: fields.reduce((acc, field) => ({ ...acc, [field]: {} }), {})
                }
            });

            return {
                total: response.hits.total,
                hits: response.hits.hits.map(h => {
                    // ✅ استخدام Object.assign بدلاً من spread
                    const base = { 
                        id: h._id, 
                        score: h._score, 
                        highlight: h.highlight 
                    };
                    return Object.assign(base, h._source || {});
                })
            };
        } catch (error) {
            console.error(`❌ Error searching ${index}:`, error);
            return { total: 0, hits: [] };
        }
    }

    /**
     * بحث متقدم
     */
    async searchWithFilters(
        index: ESIndex, 
        query: string, 
        filters: any = {}, 
        from: number = 0, 
        size: number = 20
    ) {
        if (!this.isConnected) {
            return { total: 0, hits: [] };
        }

        try {
            const must: any[] = [];
            
            if (query) {
                must.push({
                    multi_match: {
                        query,
                        fields: ['*'],
                        type: 'best_fields',
                        fuzziness: 'AUTO'
                    }
                });
            }

            // استخدام as any للتغلب على مشاكل الأنواع في filter
            const filterClauses = Object.entries(filters).map(([key, value]) => ({
                term: { [key]: value }
            }));

            const response = await this.client.search({
                index,
                query: {
                    bool: {
                        must,
                        filter: filterClauses as any
                    }
                },
                from,
                size,
                sort: [{ _score: { order: 'desc' } }, { createdAt: { order: 'desc' } }]
            });

            return {
                total: response.hits.total,
                hits: response.hits.hits.map(h => h._source),
                from,
                size
            };
        } catch (error) {
            console.error(`❌ Error in advanced search:`, error);
            return { total: 0, hits: [], from, size };
        }
    }

    /**
     * تحديث مستند
     */
    async updateDocument(index: ESIndex, id: string, updates: any): Promise<boolean> {
        if (!this.isConnected) return false;

        try {
            await this.client.update({
                index,
                id,
                doc: updates
            });
            return true;
        } catch (error) {
            console.error(`❌ Error updating document:`, error);
            return false;
        }
    }

    /**
     * حذف مستند
     */
    async deleteDocument(index: ESIndex, id: string): Promise<boolean> {
        if (!this.isConnected) return false;

        try {
            await this.client.delete({
                index,
                id
            });
            return true;
        } catch (error) {
            console.error(`❌ Error deleting document:`, error);
            return false;
        }
    }

    /**
     * حذف مستندات حسب الاستعلام
     */
    async deleteByQuery(index: ESIndex, query: any): Promise<number> {
        if (!this.isConnected) return 0;

        try {
            const response = await this.client.deleteByQuery({
                index,
                query
            });
            return response.deleted || 0;
        } catch (error) {
            console.error(`❌ Error deleting by query:`, error);
            return 0;
        }
    }

    /**
     * الحصول على إحصائيات
     */
    async getStats(index?: ESIndex): Promise<any> {
        if (!this.isConnected) return null;

        try {
            if (index) {
                const stats = await this.client.indices.stats({ index });
                return stats;
            } else {
                const stats = await this.client.cluster.stats();
                return stats;
            }
        } catch (error) {
            console.error(`❌ Error getting stats:`, error);
            return null;
        }
    }

    /**
     * تحليلات الأمراض
     */
    async getDiseaseStats(fromDate?: Date, toDate?: Date) {
        if (!this.isConnected) return null;

        const rangeFilter: any = {};
        if (fromDate || toDate) {
            rangeFilter.range = {
                createdAt: {}
            };
            if (fromDate) rangeFilter.range.createdAt.gte = fromDate.toISOString();
            if (toDate) rangeFilter.range.createdAt.lte = toDate.toISOString();
        }

        try {
            const response = await this.client.search({
                index: ESIndex.ENCOUNTERS,
                size: 0,
                query: rangeFilter.range ? { range: rangeFilter.range } : { match_all: {} },
                aggregations: {
                    diseases: {
                        terms: { field: 'diagnosis.keyword', size: 20 }
                    },
                    by_department: {
                        terms: { field: 'department.keyword' }
                    },
                    by_month: {
                        date_histogram: {
                            field: 'createdAt',
                            calendar_interval: 'month'
                        }
                    }
                }
            });

            return response.aggregations;
        } catch (error) {
            console.error(`❌ Error getting disease stats:`, error);
            return null;
        }
    }

    /**
     * البحث الموحد في كل الـ Indices
     */
    async globalSearch(query: string, filters?: any) {
        if (!this.isConnected) return [];

        try {
            const filterClauses = filters ? Object.entries(filters).map(([key, value]) => ({
                term: { [key]: value }
            })) : [];

            const response = await this.client.search({
                index: Object.values(ESIndex),
                query: {
                    bool: {
                        must: [
                            {
                                multi_match: {
                                    query,
                                    fields: ['*'],
                                    type: 'best_fields',
                                    fuzziness: 'AUTO'
                                }
                            }
                        ],
                        filter: filterClauses as any
                    }
                },
                size: 50,
                highlight: {
                    fields: { '*': {} }
                }
            });

            // تجميع النتائج حسب نوع الـ index
            const groupedResults: Record<string, any[]> = {};
            
            response.hits.hits.forEach(hit => {
                const index = hit._index;
                if (!groupedResults[index]) {
                    groupedResults[index] = [];
                }
                
                // ✅ استخدام Object.assign بدلاً من spread
                const base = { 
                    id: hit._id, 
                    score: hit._score, 
                    highlight: hit.highlight 
                };
                groupedResults[index].push(Object.assign(base, hit._source || {}));
            });

            return groupedResults;
        } catch (error) {
            console.error(`❌ Error in global search:`, error);
            return {};
        }
    }

    /**
     * التحقق من الاتصال
     */
    async ping(): Promise<boolean> {
        try {
            await this.client.ping();
            this.isConnected = true;
            return true;
        } catch (error) {
            this.isConnected = false;
            return false;
        }
    }
}

// ==================== تصدير الـ service ====================

export const esService = ElasticsearchService.getInstance();