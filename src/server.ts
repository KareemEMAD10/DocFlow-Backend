// src/server.ts

import app from './app.js';
import { env } from './config/env.js';
import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import { setupWebSocket } from './websocket/index.js';

// Big Data Services
import { kafkaService } from './config/kafka.js';
import { redisService } from './config/redis.js';
import { esService } from './config/elasticsearch.js';
import { storageService } from './config/storage.js';
import { initializeTimescaleDB, timescaleService } from './config/timescaledb.js';  // ✅ إضافة timescaleService
import { dataWarehouseJob } from './jobs/data_warehouse_job.js';

const PORT = env.PORT || 5000;  // ✅ استخدم 5000 بدلاً من 3000 (حسب إعداداتك)

async function startServer() {
  try {
    // 1. تهيئة Big Data Services
    console.log('🚀 Initializing Big Data services...');
    
    await Promise.allSettled([  // ✅ use allSettled to avoid one failure stopping all
      kafkaService?.connect?.() || Promise.resolve(),
      redisService?.get('ping') || Promise.resolve(),
      esService?.initializeIndices?.() || Promise.resolve(),
      storageService?.initializeBuckets?.() || Promise.resolve(),
      initializeTimescaleDB?.() || Promise.resolve()
    ]);
    
    console.log('✅ Big Data services initialized (with possible errors)');

    // 2. تشغيل HTTP Server
    const server = createServer(app);
    
    // 3. تشغيل WebSocket
    const wss = new WebSocketServer({ server });
    setupWebSocket(wss);

    // 4. بدء الـ Jobs
    console.log('⏰ Starting scheduled jobs...');
    if (dataWarehouseJob?.startScheduledJobs) {
      dataWarehouseJob.startScheduledJobs();
    }

    // 5. تشغيل Consumer Example (if kafka is available)
    if (kafkaService?.runConsumer) {
      try {
        await kafkaService.runConsumer('hospital-worker', ['patient-vitals'], async (message: any) => {
          console.log('Processing vital signs:', message?.id);
          
          // تخزين في TimescaleDB (if available)
          if (timescaleService?.addVitalSigns) {
            await timescaleService.addVitalSigns({
              patientId: message?.patientId,
              heartRate: message?.heartRate,
              temperature: message?.temperature,
              time: new Date(message?.timestamp)
            });
          }

          // كشف الأنماط الشاذة (if available)
          if (timescaleService?.detectAnomalies) {
            const anomalies = await timescaleService.detectAnomalies(message?.patientId, 1);
            if (anomalies?.length > 0 && kafkaService?.sendMessage) {
              await kafkaService.sendMessage('alerts', {
                type: 'vital_anomaly',
                patientId: message?.patientId,
                anomalies
              });
            }
          }
        });
      } catch (kafkaError) {
        console.warn('⚠️ Kafka consumer error (non-critical):', kafkaError);
      }
    }

    // 6. تشغيل السيرفر
    server.listen(PORT, () => {
      console.log(`
      🏥 Intelligent Hospital Management System
      ============================================
      🚀 Server: http://localhost:${PORT}
      🔌 WebSocket: ws://localhost:${PORT}
      
      📊 Big Data Stack:
      - Kafka: ${process.env.KAFKA_BROKERS || 'not configured'}
      - Redis: ${process.env.REDIS_HOST || 'localhost'}:${process.env.REDIS_PORT || 6379}
      - Elasticsearch: ${process.env.ELASTICSEARCH_URL || 'not configured'}
      - MinIO: ${process.env.MINIO_ENDPOINT || 'localhost'}:${process.env.MINIO_PORT || 9000}
      - TimescaleDB: ${process.env.TS_DB_HOST || 'localhost'}
      
      ⏰ Jobs:
      - Hourly aggregation: Every hour
      - Daily warehouse: 2:00 AM
      - Weekly analytics: Sunday 3:00 AM
      - Monthly reporting: 1st of month 4:00 AM
      ============================================
      `);
    });

    // Graceful shutdown
    process.on('SIGTERM', async () => {
      console.log('SIGTERM received. Shutting down gracefully...');
      
      try {
        await Promise.allSettled([
          kafkaService?.disconnect?.() || Promise.resolve(),
          redisService?.delete?.('server:status') || Promise.resolve()
        ]);
      } catch (shutdownError) {
        console.warn('⚠️ Error during shutdown:', shutdownError);
      }
      
      server.close(() => {
        console.log('Server closed');
        process.exit(0);
      });
    });

    process.on('SIGINT', async () => {
      console.log('SIGINT received. Shutting down gracefully...');
      
      try {
        await Promise.allSettled([
          kafkaService?.disconnect?.() || Promise.resolve(),
          redisService?.delete?.('server:status') || Promise.resolve()
        ]);
      } catch (shutdownError) {
        console.warn('⚠️ Error during shutdown:', shutdownError);
      }
      
      server.close(() => {
        console.log('Server closed');
        process.exit(0);
      });
    });

  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

startServer();