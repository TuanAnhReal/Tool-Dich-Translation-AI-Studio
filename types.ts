
export enum FileStatus {
  IDLE = 'IDLE',
  PROCESSING = 'PROCESSING',
  REPAIRING = 'REPAIRING',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR',
}

export interface FileItem {
  id: string;
  name: string;
  content: string;
  translatedContent: string | null;
  status: FileStatus;
  errorMessage?: string;
  retryCount: number;
  originalCharCount: number;
  remainingRawCharCount: number;
  usedModel?: string; // Track which model translated this file
}

export interface ProcessingStats {
  total: number;
  completed: number;
  failed: number;
  pending: number;
  processing: number;
}

export interface ContextPreset {
  id: string;
  name: string;
  content: string;
}

export interface StoryInfo {
  title: string;
  author: string;
  languages: string[]; // Multi-select support
  genres: string[];
  // New Fields
  mcPersonality: string[]; // Tính cách main (Vô sỉ, Cẩn trọng...)
  worldSetting: string[];  // Bối cảnh (Mạt thế, Hiện đại...)
  sectFlow: string[];      // Lưu phái (Phàm nhân lưu, Vô địch lưu...)
  contextNotes?: string; 
}

export interface ModelQuota {
  id: string;
  name: string;
  provider?: 'gemini' | 'groq' | 'openrouter';
  rpmLimit: number; // Requests Per Minute
  rpdLimit: number; // Requests Per Day
  priority: number; // 1 is highest
  maxOutputTokens: number; // Maximum output tokens per request
}

export interface ModelUsage {
  requestsToday: number; // Count for today
  lastResetDate: string; // YYYY-MM-DD
  recentRequests: number[]; // Timestamps for RPM calculation
  cooldownUntil: number; // Timestamp when model is available again (0 if ready)
  isDepleted: boolean; // True if ALL API keys for this model are depleted
  consecutiveRateLimits?: number; // Số lần liên tiếp dính lỗi 429 cho exponential backoff
  activeKeyIndex?: number; // Chỉ mục của API key đang được sử dụng
  depletedKeys?: number[]; // Danh sách các chỉ mục API key đã hết quota
}

export interface ProjectItem {
  id: string;
  title: string;
  author: string;
  coverPreviewUrl?: string | null;
  totalFiles: number;
  completedFiles: number;
  lastUpdated: string;
  storageKey: string;
}

export interface DynamicGlossaryEntry {
  raw: string;
  translated: string;
  category?: string; // Nhân vật, Địa danh, Môn phái, Chiêu thức, Khác
  count?: number;
}


