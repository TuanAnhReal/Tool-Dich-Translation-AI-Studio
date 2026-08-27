import { GoogleGenAI } from '@google/genai';
import { LineContext, findLinesWithForeignChars, mergeFixedLines, replacePromptVariables } from './utils/textHelpers';
import { quotaManager } from './utils/quotaManager';
import { MODEL_CONFIGS, GLOSSARY_ANALYSIS_PROMPT } from './constants';
import { StoryInfo, FileItem } from './types';

// ============================================================
// MULTI-PROVIDER HELPER FUNCTIONS (Gemini, Groq, OpenRouter)
// ============================================================

const getGeminiApiKeys = (): string[] => {
  const keysStr = process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || process.env.API_KEY || '';
  return keysStr.split(',').map(k => k.trim()).filter(k => k.length > 0);
};

export const getModelProvider = (modelId: string): 'gemini' => {
  return 'gemini';
};

interface GenerateAiOptions {
  model: string;
  contents: string;
  systemInstruction?: string;
  temperature?: number;
  maxOutputTokens?: number;
  responseMimeType?: string;
}

/**
 * Unified AI Generation Engine supporting Gemini, Groq, and OpenRouter
 */
export const generateAiContent = async (options: GenerateAiOptions): Promise<{ text: string }> => {
  const apiKeys = getGeminiApiKeys();
  if (apiKeys.length === 0) {
    throw new Error(`Chưa cấu hình API Key cho Gemini. Vui lòng kiểm tra biến GEMINI_API_KEYS trong file .env.local`);
  }

  const activeKeyIndex = quotaManager.getActiveKeyIndex(options.model);
  const apiKey = apiKeys[activeKeyIndex % apiKeys.length];

  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: options.model,
    contents: options.contents,
    config: {
      systemInstruction: options.systemInstruction,
      temperature: options.temperature ?? 0.3,
      maxOutputTokens: options.maxOutputTokens,
      ...(options.responseMimeType ? { responseMimeType: options.responseMimeType } : {})
    }
  });
  return { text: response.text || '' };
};

/**
 * Optimize Dictionary:
 * 1. Parse dictionary lines.
 * 2. Deduplicate keys (Later definition overwrites earlier ones).
 * 3. Only keep terms that actually appear in the content (Token saving).
 */
const optimizeDictionary = (dictionary: string, content: string): string => {
  if (!content || !dictionary) return '';
  
  const lines = dictionary.split('\n');
  const uniqueMap = new Map<string, string>(); // Key -> Full Line

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//')) continue;
    
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue; 
    
    const key = trimmed.substring(0, eqIndex).trim();
    if (key) {
      uniqueMap.set(key, trimmed);
    }
  }

  const usedLines: string[] = [];
  for (const [key, line] of uniqueMap.entries()) {
    if (content.includes(key)) {
      usedLines.push(line);
    }
  }

  return usedLines.join('\n');
};

/**
 * Helper to format error messages clearly
 */
const formatError = (error: any, modelId: string): string => {
  const msg = (error.message || error.toString()).toLowerCase();
  
  if (error.status === 413 || msg.includes('413') || msg.includes('too large') || msg.includes('message size')) {
    return `Model ${modelId} vượt giới hạn dung lượng request (413). Đang chuyển sang model context lớn...`;
  }
  if (msg.includes('quota') || msg.includes('exhausted') || msg.includes('limit exceeded') || msg.includes('insufficient_quota')) {
    return `Model ${modelId} đã hết dung lượng (Quota Exceeded).`;
  }
  if (msg.includes('429')) return `Model ${modelId} đang bận (429 Rate Limit). Tự động cooldown...`;
  if (msg.includes('503') || msg.includes('high demand') || msg.includes('overloaded')) {
    return `Model ${modelId} máy chủ bận (503 High Demand). Đang chuyển sang model khác...`;
  }
  if (msg.includes('safety')) return `Nội dung bị chặn do vi phạm quy tắc an toàn (Safety Filter).`;
  if (msg.includes('404') || msg.includes('not found')) return `Model ${modelId} không tồn tại hoặc đã bị gỡ bỏ.`;
  if (msg.includes('401') || msg.includes('unauthorized') || msg.includes('api key')) return `API Key cho model ${modelId} không hợp lệ.`;
  if (msg.includes('500')) return `Lỗi máy chủ (500). Đang thử model dự phòng...`;
  if (msg.includes('fetch')) return `Lỗi kết nối mạng.`;
  
  return error.message || error.toString();
};

/**
 * Handles error logic regarding quotas, rate limits, and server busy
 */
