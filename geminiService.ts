
import { GoogleGenAI } from '@google/genai';
import { LineContext, findLinesWithForeignChars, mergeFixedLines, replacePromptVariables } from './utils/textHelpers';
import { quotaManager } from './utils/quotaManager';
import { MODEL_CONFIGS, GLOSSARY_ANALYSIS_PROMPT } from './constants';
import { StoryInfo, FileItem } from './types';

const getAiClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    throw new Error("Không tìm thấy API Key. Vui lòng kiểm tra biến môi trường.");
  }
  return new GoogleGenAI({ apiKey });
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

  // Step 1 & 2: Parse and Deduplicate
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//')) continue;
    
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue; 
    
    const key = trimmed.substring(0, eqIndex).trim();
    if (key) {
        // Map will automatically overwrite existing keys with the new line
        uniqueMap.set(key, trimmed);
    }
  }

  // Step 3: Filter by usage in content
  const usedLines: string[] = [];
  for (const [key, line] of uniqueMap.entries()) {
      if (content.includes(key)) {
          usedLines.push(line);
      }
  }

  return usedLines.join('\n');
};

/**
 * Helper to format error messages
 */
const formatError = (error: any, modelId: string): string => {
    const msg = (error.message || error.toString()).toLowerCase();
    
    if (msg.includes('quota') || msg.includes('exhausted')) {
        return `Model ${modelId} đã hết dung lượng (Quota Exceeded). Đã tự động tắt.`;
    }
    if (msg.includes('429')) return `Model ${modelId} quá tải (429). Đang chờ cooldown...`;
    if (msg.includes('safety')) return `Nội dung bị Gemini chặn do vi phạm quy tắc an toàn (Safety Filter).`;
    if (msg.includes('recitation')) return `Nội dung bị chặn do vi phạm bản quyền (Recitation).`;
    if (msg.includes('400')) return `Lỗi dữ liệu gửi đi (400) hoặc Model ID không tồn tại.`;
    if (msg.includes('404') || msg.includes('not found')) return `Model ${modelId} không tồn tại hoặc đã bị gỡ bỏ.`;
    if (msg.includes('500') || msg.includes('503')) return `Lỗi máy chủ Google (5xx). Hãy thử lại sau.`;
    if (msg.includes('fetch')) return `Lỗi kết nối mạng. Kiểm tra internet.`;
    
    return error.message || error.toString(); // Return original if unknown
};

/**
 * Handles error logic regarding quotas and rate limits
 */
const handleErrorQuota = (error: any, modelId: string) => {
    const msg = (error.message || error.toString()).toLowerCase();
    
    // Check for QUOTA EXCEEDED (Hard Stop for this model)
    if (msg.includes('quota') || msg.includes('exhausted') || msg.includes('limit exceeded')) {
        console.error(`[CRITICAL] Model ${modelId} exceeded quota. Marking as DEPLETED.`);
        quotaManager.markAsDepleted(modelId);
        return;
    }

    // Check for Rate Limit (Soft Stop)
    if (error.status === 429 || msg.includes('429') || msg.includes('too many requests')) {
        console.warn(`[WARN] Model ${modelId} rate limited. Cooling down.`);
        quotaManager.recordRateLimit(modelId);
        return;
    }
};

/**
 * Test Model Connection
 * Generates a single token to verify validity and quota.
 */
export const testModelConnection = async (modelId: string): Promise<{ success: boolean; message: string }> => {
    const ai = getAiClient();
    try {
        const response = await ai.models.generateContent({
            model: modelId,
            contents: "Hi",
            config: {
                maxOutputTokens: 1,
            }
        });
        if (response) {
            return { success: true, message: "Kết nối thành công!" };
        }
        return { success: false, message: "Không có phản hồi." };
    } catch (error: any) {
        const msg = formatError(error, modelId);
        return { success: false, message: msg };
    }
};

/**
 * Optimize/Design Prompt using High-Reasoning Models
 * Priority: Gemini 3.0 Pro -> Gemini 2.5 Pro. NO FLASH allowed.
 */
