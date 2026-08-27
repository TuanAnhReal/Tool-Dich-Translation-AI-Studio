# TOOL SPEC — Dịch & Biên Tập Truyện v6.0

> **AI-READABLE SPECIFICATION** — Tài liệu này được viết để AI đọc hiểu nhanh toàn bộ hệ thống mà không cần đọc lại source code. Version: 6.0.

---

## 1. TỔNG QUAN HỆ THỐNG

**Loại:** Web app (React + TypeScript + Vite), chạy hoàn toàn trên browser (client-side).  
**Mục đích:** Dịch và biên tập truyện chữ (chủ yếu Trung → Việt) hàng loạt, sử dụng Gemini API qua `@google/genai`.  
**Entry point:** `index.tsx` → `App.tsx` (toàn bộ UI + state management trong 1 file ~2584 dòng).  
**API Key:** Lấy từ `process.env.API_KEY` (set trong `.env.local` dưới dạng `GEMINI_API_KEY`).

### Stack kỹ thuật
| Layer | Tech |
|---|---|
| UI framework | React 18 + TypeScript |
| Build tool | Vite |
| AI SDK | `@google/genai` (Google GenAI JS SDK) |
| Persistence | IndexedDB (session data) + localStorage (quota tracking) |
| Styling | Tailwind CSS |
| Icons | lucide-react |

---

## 2. CẤU TRÚC FILE

```
├── App.tsx              # Toàn bộ UI, state, orchestration logic (~2584 dòng)
├── geminiService.ts     # Tất cả lời gọi Gemini API (translate, repair, analyze, optimize)
├── constants.ts         # Prompts, từ điển mặc định, MODEL_CONFIGS, danh sách tags
├── types.ts             # TypeScript interfaces/enums
├── utils/
│   ├── quotaManager.ts  # Quản lý quota/rate-limit theo model, lưu localStorage
│   ├── storage.ts       # IndexedDB wrapper (lưu/tải session)
│   ├── fileHelpers.ts   # Đọc file, unzip, EPUB parse/generate, split, merge, download
│   └── textHelpers.ts   # Regex foreign chars, mergeFixedLines, replacePromptVariables
```

---

## 3. DATA MODEL (types.ts)

### `FileItem` — đơn vị xử lý cơ bản (1 chương/file)
```typescript
{
  id: string;                        // UUID
  name: string;                      // Tên file hiển thị
  content: string;                   // Nội dung gốc (raw/convert)
  translatedContent: string | null;  // Kết quả dịch
  status: FileStatus;                // IDLE | PROCESSING | REPAIRING | COMPLETED | ERROR
  errorMessage?: string;
  retryCount: number;
  originalCharCount: number;         // Độ dài content gốc
  remainingRawCharCount: number;     // Số ký tự ngoại ngữ còn sót sau dịch
  usedModel?: string;                // Model nào đã dịch file này
}
```

### `StoryInfo` — metadata của bộ truyện (dùng để fill vào prompt)
```typescript
{
  title: string;
  author: string;
  languages: string[];       // Ngôn ngữ gốc (đa chọn)
  genres: string[];          // Thể loại
  mcPersonality: string[];   // Tính cách nhân vật chính
  worldSetting: string[];    // Bối cảnh thế giới
  sectFlow: string[];        // Lưu phái
  contextNotes?: string;     // Ghi chú tự do
}
```

### `ModelQuota` — cấu hình giới hạn mỗi model
```typescript
{
  id: string;            // Model ID (e.g. 'gemini-2.5-pro')
  name: string;          // Tên hiển thị
  rpmLimit: number;      // Requests per minute
  rpdLimit: number;      // Requests per day
  priority: number;      // 1 = cao nhất
  maxOutputTokens: number;
}
```

---

## 4. DANH SÁCH MODEL VÀ PHÂN TẦNG (MODEL TIER SYSTEM)

> **Cập nhật:** Tháng 8/2026. Model IDs theo Google AI Studio Free Tier.

### Phân loại 3 TIER

#### TIER A — Pro (Phân tích / Optimize / Smart Fix ONLY — KHÔNG dùng để dịch thường)
| Priority | Model ID | RPM | RPD | Hiệu suất | Chi phí token |
|---|---|---|---|---|---|
| 1 | `gemini-3.1-pro-preview` | 2 | 50 | ⭐⭐⭐⭐⭐ Cao nhất | 💰💰💰 Đắt |
| 2 | `gemini-2.5-pro` | 2 | 50 | ⭐⭐⭐⭐ Cao | 💰💰💰 Đắt |