const handleErrorQuota = (error: any, modelId: string): boolean => {
  const msg = (error.message || error.toString()).toLowerCase();
  
  // 413 Content Too Large -> Record short cooldown so it tries large-context models
  if (error.status === 413 || msg.includes('413') || msg.includes('too large') || msg.includes('message size')) {
    quotaManager.recordRateLimit(modelId);
    return false;
  }

  // Check for QUOTA EXCEEDED (Hết Token của Ngày)
  if (msg.includes('quota') || msg.includes('exhausted') || msg.includes('limit exceeded') || msg.includes('insufficient_quota')) {
    const totalKeys = getGeminiApiKeys().length;
    return quotaManager.markKeyAsDepleted(modelId, totalKeys);
  }

  // Check for 404 / 400 (Model không tồn tại hoặc Key không hỗ trợ model này)
  if (error.status === 404 || error.status === 400 || msg.includes('not found') || msg.includes('404') || msg.includes('invalid')) {
    const totalKeys = getGeminiApiKeys().length;
    // Đánh dấu hỏng key này cho model, thử sang key khác. 
    // Nếu tất cả key đều 404, model sẽ tự động bị tắt.
    return quotaManager.markKeyAsDepleted(modelId, totalKeys);
  }

  // Check for Rate Limit / 429 (Bị chặn do RPM - Gửi quá nhanh)
  if (error.status === 429 || msg.includes('429') || msg.includes('too many requests') || msg.includes('rate limit')) {
    const totalKeys = getGeminiApiKeys().length;
    const hasNextKey = quotaManager.rotateKey(modelId, totalKeys);
    if (hasNextKey) {
        return true; 
    }
    quotaManager.recordRateLimit(modelId);
    return false;
  }

  // Check for 503 / 500 / High demand temporary server spikes
  if (error.status === 503 || msg.includes('503') || msg.includes('high demand') || msg.includes('overloaded') || error.status === 500) {
    const totalKeys = getGeminiApiKeys().length;
    const hasNextKey = quotaManager.rotateKey(modelId, totalKeys);
    if (hasNextKey) {
        return true;
    }
    quotaManager.recordRateLimit(modelId);
    return false;
  }
  
  // Catch all other unknown errors to prevent infinite zero-cooldown loops
  quotaManager.recordRateLimit(modelId);
  return false;
};

/**
 * Test Model Connection
 */
export const testModelConnection = async (modelId: string): Promise<{ success: boolean; message: string }> => {
  try {
    const response = await generateAiContent({
      model: modelId,
      contents: "Hi",
      maxOutputTokens: 10
    });
    if (response && response.text) {
      return { success: true, message: "Kết nối thành công!" };
    }
    return { success: false, message: "Không nhận được phản hồi." };
  } catch (error: any) {
    const msg = formatError(error, modelId);
    return { success: false, message: msg };
  }
};

/**
 * Optimize/Design Prompt using High-Reasoning Models (Gemini + Groq + OpenRouter)
 */
export const optimizePrompt = async (
  promptTemplate: string,
  storyInfo: StoryInfo
): Promise<string> => {
  const modelsToTry = MODEL_CONFIGS.map(m => m.id);

  const filledTemplate = replacePromptVariables(promptTemplate, storyInfo);

  const instruction = `Bạn là một Chuyên gia Prompt Engineering (Prompt Master) đỉnh cao.
NHIỆM VỤ: "KIẾN TRÚC" LẠI Prompt dịch truyện để nó trở nên **chuyên biệt và tối ưu nhất** cho bộ truyện cụ thể được cung cấp.

**DỮ LIỆU ĐẦU VÀO:**
1. **Prompt Master (Mẫu):** Chứa quy tắc cho tất cả các thể loại (Tiên hiệp, Đô thị, Khoa huyễn...).
2. **Thông tin truyện:** Tên, Tác giả, Thể loại (Genre), Bối cảnh (Setting)...

**YÊU CẦU XỬ LÝ (QUAN TRỌNG):**
1. **CẮT BỎ:** Loại bỏ hoàn toàn các quy tắc/ví dụ thuộc về các thể loại KHÔNG liên quan đến truyện này.
2. **GIỮ LẠI & TINH CHỈNH:** Giữ lại các quy tắc cốt lõi (Cấm ký tự lạ, bộ lọc chất lượng) và các quy tắc phù hợp với thể loại truyện.
3. **CHUYÊN BIỆT HÓA:** Viết lại phần "Văn phong" và "Xưng hô" sao cho sát nhất với tính cách Main và Bối cảnh.
4. **ĐIỀN THÔNG TIN:** Điền sẵn Tên truyện, Tác giả vào các vị trí cần thiết.

**ĐẦU RA:**
Một bản Prompt hoàn chỉnh, sạch sẽ, chỉ chứa các chỉ dẫn cần thiết cho bộ truyện này. KHÔNG chứa lời giải thích.`;

  const userContent = `[THÔNG TIN TRUYỆN]
- Tên: ${storyInfo.title || 'Chưa rõ'}
- Tác giả: ${storyInfo.author || 'Chưa rõ'}
- Ngôn ngữ gốc: ${storyInfo.languages.join(', ') || 'Chưa rõ'}
- Thể loại: ${storyInfo.genres.join(', ') || 'Chưa rõ'}
- Tính cách Main: ${storyInfo.mcPersonality.join(', ') || 'Chưa rõ'}
- Bối cảnh: ${storyInfo.worldSetting.join(', ') || 'Chưa rõ'}
- Lưu phái: ${storyInfo.sectFlow.join(', ') || 'Chưa rõ'}
- Ghi chú thêm: ${storyInfo.contextNotes || 'Không có'}

[PROMPT MASTER (MẪU ĐA THỂ LOẠI)]
${filledTemplate}

HÃY VIẾT LẠI PROMPT TRÊN THÀNH PHIÊN BẢN CHUYÊN BIỆT CHO BỘ TRUYỆN NÀY.`;

  for (const modelId of modelsToTry) {
    if (!quotaManager.isModelAvailable(modelId)) continue;
    
    let shouldRetry = true;
    while (shouldRetry) {
      shouldRetry = false;
      try {
        const response = await generateAiContent({
          model: modelId,
          contents: userContent,
          systemInstruction: instruction,
          temperature: 0.7,
        });

        if (response.text && response.text.trim()) {
          quotaManager.recordRequest(modelId);
          return response.text.trim();
        }
      } catch (error: any) {
        const rotated = handleErrorQuota(error, modelId);
        if (rotated) shouldRetry = true;
      }
    }
  }
  
  return filledTemplate; 
};