export const optimizePrompt = async (
  promptTemplate: string,
  storyInfo: StoryInfo
): Promise<string> => {
  const ai = getAiClient();
  
  // STRICTLY High-End models only for Prompt Engineering
  const modelsToTry = ['gemini-3-pro-preview', 'gemini-2.5-pro'];

  // Pre-fill variables to give AI context
  const filledTemplate = replacePromptVariables(promptTemplate, storyInfo);

  // Updated Instruction: ACT AS AN ARCHITECT
  const instruction = `Bạn là một Chuyên gia Prompt Engineering (Prompt Master) đỉnh cao của Google.
NHIỆM VỤ: "KIẾN TRÚC" LẠI Prompt dịch truyện để nó trở nên **chuyên biệt và tối ưu nhất** cho bộ truyện cụ thể được cung cấp.

**DỮ LIỆU ĐẦU VÀO:**
1. **Prompt Master (Mẫu):** Chứa quy tắc cho tất cả các thể loại (Tiên hiệp, Đô thị, Khoa huyễn...).
2. **Thông tin truyện:** Tên, Tác giả, Thể loại (Genre), Bối cảnh (Setting)...

**YÊU CẦU XỬ LÝ (QUAN TRỌNG):**
1. **CẮT BỎ:** Loại bỏ hoàn toàn các quy tắc/ví dụ thuộc về các thể loại KHÔNG liên quan đến truyện này.
   - Ví dụ: Truyện là "Tiên Hiệp", hãy xóa sạch các quy tắc về "Khoa huyễn", "Đô thị", "Teen code".
2. **GIỮ LẠI & TINH CHỈNH:** Giữ lại các quy tắc cốt lõi (Cấm ký tự lạ, bộ lọc chất lượng) và các quy tắc phù hợp với thể loại truyện.
3. **CHUYÊN BIỆT HÓA:**
   - Viết lại phần "Văn phong" và "Xưng hô" sao cho sát nhất với tính cách Main và Bối cảnh.
   - Tạo ra ví dụ đặt Tiêu đề chương mới, mang đậm màu sắc của bộ truyện này.
4. **ĐIỀN THÔNG TIN:** Điền sẵn Tên truyện, Tác giả vào các vị trí cần thiết.

**ĐẦU RA:**
Một bản Prompt hoàn chỉnh, sạch sẽ, chỉ chứa các chỉ dẫn cần thiết cho bộ truyện này. KHÔNG chứa lời giải thích của bạn.`;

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

  let lastError = null;

  for (const modelId of modelsToTry) {
      if (!quotaManager.isModelAvailable(modelId)) continue;
      
      try {
        console.log(`[Optimize Prompt] Trying model: ${modelId}`);
        const response = await ai.models.generateContent({
          model: modelId,
          contents: userContent,
          config: {
            systemInstruction: instruction,
            temperature: 0.7, // Balanced for creativity within structure
          },
        });

        if (response.text) {
          quotaManager.recordRequest(modelId);
          return response.text.trim();
        }
      } catch (error: any) {
         console.warn(`Optimize prompt failed on ${modelId}:`, error.message);
         lastError = error;
         handleErrorQuota(error, modelId);
      }
  }
  
  // If all high-end models fail, fallback to filled template
  console.error("All prompt optimization models failed. Using default filled prompt.");
  return filledTemplate; 
};

/**
 * Deep Context Analysis & Glossary Extraction (Smart Sampling)
 * Priority: Gemini 3.0 Pro -> Gemini 2.5 Pro. NO FLASH allowed.
 */
