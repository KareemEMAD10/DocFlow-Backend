// src/config/env.ts
import dotenv from 'dotenv';
dotenv.config();

export const config = {
  // Server
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT || '5000'),
  
  // Database URL (الطريقة الجديدة)
  db_url: process.env.DATABASE_URL || `postgresql://${process.env.DB_USER || 'postgres'}:${process.env.DB_PASS || '12345'}@${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || '5432'}/${process.env.DB_NAME || 'intelligent_hospital'}`,
  
  // Database individual params (للتوافق)
  DB_HOST: process.env.DB_HOST || 'localhost',
  DB_PORT: parseInt(process.env.DB_PORT || '5432'),
  DB_NAME: process.env.DB_NAME || 'intelligent_hospital',
  DB_USER: process.env.DB_USER || 'postgres',
  DB_PASS: process.env.DB_PASS || '12345',
  
  // JWT
  JWT_SECRET: process.env.JWT_SECRET || '02fcd927edb2d35ae0127d0ba18273384059a0759a37bb2986a3449681895a26',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || '02fcd927edb2d35ae0127d0ba18273384059a0759a37bb2986a3449681895a26-refresh',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  
  // AI
  AI_API_KEY: process.env.AI_API_KEY || '',
  AI_MODEL: process.env.AI_MODEL || 'gemini-1.5-flash',
  
  // Redis
  REDIS_HOST: process.env.REDIS_HOST || 'localhost',
  REDIS_PORT: parseInt(process.env.REDIS_PORT || '6379'),
  REDIS_PASSWORD: process.env.REDIS_PASSWORD || '',
  
  // Kafka
  KAFKA_BROKERS: process.env.KAFKA_BROKERS || 'localhost:9092',
  
  // Elasticsearch
  ELASTICSEARCH_URL: process.env.ELASTICSEARCH_URL || 'http://localhost:9200',
  ELASTICSEARCH_USER: process.env.ELASTICSEARCH_USER || '',  // ✅ إضافة
  ELASTICSEARCH_PASSWORD: process.env.ELASTICSEARCH_PASSWORD || '',  // ✅ إضافة
  
  // MinIO
  MINIO_ENDPOINT: process.env.MINIO_ENDPOINT || 'localhost',
  MINIO_PORT: parseInt(process.env.MINIO_PORT || '9000'),
  MINIO_ACCESS_KEY: process.env.MINIO_ACCESS_KEY || 'minioadmin',
  MINIO_SECRET_KEY: process.env.MINIO_SECRET_KEY || 'minioadmin',
  
  // TimescaleDB
  TS_DB_HOST: process.env.TS_DB_HOST || 'localhost',
  TS_DB_PORT: parseInt(process.env.TS_DB_PORT || '5432'),
  TS_DB_NAME: process.env.TS_DB_NAME || 'intelligent_hospital_ts',
  TS_DB_USER: process.env.TS_DB_USER || 'postgres',
  TS_DB_PASSWORD: process.env.TS_DB_PASSWORD || '12345'
};

// للتوافق مع الكود القديم
export const env = config;