/**
 * Deep Context Analysis & Glossary Extraction (Smart Sampling)
 * Note: Dùng các model có Context lớn (Gemini 1M, OpenRouter 200k-512k)
 */
export const analyzeStoryContext = async (
    files: FileItem[],
    storyInfo: StoryInfo,
    promptTemplate: string = "", 
    dictionary: string = ""
): Promise<string> => {
    // Large Context models only for massive sampling
    const modelsToTry = MODEL_CONFIGS.map(m => m.id);

    const sortedFiles = [...files].sort((a, b) => 
        a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );

    const TOTAL_SAMPLE_LIMIT = 200000; 
    let contextContent = "";
    let filesToSample: FileItem[] = [];
    
    if (sortedFiles.length <= 15) {
        filesToSample = sortedFiles;
    } else {
        const startFiles = sortedFiles.slice(0, 5);
        const endFiles = sortedFiles.slice(sortedFiles.length - 5);
        const middleFilesPool = sortedFiles.slice(5, sortedFiles.length - 5);
        const middleSample: FileItem[] = [];
        
        if (middleFilesPool.length > 0) {
            const step = Math.max(1, Math.floor(middleFilesPool.length / 5));
            for (let i = 0; i < 5; i++) {
                const idx = Math.min(i * step, middleFilesPool.length - 1);
                if (middleFilesPool[idx]) middleSample.push(middleFilesPool[idx]);
            }
        }

        const uniqueIds = new Set<string>();
        [...startFiles, ...middleSample, ...endFiles].forEach(f => {
            if (!uniqueIds.has(f.id)) {
                uniqueIds.add(f.id);
                filesToSample.push(f);
            }
        });
        
        filesToSample.sort((a, b) => 
            a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
        );
    }

    let currentLength = 0;
    for (const file of filesToSample) {
        let contentToAdd = file.content;
        if (contentToAdd.length > 20000) {
             contentToAdd = contentToAdd.substring(0, 20000) + "\n...(truncated)...\n";
        }
        if (currentLength + contentToAdd.length > TOTAL_SAMPLE_LIMIT) {
            break;
        }
        contextContent += `\n[SAMPLE FROM FILE: ${file.name}]\n${contentToAdd}\n`;
        currentLength += contentToAdd.length;
    }

    const userPrompt = `
[THÔNG TIN TRUYỆN]
- Tên truyện: ${storyInfo.title}
- Tác giả: ${storyInfo.author}
- Ngôn ngữ gốc: ${storyInfo.languages.join(', ')}
- Thể loại chính: ${storyInfo.genres.join(', ')}
- Tính cách Main: ${storyInfo.mcPersonality.join(', ')}
- Bối cảnh: ${storyInfo.worldSetting.join(', ')}
- Lưu phái: ${storyInfo.sectFlow.join(', ')}

[PROMPT ĐỊNH HƯỚNG DỊCH]
${promptTemplate || "Không có, sử dụng mặc định"}

[THỐNG KÊ]
- Tổng số chương: ${sortedFiles.length}
- Dữ liệu mẫu phân tích: ${filesToSample.length} chương

[NỘI DUNG CẦN PHÂN TÍCH]
${contextContent}
`;

    let lastErrorMsg = "";

    for (const modelId of modelsToTry) {
        if (!quotaManager.isModelAvailable(modelId)) continue;

        let shouldRetry = true;
        while (shouldRetry) {
            shouldRetry = false;
            try {
                const dynamicSystemPrompt = GLOSSARY_ANALYSIS_PROMPT
                    .replace('{{PERSONALITY}}', storyInfo.mcPersonality.join(', ') || 'Không rõ')
                    .replace('{{SETTING}}', storyInfo.worldSetting.join(', ') || 'Không rõ')
                    .replace('{{FLOW}}', storyInfo.sectFlow.join(', ') || 'Không rõ');

                const response = await generateAiContent({
                    model: modelId,
                    contents: userPrompt,
                    systemInstruction: dynamicSystemPrompt,
                    temperature: 0.2, 
                });

                if (response.text && response.text.trim()) {
                    quotaManager.recordRequest(modelId);
                    return response.text.trim();
                }
            } catch (error: any) {
                lastErrorMsg = formatError(error, modelId);
                const rotated = handleErrorQuota(error, modelId);
                if (rotated) shouldRetry = true;
            }
        }
    }

    throw new Error(`Không thể phân tích ngữ cảnh. ${lastErrorMsg}`);
};