export const analyzeStoryContext = async (
    files: FileItem[],
    storyInfo: StoryInfo,
    promptTemplate: string = "", 
    dictionary: string = ""
): Promise<string> => {
    const ai = getAiClient();
    
    // STRICTLY High-End models only for Analysis
    const modelsToTry = ['gemini-3-pro-preview', 'gemini-2.5-pro'];

    const sortedFiles = [...files].sort((a, b) => 
        a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );

    // --- IMPROVED SMART SAMPLING LOGIC (High Context Strategy) ---
    // Target: ~300,000 chars (approx 70k-80k tokens)
    const TOTAL_SAMPLE_LIMIT = 300000; 
    let contextContent = "";
    
    let filesToSample: FileItem[] = [];
    
    if (sortedFiles.length <= 15) {
        // If few files, take all
        filesToSample = sortedFiles;
    } else {
        // STRATEGY: 
        // 1. Foundation: First 5 files (World building, main characters)
        // 2. Climax/Current: Last 5 files (Current status, new power levels)
        // 3. Development: 5 random files from the middle (Breadth of context)
        
        const startFiles = sortedFiles.slice(0, 5);
        const endFiles = sortedFiles.slice(sortedFiles.length - 5);
        
        // Middle pool
        const middleFilesPool = sortedFiles.slice(5, sortedFiles.length - 5);
        const middleSample: FileItem[] = [];
        
        if (middleFilesPool.length > 0) {
            // Pick 5 distributed roughly evenly
            const step = Math.max(1, Math.floor(middleFilesPool.length / 5));
            for (let i = 0; i < 5; i++) {
                const idx = Math.min(i * step, middleFilesPool.length - 1);
                if (middleFilesPool[idx]) middleSample.push(middleFilesPool[idx]);
            }
        }

        // Deduplicate just in case
        const uniqueIds = new Set<string>();
        [...startFiles, ...middleSample, ...endFiles].forEach(f => {
            if (!uniqueIds.has(f.id)) {
                uniqueIds.add(f.id);
                filesToSample.push(f);
            }
        });
        
        // Sort back by chapter order
        filesToSample.sort((a, b) => 
            a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
        );
    }

    // Assembly content respecting the limit
    let currentLength = 0;
    
    // Priority: Start > End > Middle
    // We construct the string but if it exceeds, we truncate middle files first
    for (const file of filesToSample) {
        // Basic truncation per file to avoid one file hogging everything (e.g. 20k limit per file)
        // But since we want deep context, we allow large files up to 30k
        let contentToAdd = file.content;
        if (contentToAdd.length > 30000) {
             contentToAdd = contentToAdd.substring(0, 30000) + "\n...(truncated)...\n";
        }
        
        if (currentLength + contentToAdd.length > TOTAL_SAMPLE_LIMIT) {
            break; // Hard stop if total exceeds limit
        }
        
        contextContent += `\n[SAMPLE FROM FILE: ${file.name}]\n${contentToAdd}\n`;
        currentLength += contentToAdd.length;
    }
    
    console.log(`[Analyze Context] Prepared ${currentLength} characters from ${filesToSample.length} files.`);
    // ---------------------------

    const userPrompt = `
[THÔNG TIN TRUYỆN]
- Tên truyện: ${storyInfo.title}
- Tác giả: ${storyInfo.author}
- Ngôn ngữ gốc: ${storyInfo.languages.join(', ')}
- Thể loại chính: ${storyInfo.genres.join(', ')}
- Tính cách Main: ${storyInfo.mcPersonality.join(', ')} (Dùng để xác định giọng điệu xưng hô)
- Bối cảnh: ${storyInfo.worldSetting.join(', ')} (Dùng để lọc thuật ngữ phù hợp)
- Lưu phái: ${storyInfo.sectFlow.join(', ')}

[PROMPT ĐỊNH HƯỚNG DỊCH (THAM KHẢO PHONG CÁCH)]
Hãy đọc Prompt dịch bên dưới để hiểu phong cách (Hán Việt hay Thuần Việt, Trang trọng hay Đời thường). Kết quả phân tích Ngữ cảnh/Thuật ngữ phải TUÂN THỦ phong cách này.
--- START PROMPT ---
${promptTemplate || "Không có, sử dụng mặc định"}
--- END PROMPT ---

[THỐNG KÊ]
- Tổng số chương: ${sortedFiles.length}
- Dữ liệu mẫu: Đã lấy mẫu diện rộng (Đầu, Giữa, Cuối) để đảm bảo tính nhất quán.

[NỘI DUNG CẦN PHÂN TÍCH]
${contextContent}
`;

    let lastErrorMsg = "";

    for (const modelId of modelsToTry) {
        if (!quotaManager.isModelAvailable(modelId)) continue;

        try {
            console.log(`[Analyze Context] Trying model: ${modelId}`);
            // Inject variables into system prompt instructions
            const dynamicSystemPrompt = GLOSSARY_ANALYSIS_PROMPT
                .replace('{{PERSONALITY}}', storyInfo.mcPersonality.join(', ') || 'Không rõ')
                .replace('{{SETTING}}', storyInfo.worldSetting.join(', ') || 'Không rõ')
                .replace('{{FLOW}}', storyInfo.sectFlow.join(', ') || 'Không rõ');

            const response = await ai.models.generateContent({
                model: modelId,
                contents: userPrompt,
                config: {
                    systemInstruction: dynamicSystemPrompt,
                    temperature: 0.2, 
                },
            });

            if (response.text) {
                quotaManager.recordRequest(modelId);
                return response.text.trim();
            }
        } catch (error: any) {
            lastErrorMsg = formatError(error, modelId);
            console.warn(`Analyze context failed on ${modelId}:`, lastErrorMsg);
            handleErrorQuota(error, modelId);
        }
    }

    throw new Error(`Không thể phân tích ngữ cảnh. Lỗi cuối: ${lastErrorMsg}`);
};

