// src/config/storage.ts

import { S3Client, PutObjectCommand, GetObjectCommand, ListObjectsCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import * as Minio from 'minio';

export const STORAGE_BUCKETS = {
  RADIOLOGY_IMAGES: 'radiology-images',
  LAB_REPORTS: 'lab-reports',
  PATIENT_DOCUMENTS: 'patient-documents',
  AI_MODELS: 'ai-models',
  BACKUPS: 'backups',
  AUDIT_LOGS: 'audit-logs'
} as const;

class StorageService {
  private static instance: StorageService;
  private minioClient: Minio.Client;
  private s3Client: S3Client;

  private constructor() {
    this.minioClient = new Minio.Client({
      endPoint: process.env.MINIO_ENDPOINT || 'localhost',
      port: parseInt(process.env.MINIO_PORT || '9000'),
      useSSL: process.env.MINIO_USE_SSL === 'true',
      accessKey: process.env.MINIO_ACCESS_KEY || 'minioadmin',
      secretKey: process.env.MINIO_SECRET_KEY || 'minioadmin'
    });

    this.s3Client = new S3Client({
      endpoint: `http://${process.env.MINIO_ENDPOINT || 'localhost'}:${process.env.MINIO_PORT || '9000'}`,
      region: 'us-east-1',
      credentials: {
        accessKeyId: process.env.MINIO_ACCESS_KEY || 'minioadmin',
        secretAccessKey: process.env.MINIO_SECRET_KEY || 'minioadmin'
      },
      forcePathStyle: true
    });
  }

  static getInstance(): StorageService {
    if (!StorageService.instance) {
      StorageService.instance = new StorageService();
    }
    return StorageService.instance;
  }

  async initializeBuckets() {
    const buckets = Object.values(STORAGE_BUCKETS);
    
    for (const bucket of buckets) {
      try {
        const exists = await this.minioClient.bucketExists(bucket);
        if (!exists) {
          await this.minioClient.makeBucket(bucket, 'us-east-1');
          console.log(`✅ Created bucket: ${bucket}`);
        }
      } catch (error) {
        console.error(`Error with bucket ${bucket}:`, error);
      }
    }
  }

  async uploadFile(
    bucket: string,
    key: string,
    file: Buffer | ReadableStream,
    metadata?: Record<string, string>
  ) {
    try {
      const command = new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: file,
        Metadata: metadata,
        ContentType: this.getContentType(key)
      });

      const result = await this.s3Client.send(command);
      
      return {
        bucket,
        key,
        etag: result.ETag,
        url: await this.getFileUrl(bucket, key)
      };
    } catch (error) {
      console.error('Error uploading file:', error);
      throw error;
    }
  }

  async uploadLargeFile(
    bucket: string,
    key: string,
    filePath: string,
    metadata?: Record<string, string>
  ) {
    return new Promise((resolve, reject) => {
      (this.minioClient as any).fPutObject(bucket, key, filePath, metadata || {}, (err: Error | null, etag: string) => {
        if (err) reject(err);
        else resolve({ bucket, key, etag });
      });
    });
  }

  async downloadFile(bucket: string, key: string): Promise<Buffer> {
    try {
      const command = new GetObjectCommand({
        Bucket: bucket,
        Key: key
      });

      const response = await this.s3Client.send(command);
      
      const chunks: Uint8Array[] = [];
      for await (const chunk of response.Body as any) {
        chunks.push(chunk);
      }
      
      return Buffer.concat(chunks);
    } catch (error) {
      console.error('Error downloading file:', error);
      throw error;
    }
  }

  async downloadLargeFile(bucket: string, key: string, destPath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      (this.minioClient as any).fGetObject(bucket, key, destPath, (err: Error | null) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  async getFileUrl(bucket: string, key: string, expiresIn: number = 3600): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: key
    });
    return await getSignedUrl(this.s3Client, command, { expiresIn });
  }

  async deleteFile(bucket: string, key: string): Promise<void> {
    try {
      const command = new DeleteObjectCommand({
        Bucket: bucket,
        Key: key
      });
      await this.s3Client.send(command);
    } catch (error) {
      console.error('Error deleting file:', error);
      throw error;
    }
  }

  async listFiles(bucket: string, prefix?: string): Promise<any[]> {
    try {
      const command = new ListObjectsCommand({
        Bucket: bucket,
        Prefix: prefix
      });
      const response = await this.s3Client.send(command);
      return response.Contents || [];
    } catch (error) {
      console.error('Error listing files:', error);
      throw error;
    }
  }

  async backupDatabase(backupPath: string): Promise<string> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const key = `backup-${timestamp}.sql`;
    
    const result = await this.uploadLargeFile(
      STORAGE_BUCKETS.BACKUPS,
      key,
      backupPath,
      { timestamp }
    );

    return await this.getFileUrl(STORAGE_BUCKETS.BACKUPS, key);
  }

  async uploadRadiologyImage(
    patientId: string,
    imageFile: Buffer,
    metadata: any
  ): Promise<string> {
    const key = `patients/${patientId}/radiology/${Date.now()}-${metadata.type}.dcm`;
    
    await this.uploadFile(
      STORAGE_BUCKETS.RADIOLOGY_IMAGES,
      key,
      imageFile,
      {
        patientId,
        doctorId: metadata.doctorId,
        type: metadata.type,
        description: metadata.description
      }
    );

    return key;
  }

  private getContentType(filename: string): string {
    const ext = filename.split('.').pop()?.toLowerCase();
    
    const contentTypes: Record<string, string> = {
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'png': 'image/png',
      'gif': 'image/gif',
      'dcm': 'application/dicom',
      'pdf': 'application/pdf',
      'txt': 'text/plain',
      'csv': 'text/csv',
      'json': 'application/json',
      'xml': 'application/xml'
    };
    return contentTypes[ext || ''] || 'application/octet-stream';
  }
}

export const storageService = StorageService.getInstance();