// Global counter for Round-Robin rotation
let translationRequestCount = 0;

/**
 * HELPER: Select Model Logic (Multi-Provider Round Robin with Dynamic Payload Sizing)
 */
const selectModel = (allowedModelIds: string[], payloadLength: number = 0): string[] => {
  const allConfigs = quotaManager.getConfigs();
  
  // If payload is large (> 15k chars), prioritize Gemini (1M context) and OpenRouter (200k-512k context) before Groq (8k tokens limit)
  let candidateConfigs = allConfigs
    .filter(m => !m.id.includes('-pro') && allowedModelIds.includes(m.id))
    .sort((a, b) => a.priority - b.priority);

  if (payloadLength > 15000) {
    // Re-order: large context providers first
    candidateConfigs = [
      ...candidateConfigs.filter(m => m.provider === 'gemini' || m.provider === 'openrouter'),
      ...candidateConfigs.filter(m => m.provider === 'groq')
    ];
  }

  const pool = candidateConfigs
    .map(m => m.id)
    .filter(id => !quotaManager.getModelUsage(id)?.isDepleted);

  if (pool.length === 0) {
    const anyAlive = allowedModelIds.filter(id => !quotaManager.getModelUsage(id)?.isDepleted);
    if (anyAlive.length === 0) {
      console.warn("Tất cả models đã hết quota.");
      return [];
    }
    return anyAlive;
  }

  // Round-Robin trong pool để phân tải đều
  const attempts: string[] = [];
  const index = translationRequestCount % pool.length;
  attempts.push(pool[index]);
  pool.forEach((m, i) => { if (i !== index) attempts.push(m); });
  translationRequestCount++;
  return attempts;
};

/**
 * TRANSLATE BATCH: Process multiple files in one request
 */
