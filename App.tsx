import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { FileUp, FileText, Play, Download, Trash2, AlertCircle, CheckCircle, Loader2, FileArchive, Settings, Wrench, Copy, BookOpen, Sparkles, ChevronDown, ChevronUp, ChevronLeft, RefreshCw, Languages, Zap, Feather, Library, Upload, RotateCcw, Save, Plus, X, BarChart2, AlertTriangle, Clock, Server, Activity, Hourglass, Lock, Edit3, Book, Square, CheckSquare, MoreHorizontal, Image as ImageIcon, Eye, ArrowRight, StickyNote, XCircle, Info, Check, ShieldAlert, Bug, Bookmark, BookmarkPlus, BookA, UploadCloud, Timer, Brain, Edit2, Maximize2, Layers, HardDriveDownload, HardDriveUpload, ChevronRight, PanelRightClose, PanelRightOpen, Hash, AlignLeft, Wand2, Users, UserPlus, HeartHandshake, Tags, Palette, Globe, Sword, Cpu, Scissors, FileDown, PenTool, Hammer, Columns, FileInput, Search, Link2, Clipboard, FilePlus2, FileOutput, ScrollText, Eraser, Moon, Sun, Gauge, FolderPlus, FolderOpen, Database, BookmarkCheck } from 'lucide-react';
import { FileItem, FileStatus, ProcessingStats, StoryInfo, ContextPreset, ModelQuota, ProjectItem, DynamicGlossaryEntry } from './types';
import { DEFAULT_PROMPT, DEFAULT_DICTIONARY, AVAILABLE_LANGUAGES, AVAILABLE_GENRES, AVAILABLE_PERSONALITIES, AVAILABLE_SETTINGS, AVAILABLE_FLOWS, MODEL_CONFIGS, PROMPT_PRESETS } from './constants';
import { translateText, repairTranslations, optimizePrompt, analyzeStoryContext, translateBatch, testModelConnection, summarizeBatchContext, polishText, refineTranslationPass, extractGlossaryTerms } from './geminiService';
import { unzipFiles, parseEpub, createMergedFile, downloadTextFile, readFileAsText, generateEpub, downloadEpubFile, downloadJsonFile, parseDocx, splitContentByRegex, splitContentByLength, createMergedRawFile, downloadRawAsZip } from './utils/fileHelpers';
import { findLinesWithForeignChars, mergeFixedLines, countForeignChars, replacePromptVariables, FOREIGN_CHARS_REGEX, postProcessVietnamese } from './utils/textHelpers';
import { saveToStorage, loadFromStorage, clearDatabase, generateContentHash, getCachedTranslation, setCachedTranslation, clearTranslationCache, getProjectsList, saveProjectItem, deleteProjectItem } from './utils/storage';
import { quotaManager } from './utils/quotaManager';

// Extracted Components
import { ToastContainer, Toast } from './components/common/ToastContainer';
import { TagInput } from './components/common/TagInput';
import { PasteModal } from './components/modals/PasteModal';
import { FindReplaceModal } from './components/modals/FindReplaceModal';
import { ConfirmationModal } from './components/modals/ConfirmationModal';
import { ImportModal } from './components/modals/ImportModal';
import { SplitterModal } from './components/modals/SplitterModal';
import { ConfigTab } from './components/layout/ConfigTab';
import { ChaptersTab } from './components/layout/ChaptersTab';
import { EpubModal } from './components/modals/EpubModal';
import { ContextBuilderModal } from './components/modals/ContextBuilderModal';
import { SmartStartModal } from './components/modals/SmartStartModal';
import { SideBySideEditor } from './components/modals/SideBySideEditor';
import { ErrorDetailModal } from './components/modals/ErrorDetailModal';
import { ProjectsManagerModal } from './components/modals/ProjectsManagerModal';
import { DynamicGlossaryModal } from './components/modals/DynamicGlossaryModal';

const STORAGE_KEY = 'current_session_v1';
const MAX_CONCURRENCY = 4; // Max ceiling — adaptive logic sẽ giảm xuống nếu cần
const BATCH_FILE_LIMIT = 5; 
// Dynamic limits based on language density
const BATCH_LIMIT_CJK = 35000; // Raw (Trung/Nhật/Hàn) - High density (1 char ~ 3-4 tokens)
const BATCH_LIMIT_LATIN = 75000; // Convert/English - Low density (1:1 ratio)
const MIN_TRANSLATION_RATIO = 0.5;



// --- DATA STRUCTURES ---
interface CharacterProfile {
    id: string;
    name: string;
    gender: 'Nam' | 'Nữ' | 'Khác' | 'Chưa rõ';
    role: string;
    pronouns: string; 
    notes: string;
}