#### TIER B — Flash Gen3 (Dịch chính — pool dịch thường ngày)
| Priority | Model ID | RPM | RPD | Hiệu suất | Chi phí token |
|---|---|---|---|---|---|
| 3 | `gemini-3.7-flash` | 10 | 1500 | ⭐⭐⭐⭐⭐ Mạnh nhất Gen3 | 💰💰 Trung bình |
| 4 | `gemini-3.6-flash` | 10 | 1500 | ⭐⭐⭐⭐ Token efficient | 💰💰 Trung bình |
| 5 | `gemini-3.5-flash` | 10 | 1500 | ⭐⭐⭐⭐ Cân bằng | 💰 Rẻ hơn |
| 6 | `gemini-3.5-flash-lite` | 15 | 1500 | ⭐⭐⭐ Nhẹ/Nhanh | 💰 Rẻ |
| 7 | `gemini-3.1-flash-lite` | 15 | 1500 | ⭐⭐⭐ Dự phòng Gen3 | 💰 Rẻ |

#### TIER C — Flash Legacy (Auto Repair / Dự phòng cuối — model cũ nhưng ổn định)
| Priority | Model ID | RPM | RPD | Vai trò |
|---|---|---|---|---|
| 8 | `gemini-2.5-flash` | 10 | 1500 | Sửa raw / Dự phòng |
| 9 | `gemini-2.5-flash-lite` | 15 | 1500 | Sửa raw |
| 10 | `gemini-2.0-flash` | 15 | 1500 | Sửa raw cuối cùng |

### Logic chọn model khi dịch (`selectModel()` — geminiService.ts)
```
Pool = [3.7-flash, 3.6-flash, 3.5-flash, 3.5-flash-lite, 3.1-flash-lite, 2.5-flash]
     (chỉ giữ các model isAlive = enabled bởi user + chưa isDepleted)

Nếu pool rỗng → Hard Stop → throw error
Nếu pool có model → Round-Robin qua toàn bộ pool (phân tải đều)
```
**"Chết" = `isDepleted: true`** (hết RPD) HOẶC không nằm trong `allowedModelIds` (user disable).

### Logic chọn model khi phân tích / optimize prompt
- Chỉ TIER A: `['gemini-3.1-pro-preview', 'gemini-2.5-pro']` — không bao giờ dùng Flash.

### Logic chọn model khi sửa raw (repair)
- **Auto Repair** (tự động sau dịch — tiết kiệm quota TIER B): `[2.5-flash → 2.5-flash-lite → 2.0-flash]` (TIER C)
- **Smart Fix** (thủ công — chất lượng cao): `[3.1-pro → 2.5-pro → 3.7-flash]` (TIER A → fallback TIER B)


---

## 5. QUOTA MANAGER (utils/quotaManager.ts)

**Singleton:** `export const quotaManager = new QuotaManager()`  
**Lưu trữ:** `localStorage` key `gemini_quota_usage_v1`  
**Reset:** Tự động reset mỗi ngày (so sánh `lastResetDate` với `YYYY-MM-DD` hôm nay)

### Các phương thức quan trọng
| Method | Mô tả |
|---|---|
| `isModelAvailable(id)` | Kiểm tra RPD + cooldown + RPM. Trả về bool |
| `recordRequest(id)` | Tăng counter sau mỗi request thành công |
| `recordRateLimit(id)` | Set cooldown 60s sau lỗi 429 |
| `markAsDepleted(id)` | Set `isDepleted=true` + cooldown 1h sau lỗi quota |
| `getRpmWaitTime(id)` | Số giây cần chờ để RPM window clear |
| `updateConfigs(configs)` | Cập nhật config từ UI (user chỉnh RPM/RPD/priority) |
| `reset()` | Xóa toàn bộ localStorage quota |
| `resetDailyQuotas()` | Reset chỉ requestsToday và isDepleted |

---

## 6. LUỒNG XỬ LÝ CHÍNH (PIPELINE)

### 6.1 Import file
Các định dạng được hỗ trợ (xử lý trong `fileHelpers.ts`):
- `.txt`, `.md` — đọc thẳng
- `.zip` — giải nén, lấy file .txt bên trong
- `.epub` — parse EPUB, mỗi chương = 1 FileItem
- `.docx` — parse DOCX
- File đơn lớn → có thể split bằng SplitterModal (theo regex tiêu đề HOẶC theo độ dài ký tự)

