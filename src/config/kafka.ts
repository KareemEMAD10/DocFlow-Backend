import { Kafka, Producer, Consumer, logLevel } from 'kafkajs';

// Kafka Topics
export const KAFKA_TOPICS = {
  PATIENT_VITALS: 'patient-vitals',
  LAB_RESULTS: 'lab-results',
  RADIOLOGY_IMAGES: 'radiology-images',
  AUDIT_LOGS: 'audit-logs',
  AI_ANALYSES: 'ai-analyses',
  PRESCRIPTIONS: 'prescriptions',
  APPOINTMENTS: 'appointments',
  ALERTS: 'alerts'
} as const;

class KafkaService {
  private static instance: KafkaService;
  private kafka: Kafka;
  private producer: Producer;
  private consumers: Map<string, Consumer> = new Map();

  private constructor() {
    this.kafka = new Kafka({
      clientId: 'hospital-system',
      brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
      logLevel: logLevel.INFO,
      retry: {
        initialRetryTime: 100,
        retries: 8
      }
    });

    this.producer = this.kafka.producer({
      allowAutoTopicCreation: true,
      transactionTimeout: 30000
    });
  }

  static getInstance(): KafkaService {
    if (!KafkaService.instance) {
      KafkaService.instance = new KafkaService();
    }
    return KafkaService.instance;
  }

  // تهيئة الاتصال
  async connect() {
    try {
      await this.producer.connect();
      console.log('✅ Kafka producer connected');
    } catch (error) {
      console.error('❌ Kafka connection failed:', error);
      throw error;
    }
  }

  // إرسال رسالة
  async sendMessage(topic: string, message: any) {
    try {
      await this.producer.send({
        topic,
        messages: [
          {
            key: message.patientId || message.id || Date.now().toString(),
            value: JSON.stringify({
              ...message,
              timestamp: new Date().toISOString()
            }),
            headers: {
              'source': 'hospital-api',
              'content-type': 'application/json'
            }
          }
        ]
      });
    } catch (error) {
      console.error(`Failed to send message to ${topic}:`, error);
    }
  }

  // إرسال مجموعة رسائل
  async sendBatch(messages: Array<{ topic: string; message: any }>) {
    const batch = messages.map(({ topic, message }) => ({
      topic,
      messages: [{
        value: JSON.stringify({
          ...message,
          timestamp: new Date().toISOString()
        })
      }]
    }));

    await this.producer.sendBatch({ topicMessages: batch });
  }

  // إنشاء مستهلك جديد
  async createConsumer(groupId: string, topics: string[]): Promise<Consumer> {
    const consumer = this.kafka.consumer({ 
      groupId,
      sessionTimeout: 30000,
      heartbeatInterval: 3000
    });

    await consumer.connect();
    
    await consumer.subscribe({ 
      topics, 
      fromBeginning: false 
    });

    this.consumers.set(groupId, consumer);
    return consumer;
  }

  // تشغيل مستهلك مع معالج
  async runConsumer(groupId: string, topics: string[], handler: (message: any) => Promise<void>) {
    const consumer = await this.createConsumer(groupId, topics);

    await consumer.run({
      eachMessage: async ({ topic, partition, message }) => {
        try {
          const data = JSON.parse(message.value?.toString() || '{}');
          console.log(`📥 Received from ${topic}:`, data.id || 'no-id');
          await handler(data);
        } catch (error) {
          console.error(`Error processing message from ${topic}:`, error);
        }
      }
    });
  }

  // فصل جميع الاتصالات
  async disconnect() {
    await this.producer.disconnect();
    for (const consumer of this.consumers.values()) {
      await consumer.disconnect();
    }
    console.log('Kafka disconnected');
  }
}

export const kafkaService = KafkaService.getInstance();