export const translateBatch = async (
    files: { id: string, content: string }[],
    userPrompt: string,
    dictionary: string,
    globalContext: string,
    allowedModelIds: string[],
    previousBatchContext: string = ""
): Promise<{ results: Map<string, string>, model: string }> => {
    const combinedContent = files.map(f => f.content).join('\n');
    const relevantDictionary = optimizeDictionary(dictionary, combinedContent);

    let inputContent = "";
    for (const file of files) {
        inputContent += `\n[[[FILE: ${file.id}]]]\n${file.content}\n[[[END: ${file.id}]]]\n`;
    }

    const systemInstruction = `You are a professional translator and editor.
TASK: Translate MULTIPLE chapters from Chinese to Vietnamese.
IMPORTANT FORMATTING RULES:
1. You will receive a block of text containing multiple files wrapped in "[[[FILE: ID]]]" and "[[[END: ID]]]".
2. You MUST preserve these tags exactly in your output.
3. Translate the content inside the tags.
4. Do not merge contents. Do not skip any file.
5. Output MUST look like:
[[[FILE: 123]]]
(Translated content of 123)
[[[END: 123]]]
[[[FILE: 456]]]
(Translated content of 456)
[[[END: 456]]]`;

    let contextSection = "";
    if (globalContext.trim()) {
        contextSection += `\n[SERIES BIBLE / GLOSSARY]\n${globalContext.trim()}\n`;
    }
    
    if (previousBatchContext.trim()) {
        contextSection += `\n[PREVIOUS BATCH SUMMARY]\n${previousBatchContext.trim()}\n`;
    }

    const fullPrompt = `
[GLOSSARY/DICTIONARY]
${relevantDictionary}

${contextSection}

[INSTRUCTIONS]
${userPrompt}

[INPUT DATA - DO NOT REMOVE TAGS]
${inputContent}
`;

    const attempts = selectModel(allowedModelIds, fullPrompt.length);
    if (attempts.length === 0) {
        throw new Error("Dừng dịch: Các Model được chọn đã hết Quota ngày (RPD).");
    }

    const currentConfigs = quotaManager.getConfigs();
    let lastErrorMsg = "";

    for (const modelId of attempts) {
        if (!quotaManager.isModelAvailable(modelId)) continue;

        let shouldRetry = true;
        while (shouldRetry) {
            shouldRetry = false;
            try {
                const config = currentConfigs.find(m => m.id === modelId);
                const maxOutputTokens = config?.maxOutputTokens || 65536;

                const response = await generateAiContent({
                    model: modelId,
                    contents: fullPrompt,
                    systemInstruction: systemInstruction,
                    temperature: 0.3,
                    maxOutputTokens: maxOutputTokens,
                });

                if (!response.text) throw new Error("Empty response text");

                const rawText = response.text;
                const results = new Map<string, string>();
                let parseSuccessCount = 0;

                // PARSE THE OUTPUT (Robust Matching)
                for (const file of files) {
                    const idPattern = file.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                    
                    // 1. Strict regex: [[[FILE: id]]]...[[[END: id]]]
                    const strictRegex = new RegExp(`\\[{1,3}FILE:\\s*${idPattern}\\s*\\]{1,3}([\\s\\S]*?)\\[{1,3}END:\\s*${idPattern}\\s*\\]{1,3}`, 'i');
                    let match = rawText.match(strictRegex);
                    
                    // 2. Loose regex: [[[FILE: id]]]...(until next [[[FILE: or end of text)
                    if (!match || !match[1]) {
                        const looseRegex = new RegExp(`\\[{1,3}FILE:\\s*${idPattern}\\s*\\]{1,3}([\\s\\S]*?)(?=\\[{1,3}FILE:|\\[{1,3}END:|$|\\Z)`, 'i');
                        match = rawText.match(looseRegex);
                    }

                    if (match && match[1] && match[1].trim()) {
                        results.set(file.id, match[1].trim());
                        parseSuccessCount++;
                    }
                }

                // Single-file fallback if tags were omitted
                if (parseSuccessCount === 0 && files.length === 1 && rawText.trim()) {
                    results.set(files[0].id, rawText.trim());
                    parseSuccessCount = 1;
                }

                if (parseSuccessCount === 0) {
                     throw new Error("Không thể bóc tách cấu trúc thẻ [[[FILE: ID]]] trong phản hồi.");
                }
                
                quotaManager.recordRequest(modelId);

                // --- AUTO REPAIR LOGIC ---
                for (const [id, content] of results.entries()) {
                    const badLines = findLinesWithForeignChars(content);
                    if (badLines.length > 0) {
                        try {
                            const fixes = await repairTranslations(
                                badLines, 
                                relevantDictionary, 
                                false,
                                modelId 
                            );
                            if (fixes.length > 0) {
                                const cleaned = mergeFixedLines(content, fixes);
                                results.set(id, cleaned);
                            }
                        } catch (repairErr: any) {
                            // Soft error, keep original
                        }
                    }
                }

                return { results, model: modelId };

            } catch (error: any) {
                lastErrorMsg = formatError(error, modelId);
                const rotated = handleErrorQuota(error, modelId);
                if (rotated) shouldRetry = true;
            }
        }
    }

    throw new Error(`Dịch batch không thành công. Lỗi cuối: ${lastErrorMsg}`);
};

/**
 * SINGLE TRANSLATE
 */
export const translateText = async (
  content: string,
  userPrompt: string,
  dictionary: string,
  globalContext: string = "",
  previousChapterContext: string = "",
  allowedModelIds: string[] = [] 
): Promise<{ text: string, model: string }> => {
  const relevantDictionary = optimizeDictionary(dictionary, content);

  const systemInstruction = `You are a professional translator and editor specializing in Chinese to Vietnamese translation.
Role: Maintain strict consistency in names, terms, and pronouns based on the provided GLOSSARY and CONTEXT.
Output ONLY the translated text. No headers, no footers, no conversational text.`;

  let contextSection = "";
  if (globalContext.trim()) {
      contextSection += `\n[SERIES BIBLE / GLOSSARY]\n${globalContext.trim()}\n`;
  }
  if (previousChapterContext.trim()) {
      contextSection += `\n[PREVIOUS CHAPTER CONTEXT]\n...${previousChapterContext.trim()}\n[END CONTEXT]\n`;
  }

  const fullPrompt = `[GLOSSARY]\n${relevantDictionary}\n${contextSection}\n[INSTRUCTION]\n${userPrompt}\n[INPUT]\n${content}`;
  
  const attempts = selectModel(allowedModelIds, fullPrompt.length);
  if (attempts.length === 0) {
      throw new Error("Dừng dịch: Các Model được chọn đã hết Quota ngày (RPD).");
  }

  const currentConfigs = quotaManager.getConfigs();
  let lastErrorMsg = "";

  for (const modelId of attempts) {
    if (!quotaManager.isModelAvailable(modelId)) continue;

    let shouldRetry = true;
    while (shouldRetry) {
      shouldRetry = false;
      try {
        const config = currentConfigs.find(m => m.id === modelId);
        const maxOutputTokens = config?.maxOutputTokens || 65536;

        const response = await generateAiContent({
          model: modelId,
          contents: fullPrompt,
          systemInstruction,
          temperature: 0.3,
          maxOutputTokens
        });

        if (response.text) {
          quotaManager.recordRequest(modelId);
          let finalText = response.text.trim();

          // Auto Repair
          const badLines = findLinesWithForeignChars(finalText);
          if (badLines.length > 0) {
               try {
                   const fixes = await repairTranslations(
                       badLines, 
                       relevantDictionary, 
                       false, 
                       modelId
                   );
                   if (fixes.length > 0) {
                       finalText = mergeFixedLines(finalText, fixes);
                   }
               } catch (repairErr) {
                   // Soft failure
               }
          }

          return { text: finalText, model: modelId };
        }
        throw new Error("Empty response");
      } catch (error: any) {
          lastErrorMsg = formatError(error, modelId);
          const rotated = handleErrorQuota(error, modelId);
          if (rotated) shouldRetry = true;
      }
    }
  }
  throw new Error(`Dịch đơn không thành công. Lỗi cuối: ${lastErrorMsg}`);
};

