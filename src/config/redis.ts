import Redis from 'ioredis';

// أنواع الـ Cache المختلفة
export const CACHE_KEYS = {
  PATIENT: (id: string) => `patient:${id}`,
  PATIENT_SUMMARY: (id: string) => `patient:${id}:summary`,
  DOCTOR_PATIENTS: (id: string) => `doctor:${id}:patients`,
  DOCTOR_SCHEDULE: (id: string) => `doctor:${id}:schedule`,
  
  // إحصائيات
  DASHBOARD_STATS: 'dashboard:stats',
  DEPARTMENT_STATS: (dept: string) => `dept:${dept}:stats`,
  DAILY_METRICS: (date: string) => `metrics:daily:${date}`,
  
  // AI
  AI_MODEL_CACHE: (model: string, input: string) => `ai:${model}:${input}`,
  AI_PREDICTIONS: (patientId: string) => `ai:predictions:${patientId}`,
  
  // قوائم
  WAITING_LIST: (dept: string) => `waiting:${dept}`,
  CRITICAL_PATIENTS: 'critical:patients',
  
  // Rate Limiting
  RATE_LIMIT: (ip: string) => `rate:${ip}`,
  
  // Sessions
  USER_SESSION: (userId: string) => `session:${userId}`
} as const;

// TTL (مدة الصلاحية) بالثواني
export const CACHE_TTL = {
  SHORT: 60, // 1 دقيقة
  MEDIUM: 300, // 5 دقائق
  LONG: 3600, // ساعة
  DAY: 86400, // يوم
  WEEK: 604800 // أسبوع
} as const;

class RedisService {
  private static instance: RedisService;
  private client: Redis;
  private subscriber: Redis;

  private constructor() {
    // العميل الرئيسي
    this.client = new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379'),
      password: process.env.REDIS_PASSWORD,
      retryStrategy: (times) => {
        const delay = Math.min(times * 50, 2000);
        return delay;
      }
    });

    // عميل منفصل للـ Pub/Sub
    this.subscriber = new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379'),
      password: process.env.REDIS_PASSWORD
    });

    this.setupListeners();
  }

  static getInstance(): RedisService {
    if (!RedisService.instance) {
      RedisService.instance = new RedisService();
    }
    return RedisService.instance;
  }

  private setupListeners() {
    this.client.on('connect', () => console.log('✅ Redis connected'));
    this.client.on('error', (err) => console.error('❌ Redis error:', err));
  }

  // تخزين بيانات مع TTL
  async set(key: string, value: any, ttl: number = CACHE_TTL.MEDIUM): Promise<void> {
    const stringValue = typeof value === 'string' ? value : JSON.stringify(value);
    await this.client.setex(key, ttl, stringValue);
  }

  // استرجاع بيانات
  async get<T = any>(key: string): Promise<T | null> {
    const data = await this.client.get(key);
    if (!data) return null;
    
    try {
      return JSON.parse(data) as T;
    } catch {
      return data as T;
    }
  }

  // حذف بيانات
  async delete(key: string): Promise<void> {
    await this.client.del(key);
  }

  // حذف بنمط
  async deletePattern(pattern: string): Promise<void> {
    const keys = await this.client.keys(pattern);
    if (keys.length > 0) {
      await this.client.del(...keys);
    }
  }

  // زيادة عداد
  async increment(key: string, by: number = 1): Promise<number> {
    return await this.client.incrby(key, by);
  }

  // إضافة لقائمة
  async addToList(key: string, value: any): Promise<void> {
    const stringValue = typeof value === 'string' ? value : JSON.stringify(value);
    await this.client.lpush(key, stringValue);
  }

  // الحصول على قائمة
  async getList(key: string, start: number = 0, end: number = -1): Promise<any[]> {
    const data = await this.client.lrange(key, start, end);
    return data.map(item => {
      try {
        return JSON.parse(item);
      } catch {
        return item;
      }
    });
  }

  // Pub/Sub: نشر رسالة
  async publish(channel: string, message: any): Promise<void> {
    const stringMessage = typeof message === 'string' ? message : JSON.stringify(message);
    await this.client.publish(channel, stringMessage);
  }

  // Pub/Sub: الاشتراك في قناة
  async subscribe(channel: string, callback: (message: any) => void): Promise<void> {
    await this.subscriber.subscribe(channel);
    this.subscriber.on('message', (ch, message) => {
      if (ch === channel) {
        try {
          callback(JSON.parse(message));
        } catch {
          callback(message);
        }
      }
    });
  }

  // الحصول على بيانات مع تخزين مؤقت (Cache-Aside Pattern)
  async getOrSet<T>(
    key: string,
    fetchFn: () => Promise<T>,
    ttl: number = CACHE_TTL.MEDIUM
  ): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached) return cached;

    const data = await fetchFn();
    await this.set(key, data, ttl);
    return data;
  }

  // قفل موزع (Distributed Lock)
  async acquireLock(lockKey: string, ttl: number = 10): Promise<boolean> {
    const result = await this.client.setnx(lockKey, 'locked');
    if (result === 1) {
      await this.client.expire(lockKey, ttl);
      return true;
    }
    return false;
  }

  async releaseLock(lockKey: string): Promise<void> {
    await this.client.del(lockKey);
  }

  // Rate Limiting
  async checkRateLimit(ip: string, limit: number, window: number): Promise<boolean> {
    const key = CACHE_KEYS.RATE_LIMIT(ip);
    const current = await this.client.incr(key);
    
    if (current === 1) {
      await this.client.expire(key, window);
    }
    
    return current <= limit;
  }

  // دفعة (Pipeline) لتحسين الأداء
  async pipeline(operations: Array<{ cmd: string; args: any[] }>) {
    const pipeline = this.client.pipeline();
    
    for (const op of operations) {
      (pipeline as any)[op.cmd](...op.args);
    }
    
    return await pipeline.exec();
  }
}

export const redisService = RedisService.getInstance();