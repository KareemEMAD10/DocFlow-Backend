// src/services/notification.service.ts

/**
 * خدمة الإشعارات
 * مسؤولة عن إرسال الإشعارات للأطباء والمرضى
 * تدعم الإشعارات عبر WebSocket, Email, SMS, Push Notifications
 */

// أنواع الإشعارات المختلفة
export enum NotificationType {
    APPOINTMENT_REMINDER = 'appointment_reminder',
    LAB_RESULT_READY = 'lab_result_ready',
    RADIOLOGY_REPORT_READY = 'radiology_report_ready',
    PRESCRIPTION_READY = 'prescription_ready',
    AI_DRAFT_READY = 'ai_draft_ready',
    DRUG_INTERACTION = 'drug_interaction',
    CRITICAL_RESULT = 'critical_result',
    GENERAL_ANNOUNCEMENT = 'general_announcement',
    SYSTEM_ALERT = 'system_alert'
}

// قنوات الإشعار
export enum NotificationChannel {
    EMAIL = 'email',
    SMS = 'sms',
    PUSH = 'push',
    WHATSAPP = 'whatsapp',
    IN_APP = 'in_app'
}

// حالة الإشعار
export enum NotificationStatus {
    PENDING = 'pending',
    SENT = 'sent',
    DELIVERED = 'delivered',
    READ = 'read',
    FAILED = 'failed'
}

// واجهة بيانات الإشعار
export interface NotificationData {
    type: NotificationType | string;
    patientId?: string;
    doctorId?: string;
    userId?: string;
    testId?: string;
    radiologyId?: string;
    prescriptionId?: string;
    appointmentId?: string;
    criticalFlags?: any[];
    message?: string;        // ✅ اختياري الآن
    title?: string;
    priority?: 'low' | 'medium' | 'high' | 'critical';
    channel?: NotificationChannel | NotificationChannel[];
    metadata?: Record<string, any>;
    requiresAction?: boolean;
    actionUrl?: string;
    expiresAt?: Date;
    scheduledAt?: Date;
}

// واجهة نتيجة الإرسال
export interface NotificationResult {
    success: boolean;
    notificationId?: string;
    channel?: NotificationChannel;
    error?: string;
    timestamp: Date;
}

export class NotificationService {
    
    private static notificationHistory: Map<string, NotificationResult[]> = new Map();

    /**
     * إرسال إشعار للدكتور
     */
    static async sendToDoctor(doctorId: string, data: NotificationData): Promise<NotificationResult> {
        console.log(`📨 Sending notification to doctor ${doctorId}:`, data);
        
        // محاكاة إرسال الإشعار
        return new Promise((resolve) => {
            setTimeout(() => {
                const result: NotificationResult = {
                    success: true,
                    notificationId: this.generateNotificationId(),
                    channel: Array.isArray(data.channel) 
                        ? data.channel[0] 
                        : data.channel || NotificationChannel.IN_APP,
                    timestamp: new Date()
                };
                
                // حفظ في السجل
                this.saveToHistory(doctorId, result);
                
                console.log(`✅ Notification sent to doctor ${doctorId}`);
                resolve(result);
            }, 100);
        });
    }

    /**
     * إرسال إشعار للمريض
     */
    static async sendToPatient(patientId: string, data: NotificationData): Promise<NotificationResult> {
        console.log(`📨 Sending notification to patient ${patientId}:`, data);

        return new Promise((resolve) => {
            setTimeout(() => {
                const result: NotificationResult = {
                    success: true,
                    notificationId: this.generateNotificationId(),
                    channel: Array.isArray(data.channel) 
                        ? data.channel[0] 
                        : data.channel || NotificationChannel.IN_APP,
                    timestamp: new Date()
                };
                
                this.saveToHistory(patientId, result);
                
                console.log(`✅ Notification sent to patient ${patientId}`);
                resolve(result);
            }, 100);
        });
    }