### 6.2 Cấu hình dịch (trước khi bấm Start)
1. **StoryInfo** (tên, tác giả, thể loại, bối cảnh...) → được inject vào prompt qua `replacePromptVariables()`
2. **Prompt** — chọn từ `PROMPT_PRESETS` hoặc nhập tay. Có thể **Optimize** (AI viết lại cho chuyên biệt) 
3. **Từ điển** — định dạng `KEY=VALUE` mỗi dòng. Được lọc tự động (`optimizeDictionary()`) — chỉ giữ entries xuất hiện trong content batch đang dịch
4. **Global Context** — "Series Bible" sinh ra từ `analyzeStoryContext()`, hoặc nhập tay
5. **Model selection** — user chọn model nào được enable, UI hiển thị quota realtime

### 6.3 Dịch (orchestrated bởi App.tsx)
```
Concurrency: MAX_CONCURRENCY = 2 (2 batch song song)
Batch size: BATCH_FILE_LIMIT = 5 (tối đa 5 file/batch)
Batch char limit:
  - CJK (Trung/Nhật/Hàn): 35,000 ký tự/batch
  - Latin/Convert: 75,000 ký tự/batch

Luồng:
1. Group files thành batches (theo giới hạn trên)
2. Với mỗi batch → gọi translateBatch()
   a. optimizeDictionary() — lọc từ điển
   b. Build fullPrompt: [GLOSSARY] + [SERIES BIBLE] + [PREVIOUS BATCH] + [INSTRUCTIONS] + [INPUT DATA]
   c. Wrap mỗi file trong tags: [[[FILE: id]]] ... [[[END: id]]]
   d. Gọi Gemini API với model đã chọn qua selectModel()
   e. Parse output: extract từng file từ tags
   f. Auto-Repair: findLinesWithForeignChars() → nếu có raw → gọi repairTranslations()
3. Lưu kết quả vào FileItem.translatedContent
4. Cập nhật FileItem.remainingRawCharCount = countForeignChars(translated)
```

### 6.4 Previous Batch Context
Sau mỗi batch thành công, App.tsx lấy ~500 ký tự cuối của batch đó làm `previousBatchContext` → inject vào batch tiếp theo để đảm bảo liên tục tên nhân vật/xưng hô.

### 6.5 Sửa Raw (Repair)
- **Auto (tự động):** Sau mỗi dịch, nếu phát hiện ký tự ngoại ngữ (CJK/Cyrillic) → gọi `repairTranslations()` với Flash models
- **Smart Fix (thủ công):** User chọn file và bấm "Smart Fix" → dùng Pro models để sửa chất lượng cao hơn
- **Repair input format:** `LINE_0: ...\nLINE_1: ...` → AI trả về JSON array strings

---

## 7. PHÂN TÍCH NGỮ CẢNH (analyzeStoryContext — geminiService.ts)

**Mục đích:** Sinh ra "Series Bible" — bảng thuật ngữ + hướng dẫn xưng hô nhất quán cho toàn bộ truyện.  
**Model:** Chỉ Pro (3-pro hoặc 2.5-pro).  
**Smart Sampling:** Nếu > 15 files:
- Lấy 5 file đầu (world-building, nhân vật chính)
- Lấy 5 file cuối (power level hiện tại)
- Lấy 5 file random từ giữa (breadth of context)
- Giới hạn 300,000 ký tự tổng, 30,000 ký tự/file

**Prompt hệ thống:** `GLOSSARY_ANALYSIS_PROMPT` trong constants.ts — được inject `{{PERSONALITY}}`, `{{SETTING}}`, `{{FLOW}}`.

---

## 8. OPTIMIZE PROMPT (optimizePrompt — geminiService.ts)

**Mục đích:** Dùng Pro model để cắt bỏ các quy tắc không liên quan trong master prompt, giữ lại + tinh chỉnh cho thể loại cụ thể.  
**Input:** Master prompt template + StoryInfo  
**Output:** Prompt chuyên biệt cho bộ truyện (ngắn hơn, chính xác hơn)  
**Model:** Chỉ Pro. Fallback về `replacePromptVariables(template, storyInfo)` nếu Pro không khả dụng.

---

