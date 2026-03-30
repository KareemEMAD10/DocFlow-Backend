export class DeIdentifier {
    /**
     * يقوم بمسح البيانات الشخصية (PHI) من النصوص الطبية
     */
    static scrubText(text: string): string {
        if (!text) return "";

        // 1. مسح أرقام الهواتف (بأنماط مختلفة)
        const phoneRegex = /(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g;
        
        // 2. مسح البريد الإلكتروني
        const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
        
        // 3. مسح الأرقام القومية أو أرقام الهوية (افتراضاً أنها 10-14 رقم)
        const idRegex = /\b\d{10,14}\b/g;

        let cleanText = text
            .replace(phoneRegex, "[PHONE_REMOVED]")
            .replace(emailRegex, "[EMAIL_REMOVED]")
            .replace(idRegex, "[ID_REMOVED]");

        return cleanText;
    }
}