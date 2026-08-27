
// Regex to detect Chinese (Hanzi), Japanese (Hiragana/Katakana), Korean (Hangul), and Cyrillic
export const FOREIGN_CHARS_REGEX = /[\u4e00-\u9fa5\u3040-\u309f\u30a0-\u30ff\uac00-\ud7af\u0400-\u04ff]/;

export interface LineContext {
  index: number;
  originalLine: string;
}

export const findLinesWithForeignChars = (text: string): LineContext[] => {
  if (!text) return [];
  const lines = text.split('\n');
  const badLines: LineContext[] = [];

  lines.forEach((line, index) => {
    // Check if line contains foreign characters, ignore empty lines or lines with only symbols
    if (line.trim().length > 0 && FOREIGN_CHARS_REGEX.test(line)) {
      badLines.push({
        index,
        originalLine: line,
      });
    }
  });

  return badLines;
};

export const mergeFixedLines = (fullText: string, fixedLines: { index: number; text: string }[]): string => {
  const lines = fullText.split('\n');
  
  fixedLines.forEach((fix) => {
    if (fix.index >= 0 && fix.index < lines.length) {
      lines[fix.index] = fix.text;
    }
  });

  return lines.join('\n');
};

export const countForeignChars = (text: string): number => {
  if (!text) return 0;
  // Create a global version of the regex for matching all occurrences
  const globalRegex = new RegExp(FOREIGN_CHARS_REGEX, 'g');
  const matches = text.match(globalRegex);
  return matches ? matches.length : 0;
};

export const replacePromptVariables = (template: string, info: any): string => {
    if (!template) return "";
    let result = template;
    const val = (v: any) => {
        if (Array.isArray(v)) return v.join(', ');
        return v ? String(v) : 'Chưa rõ';
    };
    
    result = result.replace(/\{\{TITLE\}\}/g, val(info.title));
    result = result.replace(/\{\{AUTHOR\}\}/g, val(info.author));
    result = result.replace(/\{\{LANGUAGE\}\}/g, val(info.languages));
    result = result.replace(/\{\{GENRE\}\}/g, val(info.genres));
    result = result.replace(/\{\{PERSONALITY\}\}/g, val(info.mcPersonality));
    result = result.replace(/\{\{SETTING\}\}/g, val(info.worldSetting));
    result = result.replace(/\{\{FLOW\}\}/g, val(info.sectFlow));
    
    return result;
};

// =============================================================================
// POST-PROCESSING PIPELINE (Sprint 1 — A4)
// Làm sạch và chuẩn hóa bản dịch sau khi AI trả về.
// Không thay đổi nội dung — chỉ chuẩn hóa format, dấu câu, số.
// =============================================================================

/** Danh sách regex phát hiện watermark / quảng cáo phổ biến để xóa */
const WATERMARK_PATTERNS = [
  /https?:\/\/\S+/gi,                        // URLs
  /Truyện được dịch tại[^\n]*/gi,
  /Donate[^\n]*/gi,
  /Ủng hộ dịch giả[^\n]*/gi,
  /Nguồn:\s*[^\n]*/gi,
  /Convert by[^\n]*/gi,
  /Converted by[^\n]*/gi,
  /Edit by[^\n]*/gi,
  /Edited by[^\n]*/gi,
  /Đọc tại[^\n]*/gi,
  /Tham gia group[^\n]*/gi,
  /Facebook[^\n]*/gi,
  /Fanpage[^\n]*/gi,
];

/** Chuẩn hóa dấu ba chấm: ... → … (hoặc giữ nguyên 3 chấm — tùy chọn) */
const normalizeEllipsis = (text: string): string => {
  // Chuẩn hóa nhiều dấu chấm liên tiếp (4+ chấm) về 3 chấm
  return text.replace(/\.{4,}/g, '...');
};

/** Chuẩn hóa dấu ngoặc kép trong tiếng Việt */
const normalizeQuotes = (text: string): string => {
  // Thay thế cặp " " (straight) → " " (curly) — giữ nguyên các cặp đã chuẩn
  return text
    .replace(/"([^"]+)"/g, '\u201c$1\u201d')   // "text" → "text"
    .replace(/'([^']+)'/g, '\u2018$1\u2019');    // 'text' → 'text'
};