// Global counter for Round-Robin rotation
let translationRequestCount = 0;

/**
 * HELPER: Select Model Logic (Strict Tiering with Dynamic Mixing)
 * Tier 1: [3.0 Pro, 2.5 Pro] - Both Pros Alive -> Round Robin
 * Tier 2: [One Alive Pro, 3.0 Flash] - One Pro Alive -> Round Robin
 * Tier 3: [3.0 Flash, 2.5 Flash] - Both Pros Dead -> Fixed Priority (Not Round Robin)
 * Hard Stop: If 3.0 Flash Dead in Tier 3 -> Stop.
 */
const selectModel = (allowedModelIds: string[]): string[] => {
  const m3Pro = 'gemini-3-pro-preview';
  const m25Pro = 'gemini-2.5-pro';
  const m3Flash = 'gemini-3-flash-preview';
  const m25Flash = 'gemini-2.5-flash';

  const isAlive = (id: string) => {
      // Must be enabled by user AND not depleted (RPD available)
      return allowedModelIds.includes(id) && !quotaManager.getModelUsage(id)?.isDepleted;
  };

  const pro3Alive = isAlive(m3Pro);
  const pro25Alive = isAlive(m25Pro);
  const flash3Alive = isAlive(m3Flash);
  // We don't check 2.5 Flash upfront for tiering, only inside Tier 3 logic

  let pool: string[] = [];
  let useRoundRobin = true;

  // Tier 1: Both Pros Alive (Ideal State) -> Round Robin
  if (pro3Alive && pro25Alive) {
      pool = [m3Pro, m25Pro];
  }
  // Tier 2: One Pro Alive (Mix with 3.0 Flash) -> Round Robin
  else if (pro3Alive || pro25Alive) {
      if (pro3Alive) pool.push(m3Pro);
      if (pro25Alive) pool.push(m25Pro);
      // Mix with 3.0 Flash if available to save the remaining Pro
      if (flash3Alive) pool.push(m3Flash);
  }
  // Tier 3: Both Pros Dead (Mix Flash) -> Fixed Priority
  else {
      // CRITICAL STOP: If 3.0 Flash is dead/disabled when both Pros are dead -> STOP TRANSLATING.
      // Even if 2.5 Flash is alive, we stop to maintain quality or logic flow requested.
      if (!flash3Alive) {
          console.warn("Hard Stop Triggered: Both Pros and 3.0 Flash are depleted.");
          return [];
      }
      
      // Fixed Priority: 3.0 Flash First
      pool.push(m3Flash);
      
      // Mix with 2.5 Flash to avoid hitting 3.0 Flash RPM limit (fallback in loop)
      if (isAlive(m25Flash)) {
          pool.push(m25Flash);
      }
      
      useRoundRobin = false;
  }

  // Return logic
  if (pool.length > 0) {
      if (useRoundRobin) {
          const attempts: string[] = [];
          const index = translationRequestCount % pool.length;
          attempts.push(pool[index]);
          pool.forEach((m, i) => { if (i !== index) attempts.push(m); });
          translationRequestCount++;
          return attempts;
      } else {
          // Fixed Order for Tier 3: Caller tries index 0, then index 1...
          return pool;
      }
  }

  return [];
}

/**
 * TRANSLATE BATCH: Process multiple files in one request
 * INCLUDES AUTO-REPAIR
 */