## 9. PROMPT SYSTEM (constants.ts)

### PROMPT_PRESETS
Danh sách các prompt template có sẵn. Mặc định: "Mặc định (Master Prompt Đa Thể Loại)" — một mega-prompt ~900 dòng hướng dẫn dịch cho 20+ thể loại truyện.

### Template Variables (thay thế bằng replacePromptVariables)
```
{{TITLE}}       → storyInfo.title
{{AUTHOR}}      → storyInfo.author
{{LANGUAGE}}    → storyInfo.languages.join(', ')
{{GENRE}}       → storyInfo.genres.join(', ')
{{PERSONALITY}} → storyInfo.mcPersonality.join(', ')
{{SETTING}}     → storyInfo.worldSetting.join(', ')
{{FLOW}}        → storyInfo.sectFlow.join(', ')
```

### DEFAULT_DICTIONARY
Từ điển mặc định (cuối constants.ts, ~1800 dòng) chứa các thuật ngữ phổ biến định dạng `KEY=VALUE`. Optimized trước khi gửi API để tiết kiệm token.

---

## 10. STORAGE (Persistence)

### IndexedDB (utils/storage.ts)
- DB: `TranslationAppDB`, Store: `app_session`, Version: 1
- Key `current_session_v1` lưu toàn bộ session state (files, storyInfo, prompt, dictionary, context, logs...)
- Auto-save sau mỗi thay đổi, auto-load khi mở app
- Đóng kết nối DB ngay sau transaction để tránh block

### localStorage (quotaManager)
- Key: `gemini_quota_usage_v1`
- Lưu `ModelUsage` cho từng model: requestsToday, recentRequests[], cooldownUntil, isDepleted, lastResetDate

---

## 11. FOREIGN CHARACTER DETECTION (utils/textHelpers.ts)

```typescript
// Phát hiện CJK + Cyrillic
const FOREIGN_CHARS_REGEX = /[\u4e00-\u9fa5\u3040-\u309f\u30a0-\u30ff\uac00-\ud7af\u0400-\u04ff]/;
```

- `findLinesWithForeignChars(text)` → `LineContext[]` (index + originalLine)
- `countForeignChars(text)` → số ký tự ngoại ngữ (dùng tính `remainingRawCharCount`)
- `mergeFixedLines(fullText, fixes)` → gộp các dòng đã sửa vào bản dịch

---

## 12. FILE EXPORT

Các định dạng output (utils/fileHelpers.ts):
| Format | Mô tả |
|---|---|
| `.txt` merged | Gộp tất cả chương thành 1 file txt |
| `.epub` | Generate EPUB có metadata, mục lục |
| `.zip` | Từng file txt riêng, download dưới dạng zip |
| `.json` | Export session state để backup/restore |
| Raw files zip | Export nội dung gốc (chưa dịch) dưới dạng zip |

---

## 13. CÁC TÍNH NĂNG UI QUAN TRỌNG (App.tsx)

| Feature | Mô tả |
|---|---|
| SplitterModal | Tách file lớn theo regex tiêu đề HOẶC độ dài ký tự |
| FindReplaceModal | Tìm/thay thế hàng loạt trong file đã chọn hoặc tất cả |
| PasteModal | Dán nội dung trực tiếp (không cần file) |
| Context Presets | Lưu/load "Series Bible" tái sử dụng |
| Log Panel | Realtime log mỗi request: model dùng, file nào, lỗi gì |
| Quota Dashboard | Hiển thị RPD/RPM realtime cho từng model |
| Model Config Editor | User tự chỉnh RPM/RPD/priority cho từng model |
| Undo | Hoàn tác dịch (lưu trạng thái trước dịch) |
| File Viewer | Xem song song bản gốc và bản dịch |
| Batch Select | Chọn nhiều file để thao tác hàng loạt |

---

## 14. CONSTANTS QUAN TRỌNG (App.tsx)

```typescript
MAX_CONCURRENCY = 2        // Số batch xử lý song song
BATCH_FILE_LIMIT = 5       // Số file tối đa trong 1 batch
BATCH_LIMIT_CJK = 35000    // Giới hạn ký tự/batch cho văn bản CJK
BATCH_LIMIT_LATIN = 75000  // Giới hạn ký tự/batch cho văn bản Latin/Convert
MIN_TRANSLATION_RATIO = 0.5 // Tỷ lệ tối thiểu để coi là dịch thành công
STORAGE_KEY = 'current_session_v1'  // Key IndexedDB lưu session
```

