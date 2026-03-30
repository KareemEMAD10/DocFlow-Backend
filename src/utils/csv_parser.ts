import fs from 'fs';
import { parse } from 'csv-parse';

export class CSVParser {
    /**
     * وظيفة لقراءة ملف CSV وتحويله إلى مصفوفة كائنات (Objects)
     */
    static async parsePatientData(filePath: string): Promise<any[]> {
        const records: any[] = [];
        const parser = fs
            .createReadStream(filePath)
            .pipe(parse({
                columns: true, // استخدام الصف الأول كأسماء للأعمدة
                skip_empty_lines: true
            }));

        for await (const record of parser) {
            records.push(record);
        }

        return records;
    }
}