export const translateBatch = async (
    files: { id: string, content: string }[],
    userPrompt: string,
    dictionary: string,
    globalContext: string,
    allowedModelIds: string[],
    previousBatchContext: string = ""
): Promise<{ results: Map<string, string>, model: string }> => {
    const ai = getAiClient();
    
    const combinedContent = files.map(f => f.content).join('\n');
    const relevantDictionary = optimizeDictionary(dictionary, combinedContent);

    // Build the "Packaged" Prompt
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
    
    // INJECT PREVIOUS BATCH CONTEXT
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

    const attempts = selectModel(allowedModelIds);
    if (attempts.length === 0) {
        throw new Error("Dừng dịch: Các Model cao cấp (Pro) và 3.0 Flash đã hết Quota ngày (RPD).");
    }

    const triedModels = new Set<string>();
    let lastErrorMsg = "";
    const currentConfigs = quotaManager.getConfigs();

    for (const modelId of attempts) {
        // Strict Tiering: We try models in the returned list.
        if (!quotaManager.isModelAvailable(modelId)) continue;

        try {
            console.log(`[Batch Translate] Size: ${files.length} files. Using model: ${modelId}`);
            const config = currentConfigs.find(m => m.id === modelId);
            const maxOutputTokens = config?.maxOutputTokens || 65536;

            const response = await ai.models.generateContent({
                model: modelId,
                contents: fullPrompt,
                config: {
                    systemInstruction: systemInstruction,
                    temperature: 0.3,
                    maxOutputTokens: maxOutputTokens,
                },
            });

            if (!response.text) throw new Error("Empty response text");

            const rawText = response.text;
            const results = new Map<string, string>();
            let parseSuccessCount = 0;

            // PARSE THE OUTPUT
            for (const file of files) {
                const idPattern = file.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const regex = new RegExp(`\\[\\[\\[FILE:\\s*${idPattern}\\s*\\]\\]\\]([\\s\\S]*?)\\[\\[\\[END:\\s*${idPattern}\\s*\\]\\]\\]`, 'i');
                const match = rawText.match(regex);
                
                if (match && match[1]) {
                    results.set(file.id, match[1].trim());
                    parseSuccessCount++;
                } else {
                    console.warn(`[Batch] Failed to parse content for file ${file.id}`);
                }
            }

            if (parseSuccessCount === 0) {
                 throw new Error("Batch translation failed: Could not parse any file tags in output.");
            }
            
            quotaManager.recordRequest(modelId);

            // --- AUTO REPAIR LOGIC (With Source Model Awareness) ---
            console.log("[Batch] Checking for remaining raw text...");
            for (const [id, content] of results.entries()) {
                const badLines = findLinesWithForeignChars(content);
                if (badLines.length > 0) {
                    console.log(`[Batch Auto-Repair] File ${id} has ${badLines.length} raw lines. Fixing...`);
                    try {
                        const fixes = await repairTranslations(
                            badLines, 
                            relevantDictionary, 
                            false, // Auto Repair Mode
                            modelId 
                        );
                        if (fixes.length > 0) {
                            console.log(`[Batch Auto-Repair] Success: Fixed ${fixes.length} lines for ${id}`);
                            const cleaned = mergeFixedLines(content, fixes);
                            results.set(id, cleaned);
                        } else {
                            console.warn(`[Batch Auto-Repair] Failed: No fixes returned for ${id}`);
                        }
                    } catch (repairErr: any) {
                        console.warn(`[Batch Auto-Repair] Failed for ${id}:`, repairErr.message);
                    }
                }
            }
            // -------------------------

            return { results, model: modelId };

        } catch (error: any) {
            triedModels.add(modelId);
            lastErrorMsg = formatError(error, modelId);
            console.warn(`Batch failed on ${modelId}:`, lastErrorMsg);
            handleErrorQuota(error, modelId);
        }
    }

    throw new Error(`Batch translation failed. Last error: ${lastErrorMsg}`);
};

/**
 * SINGLE TRANSLATE
 * INCLUDES AUTO-REPAIR
 */