/** Chuẩn hóa số lớn: 10000 → 10.000, 1000000 → 1.000.000 (chỉ trong ngữ cảnh thích hợp) */
const normalizeNumbers = (text: string): string => {
  // Chỉ format số >= 10000, không phải năm (1900-2099) hoặc ISBN
  return text.replace(/\b(\d{5,})\b/g, (match) => {
    const n = parseInt(match, 10);
    // Bỏ qua năm và số đặc biệt
    if (n >= 1900 && n <= 2099) return match;
    return n.toLocaleString('vi-VN');
  });
};

/** Chuẩn hóa tiêu đề chương về format "Chương X: Tên Chương" */
const normalizeChapterTitle = (text: string): string => {
  // Phát hiện và chuẩn hóa dòng đầu nếu là tiêu đề chương
  const lines = text.split('\n');
  if (lines.length === 0) return text;

  // Pattern: "Chương 10:" hoặc "Chương 10 -" hoặc "Chapter 10:"
  const chapterPattern = /^(chương|chapter)\s+(\d+)\s*[:\-–—]?\s*/i;
  
  const firstNonEmpty = lines.findIndex(l => l.trim().length > 0);
  if (firstNonEmpty >= 0) {
    const line = lines[firstNonEmpty];
    const match = line.match(chapterPattern);
    if (match) {
      const chNum = match[2];
      const titleRest = line.replace(chapterPattern, '').trim();
      // Nếu có tên chương → format chuẩn
      if (titleRest.length > 0) {
        lines[firstNonEmpty] = `Chương ${chNum}: ${titleRest}`;
      } else {
        lines[firstNonEmpty] = `Chương ${chNum}`;
      }
    }
  }
  return lines.join('\n');
};

/** Xóa các dòng watermark/quảng cáo */
const removeWatermarks = (text: string): string => {
  let result = text;
  for (const pattern of WATERMARK_PATTERNS) {
    result = result.replace(pattern, '');
  }
  // Xóa các dòng trống dư thừa (> 2 dòng trống liên tiếp)
  result = result.replace(/\n{3,}/g, '\n\n');
  return result;
};

/** Chuẩn hóa khoảng trắng và dấu câu cơ bản */
const normalizeSpacing = (text: string): string => {
  return text
    .replace(/[ \t]+\n/g, '\n')         // Xóa khoảng trắng cuối dòng
    .replace(/\n[ \t]+/g, '\n')         // Xóa khoảng trắng đầu dòng
    .replace(/[ ]{2,}/g, ' ')           // Nhiều space liên tiếp → 1 space
    .replace(/\n{3,}/g, '\n\n')         // > 2 dòng trống → 2 dòng trống
    .trim();
};

/**
 * POST-PROCESS PIPELINE — Gọi sau khi AI dịch xong, trước khi lưu vào FileItem.
 * @param text Bản dịch thô từ AI
 * @param options Bật/tắt từng bước xử lý
 * @returns Bản dịch đã được làm sạch
 */
export const postProcessVietnamese = (
  text: string,
  options: {
    removeWatermark?: boolean;
    normalizeChapter?: boolean;
    normalizeNums?: boolean;
    normalizeQuote?: boolean;
    normalizeSpaces?: boolean;
  } = {}
): string => {
  if (!text) return text;

  const {
    removeWatermark = true,
    normalizeChapter = true,
    normalizeNums = false,   // Tắt mặc định — có thể làm hỏng số đặc biệt
    normalizeQuote = false,  // Tắt mặc định — tránh can thiệp vào văn phong
    normalizeSpaces = true,
  } = options;

  let result = text;

  if (removeWatermark) result = removeWatermarks(result);
  if (normalizeChapter) result = normalizeChapterTitle(result);
  if (normalizeNums)    result = normalizeNumbers(result);
  if (normalizeQuote)   result = normalizeQuotes(result);
  result = normalizeEllipsis(result);   // Luôn bật
  if (normalizeSpaces)  result = normalizeSpacing(result);

  return result;
};

/**
 * Phát hiện dòng dịch ngắn bất thường so với bản gốc.
 * Trả về true nếu bản dịch có vẻ bị cắt ngắn hoặc thiếu nội dung.
 * @param originalLength Số ký tự bản gốc
 * @param translatedLength Số ký tự bản dịch
 * @param minRatio Tỷ lệ tối thiểu (mặc định 0.3 — dịch Trung→Việt thường dài hơn gốc)
 */
export const isTranslationSuspiciouslyShort = (
  originalLength: number,
  translatedLength: number,
  minRatio = 0.3
): boolean => {
  if (originalLength === 0) return false;
  return (translatedLength / originalLength) < minRatio;
};