/**
 * REPAIR TRANSLATIONS: 
 */
export const repairTranslations = async (
  badLines: LineContext[],
  dictionary: string,
  useHighQuality: boolean = false,
  sourceModelId?: string
): Promise<{ index: number; text: string }[]> => {
  if (badLines.length === 0) return [];
  const badLinesContent = badLines.map(l => l.originalLine).join('\n');
  const relevantDictionary = optimizeDictionary(dictionary, badLinesContent);
  const linesToFixStr = badLines.map((l, i) => `LINE_${i}: ${l.originalLine}`).join('\n');

  const systemInstruction = `You are a post-processing repair engine. 
Task: Translate the provided lines from Chinese to Vietnamese.
Rules:
1. Remove all foreign characters (Chinese/Japanese/Korean).
2. Use the provided Dictionary accurately.
3. Output strictly valid JSON Array format containing strings matching the input order: ["dịch 0", "dịch 1"]`;
  
  const prompt = `[DICTIONARY]\n${relevantDictionary}\n\n[TASKS]\n${linesToFixStr}\n\nOutput JSON Array:`;

  const smartFixModels = MODEL_CONFIGS.filter(m => m.priority <= 7).map(m => m.id);
  const autoRepairModels = MODEL_CONFIGS.filter(m => m.priority > 7).map(m => m.id);
  
  const attempts = useHighQuality ? smartFixModels : autoRepairModels;
  const triedModels = new Set<string>();
  
  for (const modelId of attempts) {
    if (triedModels.has(modelId)) continue;
    if (quotaManager.getModelUsage(modelId)?.isDepleted) continue;

    let shouldRetry = true;
    while (shouldRetry) {
      shouldRetry = false;
      try {
        const response = await generateAiContent({
          model: modelId,
          contents: prompt,
          systemInstruction: systemInstruction,
          maxOutputTokens: 8192,
          temperature: 0.1
        });

        if (response.text) {
          quotaManager.recordRequest(modelId);
          try {
              let cleaned = response.text.trim();
              const startIdx = cleaned.indexOf('[');
              const endIdx = cleaned.lastIndexOf(']');
              if (startIdx !== -1 && endIdx !== -1) {
                cleaned = cleaned.substring(startIdx, endIdx + 1);
              }
              const fixedStrings = JSON.parse(cleaned);
              if (Array.isArray(fixedStrings) && fixedStrings.length === badLines.length) {
                  return badLines.map((item, idx) => ({ index: item.index, text: fixedStrings[idx] }));
              }
          } catch (jsonErr) {
              // Try next model if JSON parsing fails
          }
        }
      } catch (error: any) {
          const rotated = handleErrorQuota(error, modelId);
          if (rotated) {
            shouldRetry = true;
          } else {
            triedModels.add(modelId);
          }
      }
    }
  }
  return [];
};

/**
 * ROLLING MEMORY (Tóm tắt siêu ngắn gọn mạch truyện)
 */
export const summarizeBatchContext = async (
  translatedTexts: string[],
  storyTitle: string = "",
  allowedModelIds: string[] = []
): Promise<string> => {
  if (!translatedTexts || translatedTexts.length === 0) return "";
  
  // Lấy đoạn ngắn cuối chương (~300 ký tự) để dung lượng luôn nhẹ (< 1500 ký tự)
  const combinedSample = translatedTexts
    .slice(-4)
    .map(t => t.length > 500 ? t.substring(t.length - 350) : t)
    .join('\n---\n');

  if (!combinedSample.trim()) return "";

  const summaryPrompt = `Nhiệm vụ: Trích xuất "Ngữ cảnh nối tiếp" từ phần cuối của văn bản dịch để làm đầu vào cho chương tiếp theo.
${storyTitle ? `Truyện: "${storyTitle}"` : ''}

YÊU CẦU TÓM TẮT (Ngắn gọn, súc tích, tối đa 150 từ):
1. Ai đang ở đâu? Đang làm gì?
2. Sự kiện cuối cùng vừa xảy ra là gì?
3. Cách xưng hô giữa các nhân vật đang giao tiếp (VD: A xưng "ta" gọi B là "tiền bối").

CHÚ Ý: KHÔNG kể lể dài dòng, KHÔNG phân tích, KHÔNG thêm lời chào hay giải thích. Trả về đúng phần thông tin cốt lõi nhất.

NỘI DUNG VỪA DỊCH:
${combinedSample}`;

  const flashCandidateIds = MODEL_CONFIGS.filter(m => m.priority >= 3).map(m => m.id);

  const pool = flashCandidateIds.filter(id => 
    (allowedModelIds.length === 0 || allowedModelIds.includes(id)) &&
    quotaManager.isModelAvailable(id)
  );

  const targetModel = pool.length > 0 ? pool[0] : (allowedModelIds[0] || 'gemini-3.5-flash-lite');

  let shouldRetry = true;
  while (shouldRetry) {
    shouldRetry = false;
    try {
      const res = await generateAiContent({
        model: targetModel,
        contents: summaryPrompt,
        maxOutputTokens: 500,
        temperature: 0.2
      });
      const summary = res.text?.trim() || "";
      if (summary) {
        quotaManager.recordRequest(targetModel);
        return summary;
      }
    } catch (e: any) {
      const rotated = handleErrorQuota(e, targetModel);
      if (rotated) shouldRetry = true;
    }
  }

  return "";
};