export const translateText = async (
  content: string,
  userPrompt: string,
  dictionary: string,
  globalContext: string = "",
  previousChapterContext: string = "",
  allowedModelIds: string[] = [] 
): Promise<{ text: string, model: string }> => {
  const ai = getAiClient();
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
  
  const attempts = selectModel(allowedModelIds);
  if (attempts.length === 0) {
      throw new Error("Dừng dịch: Các Model cao cấp (Pro) và 3.0 Flash đã hết Quota ngày (RPD).");
  }

  const currentConfigs = quotaManager.getConfigs();
  const triedModels = new Set<string>();
  let lastErrorMsg = "";

  for (const modelId of attempts) {
    if (!quotaManager.isModelAvailable(modelId)) continue;

    try {
      console.log(`[Translate] Using model: ${modelId}`);
      const config = currentConfigs.find(m => m.id === modelId);
      const maxOutputTokens = config?.maxOutputTokens || 65536;

      const response = await ai.models.generateContent({
        model: modelId,
        contents: fullPrompt,
        config: { systemInstruction, temperature: 0.3, maxOutputTokens },
      });

      if (response.text) {
        quotaManager.recordRequest(modelId);
        let finalModel = modelId;
        let finalText = response.text.trim();

        // --- AUTO REPAIR LOGIC ---
        const badLines = findLinesWithForeignChars(finalText);
        if (badLines.length > 0) {
             console.log(`[Auto-Repair] Found ${badLines.length} raw lines. Fixing...`);
             try {
                 const fixes = await repairTranslations(
                     badLines, 
                     relevantDictionary,
                     false, 
                     modelId // Pass source model
                 );
                 if (fixes.length > 0) {
                     finalText = mergeFixedLines(finalText, fixes);
                 }
             } catch (repairErr) {
                 console.warn(`[Auto-Repair] Failed:`, repairErr);
             }
        }
        // -------------------------

        return { text: finalText, model: finalModel };
      }
      throw new Error("Empty response");
    } catch (error: any) {
        triedModels.add(modelId);
        lastErrorMsg = formatError(error, modelId);
        handleErrorQuota(error, modelId);
    }
  }
  throw new Error(`Single translation failed. Last error: ${lastErrorMsg}`);
};

/**
 * REPAIR TRANSLATIONS: 
 * Auto Repair (Standard): [2.5 Flash -> 2.5 Flash Lite -> 2.0 Flash] (Strict Waterfall based on RPD)
 * Smart Fix (HighQuality): [3.0 Pro -> 2.5 Pro -> 3.0 Flash] (Strict Waterfall based on RPD)
 */
export const repairTranslations = async (
  badLines: LineContext[],
  dictionary: string,
  useHighQuality: boolean = false,
  sourceModelId?: string
): Promise<{ index: number; text: string }[]> => {
  if (badLines.length === 0) return [];
  const ai = getAiClient();
  const badLinesContent = badLines.map(l => l.originalLine).join('\n');
  const relevantDictionary = optimizeDictionary(dictionary, badLinesContent);
  const linesToFixStr = badLines.map((l, i) => `LINE_${i}: ${l.originalLine}`).join('\n');

  const systemInstruction = `You are a post-processing repair engine. 
Task: Translate the provided lines from Chinese to Vietnamese.
Rules:
1. Remove all foreign characters (Chinese/Japanese/Korean).
2. Use the provided Dictionary accurately.
3. Output strictly valid JSON Array of strings matching the input order.`;
  
  const prompt = `[DICTIONARY]\n${relevantDictionary}\n[TASKS]\n${linesToFixStr}`;

  // STRICT PRIORITY LISTS
  const smartFixModels = ['gemini-3-pro-preview', 'gemini-2.5-pro', 'gemini-3-flash-preview'];
  const autoRepairModels = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
  
  const attempts = useHighQuality ? smartFixModels : autoRepairModels;
  const triedModels = new Set<string>();
  
  for (const modelId of attempts) {
    if (triedModels.has(modelId)) continue;
    
    // STRICT CHECK: RPD Only.
    // If not depleted, priority call (even if RPM limited, we try it and let error handler catch if 429).
    if (quotaManager.getModelUsage(modelId)?.isDepleted) continue;

    try {
      console.log(`[Repair] Using ${modelId} (HighQuality: ${useHighQuality}, Source: ${sourceModelId})`);
      const response = await ai.models.generateContent({
        model: modelId,
        contents: prompt,
        config: {
          systemInstruction: systemInstruction,
          responseMimeType: 'application/json',
          maxOutputTokens: 8192,
          temperature: 0.1 // Low temp for precision
        },
      });

      if (response.text) {
        quotaManager.recordRequest(modelId);
        try {
            const fixedStrings = JSON.parse(response.text);
            if (Array.isArray(fixedStrings) && fixedStrings.length === badLines.length) {
                return badLines.map((item, idx) => ({ index: item.index, text: fixedStrings[idx] }));
            }
        } catch (jsonErr) {
            console.warn(`[Repair] JSON parse failed on ${modelId}`);
        }
      }
    } catch (error: any) {
        triedModels.add(modelId);
        handleErrorQuota(error, modelId);
    }
  }
  return []; // Return empty if all repairs fail
};