---

## 15. ERROR HANDLING PATTERN (geminiService.ts)

```
formatError(error, modelId) → chuỗi thông báo lỗi thân thiện (tiếng Việt)
handleErrorQuota(error, modelId):
  - quota/exhausted/limit exceeded → markAsDepleted(modelId) — hard stop model
  - 429/too many requests → recordRateLimit(modelId) — cooldown 60s
```

Mỗi API call đều wrapped trong try/catch + loop qua `attempts[]` (danh sách model fallback). Throw error chỉ khi đã thử hết tất cả model.

---

## 16. SETUP & CHẠY LOCAL

```bash
# Prerequisites: Node.js >= 18
npm install
# Tạo .env.local với nội dung:
# GEMINI_API_KEY=your_key_here
npm run dev
# App chạy tại http://localhost:5173 (hoặc port Vite tự chọn)
```

---

## 17. GHI CHÚ CHO AI KHI MODIFY

- **Thêm model mới:** Thêm vào `MODEL_CONFIGS` trong `constants.ts` + cập nhật logic `selectModel()` trong `geminiService.ts` nếu cần thay đổi tier.
- **Thêm thể loại/tag mới:** Thêm vào `AVAILABLE_GENRES`, `AVAILABLE_SETTINGS`, v.v. trong `constants.ts`.
- **Thay đổi prompt:** Chỉnh `PROMPT_PRESETS[0].content` hoặc thêm preset mới vào mảng `PROMPT_PRESETS`.
- **Thêm feature UI:** Toàn bộ trong `App.tsx` — file rất lớn, nên tìm theo component name hoặc feature keyword.
- **Thêm định dạng file:** Thêm handler trong `utils/fileHelpers.ts` và import vào `App.tsx`.
- **Từ điển:** Format `KEY=VALUE` mỗi dòng, `#` hoặc `//` là comment, hỗ trợ key trùng (key sau ghi đè key trước).

---

## 18. TÍNH NĂNG ĐÃ NÂNG CẤP (SPRINT 1)

1. **Hậu xử lý tự động (`postProcessVietnamese` trong `utils/textHelpers.ts`)**:
   - Tự động xóa watermark/quảng cáo, link website rác.
   - Chuẩn hóa tiêu đề chương (dạng `Chương X: Tên Chương`).
   - Chuẩn hóa dấu ba chấm, khoảng trắng thừa, dòng trống.
   - Phát hiện bản dịch ngắn bất thường (`isTranslationSuspiciouslyShort`).
2. **Luồng dịch thích ứng (`getAdaptiveConcurrency` trong `App.tsx`)**:
   - Tự động điều chỉnh số batch song song (1 đến 4) dựa trên RPM khả dụng thực tế của model còn sống thay vì cố định 2.
3. **Chỉ số nâng cao trên Dashboard**:
   - **Tốc độ dịch**: Tính bằng ký tự/phút dựa trên sliding window 3 phút.
   - **ETA (Dự kiến hoàn thành)**: Tính chính xác theo số ký tự còn lại / tốc độ hiện tại.
   - **Số luồng hoạt động**: Hiển thị trực quan `Luồng: X/Y`.
4. **Chế độ Tối (Dark Mode)**:
   - Hỗ trợ giao diện nền tối chống mỏi mắt cho `glass-panel`, `mesh-bg`, `scrollbar`.
   - Nút bật/tắt trên Header và phím tắt `Ctrl+D`. Lưu persistent vào `localStorage`.
5. **Phím tắt (Keyboard Shortcuts)**:
   - `Ctrl+Enter`: Bắt đầu / Dừng dịch.
   - `Ctrl+D`: Bật/tắt Dark Mode.
   - `Ctrl+F`: Tìm kiếm & Thay thế.
   - `Ctrl+A`: Chọn tất cả chương.

---

## 19. TÍNH NĂNG ĐÃ NÂNG CẤP (SPRINT 2)

1. **Bộ nhớ liên chương Rolling Memory (`summarizeBatchContext` trong `geminiService.ts`)**:
   - Sử dụng AI tóm tắt ngắn gọn (~100-150 từ) các nhân vật xuất hiện, đại từ xưng hô và diễn biến cốt truyện cuối mỗi batch.
   - Tự động truyền ngữ cảnh tóm tắt này vào batch tiếp theo, giải quyết triệt để vấn đề mất liên kết xưng hô và quên nhân vật giữa các chương.