/**
 * AI POLISH TRỰC TIẾP TRONG EDITOR
 */
export const polishText = async (
  text: string,
  dictionary: string = "",
  allowedModelIds: string[] = []
): Promise<string> => {
  if (!text || !text.trim()) return text;
  const relevantDict = optimizeDictionary(dictionary, text);

  const systemInstruction = `Bạn là biên tập viên văn học cao cấp chuyên trau chuốt bản dịch truyện.
Nhiệm vụ:
1. Chuẩn hóa câu từ tiếng Việt mượt mà, tự nhiên, giàu cảm xúc, đúng ngữ cảnh truyện.
2. Dịch dứt điểm mọi từ ngữ tiếng Trung/Nhật/Hàn hoặc Hán Việt khó hiểu còn sót lại theo Từ điển nếu có.
3. Tuyệt đối KHÔNG cắt bớt chi tiết, KHÔNG tóm tắt, giữ nguyên cấu trúc các đoạn văn.
4. Chỉ trả về văn bản đã biên tập hoàn chỉnh, không thêm bình luận hay giải thích.`;

  const prompt = `[TỪ ĐIỂN]\n${relevantDict}\n\n[VĂN BẢN CẦN BIÊN TẬP]:\n${text}`;

  const polishModels = MODEL_CONFIGS.map(m => m.id);

  const pool = polishModels.filter(id => 
    (allowedModelIds.length === 0 || allowedModelIds.includes(id)) &&
    quotaManager.isModelAvailable(id)
  );

  for (const modelId of pool) {
    let shouldRetry = true;
    while (shouldRetry) {
      shouldRetry = false;
      try {
        const response = await generateAiContent({
          model: modelId,
          contents: prompt,
          systemInstruction: systemInstruction,
          temperature: 0.3,
          maxOutputTokens: 65536
        });
        if (response.text && response.text.trim().length > 0) {
          quotaManager.recordRequest(modelId);
          return response.text.trim();
        }
      } catch (e: any) {
        const rotated = handleErrorQuota(e, modelId);
        if (rotated) shouldRetry = true;
        else break;
      }
    }
  }

  throw new Error("Không thể Polish: Tất cả model đều bận hoặc hết quota.");
};

/**
 * 2-PASS TRANSLATION (Biên tập nâng cao)
 */