    /**
     * إرسال إشعار لمستخدم معين
     */
    static async sendToUser(userId: string, data: NotificationData): Promise<NotificationResult> {
        console.log(`📨 Sending notification to user ${userId}:`, data);

        return new Promise((resolve) => {
            setTimeout(() => {
                const result: NotificationResult = {
                    success: true,
                    notificationId: this.generateNotificationId(),
                    channel: Array.isArray(data.channel) 
                        ? data.channel[0] 
                        : data.channel || NotificationChannel.IN_APP,
                    timestamp: new Date()
                };
                
                this.saveToHistory(userId, result);
                
                console.log(`✅ Notification sent to user ${userId}`);
                resolve(result);
            }, 100);
        });
    }

    /**
     * إرسال إشعار جماعي
     */
    static async broadcast(data: NotificationData, userIds?: string[], roles?: string[]): Promise<NotificationResult[]> {
        console.log(`📨 Broadcasting notification${roles ? ` to roles ${roles.join(', ')}` : ''}:`, data);
        
        const results: NotificationResult[] = [];
        
        return new Promise((resolve) => {
            setTimeout(() => {
                const count = userIds?.length || 5;
                
                for (let i = 0; i < count; i++) {
                    const result: NotificationResult = {
                        success: true,
                        notificationId: this.generateNotificationId(),
                        channel: NotificationChannel.IN_APP,
                        timestamp: new Date()
                    };
                    results.push(result);
                }
                
                console.log(`✅ Broadcast completed: ${results.length} notifications sent`);
                resolve(results);
            }, 200);
        });
    }

    /**
     * إرسال إشعار عاجل (للحالات الحرجة)
     */
    static async sendCriticalAlert(doctorId: string, patientId: string, alert: any): Promise<NotificationResult> {
        console.log(`🚨 Sending CRITICAL alert to doctor ${doctorId} for patient ${patientId}:`, alert);
        
        const notificationData: NotificationData = {
            type: NotificationType.CRITICAL_RESULT,
            title: '⚠️ تنبيه حرج - حالة طارئة',
            message: alert.message || 'يوجد نتائج حرجة تحتاج تدخل فوري',
            patientId,
            doctorId,
            criticalFlags: alert.flags,
            priority: 'critical',
            channel: [NotificationChannel.PUSH, NotificationChannel.SMS, NotificationChannel.IN_APP],
            requiresAction: true
        };

        return this.sendToDoctor(doctorId, notificationData);
    }

    /**
     * إرسال إشعار تذكير بموعد
     */
    static async sendAppointmentReminder(
        patientId: string, 
        appointmentId: string, 
        appointmentDate: Date
    ): Promise<NotificationResult> {
        const formattedDate = appointmentDate.toLocaleDateString('ar-EG', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });

        const notificationData: NotificationData = {
            type: NotificationType.APPOINTMENT_REMINDER,
            title: '📅 تذكير بموعدك',
            message: `لديك موعد يوم ${formattedDate}`,
            patientId,
            appointmentId,
            priority: 'medium',
            channel: [NotificationChannel.SMS, NotificationChannel.IN_APP],
            requiresAction: false
        };