2. **Cơ chế Exponential Backoff với Jitter (`recordRateLimit` trong `utils/quotaManager.ts`)**:
   - Thay thế mức cooldown 60s cứng khi dính lỗi 429.
   - Thời gian cooldown tăng lũy tiến: 5s $\rightarrow$ 15s $\rightarrow$ 30s $\rightarrow$ 60s $\rightarrow$ 120s kèm mức ngẫu nhiên $\pm 20\%$ để tránh hiện tượng dồn nghẽn request đồng loạt.
   - Tự động reset mức đếm lỗi khi model có request thành công.
3. **Trình biên tập Side-by-side Chapter Editor Nâng Cao (`App.tsx`)**:
   - **Chuyển chương nhanh**: Nút `<` / `>` và phím tắt `Alt+←` / `Alt+→` với tính năng tự động lưu ngầm bản dịch hiện tại.
   - **Thống kê & Cảnh báo**: Đo đạc độ dài bản gốc vs bản dịch, đếm ký tự ngoại ngữ còn sót với badge cảnh báo trực quan.
   - **AI Trau Chuốt (Polish - `polishText`)**: Nút bấm trực tiếp trong Editor cho phép AI viết lại câu từ tự nhiên, văn phong mượt mà và làm sạch dứt điểm ký tự raw.
   - **Thêm nhanh Từ Điển**: Bôi đen từ ở bản gốc và bản dịch để thêm ngay vào Từ điển với 1 click.
   - **Phím tắt trong Editor**: `Ctrl+S` lưu nhanh, `Escape` đóng modal an toàn.
   - Hỗ trợ giao diện nền tối (Dark Mode) toàn diện cho toàn bộ màn hình Editor.

---

## 20. TÍNH NĂNG ĐÃ NÂNG CẤP (SPRINT 3)

1. **Glossary Động & Tự Học Thuật Ngữ (`extractGlossaryTerms` trong `geminiService.ts`)**:
   - AI tự động trích xuất các thực thể mới (Nhân vật, Môn phái, Địa danh, Chiêu thức) từ các chương vừa dịch.
   - Giao diện Modal Quản lý Thuật Ngữ Động với thẻ màu trực quan: cho phép duyệt, thêm từng từ hoặc thêm tất cả vào Từ điển chỉ với 1 click.
   - Nút "Quét Thêm (AI)" giúp chủ động quét toàn diện các chương đã hoàn thành.
2. **Chế Độ 2-Pass Translation — Biên Tập Viên Cao Cấp (`refineTranslationPass` trong `geminiService.ts`)**:
   - **Pass 1**: Dịch thô nhanh bằng các model Flash (tiết kiệm chi phí, tốc độ cao).
   - **Pass 2**: Gửi bản dịch thô + nguyên tác cho Pro Model để rà soát, đối chiếu, tinh chỉnh câu cú và mài giũa văn phong đạt chuẩn văn học xuất bản.
   - Có công tắc bật/tắt linh hoạt trong thanh bên Cài đặt.
3. **Bộ Nhớ Đệm Translation Cache (`generateContentHash`, `getCachedTranslation`, `setCachedTranslation` trong `utils/storage.ts`)**:
   - Tạo mã băm SHA-256 duy nhất từ `Nội dung gốc + Prompt + Từ điển`.
   - Lưu trữ bản dịch hoàn tất trong store `translation_cache` của IndexedDB.
   - Khi dịch lại file cũ hoặc nội dung trùng lặp: trả về kết quả ngay lập tức với **0 token tiêu thụ, 0ms độ trễ mạng, 0 quota bị trừ**.
   - Hiển thị bộ đếm Cache Hit và nút dọn dẹp cache trong thanh bên.
4. **Hệ Thống Quản Lý Multi-Project (`app_projects` store trong `utils/storage.ts`)**:
   - Cho phép quản lý và lưu trữ nhiều bộ truyện độc lập cùng lúc thay vì chỉ một phiên duy nhất.
   - Modal Quản Lý Dự Án: hiển thị ảnh bìa, tên truyện, tác giả, tiến độ phần trăm, số chương hoàn thành và ngày cập nhật.
   - Cho phép tạo dự án mới, chuyển đổi qua lại giữa các dự án mà không làm mất dữ liệu, và xóa dự án cũ.