// ... (Rest of Main App Component) ...
const App: React.FC = () => {
  const [files, setFiles] = useState<FileItem[]>([]);
  // ... (Other state variables)
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
  const [lastSelectedId, setLastSelectedId] = useState<string | null>(null);

  // Range Selection State
  const [rangeStart, setRangeStart] = useState<string>('');
  const [rangeEnd, setRangeEnd] = useState<string>('');

  // Editor & Modal State
  const [editingFileId, setEditingFileId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState<string>('');
  const [errorFileId, setErrorFileId] = useState<string | null>(null);
  const [showFindReplace, setShowFindReplace] = useState<boolean>(false);
  const [showPasteModal, setShowPasteModal] = useState<boolean>(false); // Added Paste Modal State

  // Splitter Modal State
  const [splitterModal, setSplitterModal] = useState<{ isOpen: boolean, content: string, name: string }>({ isOpen: false, content: '', name: '' });

  // EPUB Modal State
  const [showEpubModal, setShowEpubModal] = useState<boolean>(false);

  // CONTEXT BUILDER MODAL STATE
  const [showContextBuilder, setShowContextBuilder] = useState<boolean>(false);
  const [charProfiles, setCharProfiles] = useState<CharacterProfile[]>([]);
  const [newChar, setNewChar] = useState<Partial<CharacterProfile>>({ gender: 'Nam', role: 'Nhân vật phụ' });

  // SMART START STATE
  const [showSmartStartModal, setShowSmartStartModal] = useState<boolean>(false);
  const [smartStartStep, setSmartStartStep] = useState<'idle' | 'optimizing' | 'analyzing'>('idle');
  // New option for explicit prompt rewriting
  const [autoOptimizePrompt, setAutoOptimizePrompt] = useState<boolean>(true);
  
  // NEW: State to track if we are in a fully automated smart workflow (Chain: Translate -> Retry -> Fix)
  const [isSmartAutoMode, setIsSmartAutoMode] = useState<boolean>(false);

  // RETRANSLATE MODAL STATE
  const [showRetranslateModal, setShowRetranslateModal] = useState<boolean>(false);

  // LOGS STATE
  const [showLogs, setShowLogs] = useState<boolean>(false);
  const [systemLogs, setSystemLogs] = useState<LogEntry[]>([]);

  // MODAL STATES
  const [confirmModal, setConfirmModal] = useState<{ isOpen: boolean; title: string; message: string; onConfirm: () => void; isDanger: boolean; confirmText?: string }>({ isOpen: false, title: '', message: '', onConfirm: () => {}, isDanger: false });
  const [importModal, setImportModal] = useState<{ isOpen: boolean; pendingFiles: FileItem[]; tempInfo?: any }>({ isOpen: false, pendingFiles: [] });

  // Prompt State
  const [promptTemplate, setPromptTemplate] = useState<string>(DEFAULT_PROMPT); 
  const [viewOriginalPrompt, setViewOriginalPrompt] = useState<boolean>(false);

  // Editor Enhanced State
  const [isHighlightMode, setIsHighlightMode] = useState(false);
  const [glossarySelection, setGlossarySelection] = useState<{raw: string, edit: string} | null>(null);
  const [testingModelId, setTestingModelId] = useState<string | null>(null);

  // Refs for Sync Scroll
  const rawPanelRef = useRef<HTMLDivElement>(null);
  const editPanelRef = useRef<HTMLTextAreaElement>(null);
  const highlightOverlayRef = useRef<HTMLDivElement>(null);
  const isSyncingLeft = useRef(false);
  const isSyncingRight = useRef(false);
  const lastContextRef = useRef<string>("");

  // Story & Config State
  const [storyInfo, setStoryInfo] = useState<StoryInfo>({
    title: '',
    author: '',
    languages: ['Convert thô'],
    genres: ['Tiên Hiệp'],
    mcPersonality: [],
    worldSetting: [],
    sectFlow: [],
    contextNotes: ''
  });
  
  const [quickInput, setQuickInput] = useState('');
  const [coverImage, setCoverImage] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);
  
  // Dictionary State
  const [additionalDictionary, setAdditionalDictionary] = useState<string>('');
  const [dictTab, setDictTab] = useState<'custom' | 'default'>('custom');
  
  // Config State
  const [autoSaveInterval, setAutoSaveInterval] = useState<number>(2);
  const [enabledModels, setEnabledModels] = useState<string[]>(MODEL_CONFIGS.map(m => m.id));
  const [modelConfigs, setModelConfigs] = useState<ModelQuota[]>(MODEL_CONFIGS); 

  // Processing State
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [activeBatches, setActiveBatches] = useState<number>(0); 
  const [isOptimizingPrompt, setIsOptimizingPrompt] = useState<boolean>(false);
  const [isAnalyzingContext, setIsAnalyzingContext] = useState<boolean>(false);
  const [isGeneratingEpub, setIsGeneratingEpub] = useState<boolean>(false);
  const [processingQueue, setProcessingQueue] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'config' | 'chapters'>('chapters');

  // === SPRINT 1: Dark Mode ===
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try { return localStorage.getItem('darkMode') === 'true'; } catch { return false; }
  });

  // === SPRINT 1: ETA & Speed Tracking ===
  const [translatedCharsTotal, setTranslatedCharsTotal] = useState<number>(0);

  // === SPRINT 3: State Variables ===
  // 1. Multi-Project Management (C3)
  const [currentProjectId, setCurrentProjectId] = useState<string>(() => {
    try { return localStorage.getItem('current_project_id') || 'default_project'; } catch { return 'default_project'; }
  });
  const [projectsList, setProjectsList] = useState<ProjectItem[]>([]);
  const [showProjectsModal, setShowProjectsModal] = useState<boolean>(false);
  const [newProjectTitle, setNewProjectTitle] = useState<string>('');
  const [newProjectAuthor, setNewProjectAuthor] = useState<string>('');

  // 2. Translation Cache (B6)
  const [isCacheEnabled, setIsCacheEnabled] = useState<boolean>(() => {
    try { return localStorage.getItem('cache_enabled') !== 'false'; } catch { return true; }
  });
  const [cacheHitCount, setCacheHitCount] = useState<number>(0);

  // 3. 2-Pass Translation Mode (A5)
  const [isTwoPassMode, setIsTwoPassMode] = useState<boolean>(() => {
    try { return localStorage.getItem('two_pass_mode') === 'true'; } catch { return false; }
  });

  // 4. Dynamic Glossary Learning (A2)
  const [discoveredTerms, setDiscoveredTerms] = useState<DynamicGlossaryEntry[]>([]);
  const [showGlossaryModal, setShowGlossaryModal] = useState<boolean>(false);
  const [isExtractingGlossary, setIsExtractingGlossary] = useState<boolean>(false);

  // Timer State
  const [startTime, setStartTime] = useState<number | null>(null);
  const [endTime, setEndTime] = useState<number | null>(null);

  // Quota UI State
  const [modelUsages, setModelUsages] = useState<any>({});
  const [tick, setTick] = useState(0);

  // Auto-save State
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  
  const isResettingRef = useRef(false);

  // Toasts
  const [toasts, setToasts] = useState<Toast[]>([]);

  // Drag & Drop State
  const [isDragging, setIsDragging] = useState(false);
  
  // Refs
  const translatedCharsRef = useRef<number>(0);
  const speedSamplesRef = useRef<{ time: number; chars: number }[]>([]);
  const stateRef = useRef({ files, promptTemplate, storyInfo, additionalDictionary, autoSaveInterval, enabledModels, modelConfigs });
  const promptRef = useRef<HTMLDivElement>(null); // Ref to scroll to Prompt section

  // Computed state
  const isDefaultPromptUI = useMemo(() => !promptTemplate || promptTemplate.trim() === "" || promptTemplate.trim() === DEFAULT_PROMPT, [promptTemplate]);
  
  // Set default optimization state when opening modal
  useEffect(() => {
      if (showSmartStartModal) {
          setAutoOptimizePrompt(isDefaultPromptUI);
      }
  }, [showSmartStartModal, isDefaultPromptUI]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkMode);
    try { localStorage.setItem('darkMode', String(isDarkMode)); } catch {}
  }, [isDarkMode]);

  /** Tính tốc độ dịch hiện tại (chars/phút) dựa trên 3 phút gần nhất */
  const translationSpeed = useMemo(() => {
    const now = Date.now();
    const recent = speedSamplesRef.current.filter(s => now - s.time < 180000);
    if (recent.length < 2) return 0;
    const oldest = recent[0];
    const totalChars = recent.reduce((sum, s) => sum + s.chars, 0) - oldest.chars;
    const minutes = (now - oldest.time) / 60000;
    return minutes > 0 ? Math.round(totalChars / minutes) : 0;
  }, [tick]); // eslint-disable-line

  const eta = useMemo(() => {
    if (!isProcessing || translationSpeed === 0) return null;
    const remainingChars = files
      .filter(f => f.status === FileStatus.IDLE || f.status === FileStatus.PROCESSING)
      .reduce((sum, f) => sum + f.originalCharCount, 0);
    if (remainingChars === 0) return null;
    const minutes = remainingChars / translationSpeed;
    if (minutes < 1) return '<1 phút';
    if (minutes < 60) return `~${Math.ceil(minutes)} phút`;
    const h = Math.floor(minutes / 60);
    const m = Math.ceil(minutes % 60);
    return `~${h}h${m > 0 ? m + 'm' : ''}`;
  }, [isProcessing, translationSpeed, files, tick]); // eslint-disable-line

  // === SPRINT 1: Adaptive Concurrency (B1) ===
  /**
   * Tính số batch có thể chạy song song dựa trên RPM còn lại của model tốt nhất.
   * - RPM còn nhiều → tăng concurrency (tối đa MAX_CONCURRENCY)
   * - RPM gần hết → giảm concurrency để tránh 429
   */
  const getAdaptiveConcurrency = useCallback((): number => {
    const availableModels = stateRef.current.enabledModels.filter(
      id => !quotaManager.getModelUsage(id)?.isDepleted
    );
    if (availableModels.length === 0) return 0;

    // Tìm model tốt nhất còn sống
    const bestModel = availableModels[0];
    const usage = quotaManager.getModelUsage(bestModel);
    const config = modelConfigs.find(m => m.id === bestModel);
    if (!usage || !config) return 1;

    // Tính RPM còn lại trong cửa sổ 1 phút
    const now = Date.now();
    const recentCount = (usage.recentRequests || []).filter(t => now - t < 60000).length;
    const remaining = Math.max(0, config.rpmLimit - recentCount);

    // Map remaining RPM → concurrency
    if (remaining >= config.rpmLimit * 0.7) return Math.min(MAX_CONCURRENCY, 4); // Rất rảnh
    if (remaining >= config.rpmLimit * 0.4) return Math.min(MAX_CONCURRENCY, 3); // Tương đối rảnh
    if (remaining >= 2) return 2;                                                  // Trung bình
    return 1;                                                                       // Gần đầy
  }, [modelConfigs]);

  // --- HELPERS ---
  const addToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = crypto.randomUUID();
    
    // Add to ephemeral toasts
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 5000);

    // Add to persistent logs
    setSystemLogs(prev => [{
        id,
        timestamp: new Date(),
        message,
        type
    }, ...prev].slice(0, 500)); // Limit to 500 logs
  };

  const removeToast = (id: string) => setToasts(prev => prev.filter(t => t.id !== id));

  useEffect(() => {
    stateRef.current = { files, promptTemplate, storyInfo, additionalDictionary, autoSaveInterval, enabledModels, modelConfigs };
  }, [files, promptTemplate, storyInfo, additionalDictionary, autoSaveInterval, enabledModels, modelConfigs]);

  // Load Data and Setup
  useEffect(() => {
    const loadData = async () => {
      try {
        const data = await loadFromStorage(STORAGE_KEY);
        if (data) {
          if (data.files) setFiles(data.files);
          if (data.promptTemplate) setPromptTemplate(data.promptTemplate);
          
          if (data.storyInfo) {
              const mergedInfo = {
                  title: data.storyInfo.title || '',
                  author: data.storyInfo.author || '',
                  languages: data.storyInfo.languages || ['Convert thô'],
                  genres: data.storyInfo.genres || ['Tiên Hiệp'],
                  mcPersonality: data.storyInfo.mcPersonality || [],
                  worldSetting: data.storyInfo.worldSetting || [],
                  sectFlow: data.storyInfo.sectFlow || [],
                  contextNotes: data.storyInfo.contextNotes || ''
              };
              setStoryInfo(mergedInfo);
          }

          if (data.additionalDictionary) setAdditionalDictionary(data.additionalDictionary);
          if (data.autoSaveInterval) setAutoSaveInterval(data.autoSaveInterval);
          if (data.enabledModels) {
              const validIds = MODEL_CONFIGS.map(m => m.id);
              const validEnabled = data.enabledModels.filter((id: string) => validIds.includes(id));
              setEnabledModels(validEnabled.length > 0 ? validEnabled : validIds);
          }
          if (data.modelConfigs) {
              const validConfigs = MODEL_CONFIGS.map(defaultCfg => {
                  const saved = data.modelConfigs.find((m: any) => m.id === defaultCfg.id);
                  return saved ? { ...defaultCfg, ...saved } : defaultCfg;
              });
              setModelConfigs(validConfigs);
              quotaManager.updateConfigs(validConfigs);
          } else {
              quotaManager.updateConfigs(MODEL_CONFIGS);
          }

          if (data.lastSaved) setLastSaved(new Date(data.lastSaved));
        }
        // Load Multi-projects
        const projects = await getProjectsList();
        setProjectsList(projects);
      } catch (err) {
        console.error("Failed to restore session:", err);
      }
    };
    loadData();

    const unsubscribe = quotaManager.subscribe(() => {
       const usages: any = {};
       MODEL_CONFIGS.forEach(m => usages[m.id] = quotaManager.getModelUsage(m.id));
       setModelUsages(usages);
    });
    
    const usages: any = {};
    MODEL_CONFIGS.forEach(m => usages[m.id] = quotaManager.getModelUsage(m.id));
    setModelUsages(usages);

    const timerId = setInterval(() => setTick(t => t + 1), 1000);
    return () => {
        unsubscribe();
        clearInterval(timerId);
    };
  }, []);

  // ... (Other useEffects for coverImage, saveSession, etc. remain unchanged)
  useEffect(() => {
      quotaManager.updateConfigs(modelConfigs);
  }, [modelConfigs]);

  useEffect(() => {
    if (coverImage) {
      const url = URL.createObjectURL(coverImage);
      setCoverPreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    } else {
      setCoverPreviewUrl(null);
    }
  }, [coverImage]);

  const saveSession = useCallback(async () => {
    if (isResettingRef.current) return;
    if (stateRef.current.files.length === 0 && !stateRef.current.storyInfo.title) return;
    setIsAutoSaving(true);
    try {
      const dataToSave = { ...stateRef.current, lastSaved: new Date().toISOString() };
      await saveToStorage(STORAGE_KEY, dataToSave);
      setLastSaved(new Date());
    } catch (e) { console.error("Auto-save failed:", e); } finally { setIsAutoSaving(false); }
  }, []);

  useEffect(() => {
    const intervalId = setInterval(() => {
       if (autoSaveInterval > 0) saveSession();
    }, Math.max(1, autoSaveInterval) * 60 * 1000); 
    const handleSave = () => saveSession();
    window.addEventListener('beforeunload', handleSave);
    window.addEventListener('blur', handleSave);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener('beforeunload', handleSave);
      window.removeEventListener('blur', handleSave);
    };
  }, [saveSession, autoSaveInterval]);

  const prevCompletedCountRef = useRef(0);
  useEffect(() => {
    const completedCount = files.filter(f => f.status === FileStatus.COMPLETED).length;
    if (completedCount > prevCompletedCountRef.current) saveSession();
    prevCompletedCountRef.current = completedCount;
  }, [files, saveSession]);

  const handleExportSession = async () => {
      if (files.length === 0 && !storyInfo.title) {
          addToast("Không có dữ liệu để xuất", 'error');
          return;
      }
      try {
          const exportData = { ...stateRef.current, exportDate: new Date().toISOString() };
          downloadJsonFile(`backup_${storyInfo.title || 'session'}_${new Date().toISOString().split('T')[0]}.json`, exportData);
          addToast("Đã xuất dữ liệu thành công", 'success');
      } catch (e: any) {
          addToast(`Lỗi xuất dữ liệu: ${e.message}`, 'error');
      }
  };

  const handleImportSession = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      if (files.length > 0 || storyInfo.title) {
        if (!confirm("CẢNH BÁO: Nhập dữ liệu mới sẽ GHI ĐÈ toàn bộ phiên làm việc hiện tại. Bạn có chắc chắn không?")) {
            e.target.value = '';
            return;
        }
      }

      try {
          const content = await readFileAsText(file);
          const data = JSON.parse(content);
          
          if (!Array.isArray(data.files) || !data.storyInfo) {
              throw new Error("File không hợp lệ hoặc bị lỗi.");
          }

          // FIX: Merge with default to handle missing fields
          const mergedStoryInfo: StoryInfo = {
              title: data.storyInfo.title || '',
              author: data.storyInfo.author || '',
              languages: data.storyInfo.languages || ['Convert thô'],
              genres: data.storyInfo.genres || ['Tiên Hiệp'],
              mcPersonality: data.storyInfo.mcPersonality || [],
              worldSetting: data.storyInfo.worldSetting || [],
              sectFlow: data.storyInfo.sectFlow || [],
              contextNotes: data.storyInfo.contextNotes || ''
          };

          setFiles(data.files);
          setStoryInfo(mergedStoryInfo);
          
          if (data.promptTemplate) setPromptTemplate(data.promptTemplate);
          if (data.additionalDictionary) setAdditionalDictionary(data.additionalDictionary);
          if (data.autoSaveInterval) setAutoSaveInterval(data.autoSaveInterval);
          if (data.modelConfigs) {
               const validConfigs = MODEL_CONFIGS.map(defaultCfg => {
                  const saved = data.modelConfigs.find((m: any) => m.id === defaultCfg.id);
                  return saved ? { ...defaultCfg, ...saved } : defaultCfg;
              });
              setModelConfigs(validConfigs);
          } else {
               setModelConfigs(MODEL_CONFIGS);
          }

          // Update enabled models safely
          if (data.enabledModels) {
              const validIds = MODEL_CONFIGS.map(m => m.id);
              const validEnabled = data.enabledModels.filter((id: string) => validIds.includes(id));
              setEnabledModels(validEnabled.length > 0 ? validEnabled : validIds);
          }
          
          // Force immediate save to storage
           const dataToSave = {
              ...data,
              storyInfo: mergedStoryInfo,
              files: data.files,
              lastSaved: new Date().toISOString()
          };
          await saveToStorage(STORAGE_KEY, dataToSave);

          addToast(`Đã khôi phục ${data.files.length} file từ bản sao lưu.`, 'success');
      } catch (err: any) {
          addToast(`Lỗi nhập dữ liệu: ${err.message}`, 'error');
      } finally {
          e.target.value = '';
      }
  };

  const effectiveDictionary = useMemo(() => {
    if (additionalDictionary && additionalDictionary.trim().length > 0) {
      return DEFAULT_DICTIONARY + '\n' + additionalDictionary;
    }
    return DEFAULT_DICTIONARY;
  }, [additionalDictionary]);

  const stats = useMemo(() => {
    return {
      total: files.length,
      completed: files.filter(f => f.status === FileStatus.COMPLETED).length,
      failed: files.filter(f => f.status === FileStatus.ERROR).length,
      pending: files.filter(f => f.status === FileStatus.IDLE).length,
      processing: files.filter(f => f.status === FileStatus.PROCESSING || f.status === FileStatus.REPAIRING).length,
      // Add count of completed files that still have raw characters
      rawRemaining: files.filter(f => f.status === FileStatus.COMPLETED && f.remainingRawCharCount > 0).length
    };
  }, [files]);

  const progressPercentage = useMemo(() => {
    if (files.length === 0) return 0;
    return Math.round((stats.completed / files.length) * 100);
  }, [stats, files.length]);

  // ... (ACTIONS: handleQuickParse, handleOptimizePrompt, handleAnalyzeContext, etc. remain unchanged)
  const handleQuickParse = () => {
    if (!quickInput.trim()) return;
    
    const items = quickInput.split(/[,;\n]+/).map(s => s.trim()).filter(s => s);
    const newGenres = [...storyInfo.genres];
    const newPersonalities = [...storyInfo.mcPersonality];
    const newSettings = [...storyInfo.worldSetting];
    const newFlows = [...storyInfo.sectFlow];

    let addedCount = 0;

    items.forEach(item => {
        const lowerItem = item.toLowerCase();
        if (AVAILABLE_PERSONALITIES.some(p => p.toLowerCase().includes(lowerItem))) {
             if (!newPersonalities.includes(item)) newPersonalities.push(item);
        } else if (AVAILABLE_SETTINGS.some(s => s.toLowerCase().includes(lowerItem))) {
             if (!newSettings.includes(item)) newSettings.push(item);
        } else if (AVAILABLE_FLOWS.some(f => f.toLowerCase().includes(lowerItem))) {
             if (!newFlows.includes(item)) newFlows.push(item);
        } else {
             if (!newGenres.includes(item)) newGenres.push(item);
        }
        addedCount++;
    });

    setStoryInfo({
        ...storyInfo,
        genres: newGenres,
        mcPersonality: newPersonalities,
        worldSetting: newSettings,
        sectFlow: newFlows
    });
    setQuickInput('');
    addToast(`Đã thêm ${addedCount} thẻ thông tin`, 'success');
  };

  const handleOptimizePrompt = async () => {
    if (!storyInfo.title && storyInfo.genres.length === 0) { addToast("Vui lòng nhập Tên truyện/Thể loại", 'error'); return; }
    if (isOptimizingPrompt) return;
    setIsOptimizingPrompt(true);
    try {
        const optimized = await optimizePrompt(DEFAULT_PROMPT, storyInfo);
        setPromptTemplate(optimized);
        addToast('Đã tối ưu hóa Prompt', 'success');
    } catch (error: any) { addToast(`Lỗi: ${error.message}`, 'error'); } finally { setIsOptimizingPrompt(false); }
  };

  const handleAnalyzeContext = async () => {
      if (files.length === 0) { addToast("Cần tải file trước", 'error'); return; }
      if (isAnalyzingContext) return;
      setIsAnalyzingContext(true);
      try {
          const glossaryResult = await analyzeStoryContext(files, storyInfo, promptTemplate, effectiveDictionary);
          setAdditionalDictionary(prev => { const prefix = prev.trim() ? "\n\n" : ""; return prev.trim() + prefix + glossaryResult; });
          setStoryInfo(prev => ({ ...prev, contextNotes: prev.contextNotes ? prev.contextNotes + "\n\n" + glossaryResult : glossaryResult }));
          setDictTab('custom');
          addToast("Đã trích xuất thuật ngữ & quan hệ", 'success');
      } catch (error: any) { addToast(`Lỗi phân tích: ${error.message}`, 'error'); } finally { setIsAnalyzingContext(false); }
  };

  const handleContextFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]; if (!file) return;
      try { const content = await readFileAsText(file); setStoryInfo(prev => ({ ...prev, contextNotes: content })); addToast("Đã nhập ngữ cảnh", 'success'); } catch (err) { addToast("Lỗi đọc file", 'error'); }
      e.target.value = '';
  };
  
  const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  
  const sortFiles = (list: FileItem[]) => {
      const re = /(\d+)/;
      return [...list].sort((a, b) => {
          const aParts = a.name.split(re);
          const bParts = b.name.split(re);
          const len = Math.min(aParts.length, bParts.length);
          for (let i = 0; i < len; i++) {
              const aPart = aParts[i];
              const bPart = bParts[i];
              if (aPart === bPart) continue;
              const aNum = parseInt(aPart, 10);
              const bNum = parseInt(bPart, 10);
              if (!isNaN(aNum) && !isNaN(bNum)) return aNum - bNum;
              return aPart.localeCompare(bPart);
          }
          return aParts.length - bParts.length;
      });
  };

  const processFiles = async (fileList: File[]) => {
    if (fileList.length === 0) return;
    addToast(`Đang đọc ${fileList.length} file...`, 'info');

    // Sort files naturally by name before processing to ensure order for batch numbering
    const sortedFileList = [...fileList].sort((a, b) => 
        a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );

    const processedNewFiles: FileItem[] = [];
    let updatedStoryInfo = { ...storyInfo };
    let infoFound = false;
    let txtDocIndex = 1; // Counter for numbering non-archive files in this batch

    for (const file of sortedFileList) {
      if (file.name.endsWith('.zip')) {
        try {
            const nameParts = file.name.replace(/\.zip$/i, '').split('_');
            if (nameParts.length >= 2 && !updatedStoryInfo.title) {
                 updatedStoryInfo.title = nameParts[0].trim();
                 updatedStoryInfo.author = nameParts[1].trim();
                 infoFound = true;
            }
            const extractedFiles = await unzipFiles(file);
            processedNewFiles.push(...extractedFiles);
        } catch (e) { addToast(`Lỗi ZIP: ${file.name}`, 'error'); }
      } else if (file.name.endsWith('.epub')) {
        try {
          const result = await parseEpub(file);
          processedNewFiles.push(...result.files);
          if (result.info.title && !updatedStoryInfo.title) { updatedStoryInfo.title = result.info.title; infoFound = true; }
          if (result.info.author && !updatedStoryInfo.author) { updatedStoryInfo.author = result.info.author; infoFound = true; }
          if (result.coverBlob) { setCoverImage(new File([result.coverBlob], "cover.jpg", { type: result.coverBlob.type })); }
        } catch (e: any) { addToast(`Lỗi EPUB: ${e.message}`, 'error'); }
      } else if (file.name.endsWith('.docx') || file.name.endsWith('.doc')) {
           try {
               const content = await parseDocx(file);
               if (content.length > 20000) {
                   setSplitterModal({ isOpen: true, content, name: file.name });
                   return; 
               } else {
                    const paddedName = `[${String(txtDocIndex++).padStart(6, '0')}] ${file.name}`;
                    processedNewFiles.push({
                         id: crypto.randomUUID(),
                         name: paddedName,
                         content: content,
                         translatedContent: null,
                         status: FileStatus.IDLE,
                         retryCount: 0,
                         originalCharCount: content.length,
                         remainingRawCharCount: 0,
                     });
               }
           } catch(e: any) { addToast(`Lỗi DOCX: ${e.message}`, 'error'); }
      } else if (file.name.endsWith('.txt')) {
         const content = await readFileAsText(file);
         if (content.length > 50000) {
             setSplitterModal({ isOpen: true, content, name: file.name });
             return;
         }

         const paddedName = `[${String(txtDocIndex++).padStart(6, '0')}] ${file.name}`;
         processedNewFiles.push({
             id: crypto.randomUUID(),
             name: paddedName,
             content: content,
             translatedContent: null,
             status: FileStatus.IDLE,
             retryCount: 0,
             originalCharCount: content.length,
             remainingRawCharCount: 0,
         });
      }
    }

    if (processedNewFiles.length === 0) return;

    if (stateRef.current.files.length > 0) {
        setImportModal({ 
            isOpen: true, 
            pendingFiles: processedNewFiles,
            tempInfo: infoFound ? updatedStoryInfo : null
        });
    } else {
        const sorted = sortFiles(processedNewFiles);
        setFiles(sorted);
        if (infoFound) setStoryInfo(updatedStoryInfo);
        addToast(`Đã thêm ${processedNewFiles.length} file`, 'success');
    }
  };
  
  // ... (handleSplitConfirm, handleImportAppend, handleImportOverwrite, requestResetApp, performResetApp, requestDeleteAll, etc.)
  const handleSplitConfirm = (splitFiles: FileItem[]) => {
      setSplitterModal({ isOpen: false, content: '', name: '' });
      if (splitFiles.length === 0) {
          addToast("Không tách được chương nào", 'error');
          return;
      }
      
      if (stateRef.current.files.length > 0) {
        setImportModal({ 
            isOpen: true, 
            pendingFiles: splitFiles,
            tempInfo: null
        });
      } else {
        setFiles(splitFiles); // Usually already sorted by index
        addToast(`Đã tách thành ${splitFiles.length} chương`, 'success');
      }
  };

  const handleImportAppend = () => {
      const merged = [...files, ...importModal.pendingFiles];
      setFiles(sortFiles(merged));
      setImportModal({ isOpen: false, pendingFiles: [] });
      addToast(`Đã thêm nối tiếp ${importModal.pendingFiles.length} file`, 'success');
  };

  const handleImportOverwrite = () => {
      setFiles(sortFiles(importModal.pendingFiles));
      if (importModal.tempInfo) {
          setStoryInfo({
              ...importModal.tempInfo,
              languages: ['Convert thô'],
              genres: ['Tiên Hiệp'],
              mcPersonality: [], 
              worldSetting: [], 
              sectFlow: [], 
              contextNotes: ''
          });
          setAdditionalDictionary('');
          setCoverImage(null);
      }
      setImportModal({ isOpen: false, pendingFiles: [] });
      addToast(`Đã tạo truyện mới với ${importModal.pendingFiles.length} file`, 'success');
  };

  // --- PASTE CONTENT HANDLER ---
  const handlePasteConfirm = (title: string, content: string) => {
      const contentLen = content.length;
      if (contentLen > 50000) {
          setSplitterModal({ 
              isOpen: true, 
              content: content, 
              name: title || "Truyện dán" 
          });
          return;
      }
      
      const paddedTitle = `[${String(files.length + 1).padStart(6, '0')}] ${title || `Chương ${files.length + 1}`}`;

      const newFile: FileItem = {
          id: crypto.randomUUID(),
          name: paddedTitle,
          content: content,
          translatedContent: null,
          status: FileStatus.IDLE,
          retryCount: 0,
          originalCharCount: contentLen,
          remainingRawCharCount: 0
      };

      if (files.length > 0) {
          setImportModal({
              isOpen: true,
              pendingFiles: [newFile],
              tempInfo: null
          });
      } else {
          setFiles([newFile]);
          addToast("Đã thêm nội dung", "success");
      }
  };

  // --- RESET STUCK FILES HANDLER ---
  const handleResetStuck = () => {
      setFiles(prev => prev.map(f => 
          (f.status === FileStatus.PROCESSING || f.status === FileStatus.REPAIRING)
          ? { ...f, status: FileStatus.IDLE, usedModel: undefined }
          : f
      ));
      setIsProcessing(false);
      setIsSmartAutoMode(false);
      setActiveBatches(0);
      setProcessingQueue([]);
      addToast("Đã reset trạng thái các file bị treo", "success");
  };

  const requestResetApp = () => {
      setConfirmModal({
          isOpen: true,
          title: 'Reset Toàn Bộ Dữ Liệu?',
          message: 'Hành động này sẽ xóa sạch file, cấu hình, và lịch sử dịch. Không thể khôi phục.',
          isDanger: true,
          confirmText: 'Xóa Sạch',
          onConfirm: performResetApp
      });
  };

  const performResetApp = async () => {
      isResettingRef.current = true;
      setConfirmModal(prev => ({ ...prev, isOpen: false }));
      try {
          addToast("Đang xóa dữ liệu...", "info");
          setFiles([]);
          setSelectedFiles(new Set());
          setStoryInfo({ title: '', author: '', languages: ['Convert thô'], genres: ['Tiên Hiệp'], mcPersonality: [], worldSetting: [], sectFlow: [], contextNotes: '' });
          setAdditionalDictionary('');
          quotaManager.reset();
          await clearDatabase();
          localStorage.clear(); 
          addToast("Hoàn tất. Đang tải lại...", "success");
          setTimeout(() => window.location.reload(), 500);
      } catch (e) {
          console.error(e);
          window.location.reload();
      }
  };

  const requestDeleteAll = () => {
      setConfirmModal({
          isOpen: true,
          title: 'Xóa Tất Cả File?',
          message: `Bạn có chắc chắn muốn xóa ${files.length} chương truyện không?`,
          isDanger: true,
          confirmText: 'Xóa Hết',
          onConfirm: () => {
              setFiles([]);
              setSelectedFiles(new Set());
              setConfirmModal(prev => ({ ...prev, isOpen: false }));
              addToast("Đã xóa danh sách file", "success");
          }
      });
  };

  const handleSmartDelete = () => {
      if (selectedFiles.size > 0) {
          setConfirmModal({
              isOpen: true,
              title: `Xóa ${selectedFiles.size} chương đã chọn?`,
              message: 'Hành động này sẽ xóa các chương bạn đã chọn khỏi danh sách làm việc.',
              isDanger: true,
              confirmText: 'Xóa Đã Chọn',
              onConfirm: () => {
                  setFiles(prev => prev.filter(f => !selectedFiles.has(f.id)));
                  setSelectedFiles(new Set());
                  setConfirmModal(prev => ({...prev, isOpen: false}));
                  addToast(`Đã xóa ${selectedFiles.size} file`, 'success');
              }
          });
      } else {
          requestDeleteAll(); // Fallback to delete all logic
      }
  };

  const handleDownloadSelected = () => {
      if (selectedFiles.size === 0) {
          addToast("Vui lòng chọn ít nhất 1 file", 'error');
          return;
      }
      const selectedList = files.filter(f => selectedFiles.has(f.id));
      const completedList = selectedList.filter(f => f.status === FileStatus.COMPLETED);
      
      if (completedList.length === 0) {
          addToast("Các file đã chọn chưa hoàn thành dịch", 'error');
          return;
      }

      const content = createMergedFile(selectedList); // Utilizes existing merge logic which checks for COMPLETED
      if (!content) {
          addToast("Nội dung rỗng", 'error');
          return;
      }
      
      const fileName = selectedList.length === 1 
          ? `${selectedList[0].name}.txt` 
          : `${storyInfo.title || 'Selected_Chapters'}_Merged.txt`;
          
      downloadTextFile(fileName, content);
      addToast(`Đã tải xuống ${completedList.length} chương đã chọn`, 'success');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => { if (e.target.files) processFiles(Array.from(e.target.files)); e.target.value = ''; };
  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(false); };
  const handleDrop = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(false); if (e.dataTransfer.files) processFiles(Array.from(e.dataTransfer.files)); };
  
  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => { if (e.target.files?.[0]) setCoverImage(e.target.files[0]); };
  const handlePromptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; if(f) try { setPromptTemplate(await readFileAsText(f)); addToast('Đã tải prompt', 'success'); } catch(err){ addToast("Lỗi file", 'error'); } e.target.value = ''; };
  const handleDictionaryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files; if (!files || files.length === 0) return;
    let combined = ""; for (let i = 0; i < files.length; i++) combined += (await readFileAsText(files[i])) + "\n";
    setAdditionalDictionary(prev => (prev ? prev + '\n' + combined : combined).trim());
    setDictTab('custom'); addToast('Đã thêm từ điển', 'success'); e.target.value = '';
  };
  
  const resetPrompt = () => { if (confirm("Khôi phục Prompt?")) setPromptTemplate(""); };
  const formatNumber = (num: number) => new Intl.NumberFormat('vi-VN').format(num);

  const toggleModel = (modelId: string) => {
      setEnabledModels(prev => prev.includes(modelId) ? (prev.length === 1 ? prev : prev.filter(id => id !== modelId)) : [...prev, modelId]);
  };

  // NEW: Manual Quota Reset Handler
  const handleManualResetQuota = () => {
    setConfirmModal({
        isOpen: true,
        title: 'Reset Bộ Đếm Quota (RPD)?',
        message: 'Hành động này sẽ đặt lại bộ đếm lượt dùng hôm nay về 0 cho TẤT CẢ model.\n\nLƯU Ý: Chỉ thực hiện khi bạn chắc chắn Google đã reset quota (thường là 14h-15h chiều VN) mà App chưa tự cập nhật.',
        isDanger: false, // Not dangerous like deleting data, just a counter reset
        confirmText: 'Xác Nhận Reset',
        onConfirm: () => {
            quotaManager.resetDailyQuotas();
            addToast("Đã reset bộ đếm giới hạn ngày thành công.", "success");
            setConfirmModal(prev => ({ ...prev, isOpen: false }));
        }
    });
  };

  // NEW: Test AI Connection
  const handleTestModel = async (modelId: string) => {
      if (testingModelId) return;
      setTestingModelId(modelId);
      try {
          const result = await testModelConnection(modelId);
          addToast(result.message, result.success ? 'success' : 'error');
      } catch (e: any) {
          addToast(`Lỗi test: ${e.message}`, 'error');
      } finally {
          setTestingModelId(null);
      }
  };

  // ... (Translation and Repair logic) ...
  // [Code omitted for handleRetranslateConfirm, processBatch, useEffect, executeProcessing, runSmartAutomation, handleFixRemainingRaw, handleStartButton, handleDownloadMerged, handleDownloadRaw, executeDownloadEpub, handleSkipSmartStart, handleSmartStartRun, handleRetryAllFailed, stopProcessing, handleRemoveFile, handleSelectFile, selectAll, handleRangeSelect, openEditor, saveEditor, copyToClipboard, retrySingleFile, requestRetranslateSingle, addCharacter, removeCharacter, saveContextFromBuilder, handleFindReplace, handleSyncScroll, handleSelection, addToGlossary, errorFile, editingFile]
  
  // --- RETRANSLATE LOGIC ---
  const handleRetranslateConfirm = (keepOld: boolean) => {
      const selectedIds = Array.from(selectedFiles);
      if (selectedIds.length === 0) return;

      setFiles(prev => prev.map(f => {
          if (selectedFiles.has(f.id)) {
              return {
                  ...f,
                  status: FileStatus.IDLE,
                  // If keepOld is true, we KEEP the translatedContent so it displays while waiting
                  // If false, we clear it.
                  translatedContent: keepOld ? f.translatedContent : null,
                  remainingRawCharCount: keepOld ? f.remainingRawCharCount : 0,
                  errorMessage: undefined,
                  retryCount: 0,
                  usedModel: undefined
              };
          }
          return f;
      }));

      // Add to queue
      setProcessingQueue(prev => {
          const newQueue = [...prev];
          selectedIds.forEach(id => {
              if (!newQueue.includes(id)) newQueue.push(id);
          });
          return newQueue;
      });

      setShowRetranslateModal(false);
      setIsProcessing(true);
      if (!startTime) setStartTime(Date.now());
      setEndTime(null);
      addToast(`Đã thêm ${selectedIds.length} file vào hàng đợi dịch lại`, 'info');
  };

  const processBatch = useCallback(async (batchFiles: FileItem[]) => {
      const batchIds = new Set(batchFiles.map(f => f.id));
      setFiles(prev => prev.map(f => batchIds.has(f.id) ? { ...f, status: FileStatus.PROCESSING, errorMessage: undefined } : f));

      const promptToUse = promptTemplate && promptTemplate.trim().length > 0 ? promptTemplate : DEFAULT_PROMPT;
      const currentBatchContext = lastContextRef.current;

      try {
          // === SPRINT 3: B6 — Translation Cache Check ===
          let filesToTranslate = [...batchFiles];
          const cachedHits = new Map<string, { text: string; model: string }>();

          if (isCacheEnabled) {
              for (const file of batchFiles) {
                  try {
                      const hash = await generateContentHash(file.content, promptToUse, effectiveDictionary);
                      const cached = await getCachedTranslation(hash);
                      if (cached && cached.text) {
                          cachedHits.set(file.id, cached);
                      }
                  } catch {}
              }
          }

          if (cachedHits.size > 0) {
              setCacheHitCount(prev => prev + cachedHits.size);
              filesToTranslate = batchFiles.filter(f => !cachedHits.has(f.id));

              // Cập nhật các file trúng cache ngay lập tức (0 token, 0ms latency)
              setFiles(prev => prev.map(f => {
                  if (cachedHits.has(f.id)) {
                      const cached = cachedHits.get(f.id)!;
                      const cleaned = postProcessVietnamese(cached.text);
                      const rawCount = countForeignChars(cleaned);
                      return {
                          ...f,
                          status: FileStatus.COMPLETED,
                          translatedContent: cleaned,
                          remainingRawCharCount: rawCount,
                          usedModel: `${cached.model} (Cache)`
                      };
                  }
                  return f;
              }));
          }

          // Nếu toàn bộ file trong batch đã có trong cache thì hoàn thành luôn
          if (filesToTranslate.length === 0) {
              setActiveBatches(prev => Math.max(0, prev - 1));
              return;
          }

          const inputData = filesToTranslate.map(f => ({ id: f.id, content: f.content }));
          const { results, model } = await translateBatch(
              inputData,
              promptToUse,
              effectiveDictionary,
              storyInfo.contextNotes || "",
              stateRef.current.enabledModels,
              currentBatchContext
          );

          // === SPRINT 3: A5 — Chế Độ 2-Pass Translation (Pass 2 Biên Tập Bằng Pro Model) ===
          if (isTwoPassMode) {
              for (const file of filesToTranslate) {
                  const draft = results.get(file.id);
                  if (draft && draft.length > 50) {
                      try {
                          const refined = await refineTranslationPass(
                              file.content,
                              draft,
                              promptToUse,
                              effectiveDictionary,
                              storyInfo.contextNotes || "",
                              stateRef.current.enabledModels
                          );
                          if (refined.text) {
                              results.set(file.id, refined.text);
                          }
                      } catch (e: any) {
                          console.warn(`[2-Pass] Refine failed for ${file.id}:`, e.message);
                      }
                  }
              }
          }

          // === SPRINT 2: A1 — Rolling Memory (Bộ nhớ tóm tắt liên chương) ===
          if (filesToTranslate.length > 0) {
              const translatedTexts = filesToTranslate
                .map(f => results.get(f.id))
                .filter((t): t is string => !!t && t.length > 50);

              if (translatedTexts.length > 0) {
                  // Gọi async tóm tắt ngắn gọn mạch truyện từ AI
                  summarizeBatchContext(translatedTexts, storyInfo.title, stateRef.current.enabledModels)
                    .then(summary => {
                        if (summary) {
                            lastContextRef.current = `[TÓM TẮT DIỄN BIẾN CHƯƠNG TRƯỚC]:\n${summary}`;
                        } else {
                            const lastContent = translatedTexts[translatedTexts.length - 1];
                            lastContextRef.current = lastContent.substring(Math.max(0, lastContent.length - 800));
                        }
                    })
                    .catch(() => {
                        const lastContent = translatedTexts[translatedTexts.length - 1];
                        lastContextRef.current = lastContent.substring(Math.max(0, lastContent.length - 800));
                    });

                  // === SPRINT 3: A2 — Dynamic Glossary Learning (Trích xuất thuật ngữ mới) ===
                  const sampleFile = filesToTranslate[0];
                  const sampleTrans = results.get(sampleFile.id);
                  if (sampleFile && sampleTrans) {
                      extractGlossaryTerms(sampleFile.content, sampleTrans, effectiveDictionary, stateRef.current.enabledModels)
                        .then(newTerms => {
                            if (newTerms && newTerms.length > 0) {
                                setDiscoveredTerms(prev => {
                                    const existingKeys = new Set(prev.map(p => p.raw));
                                    const filtered = newTerms.filter(t => !existingKeys.has(t.raw));
                                    return [...prev, ...filtered];
                                });
                            }
                        })
                        .catch(() => {});
                  }
              }
          }

          setFiles(prev => prev.map(f => {
              if (batchIds.has(f.id)) {
                  const translated = results.get(f.id);
                  if (translated) {
                      const ratio = translated.length / Math.max(1, f.originalCharCount);
                      if (ratio < MIN_TRANSLATION_RATIO) {
                          return {
                              ...f,
                              status: FileStatus.ERROR,
                              errorMessage: `Lỗi: Nội dung dịch quá ngắn.`,
                              retryCount: f.retryCount + 1, 
                              usedModel: model
                          };
                      }
                      // === SPRINT 1: A4 — Post-process bản dịch ===
                      const cleaned = postProcessVietnamese(translated);
                      const rawCount = countForeignChars(cleaned);

                      // === SPRINT 3: B6 — Lưu vào Translation Cache ===
                      if (isCacheEnabled) {
                          generateContentHash(f.content, promptToUse, effectiveDictionary)
                            .then(hash => setCachedTranslation(hash, cleaned, model))
                            .catch(() => {});
                      }

                      // === SPRINT 1: B1 — Ghi nhận chars đã dịch để tính speed ===
                      const charsAdded = f.originalCharCount;
                      translatedCharsRef.current += charsAdded;
                      speedSamplesRef.current.push({ time: Date.now(), chars: charsAdded });
                      const cutoff = Date.now() - 300000;
                      speedSamplesRef.current = speedSamplesRef.current.filter(s => s.time > cutoff);
                      setTranslatedCharsTotal(translatedCharsRef.current);

                      return {
                          ...f,
                          status: FileStatus.COMPLETED,
                          translatedContent: cleaned,
                          remainingRawCharCount: rawCount,
                          usedModel: isTwoPassMode ? `${model} (2-Pass)` : model
                      };
                  } else if (!cachedHits.has(f.id)) {
                      return { ...f, status: FileStatus.ERROR, errorMessage: "Lỗi Batch", retryCount: f.retryCount + 1 };
                  }
              }
              return f;
          }));

      } catch (err: any) {
          setFiles(prev => prev.map(f => batchIds.has(f.id) ? { ...f, status: FileStatus.ERROR, errorMessage: err.message, retryCount: f.retryCount + 1 } : f));
      } finally {
          setActiveBatches(prev => Math.max(0, prev - 1));
      }
  }, [promptTemplate, effectiveDictionary, storyInfo.contextNotes, isCacheEnabled, isTwoPassMode]);

  useEffect(() => {
    if (!isProcessing) return;
    
    // HARD STOP if all models depleted
    if (!quotaManager.hasAvailableModels(stateRef.current.enabledModels)) {
        setIsProcessing(false);
        setIsSmartAutoMode(false);
        addToast("Tất cả Model đã hết Quota. Đã dừng quy trình.", "error");
        saveSession();
        setEndTime(Date.now());
        setProcessingQueue([]);
        return;
    }

    // === SPRINT 1: B1 — Adaptive Concurrency ===
    const currentConcurrency = getAdaptiveConcurrency();

    if (activeBatches < currentConcurrency && processingQueue.length > 0) {
        const nextBatch: string[] = [];
        let currentBatchChars = 0;
        
        // Determine Batch Limit based on Language
        // Raw languages (Chinese, Japanese, Korean) have high token density -> Lower char limit
        const isHighDensity = storyInfo.languages.some(lang => 
            ['Tiếng Trung', 'Tiếng Nhật', 'Tiếng Hàn'].includes(lang)
        );
        const currentBatchLimit = isHighDensity ? BATCH_LIMIT_CJK : BATCH_LIMIT_LATIN;
        
        for (let i = 0; i < processingQueue.length; i++) {
            if (nextBatch.length >= BATCH_FILE_LIMIT) break;
            const fileId = processingQueue[i];
            const file = files.find(f => f.id === fileId);
            if (file) {
                // If a single file exceeds limit, force process it alone
                if (file.content.length > currentBatchLimit && nextBatch.length === 0) { nextBatch.push(fileId); break; }
                
                // If adding this file exceeds limit, stop batching
                if (currentBatchChars + file.content.length > currentBatchLimit) break;
                
                nextBatch.push(fileId);
                currentBatchChars += file.content.length;
            }
        }

        if (nextBatch.length > 0) {
            const remainingQueue = processingQueue.slice(nextBatch.length);
            setProcessingQueue(remainingQueue);
            setActiveBatches(prev => prev + 1);
            const batchFiles = files.filter(f => nextBatch.includes(f.id));
            processBatch(batchFiles);
        }

    } else if (processingQueue.length === 0 && activeBatches === 0) {
        // --- QUEUE EMPTY: AUTO CHAIN LOGIC ---
        if (isSmartAutoMode) {
            // STEP 2: AUTO RETRY ERRORS
            const failedFiles = files.filter(f => f.status === FileStatus.ERROR && f.retryCount < 3); // Limit retry loops
            if (failedFiles.length > 0) {
                addToast(`Smart Auto: Tự động thử lại ${failedFiles.length} file lỗi...`, 'info');
                setFiles(prev => prev.map(f => f.status === FileStatus.ERROR ? { ...f, status: FileStatus.IDLE, errorMessage: undefined } : f));
                setProcessingQueue(failedFiles.map(f => f.id));
                return; // Continue processing loop
            }

            // STEP 3: AUTO RE-TRANSLATE BAD RESULTS (High Raw Count)
            const heavyRawFiles = files.filter(f => 
                f.status === FileStatus.COMPLETED && 
                f.remainingRawCharCount > 100 &&
                f.retryCount < 2 // Limit loop
            );
            if (heavyRawFiles.length > 0) {
                addToast(`Smart Auto: Dịch lại ${heavyRawFiles.length} file chất lượng thấp...`, 'info');
                setFiles(prev => prev.map(f => heavyRawFiles.some(hr => hr.id === f.id) ? {
                    ...f,
                    status: FileStatus.IDLE,
                    translatedContent: null,
                    remainingRawCharCount: 0,
                    errorMessage: undefined,
                    retryCount: f.retryCount + 1
                } : f));
                setProcessingQueue(heavyRawFiles.map(f => f.id));
                return; // Continue processing loop
            }

            // STEP 4: SMART FIX (Low Raw Count)
            const fixTargets = files.filter(f => f.status === FileStatus.COMPLETED && f.remainingRawCharCount > 0);
            if (fixTargets.length > 0) {
                // If we have minor fixes, execute them. 
                // Note: handleFixRemainingRaw is async, but we can't await it easily inside useEffect.
                // We'll call it, and it will manage its own loading state.
                // However, handleFixRemainingRaw sets isProcessing to true/false itself.
                // To avoid conflict, we turn off SmartMode here, and let handleFixRemainingRaw take over the UI state.
                setIsSmartAutoMode(false); 
                handleFixRemainingRaw(); 
                return;
            }
        }

        // --- FINAL STOP ---
        setIsProcessing(false);
        setIsSmartAutoMode(false);
        setEndTime(Date.now());
        addToast('Hoàn tất toàn bộ quy trình.', 'success');
        lastContextRef.current = ""; // Reset context after full run
    }
  }, [isProcessing, processingQueue, activeBatches, files, processBatch, saveSession, isSmartAutoMode, storyInfo.languages]);

  const executeProcessing = () => {
    let candidates = selectedFiles.size > 0 ? files.filter(f => selectedFiles.has(f.id)) : files;
    if (candidates.length === 0) return;
    const filesToQueue = candidates.filter(f => f.status === FileStatus.IDLE || f.status === FileStatus.ERROR);
    if (filesToQueue.length === 0) { addToast("Đã xong.", 'info'); return; }
    
    // Reset context tracking for new run
    lastContextRef.current = "";
    
    setProcessingQueue(filesToQueue.map(f => f.id));
    setFiles(prev => prev.map(f => (filesToQueue.some(q => q.id === f.id) && f.status === FileStatus.ERROR) ? { ...f, status: FileStatus.IDLE, retryCount: 0 } : f));
    setStartTime(Date.now()); setEndTime(null); setIsProcessing(true); setActiveBatches(0);
    addToast(`Bắt đầu dịch ${filesToQueue.length} file`, 'info');
  };

  // --- NEW FEATURE: Smart Automation (3-Steps) ---
  const runSmartAutomation = async () => {
      // 1. Retry Errors
      const failedFiles = files.filter(f => f.status === FileStatus.ERROR);
      if (failedFiles.length > 0) {
          addToast(`Bước 1: Tự động thử lại ${failedFiles.length} lỗi...`, 'info');
          setFiles(prev => prev.map(f => f.status === FileStatus.ERROR ? { ...f, status: FileStatus.IDLE, errorMessage: undefined, retryCount: 0 } : f));
          const failedIds = failedFiles.map(f => f.id);
          setProcessingQueue(prev => [...prev, ...failedIds]); // Add to end of current queue
          setIsProcessing(true);
      }

      // 2. Identify "Badly Translated" files (> 100 raw chars) and Re-queue them for translation
      // IMPORTANT: We only do this if they are NOT already in the queue or processing
      const heavyRawFiles = files.filter(f => 
          f.status === FileStatus.COMPLETED && 
          f.remainingRawCharCount > 100 &&
          !processingQueue.includes(f.id)
      );

      if (heavyRawFiles.length > 0) {
          addToast(`Bước 2: Dịch lại ${heavyRawFiles.length} file còn nhiều lỗi...`, 'info');
          setFiles(prev => prev.map(f => heavyRawFiles.some(hr => hr.id === f.id) ? {
              ...f,
              status: FileStatus.IDLE, // Reset to IDLE to force re-translation
              translatedContent: null, // Clear old content
              remainingRawCharCount: 0,
              errorMessage: undefined,
              retryCount: 0
          } : f));
          const heavyIds = heavyRawFiles.map(f => f.id);
          setProcessingQueue(prev => [...prev, ...heavyIds]);
          setIsProcessing(true);
      }

      // 3. Smart Fix for minor issues (Pro Fix)
      // We can't queue this in the translation queue easily because it uses a different function.
      // We will trigger this manually or wait until processing is idle.
      // For now, let's notify the user about Step 3 or run it if no translation queue.
      
      if (!isProcessing && failedFiles.length === 0 && heavyRawFiles.length === 0) {
          // If nothing to translate, run fix immediately
          handleFixRemainingRaw();
      } else {
          // Enable Smart Mode so Step 3 runs automatically when queue finishes
          setIsSmartAutoMode(true);
          addToast("Smart Auto: Đã kích hoạt. Sẽ tự động Fix lỗi sau khi dịch xong.", 'success');
      }
  };

  const handleFixRemainingRaw = async () => {
      const targets = files.filter(f => f.status === FileStatus.COMPLETED && f.remainingRawCharCount > 0);
      if (targets.length === 0) {
          addToast("Không có file nào cần sửa", 'info');
          return;
      }

      setIsProcessing(true); 
      addToast(`Bước 3: Sửa ${targets.length} file (Pro Fix)...`, 'info');

      for (const file of targets) {
          setFiles(prev => prev.map(f => f.id === file.id ? { ...f, status: FileStatus.REPAIRING } : f));

          try {
              if (file.translatedContent) {
                  const badLines = findLinesWithForeignChars(file.translatedContent);
                  if (badLines.length > 0) {
                      const fixes = await repairTranslations(
                          badLines, 
                          effectiveDictionary, 
                          true // Enable High Quality (Pro models)
                      );
                      
                      if (fixes.length > 0) {
                          const newContent = mergeFixedLines(file.translatedContent, fixes);
                          const remainingRaw = countForeignChars(newContent);
                          
                          setFiles(prev => prev.map(f => f.id === file.id ? { 
                              ...f, 
                              status: FileStatus.COMPLETED, 
                              translatedContent: newContent,
                              remainingRawCharCount: remainingRaw
                          } : f));
                      } else {
                          setFiles(prev => prev.map(f => f.id === file.id ? { ...f, status: FileStatus.COMPLETED } : f));
                      }
                  } else {
                      setFiles(prev => prev.map(f => f.id === file.id ? { ...f, status: FileStatus.COMPLETED, remainingRawCharCount: 0 } : f));
                  }
              }
          } catch (e: any) {
              console.error("Fix raw failed:", e);
              addToast(`Lỗi sửa file ${file.name}: ${e.message}`, 'error');
              setFiles(prev => prev.map(f => f.id === file.id ? { ...f, status: FileStatus.COMPLETED } : f));
          }
      }

      setIsProcessing(false);
      addToast("Hoàn tất quy trình Sửa & Polish", 'success');
  };

  const handleStartButton = () => {
      if (files.length === 0) { addToast("Chưa có file", 'error'); return; }
      const hasStoryDetails = storyInfo.title && storyInfo.genres.length > 0;
      const hasContext = additionalDictionary.trim().length > 0 || (storyInfo.contextNotes && storyInfo.contextNotes.trim().length > 0);
      
      // Smart Start Trigger Condition
      if (!hasStoryDetails || !hasContext) {
          setShowSmartStartModal(true);
      } else {
          executeProcessing();
      }
  };

  const handleDownloadMerged = () => { const content = createMergedFile(files); if(!content) { addToast("Chưa có nội dung", 'error'); return; } downloadTextFile(`${storyInfo.title || 'Merged'}.txt`, content); };
  
  const handleDownloadRaw = async () => {
      if (files.length === 0) {
          addToast("Không có file nào", 'error');
          return;
      }
      try {
          await downloadRawAsZip(files, `${storyInfo.title || 'Raw_Export'}`);
          addToast("Đã tải xuống file ZIP raw", 'success');
      } catch (e: any) {
          addToast(`Lỗi tạo ZIP: ${e.message}`, 'error');
      }
  };

  const executeDownloadEpub = async () => { 
      if (files.filter(f => f.status === FileStatus.COMPLETED).length === 0) { 
          addToast("Cần ít nhất 1 chương xong", 'error'); return; 
      } 
      setIsGeneratingEpub(true); 
      try { 
          const blob = await generateEpub(files, storyInfo, coverImage); 
          downloadEpubFile(`${storyInfo.title || 'Story'}.epub`, blob); 
          setShowEpubModal(false); 
      } catch (e: any) { 
          addToast(e.message, 'error'); 
      } finally { 
          setIsGeneratingEpub(false); 
      }
  };

  const handleSkipSmartStart = () => { setShowSmartStartModal(false); executeProcessing(); };
  
  // Revised Smart Start Logic: Prompt Optimization FIRST, then Analysis using Optimized Prompt
  const handleSmartStartRun = async () => { 
    if (!storyInfo.title) { addToast("Vui lòng nhập tên truyện", 'error'); return; }
    try {
        const isDefaultPrompt = !promptTemplate || promptTemplate.trim() === "" || promptTemplate.trim() === DEFAULT_PROMPT;
        let promptForAnalysis = promptTemplate;
        let newPrompt = promptTemplate;

        // Ensure we fill variables first
        const basicFilled = replacePromptVariables(promptTemplate, storyInfo);

        // OPTIMIZATION LOGIC: Run if checkbox checked OR if it's the default prompt
        if (autoOptimizePrompt) {
            setSmartStartStep('optimizing');
            // We pass DEFAULT_PROMPT if it was a default prompt to let AI see the structure, 
            // otherwise we pass the current prompt (which might be partially custom)
            const inputTemplate = isDefaultPrompt ? DEFAULT_PROMPT : promptTemplate;
            const optimized = await optimizePrompt(inputTemplate, storyInfo);
            
            // Re-apply variables just in case
            const fullyFilled = replacePromptVariables(optimized, storyInfo);
            
            setPromptTemplate(fullyFilled);
            promptForAnalysis = fullyFilled; 
            newPrompt = fullyFilled;
            addToast("Đã thiết kế Prompt chuyên biệt", 'info');
        } else {
            // Just update with variables
            if (basicFilled !== promptTemplate) {
                setPromptTemplate(basicFilled);
                promptForAnalysis = basicFilled;
                newPrompt = basicFilled;
                addToast("Đã cập nhật thông tin vào Prompt", 'info');
            }
        }
        
        // Step 2: Analyze Context (using the specialized prompt)
        setSmartStartStep('analyzing');
        const glossaryResult = await analyzeStoryContext(files, storyInfo, promptForAnalysis, effectiveDictionary);
        
        // Calculate new values for saving
        const currentDict = additionalDictionary || "";
        const prefix = currentDict.trim() ? "\n\n" : "";
        const newFullDictionary = currentDict.trim() + prefix + glossaryResult;
        
        const newContextNotesEntry = storyInfo.contextNotes ? "\n\n" + glossaryResult : glossaryResult;
        const newStoryInfo = { ...storyInfo, contextNotes: (storyInfo.contextNotes || "") + newContextNotesEntry };

        // Update State
        setAdditionalDictionary(prev => { const p = prev.trim() ? "\n\n" : ""; return prev.trim() + p + glossaryResult; });
        setStoryInfo(prev => ({ ...prev, contextNotes: prev.contextNotes ? prev.contextNotes + "\n\n" + glossaryResult : glossaryResult }));
        setDictTab('custom');
        
        // --- CRITICAL: IMMEDIATE SAVE ---
        // Construct the save object manually because state updates are async
        const dataToSave = {
            ...stateRef.current,
            promptTemplate: newPrompt,
            additionalDictionary: newFullDictionary,
            storyInfo: newStoryInfo,
            lastSaved: new Date().toISOString()
        };
        await saveToStorage(STORAGE_KEY, dataToSave);
        setLastSaved(new Date());
        // --------------------------------

        // VISUAL FEEDBACK: Open Settings & Scroll to Prompt
        setShowSettings(true);
        setViewOriginalPrompt(false); // Force editable view
        setTimeout(() => {
            promptRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 300);

        setSmartStartStep('idle');
        setShowSmartStartModal(false);
        addToast("Đã cập nhật Prompt & Ngữ cảnh mới!", 'success');
        
        // ENABLE SMART AUTO MODE BEFORE EXECUTING
        setIsSmartAutoMode(true);
        setTimeout(() => executeProcessing(), 800);
    } catch (e: any) {
        setSmartStartStep('idle');
        addToast(`Lỗi thiết lập thông minh: ${e.message}`, 'error');
    }
  };

  const handleRetryAllFailed = () => {
      const failedFiles = files.filter(f => f.status === FileStatus.ERROR);
      if (failedFiles.length === 0) return;
      setFiles(prev => prev.map(f => f.status === FileStatus.ERROR ? { ...f, status: FileStatus.IDLE, errorMessage: undefined, retryCount: 0 } : f));
      const failedIds = failedFiles.map(f => f.id);
      setProcessingQueue(prev => [...failedIds, ...prev]);
      setIsProcessing(true);
      if (!startTime) setStartTime(Date.now());
      setEndTime(null);
      addToast(`Đã thêm ${failedFiles.length} file lỗi vào hàng đợi`, 'info');
  };
  
  // UPDATED: More robust Stop Processing logic
  const stopProcessing = () => { 
      setIsProcessing(false); 
      setIsSmartAutoMode(false); // Disable smart mode on manual stop
      setProcessingQueue([]); 
      setEndTime(Date.now());
      // Force cleanup of any lingering 'PROCESSING' states
      setFiles(prev => prev.map(f => 
          (f.status === FileStatus.PROCESSING || f.status === FileStatus.REPAIRING)
          ? { ...f, status: FileStatus.IDLE, usedModel: undefined }
          : f
      ));
      setActiveBatches(0);
      addToast('Đã dừng và reset hàng đợi', 'info'); 
  };
  
  const handleRemoveFile = (id: string) => { setFiles(prev => prev.filter(f => f.id !== id)); setSelectedFiles(prev => { const n = new Set(prev); n.delete(id); return n; }); };
  
  const handleSelectFile = (id: string, shiftKey: boolean) => {
    const newSelected = new Set(selectedFiles);
    if (shiftKey && lastSelectedId) {
        const idx1 = files.findIndex(f => f.id === lastSelectedId);
        const idx2 = files.findIndex(f => f.id === id);
        const start = Math.min(idx1, idx2);
        const end = Math.max(idx1, idx2);
        for (let i = start; i <= end; i++) newSelected.add(files[i].id);
    } else {
        if (newSelected.has(id)) newSelected.delete(id); else newSelected.add(id);
        setLastSelectedId(id);
    }
    setSelectedFiles(newSelected);
  };
  const selectAll = () => { if (selectedFiles.size === files.length) setSelectedFiles(new Set()); else setSelectedFiles(new Set(files.map(f => f.id))); };
  
  const handleRangeSelect = () => {
      const start = parseInt(rangeStart);
      const end = parseInt(rangeEnd);
      if (isNaN(start) || isNaN(end) || start < 1 || end < 1 || start > files.length || end > files.length || start > end) {
          addToast(`Vui lòng nhập khoảng hợp lệ (1-${files.length})`, 'error');
          return;
      }
      const newSelected = new Set(selectedFiles);
      for (let i = start - 1; i < end; i++) { if (files[i]) newSelected.add(files[i].id); }
      setSelectedFiles(newSelected);
      addToast(`Đã chọn ${end - start + 1} file`, 'info');
  };
  // === SPRINT 2: C2 — Side-by-side Editor State & Handlers ===
  const [isPolishingInEditor, setIsPolishingInEditor] = useState<boolean>(false);

  const openEditor = (file: FileItem) => { 
      setEditingFileId(file.id); 
      setEditContent(file.translatedContent || ""); 
      setIsHighlightMode(false);
  };

  const saveEditor = () => { 
      if (editingFileId) { 
          const rawCount = countForeignChars(editContent);
          setFiles(prev => prev.map(f => f.id === editingFileId ? { ...f, translatedContent: editContent, remainingRawCharCount: rawCount } : f)); 
          setEditingFileId(null); 
          addToast("Đã lưu bản dịch", "success"); 
      } 
  };

  const saveCurrentEditingFileSilently = () => {
      if (editingFileId) {
          const rawCount = countForeignChars(editContent);
          setFiles(prev => prev.map(f => f.id === editingFileId ? { ...f, translatedContent: editContent, remainingRawCharCount: rawCount } : f));
      }
  };

  const goToPrevChapter = () => {
      if (!editingFileId || files.length === 0) return;
      saveCurrentEditingFileSilently();
      const currentIndex = files.findIndex(f => f.id === editingFileId);
      if (currentIndex > 0) {
          const prevFile = files[currentIndex - 1];
          setEditingFileId(prevFile.id);
          setEditContent(prevFile.translatedContent || "");
          setIsHighlightMode(false);
      } else {
          addToast("Đã ở chương đầu tiên", "info");
      }
  };

  const goToNextChapter = () => {
      if (!editingFileId || files.length === 0) return;
      saveCurrentEditingFileSilently();
      const currentIndex = files.findIndex(f => f.id === editingFileId);
      if (currentIndex >= 0 && currentIndex < files.length - 1) {
          const nextFile = files[currentIndex + 1];
          setEditingFileId(nextFile.id);
          setEditContent(nextFile.translatedContent || "");
          setIsHighlightMode(false);
      } else {
          addToast("Đã ở chương cuối cùng", "info");
      }
  };

  const handleEditorPolish = async () => {
      if (!editContent || !editContent.trim()) {
          addToast("Nội dung dịch đang trống", "error");
          return;
      }
      if (isPolishingInEditor) return;
      setIsPolishingInEditor(true);
      addToast("AI đang trau chuốt câu từ...", "info");
      try {
          const polished = await polishText(editContent, effectiveDictionary, stateRef.current.enabledModels);
          const cleaned = postProcessVietnamese(polished);
          setEditContent(cleaned);
          addToast("Đã trau chuốt hoàn tất!", "success");
      } catch (err: any) {
          addToast(`Lỗi trau chuốt: ${err.message}`, "error");
      } finally {
          setIsPolishingInEditor(false);
      }
  };

  const copyToClipboard = async () => { await navigator.clipboard.writeText(editContent); addToast("Đã copy", "success"); };

  const retrySingleFile = (id: string) => { setErrorFileId(null); setFiles(prev => prev.map(f => f.id === id ? { ...f, status: FileStatus.IDLE, retryCount: 0 } : f)); setProcessingQueue(prev => [...prev, id]); setIsProcessing(true); };
  
  const requestRetranslateSingle = (e: React.MouseEvent, id: string) => {
      e.stopPropagation();
      setSelectedFiles(new Set([id]));
      setShowRetranslateModal(true);
  };

  const addCharacter = () => {
      if (!newChar.name) { addToast("Vui lòng nhập tên nhân vật", 'error'); return; }
      setCharProfiles(prev => [...prev, { id: crypto.randomUUID(), ...newChar } as CharacterProfile]);
      setNewChar({ gender: 'Nam', role: 'Nhân vật phụ', name: '', pronouns: '', notes: '' });
  };
  const removeCharacter = (id: string) => { setCharProfiles(prev => prev.filter(c => c.id !== id)); };
  const saveContextFromBuilder = () => {
      if (charProfiles.length === 0) { addToast("Danh sách trống", 'error'); return; }
      const lines = charProfiles.map(c => {
          let line = `- ${c.name} (${c.gender})`;
          if (c.role) line += `: ${c.role}`;
          if (c.pronouns) line += `. Xưng hô: ${c.pronouns}`;
          if (c.notes) line += ` (${c.notes})`;
          return line;
      });
      const contextBlock = `[HỒ SƠ NHÂN VẬT]\n${lines.join('\n')}`;
      setStoryInfo(prev => ({ ...prev, contextNotes: prev.contextNotes ? (prev.contextNotes.trim() + "\n\n" + contextBlock) : contextBlock }));
      setShowContextBuilder(false);
      addToast("Đã thêm hồ sơ vào Ngữ cảnh", "success");
  };

  // === SPRINT 3: C3 — Multi-Project Handlers ===
  const loadProjects = useCallback(async () => {
      const list = await getProjectsList();
      setProjectsList(list);
  }, []);

  const handleSaveCurrentProjectMeta = async (projId = currentProjectId) => {
      const completed = files.filter(f => f.status === FileStatus.COMPLETED).length;
      const projectItem: ProjectItem = {
          id: projId,
          title: storyInfo.title || 'Truyện chưa đặt tên',
          author: storyInfo.author || 'Chưa rõ',
          coverPreviewUrl: coverPreviewUrl,
          totalFiles: files.length,
          completedFiles: completed,
          lastUpdated: new Date().toISOString(),
          storageKey: `session_${projId}`
      };
      await saveProjectItem(projectItem);
      await loadProjects();
  };

  const handleSwitchProject = async (targetProject: ProjectItem) => {
      await saveSession();
      await handleSaveCurrentProjectMeta(currentProjectId);

      try {
          const targetKey = targetProject.storageKey || `session_${targetProject.id}`;
          const data = await loadFromStorage(targetKey);
          if (data) {
              setFiles(data.files || []);
              setPromptTemplate(data.promptTemplate || DEFAULT_PROMPT);
              setStoryInfo(data.storyInfo || { title: targetProject.title, author: targetProject.author, languages: ['Convert thô'], genres: ['Tiên Hiệp'], mcPersonality: [], worldSetting: [], sectFlow: [], contextNotes: '' });
              setAdditionalDictionary(data.additionalDictionary || '');
          } else {
              setFiles([]);
              setStoryInfo({ title: targetProject.title, author: targetProject.author, languages: ['Convert thô'], genres: ['Tiên Hiệp'], mcPersonality: [], worldSetting: [], sectFlow: [], contextNotes: '' });
          }
          setCurrentProjectId(targetProject.id);
          try { localStorage.setItem('current_project_id', targetProject.id); } catch {}
          setShowProjectsModal(false);
          addToast(`Đã chuyển sang dự án "${targetProject.title}"`, 'success');
      } catch (err: any) {
          addToast(`Lỗi chuyển dự án: ${err.message}`, 'error');
      }
  };

  const handleCreateNewProject = async () => {
      if (!newProjectTitle.trim()) {
          addToast("Vui lòng nhập tên dự án mới", 'error');
          return;
      }
      await saveSession();
      await handleSaveCurrentProjectMeta(currentProjectId);

      const newId = crypto.randomUUID();
      const newProj: ProjectItem = {
          id: newId,
          title: newProjectTitle.trim(),
          author: newProjectAuthor.trim() || 'Chưa rõ',
          coverPreviewUrl: null,
          totalFiles: 0,
          completedFiles: 0,
          lastUpdated: new Date().toISOString(),
          storageKey: `session_${newId}`
      };

      await saveProjectItem(newProj);
      setFiles([]);
      setStoryInfo({ title: newProj.title, author: newProj.author, languages: ['Convert thô'], genres: ['Tiên Hiệp'], mcPersonality: [], worldSetting: [], sectFlow: [], contextNotes: '' });
      setCoverImage(null);
      setCoverPreviewUrl(null);
      setAdditionalDictionary('');
      setCurrentProjectId(newId);
      try { localStorage.setItem('current_project_id', newId); } catch {}

      setNewProjectTitle('');
      setNewProjectAuthor('');
      setShowProjectsModal(false);
      await loadProjects();
      addToast(`Đã tạo và mở dự án mới: "${newProj.title}"`, 'success');
  };

  const handleDeleteProject = async (projId: string, storageKey: string) => {
      if (projId === currentProjectId) {
          addToast("Không thể xóa dự án đang mở", 'error');
          return;
      }
      await deleteProjectItem(projId, storageKey);
      await loadProjects();
      addToast("Đã xóa dự án thành công", 'info');
  };

  // === SPRINT 3: A2 — Dynamic Glossary Handlers ===
  const handleExtractGlossaryManual = async () => {
      const completedFiles = files.filter(f => f.status === FileStatus.COMPLETED && f.translatedContent);
      if (completedFiles.length === 0) {
          addToast("Chưa có chương nào dịch xong để quét thuật ngữ", 'error');
          return;
      }
      setIsExtractingGlossary(true);
      addToast("AI đang quét và trích xuất thuật ngữ mới...", 'info');
      try {
          const sample = completedFiles.slice(0, 3);
          let allNewTerms: DynamicGlossaryEntry[] = [];
          for (const f of sample) {
              const terms = await extractGlossaryTerms(f.content, f.translatedContent!, effectiveDictionary, stateRef.current.enabledModels);
              allNewTerms = [...allNewTerms, ...terms];
          }
          if (allNewTerms.length > 0) {
              setDiscoveredTerms(prev => {
                  const existing = new Set(prev.map(p => p.raw));
                  const filtered = allNewTerms.filter(t => !existing.has(t.raw));
                  return [...prev, ...filtered];
              });
              setShowGlossaryModal(true);
              addToast(`Đã tìm thấy ${allNewTerms.length} thuật ngữ mới!`, 'success');
          } else {
              addToast("Không phát hiện thêm thuật ngữ mới nào ngoài từ điển", 'info');
          }
      } catch (err: any) {
          addToast(`Lỗi quét thuật ngữ: ${err.message}`, 'error');
      } finally {
          setIsExtractingGlossary(false);
      }
  };

  const handleAcceptGlossaryTerm = (term: DynamicGlossaryEntry) => {
      const entry = `${term.raw}=${term.translated}`;
      setAdditionalDictionary(prev => (prev ? prev + '\n' + entry : entry));
      setDiscoveredTerms(prev => prev.filter(t => t.raw !== term.raw));
      addToast(`Đã thêm: ${entry}`, 'success');
  };

  const handleAcceptAllGlossaryTerms = () => {
      if (discoveredTerms.length === 0) return;
      const entries = discoveredTerms.map(t => `${t.raw}=${t.translated}`).join('\n');
      setAdditionalDictionary(prev => (prev ? prev + '\n' + entries : entries));
      addToast(`Đã thêm ${discoveredTerms.length} thuật ngữ vào Từ điển!`, 'success');
      setDiscoveredTerms([]);
      setShowGlossaryModal(false);
  };

  const handleDismissGlossaryTerm = (raw: string) => {
      setDiscoveredTerms(prev => prev.filter(t => t.raw !== raw));
  };

  // --- NEW: Find & Replace Logic ---
  const handleFindReplace = (findStr: string, replaceStr: string, scope: 'all' | 'selected') => {
      if (!findStr) return;
      
      let count = 0;
      setFiles(prev => prev.map(f => {
          // If scope is 'selected', only modify files in selectedFiles
          if (scope === 'selected' && !selectedFiles.has(f.id)) return f;
          
          if (f.translatedContent) {
              const regex = new RegExp(findStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
              const newContent = f.translatedContent.replace(regex, replaceStr);
              if (newContent !== f.translatedContent) {
                  count++;
                  // Recalculate raw chars after replace
                  const newRawCount = countForeignChars(newContent);
                  return { ...f, translatedContent: newContent, remainingRawCharCount: newRawCount };
              }
          }
          return f;
      }));
      addToast(`Đã thay thế trong ${count} file`, 'success');
  };

  // --- NEW: Sync Scroll Logic ---
  const handleSyncScroll = (e: React.UIEvent<HTMLDivElement | HTMLTextAreaElement>, isLeft: boolean) => {
      const source = e.currentTarget;
      const target = isLeft ? editPanelRef.current : rawPanelRef.current;
      const overlay = highlightOverlayRef.current; // The backdrop for highlighting

      if (!target) return;

      // Sync scroll percentage
      const percentage = source.scrollTop / (source.scrollHeight - source.clientHeight);
      
      if (isLeft) {
          if (isSyncingLeft.current) { isSyncingLeft.current = false; return; }
          isSyncingRight.current = true;
          target.scrollTop = percentage * (target.scrollHeight - target.clientHeight);
      } else {
          if (isSyncingRight.current) { isSyncingRight.current = false; return; }
          isSyncingLeft.current = true;
          target.scrollTop = percentage * (target.scrollHeight - target.clientHeight);
          // Also sync overlay if present
          if (overlay) {
              overlay.scrollTop = source.scrollTop;
          }
      }
  };

  // --- NEW: Auto Glossary Logic ---
  useEffect(() => {
      const checkSelection = () => {
          const selection = window.getSelection();
          if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
              // Only clear if user clicked somewhere else, but preserve if just mouse up
              // Logic is tricky, simplified:
              return;
          }
          // We need two specific text selections: one in left, one in right.
          // Browsers only support ONE selection range natively.
          // WORKAROUND: We track the LAST text selected in each panel via onMouseUp
      };
      document.addEventListener('selectionchange', checkSelection);
      return () => document.removeEventListener('selectionchange', checkSelection);
  }, []);

  // Use refs to store selections because browser only keeps one active selection
  const rawSelectionRef = useRef<string>("");
  const editSelectionRef = useRef<string>("");

  const handleSelection = (isLeft: boolean) => {
      const sel = window.getSelection();
      const text = sel?.toString().trim();
      if (text) {
          if (isLeft) rawSelectionRef.current = text;
          else editSelectionRef.current = text;

          if (rawSelectionRef.current && editSelectionRef.current) {
              setGlossarySelection({ raw: rawSelectionRef.current, edit: editSelectionRef.current });
          }
      }
  };

  const addToGlossary = () => {
      if (glossarySelection) {
          const entry = `${glossarySelection.raw}=${glossarySelection.edit}`;
          setAdditionalDictionary(prev => (prev ? prev + '\n' + entry : entry));
          setGlossarySelection(null);
          // Clear refs
          rawSelectionRef.current = "";
          editSelectionRef.current = "";
          addToast(`Đã thêm: ${entry}`, 'success');
      }
  };

  const errorFile = useMemo(() => files.find(f => f.id === errorFileId), [files, errorFileId]);
  const editingFile = useMemo(() => files.find(f => f.id === editingFileId), [files, editingFileId]);

  // === SPRINT 1 & 2: Keyboard Shortcuts ===
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Editor specific shortcuts
      if (editingFileId) {
        if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
          e.preventDefault();
          saveEditor();
          return;
        }
        if (e.altKey && e.key === 'ArrowLeft') {
          e.preventDefault();
          goToPrevChapter();
          return;
        }
        if (e.altKey && e.key === 'ArrowRight') {
          e.preventDefault();
          goToNextChapter();
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          saveCurrentEditingFileSilently();
          setEditingFileId(null);
          return;
        }
      }

      // Global shortcuts (bỏ qua nếu đang gõ trong input / textarea bên ngoài)
      const tag = (e.target as HTMLElement)?.tagName;
      const isEditing = tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable;

      if (e.ctrlKey || e.metaKey) {
        switch (e.key) {
          case 'Enter': // Ctrl+Enter — Bắt đầu / Dừng dịch
            e.preventDefault();
            if (isProcessing) stopProcessing();
            else handleStartButton();
            break;
          case 'f': case 'F': // Ctrl+F — Find & Replace
            if (!isEditing) { e.preventDefault(); setShowFindReplace(true); }
            break;
          case 'd': case 'D': // Ctrl+D — Dark mode toggle
            e.preventDefault();
            setIsDarkMode(prev => !prev);
            break;
          case 'a': case 'A': // Ctrl+A — Chọn tất cả file
            if (!isEditing) { e.preventDefault(); selectAll(); }
            break;
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isProcessing, stopProcessing, handleStartButton, selectAll, editingFileId, saveEditor, goToPrevChapter, goToNextChapter]); // eslint-disable-line

  return (
    <div 
        className={`min-h-screen flex flex-col font-sans pb-32 relative overflow-hidden transition-colors duration-300 ${
          isDarkMode 
            ? 'bg-slate-950 text-slate-100' 
            : 'bg-slate-50 text-slate-800'
        }`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
    >
      {/* ... [ToastContainer, Modals] ... */}
      <ToastContainer toasts={toasts} removeToast={removeToast} />
      <PasteModal isOpen={showPasteModal} onClose={() => setShowPasteModal(false)} onConfirm={handlePasteConfirm} />
      <FindReplaceModal isOpen={showFindReplace} onClose={() => setShowFindReplace(false)} onReplace={handleFindReplace} selectedCount={selectedFiles.size} />
      <ConfirmationModal {...confirmModal} onCancel={() => setConfirmModal(prev => ({...prev, isOpen: false}))} />
      <ImportModal isOpen={importModal.isOpen} count={importModal.pendingFiles.length} onAppend={handleImportAppend} onOverwrite={handleImportOverwrite} onCancel={() => setImportModal({ isOpen: false, pendingFiles: [] })} />
      <SplitterModal isOpen={splitterModal.isOpen} fileContent={splitterModal.content} fileName={splitterModal.name} onConfirmSplit={handleSplitConfirm} onCancel={() => setSplitterModal({ isOpen: false, content: '', name: '' })} />
      
      {/* RETRANSLATE MODAL */}
      {showRetranslateModal && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
              <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-200">
                  <div className="p-6">
                      <div className="flex items-center gap-4 mb-4">
                          <div className="w-12 h-12 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                              <RefreshCw className="w-6 h-6" />
                          </div>
                          <div>
                              <h3 className="text-lg font-bold text-slate-800">Dịch lại {selectedFiles.size} chương?</h3>
                              <p className="text-xs text-slate-500">Các chương đã chọn sẽ được đưa vào hàng đợi dịch lại.</p>
                          </div>
                      </div>
                      <p className="text-sm text-slate-600 mb-6 bg-slate-50 p-3 rounded-xl border border-slate-100">
                          Bạn có muốn giữ lại nội dung dịch hiện tại (để tham khảo) trong khi chờ không?
                      </p>
                      <div className="grid grid-cols-2 gap-3">
                          <button onClick={() => handleRetranslateConfirm(false)} className="py-3 px-4 bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 rounded-xl text-sm font-bold transition-colors">
                              Xóa & Dịch Mới
                          </button>
                          <button onClick={() => handleRetranslateConfirm(true)} className="py-3 px-4 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl text-sm font-bold transition-colors shadow-lg shadow-indigo-200/50">
                              Giữ & Dịch Đè
                          </button>
                      </div>
                      <button onClick={() => setShowRetranslateModal(false)} className="w-full mt-3 py-2 text-xs font-bold text-slate-400 hover:text-slate-600">
                          Hủy bỏ
                      </button>
                  </div>
              </div>
          </div>
      )}

      {/* SYSTEM LOGS MODAL */}
      {showLogs && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
              <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl h-[70vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 border border-white/40 ring-1 ring-black/5">
                  <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                      <div className="flex items-center gap-3">
                          <div className="p-2 bg-indigo-100 text-indigo-600 rounded-xl"><ScrollText className="w-5 h-5" /></div>
                          <div>
                              <h3 className="font-display font-bold text-lg text-slate-800">Nhật Ký Hệ Thống</h3>
                              <p className="text-xs text-slate-500">Lịch sử hoạt động và lỗi.</p>
                          </div>
                      </div>
                      <div className="flex items-center gap-2">
                          <button onClick={() => setSystemLogs([])} className="p-2 hover:bg-rose-50 text-slate-400 hover:text-rose-500 rounded-xl transition-colors" title="Xóa hết log"><Eraser className="w-5 h-5" /></button>
                          <button onClick={() => setShowLogs(false)} className="p-2 hover:bg-slate-200 rounded-full text-slate-400"><X className="w-5 h-5" /></button>
                      </div>
                  </div>
                  <div className="flex-1 overflow-y-auto p-4 bg-slate-50/50 custom-scrollbar space-y-2">
                      {systemLogs.length === 0 ? (
                          <div className="flex flex-col items-center justify-center h-full text-slate-400 gap-2 opacity-50">
                              <ScrollText className="w-12 h-12" />
                              <span className="text-sm font-medium">Chưa có nhật ký nào</span>
                          </div>
                      ) : (
                          systemLogs.map(log => (
                              <div key={log.id} className={`p-3 rounded-xl border flex items-start gap-3 text-sm ${log.type === 'error' ? 'bg-rose-50 border-rose-100 text-rose-800' : log.type === 'success' ? 'bg-emerald-50 border-emerald-100 text-emerald-800' : 'bg-white border-slate-100 text-slate-700'}`}>
                                  <span className="text-[10px] font-mono text-slate-400 mt-0.5 whitespace-nowrap">{log.timestamp.toLocaleTimeString()}</span>
                                  <div className={`mt-0.5 ${log.type === 'error' ? 'text-rose-500' : log.type === 'success' ? 'text-emerald-500' : 'text-sky-500'}`}>
                                      {log.type === 'error' ? <AlertCircle className="w-4 h-4" /> : log.type === 'success' ? <CheckCircle className="w-4 h-4" /> : <Info className="w-4 h-4" />}
                                  </div>
                                  <span className="flex-1 leading-relaxed">{log.message}</span>
                              </div>
                          ))
                      )}
                  </div>
              </div>
          </div>
      )}

      {isDragging && (
          <div className="absolute inset-0 bg-sky-500/10 backdrop-blur-md z-[100] flex items-center justify-center border-8 border-dashed border-sky-400 m-8 rounded-[3rem] pointer-events-none animate-in fade-in duration-300">
              <div className="bg-white/80 p-10 rounded-3xl shadow-2xl flex flex-col items-center animate-bounce">
                  <FileUp className="w-20 h-20 text-sky-500 mb-6" />
                  <h3 className="text-3xl font-display font-bold text-sky-700">Thả file vào đây</h3>
              </div>
          </div>
      )}

      <header className="px-6 py-4 flex items-center justify-between sticky top-0 z-30">
        <div className="glass-panel px-4 py-2 rounded-2xl flex items-center gap-4 shadow-sm">
            <div className="bg-gradient-to-tr from-sky-500 to-blue-600 p-2.5 rounded-xl text-white shadow-lg shadow-sky-200/50"><Sparkles className="w-5 h-5" /></div>
            <div><h1 className="text-lg font-display font-bold tracking-tight text-slate-800 leading-tight">Dịch & Biên Tập AI</h1><p className="text-[10px] uppercase tracking-wider font-semibold text-slate-500">v6.0 Smart Edition</p></div>
        </div>
        <div className="flex items-center gap-3">
            <div className="hidden xl:flex items-center gap-2 px-3 py-2 bg-white/60 backdrop-blur border border-white/50 rounded-xl shadow-sm text-xs">
                 <Activity className="w-3.5 h-3.5 text-indigo-500" />
                 <span className="font-bold text-indigo-700">Active: {enabledModels.filter(m => quotaManager.isModelAvailable(m)).length}/{enabledModels.length}</span>
            </div>
            <div className="hidden xl:flex items-center gap-2 px-4 py-2 bg-white/60 backdrop-blur border border-white/50 rounded-full text-xs text-slate-500 font-medium shadow-sm">
                 {isAutoSaving ? <><Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500" /><span>Đang lưu...</span></> : lastSaved ? <><Clock className="w-3.5 h-3.5 text-emerald-500" /><span>Đã lưu: {lastSaved.toLocaleTimeString('vi-VN', {hour: '2-digit', minute:'2-digit'})}</span></> : <span className="text-slate-400">Chưa lưu</span>}
            </div>
            
            <div className="h-8 w-px bg-slate-200 mx-1 hidden sm:block"></div>
            
            {/* SPRINT 3: PROJECTS & GLOSSARY HEADER BUTTONS */}
            <button 
                onClick={() => { loadProjects(); setShowProjectsModal(true); }} 
                className="p-3 rounded-full border border-white dark:border-slate-800 bg-white/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-slate-700 shadow-sm transition-all active:scale-95 flex items-center gap-1.5" 
                title="Quản lý dự án truyện (Multi-Project)"
            >
                <FolderOpen className="w-5 h-5 text-indigo-500" />
            </button>

            <button 
                onClick={() => setShowGlossaryModal(true)} 
                className="relative p-3 rounded-full border border-white dark:border-slate-800 bg-white/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-purple-600 hover:bg-purple-50 dark:hover:bg-slate-700 shadow-sm transition-all active:scale-95" 
                title="Thuật ngữ động đã học (Dynamic Glossary)"
            >
                <BookOpen className="w-5 h-5 text-purple-500" />
                {discoveredTerms.length > 0 && (
                    <span className="absolute -top-1 -right-1 bg-purple-600 text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center animate-bounce shadow-sm">
                        {discoveredTerms.length}
                    </span>
                )}
            </button>

            <button onClick={() => setShowPasteModal(true)} className="p-3 rounded-full border border-white dark:border-slate-800 bg-white/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-orange-600 hover:bg-orange-50 dark:hover:bg-slate-700 shadow-sm transition-all active:scale-95" title="Paste văn bản">
                <Clipboard className="w-5 h-5" />
            </button>

            <label className="p-3 rounded-full border border-white dark:border-slate-800 bg-white/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-slate-700 shadow-sm transition-all active:scale-95 cursor-pointer" title="Tải file lên">
                <Upload className="w-5 h-5" />
                <input type="file" multiple accept=".txt,.zip,.epub,.docx,.doc" className="hidden" onChange={handleFileUpload} />
            </label>

            {!isProcessing ? (
                 <button onClick={handleStartButton} disabled={files.length === 0} className={`p-3 rounded-full border border-white dark:border-slate-800 shadow-sm transition-all active:scale-95 ${files.length === 0 ? 'bg-slate-100 dark:bg-slate-800 text-slate-300 dark:text-slate-600 cursor-not-allowed' : 'bg-white/80 dark:bg-slate-800 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-slate-700 hover:text-emerald-700'}`} title="Bắt đầu dịch">
                     <Play className="w-5 h-5 fill-current" />
                 </button>
            ) : (
                 <button onClick={stopProcessing} className="p-3 rounded-full border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950 text-rose-600 hover:bg-rose-100 shadow-sm transition-all active:scale-95" title="Dừng lại">
                     <Loader2 className="w-5 h-5 animate-spin" />
                 </button>
            )}

            <div className="h-8 w-px bg-slate-200 dark:bg-slate-800 mx-1 hidden sm:block"></div>

            {/* LOG BUTTON */}
            <button onClick={() => setShowLogs(true)} className={`p-3 rounded-full border transition-all active:scale-95 shadow-sm hover:shadow-md ${showLogs ? 'bg-indigo-500 text-white border-indigo-400' : 'bg-white/80 dark:bg-slate-800 border-white dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600'}`} title="Nhật ký hệ thống">
                <ScrollText className="w-5 h-5" />
            </button>
            {/* DARK MODE TOGGLE */}
            <button 
                onClick={() => setIsDarkMode(prev => !prev)} 
                className={`p-3 rounded-full border transition-all active:scale-95 shadow-sm hover:shadow-md ${isDarkMode ? 'bg-amber-500/20 text-amber-400 border-amber-500/30 hover:bg-amber-500/30' : 'bg-white/80 dark:bg-slate-800 border-white dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-amber-500'}`} 
                title={isDarkMode ? "Chế độ Sáng (Ctrl+D)" : "Chế độ Tối (Ctrl+D)"}
            >
                {isDarkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
        </div>
      </header>

      {/* TABS HEADER */}
      <div className="flex justify-center mb-6 z-20 relative mx-6">
          <div className="bg-white/60 dark:bg-slate-800/60 p-1.5 rounded-2xl shadow-sm backdrop-blur-md border border-white/50 dark:border-slate-700/50 flex gap-2 w-full max-w-xl">
              <button 
                  onClick={() => setActiveTab('config')}
                  className={`flex-1 py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all duration-300 ${activeTab === 'config' ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700'}`}
              >
                  <Settings className="w-4 h-4" /> Cấu Hình & Chức Năng
              </button>
              <button 
                  onClick={() => setActiveTab('chapters')}
                  className={`flex-1 py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all duration-300 ${activeTab === 'chapters' ? 'bg-sky-500 text-white shadow-md' : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700'}`}
              >
                  <BookOpen className="w-4 h-4" /> Danh Sách Chương
              </button>
          </div>
      </div>

      {/* MAIN CONTENT AREA */}
      <div className="flex flex-1 overflow-hidden relative mx-6 mb-6">
        {/* TAB 1: CẤU HÌNH & CHỨC NĂNG */}
        <ConfigTab 
            activeTab={activeTab}
            enabledModels={enabledModels}
            modelConfigs={modelConfigs}
            modelUsages={modelUsages}
            testingModelId={testingModelId}
            toggleModel={toggleModel}
            handleTestModel={handleTestModel}
            handleManualResetQuota={handleManualResetQuota}
            isCacheEnabled={isCacheEnabled}
            setIsCacheEnabled={setIsCacheEnabled}
            cacheHitCount={cacheHitCount}
            setCacheHitCount={setCacheHitCount}
            clearTranslationCache={clearTranslationCache}
            addToast={addToast}
            isTwoPassMode={isTwoPassMode}
            setIsTwoPassMode={setIsTwoPassMode}
            discoveredTerms={discoveredTerms}
            setShowGlossaryModal={setShowGlossaryModal}
            isExtractingGlossary={isExtractingGlossary}
            handleExtractGlossaryManual={handleExtractGlossaryManual}
            files={files}
            coverPreviewUrl={coverPreviewUrl}
            handleCoverUpload={handleCoverUpload}
            storyInfo={storyInfo}
            setStoryInfo={setStoryInfo}
            quickInput={quickInput}
            setQuickInput={setQuickInput}
            handleQuickParse={handleQuickParse}
            setShowContextBuilder={setShowContextBuilder}
            isAnalyzingContext={isAnalyzingContext}
            handleAnalyzeContext={handleAnalyzeContext}
            promptRef={promptRef}
            handlePromptUpload={handlePromptUpload}
            resetPrompt={resetPrompt}
            isOptimizingPrompt={isOptimizingPrompt}
            handleOptimizePrompt={handleOptimizePrompt}
            viewOriginalPrompt={viewOriginalPrompt}
            setViewOriginalPrompt={setViewOriginalPrompt}
            promptTemplate={promptTemplate}
            setPromptTemplate={setPromptTemplate}
            handleDictionaryUpload={handleDictionaryUpload}
            dictTab={dictTab}
            setDictTab={setDictTab}
            additionalDictionary={additionalDictionary}
            setAdditionalDictionary={setAdditionalDictionary}
            handleExportSession={handleExportSession}
            handleImportSession={handleImportSession}
            requestResetApp={requestResetApp}
        />
        {/* TAB 2: DANH SÁCH CHƯƠNG */}
        <ChaptersTab
            activeTab={activeTab}
            stats={stats}
            formatNumber={formatNumber}
            isProcessing={isProcessing}
            startTime={startTime}
            endTime={endTime}
            translationSpeed={translationSpeed}
            eta={eta}
            activeBatches={activeBatches}
            getAdaptiveConcurrency={getAdaptiveConcurrency}
            translatedCharsTotal={translatedCharsTotal}
            progressPercentage={progressPercentage}
            selectAll={selectAll}
            rangeStart={rangeStart}
            setRangeStart={setRangeStart}
            rangeEnd={rangeEnd}
            setRangeEnd={setRangeEnd}
            handleRangeSelect={handleRangeSelect}
            selectedFiles={selectedFiles}
            setShowRetranslateModal={setShowRetranslateModal}
            setShowFindReplace={setShowFindReplace}
            handleResetStuck={handleResetStuck}
            handleRetryAllFailed={handleRetryAllFailed}
            runSmartAutomation={runSmartAutomation}
            setShowPasteModal={setShowPasteModal}
            handleFileUpload={handleFileUpload}
            handleSmartDelete={handleSmartDelete}
            handleStartButton={handleStartButton}
            stopProcessing={stopProcessing}
            files={files}
            handleSelectFile={handleSelectFile}
            modelConfigs={modelConfigs}
            requestRetranslateSingle={requestRetranslateSingle}
            setErrorFileId={setErrorFileId}
            openEditor={openEditor}
            handleRemoveFile={handleRemoveFile}
        />
      </div>
      
      {/* ... (Rest of EPUB Modal, Context Builder, etc. remain unchanged) ... */}
      <EpubModal
          showEpubModal={showEpubModal}
          setShowEpubModal={setShowEpubModal}
          files={files}
          coverPreviewUrl={coverPreviewUrl}
          handleCoverUpload={handleCoverUpload}
          storyInfo={storyInfo}
          setStoryInfo={setStoryInfo}
          isGeneratingEpub={isGeneratingEpub}
          executeDownloadEpub={executeDownloadEpub}
      />

      <ContextBuilderModal
          showContextBuilder={showContextBuilder}
          setShowContextBuilder={setShowContextBuilder}
          newChar={newChar}
          setNewChar={setNewChar}
          addCharacter={addCharacter}
          charProfiles={charProfiles}
          removeCharacter={removeCharacter}
          saveContextFromBuilder={saveContextFromBuilder}
      />

      <SmartStartModal
          showSmartStartModal={showSmartStartModal}
          smartStartStep={smartStartStep}
          storyInfo={storyInfo}
          setStoryInfo={setStoryInfo}
          isDefaultPromptUI={isDefaultPromptUI}
          autoOptimizePrompt={autoOptimizePrompt}
          setAutoOptimizePrompt={setAutoOptimizePrompt}
          handleSkipSmartStart={handleSkipSmartStart}
          handleSmartStartRun={handleSmartStartRun}
      />
      
      {/* === SPRINT 2: C2 — SIDE-BY-SIDE CHAPTER EDITOR NÂNG CAO === */}
      <SideBySideEditor
          editingFileId={editingFileId}
          setEditingFileId={setEditingFileId}
          editingFile={editingFile}
          files={files}
          editContent={editContent}
          setEditContent={setEditContent}
          countForeignChars={countForeignChars}
          goToPrevChapter={goToPrevChapter}
          goToNextChapter={goToNextChapter}
          formatNumber={formatNumber}
          glossarySelection={glossarySelection}
          addToGlossary={addToGlossary}
          handleEditorPolish={handleEditorPolish}
          isPolishingInEditor={isPolishingInEditor}
          isHighlightMode={isHighlightMode}
          setIsHighlightMode={setIsHighlightMode}
          copyToClipboard={copyToClipboard}
          saveEditor={saveEditor}
          saveCurrentEditingFileSilently={saveCurrentEditingFileSilently}
          rawPanelRef={rawPanelRef}
          editPanelRef={editPanelRef}
          highlightOverlayRef={highlightOverlayRef}
          handleSyncScroll={handleSyncScroll}
          handleSelection={handleSelection}
          FOREIGN_CHARS_REGEX={FOREIGN_CHARS_REGEX}
      />
      
      <ErrorDetailModal
          errorFileId={errorFileId}
          errorFile={errorFile}
          setErrorFileId={setErrorFileId}
          retrySingleFile={retrySingleFile}
      />
      
      {/* === SPRINT 3: C3 — MULTI-PROJECT MANAGER MODAL === */}
      <ProjectsManagerModal
          showProjectsModal={showProjectsModal}
          setShowProjectsModal={setShowProjectsModal}
          newProjectTitle={newProjectTitle}
          setNewProjectTitle={setNewProjectTitle}
          newProjectAuthor={newProjectAuthor}
          setNewProjectAuthor={setNewProjectAuthor}
          handleCreateNewProject={handleCreateNewProject}
          projectsList={projectsList}
          loadProjects={loadProjects}
          currentProjectId={currentProjectId}
          handleDeleteProject={handleDeleteProject}
          handleSwitchProject={handleSwitchProject}
          handleSaveCurrentProjectMeta={handleSaveCurrentProjectMeta}
      />

      <DynamicGlossaryModal
          showGlossaryModal={showGlossaryModal}
          setShowGlossaryModal={setShowGlossaryModal}
          discoveredTerms={discoveredTerms}
          handleExtractGlossaryManual={handleExtractGlossaryManual}
          isExtractingGlossary={isExtractingGlossary}
          files={files}
          handleAcceptAllGlossaryTerms={handleAcceptAllGlossaryTerms}
          handleAcceptGlossaryTerm={handleAcceptGlossaryTerm}
          handleDismissGlossaryTerm={handleDismissGlossaryTerm}
      />
      {/* FLOATING BOTTOM ACTION BAR */}
      {files.length > 0 && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 animate-in slide-in-from-bottom-10 fade-in duration-500">
              <div className="glass-panel px-3 py-2 rounded-full shadow-2xl flex items-center gap-2 border border-white/50 dark:border-slate-800 bg-white/80 dark:bg-slate-900/90 backdrop-blur-xl">
                  <div className="px-4 py-2 flex flex-col items-center justify-center border-r border-slate-200 dark:border-slate-800 pr-4 mr-1">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Tiến độ</span>
                      <span className="text-sm font-bold text-slate-700 dark:text-slate-200">{files.filter(f => f.status === FileStatus.COMPLETED).length} / {files.length}</span>
                  </div>
                  <label className="flex flex-col items-center justify-center w-16 h-14 rounded-2xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors group relative">
                      <FileUp className="w-6 h-6 text-slate-400 group-hover:text-sky-600 transition-colors mb-1" />
                      <span className="text-[9px] font-medium text-slate-500 dark:text-slate-400">Thêm</span>
                      <input type="file" multiple accept=".txt,.zip,.epub,.docx,.doc" className="hidden" onChange={handleFileUpload} />
                  </label>
                  <button onClick={handleDownloadRaw} className="flex flex-col items-center justify-center w-16 h-14 rounded-2xl hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer transition-colors group">
                      <FileDown className="w-6 h-6 text-slate-400 group-hover:text-amber-600 transition-colors mb-1" />
                      <span className="text-[9px] font-medium text-slate-500 dark:text-slate-400 group-hover:text-amber-500">Raw</span>
                  </button>
                  <button onClick={handleDownloadMerged} disabled={stats.completed === 0} className="flex flex-col items-center justify-center w-16 h-14 rounded-2xl hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-50 disabled:hover:bg-transparent cursor-pointer transition-colors group">
                      <Download className="w-6 h-6 text-slate-400 group-hover:text-emerald-600 transition-colors mb-1" />
                      <span className="text-[9px] font-medium text-slate-500 dark:text-slate-400 group-hover:text-emerald-500">Gộp</span>
                  </button>
                  <button onClick={handleDownloadSelected} disabled={selectedFiles.size === 0} className="flex flex-col items-center justify-center w-16 h-14 rounded-2xl hover:bg-cyan-50 dark:hover:bg-cyan-950/40 disabled:opacity-50 disabled:hover:bg-transparent cursor-pointer transition-colors group" title="Tải File Đã Chọn">
                      <FileOutput className="w-6 h-6 text-slate-400 group-hover:text-cyan-600 transition-colors mb-1" />
                      <span className="text-[9px] font-medium text-slate-500 dark:text-slate-400 group-hover:text-cyan-500">Chọn</span>
                  </button>
                  <button onClick={() => setShowEpubModal(true)} disabled={stats.completed === 0} className="flex flex-col items-center justify-center w-16 h-14 rounded-2xl hover:bg-indigo-50 dark:hover:bg-indigo-950/40 disabled:opacity-50 disabled:hover:bg-transparent cursor-pointer transition-colors group">
                      <Book className="w-6 h-6 text-slate-400 group-hover:text-indigo-600 transition-colors mb-1" />
                      <span className="text-[9px] font-medium text-slate-500 dark:text-slate-400 group-hover:text-indigo-500">Ebook</span>
                  </button>
                  {isProcessing ? (
                      <button onClick={stopProcessing} className="w-14 h-14 bg-rose-500 hover:bg-rose-600 rounded-full flex items-center justify-center text-white shadow-lg shadow-rose-200 dark:shadow-none transition-transform hover:scale-105 active:scale-95 ml-2"><Loader2 className="w-6 h-6 animate-spin" /></button>
                  ) : (
                      <button onClick={handleStartButton} className="w-14 h-14 bg-gradient-to-br from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 rounded-full flex items-center justify-center text-white shadow-lg shadow-sky-200 dark:shadow-none transition-transform hover:scale-105 active:scale-95 ml-2"><Play className="w-6 h-6 fill-current ml-0.5" /></button>
                  )}
              </div>
          </div>
      )}

    </div>
  );
};

export default App;