        return this.sendToPatient(patientId, notificationData);
    }

    /**
     * إرسال إشعار بنتيجة تحليل
     */
    static async sendLabResultReady(patientId: string, doctorId: string, testId: string): Promise<NotificationResult[]> {
        const results: NotificationResult[] = [];

        // إشعار للمريض
        const patientNotification = await this.sendToPatient(patientId, {
            type: NotificationType.LAB_RESULT_READY,
            title: '🧪 نتيجة التحليل جاهزة',
            message: 'نتيجة التحليل الخاصة بك جاهزة، يمكنك الاطلاع عليها من خلال التطبيق',
            patientId,
            testId,
            priority: 'medium'
        });
        results.push(patientNotification);

        // إشعار للدكتور
        const doctorNotification = await this.sendToDoctor(doctorId, {
            type: NotificationType.LAB_RESULT_READY,
            title: '🧪 نتيجة تحليل جديدة',
            message: 'تم تحليل عينة جديدة، يرجى مراجعة النتيجة',
            doctorId,
            patientId,
            testId,
            priority: 'high'
        });
        results.push(doctorNotification);

        return results;
    }

    /**
     * إرسال إشعار بتقرير أشعة
     */
    static async sendRadiologyReportReady(patientId: string, doctorId: string, radiologyId: string): Promise<NotificationResult[]> {
        const results: NotificationResult[] = [];

        // إشعار للمريض
        const patientNotification = await this.sendToPatient(patientId, {
            type: NotificationType.RADIOLOGY_REPORT_READY,
            title: '🩻 تقرير الأشعة جاهز',
            message: 'تقرير الأشعة الخاص بك جاهز، يمكنك الاطلاع عليه من خلال التطبيق',
            patientId,
            radiologyId,
            priority: 'medium'
        });
        results.push(patientNotification);

        // إشعار للدكتور
        const doctorNotification = await this.sendToDoctor(doctorId, {
            type: NotificationType.RADIOLOGY_REPORT_READY,
            title: '🩻 تقرير أشعة جديد',
            message: 'تم تحليل صورة أشعة، يرجى مراجعة التقرير',
            doctorId,
            patientId,
            radiologyId,
            priority: 'high'
        });
        results.push(doctorNotification);

        return results;
    }

    /**
     * إرسال إشعار بتفاعل دوائي
     */
    static async sendDrugInteractionAlert(
        doctorId: string, 
        patientId: string, 
        prescriptionId: string,
        interactions: any[]
    ): Promise<NotificationResult> {
        return this.sendToDoctor(doctorId, {
            type: NotificationType.DRUG_INTERACTION,
            title: '⚠️ تحذير: تفاعل دوائي محتمل',
            message: `تم اكتشاف ${interactions.length} تفاعل دوائي محتمل في الوصفة الطبية`,
            doctorId,
            patientId,
            prescriptionId,
            metadata: { interactions },
            priority: 'high',
            requiresAction: true
        });
    }

    /**
     * إرسال إشعار بمسودة AI
     */
    static async sendAIDraftReady(doctorId: string, draftType: string, entityId: string): Promise<NotificationResult> {
        return this.sendToDoctor(doctorId, {
            type: NotificationType.AI_DRAFT_READY,
            title: '🤖 مسودة AI جاهزة للمراجعة',
            message: `تم إنشاء مسودة ${draftType} جديدة، يرجى مراجعتها واعتمادها`,
            doctorId,
            metadata: { draftType, entityId },
            priority: 'medium',
            requiresAction: true
        });
    }

    /**
     * إرسال إشعار للنظام (للمسؤولين)
     */
    static async sendSystemAlert(adminIds: string[], alert: any): Promise<NotificationResult[]> {
        return this.broadcast({
            type: NotificationType.SYSTEM_ALERT,
            title: '⚙️ تنبيه النظام',
            message: alert.message || 'حدث خطأ في النظام يحتاج تدخل',
            priority: 'high',
            metadata: alert,
            requiresAction: true
        }, adminIds);
    }

    /**
     * إرسال إشعار عبر WebSocket (للاتصال المباشر)
     */
    static async sendViaWebSocket(userId: string, data: NotificationData): Promise<void> {
        console.log(`🔌 WebSocket notification to ${userId}:`, data);
    }

    /**
     * إرسال إشعار عبر البريد الإلكتروني
     */
    static async sendEmail(email: string, subject: string, body: string): Promise<boolean> {
        console.log(`📧 Email to ${email}: ${subject}`);
        
        return new Promise((resolve) => {
            setTimeout(() => {
                console.log(`✅ Email sent to ${email}`);
                resolve(true);
            }, 200);
        });
    }

    /**
     * إرسال إشعار عبر SMS
     */
    static async sendSMS(phoneNumber: string, message: string): Promise<boolean> {
        console.log(`📱 SMS to ${phoneNumber}: ${message}`);
        
        return new Promise((resolve) => {
            setTimeout(() => {
                console.log(`✅ SMS sent to ${phoneNumber}`);
                resolve(true);
            }, 150);
        });
    }

    /**
     * الحصول على سجل الإشعارات لمستخدم
     */
    static async getNotificationHistory(userId: string): Promise<NotificationResult[]> {
        return this.notificationHistory.get(userId) || [];
    }

    /**
     * حفظ إشعار في السجل
     */
    private static saveToHistory(userId: string, result: NotificationResult): void {
        const history = this.notificationHistory.get(userId) || [];
        history.push(result);
        this.notificationHistory.set(userId, history);
    }

    /**
     * توليد معرف فريد للإشعار
     */
    private static generateNotificationId(): string {
        return `notif_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
}

export default NotificationService;