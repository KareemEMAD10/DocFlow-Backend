// src/websocket/index.ts

import { WebSocketServer, WebSocket } from 'ws';
import { IncomingMessage } from 'http';
import { parse } from 'url';
import { verifyToken } from '../utils/jwt.js';
import NotificationService from '../services/notification.service.js';

// تخزين اتصالات المستخدمين
const userConnections: Map<string, WebSocket[]> = new Map();

export const setupWebSocket = (wss: WebSocketServer) => {
  console.log('🔌 WebSocket server initializing...');
  
  wss.on('connection', async (ws: WebSocket, req: IncomingMessage) => {
    const clientId = Date.now();
    console.log(`🔌 [${clientId}] New WebSocket connection`);
    
    // استخراج التوكن من query string
    const { query } = parse(req.url || '', true);
    const token = query.token as string;
    
    let userId: string | null = null;
    let userRole: string | null = null;
    
    // التحقق من التوكن
    if (!token) {
      console.log(`⚠️ [${clientId}] No token provided`);
      ws.send(JSON.stringify({ 
        type: 'error', 
        message: 'Authentication token required' 
      }));
      ws.close();
      return;
    }
    
    try {
      const decoded: any = verifyToken(token);
      userId = decoded.id;
      userRole = decoded.role;
      
      console.log(`✅ [${clientId}] Authenticated: ${userId} (${userRole})`);
      
      // تخزين الاتصال
      const existing = userConnections.get(userId) || [];
      userConnections.set(userId, [...existing, ws]);
      
      // إرسال تأكيد الاتصال
      ws.send(JSON.stringify({ 
        type: 'connected', 
        userId,
        role: userRole,
        activeConnections: existing.length + 1,
        message: 'WebSocket connected successfully',
        timestamp: Date.now() 
      }));
      
      console.log(`📊 Active connections for ${userId}: ${existing.length + 1}`);
      
    } catch (error) {
      console.log(`❌ [${clientId}] Invalid token:`, error);
      ws.send(JSON.stringify({ 
        type: 'error', 
        message: 'Invalid authentication token' 
      }));
      ws.close();
      return;
    }

    // استقبال الرسائل
    ws.on('message', (data: Buffer) => {
      try {
        const message = JSON.parse(data.toString());
        console.log(`📨 [${clientId}] Received message:`, message.type);
        
        switch (message.type) {
          case 'ping':
            ws.send(JSON.stringify({ 
              type: 'pong', 
              timestamp: Date.now() 
            }));
            break;
            
          case 'mark_read':
            // تحديث حالة الإشعار كمقروء
            console.log(`📖 User ${userId} marked notification ${message.notificationId} as read`);
            break;
            
          default:
            ws.send(JSON.stringify({ 
              type: 'echo', 
              data: message,
              timestamp: Date.now() 
            }));
        }
      } catch (error) {
        console.error(`❌ [${clientId}] Error parsing message:`, error);
      }
    });

    // عند قطع الاتصال
    ws.on('close', (code, reason) => {
      console.log(`🔌 [${clientId}] WebSocket closed:`, code, reason?.toString());
      
      if (userId) {
        const connections = userConnections.get(userId) || [];
        const filtered = connections.filter(conn => conn !== ws);
        
        if (filtered.length > 0) {
          userConnections.set(userId, filtered);
        } else {
          userConnections.delete(userId);
        }
        
        console.log(`📊 Active connections for ${userId}: ${filtered.length}`);
      }
    });

    // عند حدوث خطأ
    ws.on('error', (error) => {
      console.error(`❌ [${clientId}] WebSocket error:`, error);
    });
  });

  console.log('✅ WebSocket server initialized');
};

// ==================== دوال مساعدة للإرسال ====================

/**
 * إرسال إشعار لمستخدم معين عبر WebSocket
 */
export const sendToUser = (userId: string, data: any): boolean => {
  const connections = userConnections.get(userId);
  
  if (!connections || connections.length === 0) {
    console.log(`📱 User ${userId} is not connected`);
    return false;
  }

  const message = JSON.stringify({
    type: 'notification',
    ...data,
    timestamp: Date.now()
  });

  let sentCount = 0;
  connections.forEach(ws => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(message);
      sentCount++;
    }
  });

  console.log(`📨 Sent to ${sentCount}/${connections.length} connections of user ${userId}`);
  return sentCount > 0;
};

/**
 * إرسال إشعار لمجموعة من المستخدمين
 */
export const sendToUsers = (userIds: string[], data: any): void => {
  userIds.forEach(userId => sendToUser(userId, data));
};

/**
 * إرسال إشعار للدكتور
 */
export const sendToDoctor = (doctorId: string, data: any): boolean => {
  return sendToUser(doctorId, {
    role: 'doctor',
    ...data
  });
};

/**
 * إرسال إشعار للمريض
 */
export const sendToPatient = (patientId: string, data: any): boolean => {
  return sendToUser(patientId, {
    role: 'patient',
    ...data
  });
};

/**
 * إرسال إشعار للصيدلي
 */
export const sendToPharmacist = (pharmacistId: string, data: any): boolean => {
  return sendToUser(pharmacistId, {
    role: 'pharmacist',
    ...data
  });
};

/**
 * إرسال إشعار لدكتور المختبر
 */
export const sendToLabDoctor = (labDoctorId: string, data: any): boolean => {
  return sendToUser(labDoctorId, {
    role: 'lab_doctor',
    ...data
  });
};

/**
 * إرسال إشعار لدكتور الأشعة
 */
export const sendToRadiologist = (radiologistId: string, data: any): boolean => {
  return sendToUser(radiologistId, {
    role: 'radiologist',
    ...data
  });
};

/**
 * إرسال إشعار لجميع المستخدمين المتصلين (نظامي)
 */
export const broadcast = (data: any): number => {
  let sentCount = 0;
  const message = JSON.stringify({
    type: 'broadcast',
    ...data,
    timestamp: Date.now()
  });

  userConnections.forEach((connections, userId) => {
    connections.forEach(ws => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(message);
        sentCount++;
      }
    });
  });

  console.log(`📢 Broadcast sent to ${sentCount} connections`);
  return sentCount;
};

// ==================== ربط مع NotificationService ====================

// تمديد NotificationService ليدعم WebSocket
const originalSendToDoctor = NotificationService.sendToDoctor;
const originalSendToPatient = NotificationService.sendToPatient;
const originalSendToUser = NotificationService.sendToUser;

// Override الدوال لإرسال عبر WebSocket أولاً
NotificationService.sendToDoctor = async (doctorId: string, data: any) => {
  // إرسال عبر WebSocket
  const wsSent = sendToDoctor(doctorId, data);
  
  // إرسال عبر القنوات الأخرى (Email, SMS, etc)
  const result = await originalSendToDoctor.call(NotificationService, doctorId, data);
  
  return {
    ...result,
    websocketDelivered: wsSent
  };
};

NotificationService.sendToPatient = async (patientId: string, data: any) => {
  const wsSent = sendToPatient(patientId, data);
  const result = await originalSendToPatient.call(NotificationService, patientId, data);
  
  return {
    ...result,
    websocketDelivered: wsSent
  };
};

NotificationService.sendToUser = async (userId: string, data: any) => {
  const wsSent = sendToUser(userId, data);
  const result = await originalSendToUser.call(NotificationService, userId, data);
  
  return {
    ...result,
    websocketDelivered: wsSent
  };
};

console.log('🔌 WebSocket integration with NotificationService complete');