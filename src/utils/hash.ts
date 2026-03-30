// src/utils/hash.ts

import bcrypt from 'bcryptjs';
import crypto from 'crypto';

export class HashUtil {
    private static readonly SALT_ROUNDS = 10;

    static async hashPassword(password: string): Promise<string> {
        return bcrypt.hash(password, this.SALT_ROUNDS);
    }

    static async comparePassword(password: string, hash: string): Promise<boolean> {
        return bcrypt.compare(password, hash);
    }

    static generateRandomToken(length: number = 32): string {
        return crypto.randomBytes(length).toString('hex');
    }

    static generateStrongPassword(length: number = 12): string {
        const uppercase = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        const lowercase = 'abcdefghijklmnopqrstuvwxyz';
        const numbers = '0123456789';
        const special = '!@#$%^&*';
        const allChars = uppercase + lowercase + numbers + special;
        
        let password = '';
        password += uppercase[Math.floor(Math.random() * uppercase.length)];
        password += lowercase[Math.floor(Math.random() * lowercase.length)];
        password += numbers[Math.floor(Math.random() * numbers.length)];
        password += special[Math.floor(Math.random() * special.length)];
        
        for (let i = password.length; i < length; i++) {
            password += allChars[Math.floor(Math.random() * allChars.length)];
        }
        
        return password.split('').sort(() => Math.random() - 0.5).join('');
    }

    static validatePasswordStrength(password: string): { valid: boolean; messages: string[] } {
        const messages: string[] = [];
        
        if (password.length < 8) {
            messages.push('كلمة المرور يجب أن تكون 8 أحرف على الأقل');
        }
        
        if (!/[A-Z]/.test(password)) {
            messages.push('يجب أن تحتوي على حرف كبير');
        }
        
        if (!/[a-z]/.test(password)) {
            messages.push('يجب أن تحتوي على حرف صغير');
        }
        
        if (!/[0-9]/.test(password)) {
            messages.push('يجب أن تحتوي على رقم');
        }
        
        if (!/[!@#$%^&*]/.test(password)) {
            messages.push('يجب أن تحتوي على رمز خاص');
        }
        
        return {
            valid: messages.length === 0,
            messages
        };
    }
}