export const refineTranslationPass = async (
  rawContent: string,
  draftTranslation: string,
  userPrompt: string = "",
  dictionary: string = "",
  globalContext: string = "",
  allowedModelIds: string[] = []
): Promise<{ text: string; model: string }> => {
  if (!draftTranslation || !draftTranslation.trim()) {
    return { text: draftTranslation, model: "" };
  }

  const relevantDict = optimizeDictionary(dictionary, draftTranslation);

  const systemInstruction = `Bạn là Trưởng ban Biên tập Văn học dịch cao cấp.
Bạn nhận được BẢN GỐC và BẢN DỊCH SƠ THẢO (Pass 1).
Nhiệm vụ của bạn (Pass 2):
1. Đối chiếu bản dịch sơ thảo với bản gốc để sửa các chỗ hiểu sai nghĩa hoặc dịch sót.
2. Nâng cấp chất lượng câu văn: diễn đạt tự nhiên, thuần Việt, phong cách văn học mượt mà.
3. Đảm bảo tính nhất quán tuyệt đối về xưng hô và thuật ngữ theo Từ điển / Ngữ cảnh.
4. Giữ nguyên định dạng và phân đoạn của bản gốc.
5. CHỈ trả về bản dịch hoàn thiện cuối cùng. Không thêm bất kỳ lời bình hay ghi chú nào.`;

  let contextSection = "";
  if (globalContext.trim()) {
    contextSection += `\n[NGỮ CẢNH / HỒ SƠ NHÂN VẬT]:\n${globalContext.trim()}\n`;
  }

  // Giới hạn dung lượng vừa phải để tương thích với tất cả model (Groq 8k, OpenRouter, Gemini)
  const trimmedRaw = rawContent.length > 5000 ? rawContent.substring(0, 5000) : rawContent;
  const trimmedDraft = draftTranslation.length > 5000 ? draftTranslation.substring(0, 5000) : draftTranslation;

  const prompt = `[TỪ ĐIỂN QUY ĐỊNH]:
${relevantDict}
${contextSection}
[YÊU CẦU PHONG CÁCH]:
${userPrompt || 'Văn phong tự nhiên, chuẩn kiếm hiệp / tiên hiệp / huyền huyễn'}

[BẢN GỐC]:
${trimmedRaw}

[BẢN DỊCH SƠ THẢO (PASS 1)]:
${trimmedDraft}
`;

  const proModels = MODEL_CONFIGS.map(m => m.id);

  const pool = proModels.filter(id => 
    (allowedModelIds.length === 0 || allowedModelIds.includes(id)) &&
    quotaManager.isModelAvailable(id)
  );

  for (const modelId of pool) {
    let shouldRetry = true;
    while (shouldRetry) {
      shouldRetry = false;
      try {
        const response = await generateAiContent({
          model: modelId,
          contents: prompt,
          systemInstruction: systemInstruction,
          temperature: 0.3,
          maxOutputTokens: 65536
        });

        if (response.text && response.text.trim().length > 0) {
          quotaManager.recordRequest(modelId);
          return { text: response.text.trim(), model: modelId };
        }
      } catch (e: any) {
        const rotated = handleErrorQuota(e, modelId);
        if (rotated) shouldRetry = true;
        else break;
      }
    }
  }

  return { text: draftTranslation, model: "draft-pass1" };
};

/**
 * DYNAMIC GLOSSARY EXTRACTION
 */
export const extractGlossaryTerms = async (
  rawText: string,
  translatedText: string,
  existingDictionary: string = "",
  allowedModelIds: string[] = []
): Promise<Array<{ raw: string; translated: string; category: string }>> => {
  if (!rawText || !translatedText) return [];

  const trimmedRaw = rawText.length > 2500 ? rawText.substring(0, 2500) : rawText;
  const trimmedTrans = translatedText.length > 2500 ? translatedText.substring(0, 2500) : translatedText;

  const prompt = `Bạn là chuyên gia ngôn ngữ trích xuất thực thể (Named Entity Recognition).
Hãy đọc đoạn BẢN GỐC và BẢN DỊCH dưới đây, sau đó trích xuất danh sách các cặp TỪ GỐC = TỪ DỊCH quan trọng thuộc các loại:
- Tên nhân vật (Nhân vật)
- Môn phái / Thế lực / Tổ chức (Môn phái)
- Địa danh / Thành trì / Vùng đất (Địa danh)
- Công pháp / Chiêu thức / Vũ khí / Đan dược (Chiêu thức)

YÊU CẦU:
1. Trả về đúng định dạng JSON Array chứa các object có cấu trúc:
[
  { "raw": "từ gốc", "translated": "từ dịch", "category": "Nhân vật | Môn phái | Địa danh | Chiêu thức" }
]
2. Chỉ lấy các thuật ngữ đặc thù, tên riêng. Không lấy các từ thông dụng hàng ngày.
3. Không thêm giải thích ngoài JSON.

[BẢN GỐC]:
${trimmedRaw}

[BẢN DỊCH]:
${trimmedTrans}
`;

  const extractModels = MODEL_CONFIGS.map(m => m.id);

  const pool = extractModels.filter(id => 
    (allowedModelIds.length === 0 || allowedModelIds.includes(id)) &&
    quotaManager.isModelAvailable(id)
  );

  const targetModel = pool.length > 0 ? pool[0] : (allowedModelIds[0] || 'gemini-3.5-flash');

  let shouldRetry = true;
  while (shouldRetry) {
    shouldRetry = false;
    try {
      const res = await generateAiContent({
        model: targetModel,
        contents: prompt,
        maxOutputTokens: 2048,
        temperature: 0.1
      });

      if (res.text) {
        quotaManager.recordRequest(targetModel);
        try {
          let cleaned = res.text.trim();
          const startIdx = cleaned.indexOf('[');
          const endIdx = cleaned.lastIndexOf(']');
          if (startIdx !== -1 && endIdx !== -1) {
            cleaned = cleaned.substring(startIdx, endIdx + 1);
          }
          const parsed = JSON.parse(cleaned);
          if (Array.isArray(parsed)) {
            const existingKeys = new Set(
              existingDictionary
                .split('\n')
                .map(line => line.split('=')[0]?.trim())
                .filter(k => !!k)
            );

            return parsed.filter(item => item && item.raw && item.translated && !existingKeys.has(item.raw));
          }
        } catch (jsonErr) {
          // Soft json parse fail
        }
      }
    } catch (e: any) {
      const rotated = handleErrorQuota(e, targetModel);
      if (rotated) shouldRetry = true;
    }
  }

  return [];
};
