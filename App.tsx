import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { FileUp, FileText, Play, Download, Trash2, AlertCircle, CheckCircle, Loader2, FileArchive, Settings, Wrench, Copy, BookOpen, Sparkles, ChevronDown, ChevronUp, RefreshCw, Languages, Zap, Feather, Library, Upload, RotateCcw, Save, Plus, X, BarChart2, AlertTriangle, Clock, Server, Activity, Hourglass, Lock, Edit3, Book, Square, CheckSquare, MoreHorizontal, Image as ImageIcon, Eye, ArrowRight, StickyNote, XCircle, Info, Check, ShieldAlert, Bug, Bookmark, BookmarkPlus, BookA, UploadCloud, Timer, Brain, Edit2, Maximize2, Layers, HardDriveDownload, HardDriveUpload, ChevronRight, PanelRightClose, PanelRightOpen, Hash, AlignLeft, Wand2, Users, UserPlus, HeartHandshake, Tags, Palette, Globe, Sword, Cpu, Scissors, FileDown, PenTool, Hammer, Columns, FileInput, Search, Link2, Clipboard, FilePlus2, FileOutput, ScrollText, Eraser } from 'lucide-react';
import { FileItem, FileStatus, ProcessingStats, StoryInfo, ContextPreset, ModelQuota } from './types';
import { DEFAULT_PROMPT, DEFAULT_DICTIONARY, AVAILABLE_LANGUAGES, AVAILABLE_GENRES, AVAILABLE_PERSONALITIES, AVAILABLE_SETTINGS, AVAILABLE_FLOWS, MODEL_CONFIGS, PROMPT_PRESETS } from './constants';
import { translateText, repairTranslations, optimizePrompt, analyzeStoryContext, translateBatch, testModelConnection } from './geminiService';
import { unzipFiles, parseEpub, createMergedFile, downloadTextFile, readFileAsText, generateEpub, downloadEpubFile, downloadJsonFile, parseDocx, splitContentByRegex, splitContentByLength, createMergedRawFile, downloadRawAsZip } from './utils/fileHelpers';
import { findLinesWithForeignChars, mergeFixedLines, countForeignChars, replacePromptVariables, FOREIGN_CHARS_REGEX } from './utils/textHelpers';
import { saveToStorage, loadFromStorage, clearDatabase } from './utils/storage';
import { quotaManager } from './utils/quotaManager';

const STORAGE_KEY = 'current_session_v1';
const MAX_CONCURRENCY = 2; 
const BATCH_FILE_LIMIT = 5; 
// Dynamic limits based on language density
const BATCH_LIMIT_CJK = 35000; // Raw (Trung/Nhật/Hàn) - High density (1 char ~ 3-4 tokens)
const BATCH_LIMIT_LATIN = 75000; // Convert/English - Low density (1:1 ratio)
const MIN_TRANSLATION_RATIO = 0.5;

// --- TOAST COMPONENT ---
interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface LogEntry {
    id: string;
    timestamp: Date;
    message: string;
    type: 'success' | 'error' | 'info';
}

const ToastContainer: React.FC<{ toasts: Toast[], removeToast: (id: string) => void }> = ({ toasts, removeToast }) => {
  return (
    <div className="fixed top-6 right-6 z-[100] flex flex-col gap-3 pointer-events-none">
      {toasts.map(toast => (
        <div key={toast.id} 
             className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl border animate-in slide-in-from-right-full duration-300 max-w-sm backdrop-blur-md ${
               toast.type === 'success' ? 'bg-white/90 border-emerald-100 text-emerald-700' :
               toast.type === 'error' ? 'bg-white/90 border-rose-100 text-rose-700' :
               'bg-white/90 border-sky-100 text-sky-700'
             }`}>
          {toast.type === 'success' && <div className="p-1 bg-emerald-100 rounded-full"><CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" /></div>}
          {toast.type === 'error' && <div className="p-1 bg-rose-100 rounded-full"><AlertCircle className="w-4 h-4 text-rose-600 shrink-0" /></div>}
          {toast.type === 'info' && <div className="p-1 bg-sky-100 rounded-full"><Info className="w-4 h-4 text-sky-600 shrink-0" /></div>}
          <p className="text-sm font-medium leading-relaxed">{toast.message}</p>
          <button onClick={() => removeToast(toast.id)} className="ml-auto p-1 hover:bg-slate-100 rounded-full text-slate-400 hover:text-slate-600 transition-colors">
            <X className="w-3 h-3" />
          </button>
        </div>
      ))}
    </div>
  );
};

// ... (Rest of modal components and hooks remain the same) ...
// (Skipping PasteModal, FindReplaceModal, ConfirmationModal, ImportModal, SplitterModal, TagInput for brevity as they are unchanged)
// ...

// --- PASTE MODAL ---
interface PasteModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (title: string, content: string) => void;
}

const PasteModal: React.FC<PasteModalProps> = ({ isOpen, onClose, onConfirm }) => {
    const [title, setTitle] = useState('');
    const [content, setContent] = useState('');

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[160] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[80vh]">
                <div className="p-6 flex flex-col h-full">
                    <div className="flex items-center gap-4 mb-4 flex-shrink-0">
                        <div className="w-12 h-12 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
                            <Clipboard className="w-6 h-6" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-slate-800">Dán Nội Dung Truyện</h3>
                            <p className="text-xs text-slate-500">Nhập văn bản trực tiếp (Raw hoặc Convert).</p>
                        </div>
                    </div>
                    
                    <div className="space-y-3 mb-6 flex-1 flex flex-col min-h-0">
                        <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase">Tiêu đề (Tùy chọn)</label>
                            <input type="text" className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-orange-300" value={title} onChange={e => setTitle(e.target.value)} placeholder="VD: Chương 1..." autoFocus />
                        </div>
                        <div className="flex-1 flex flex-col min-h-0">
                            <label className="text-[10px] font-bold text-slate-400 uppercase mb-1">Nội dung</label>
                            <textarea className="w-full h-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono outline-none focus:ring-2 focus:ring-orange-300 resize-none" value={content} onChange={e => setContent(e.target.value)} placeholder="Dán nội dung truyện vào đây..." />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 flex-shrink-0">
                        <button onClick={onClose} className="py-3 text-sm font-bold text-slate-500 hover:bg-slate-50 rounded-xl transition-colors">Hủy</button>
                        <button onClick={() => { if(content.trim()) { onConfirm(title, content); onClose(); setTitle(''); setContent(''); } }} disabled={!content.trim()} className="py-3 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-sm font-bold shadow-lg shadow-orange-200/50 disabled:opacity-50 disabled:cursor-not-allowed">
                            Thêm vào danh sách
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

// ... (FindReplaceModal, ConfirmationModal, ImportModal, SplitterModal, TagInput) ...
// We can assume these exist as per previous context or I will include them if I can't skip.
// For safety, I will include TagInput as it is used in the main component.

// --- FIND REPLACE MODAL ---
interface FindReplaceModalProps {
    isOpen: boolean;
    onClose: () => void;
    onReplace: (find: string, replace: string, scope: 'all' | 'selected') => void;
    selectedCount: number;
}

const FindReplaceModal: React.FC<FindReplaceModalProps> = ({ isOpen, onClose, onReplace, selectedCount }) => {
    const [findStr, setFindStr] = useState('');
    const [replaceStr, setReplaceStr] = useState('');
    const [scope, setScope] = useState<'all' | 'selected'>('selected');

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[160] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-200">
                <div className="p-6">
                    <div className="flex items-center gap-4 mb-4">
                        <div className="w-12 h-12 rounded-2xl bg-sky-100 text-sky-600 flex items-center justify-center shrink-0">
                            <Search className="w-6 h-6" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-slate-800">Tìm & Thay Thế</h3>
                            <p className="text-xs text-slate-500">Thay thế từ khóa hàng loạt.</p>
                        </div>
                    </div>
                    
                    <div className="space-y-3 mb-6">
                        <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase">Tìm từ</label>
                            <input type="text" className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-sky-300" value={findStr} onChange={e => setFindStr(e.target.value)} placeholder="Nhập từ cần tìm..." autoFocus />
                        </div>
                        <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase">Thay bằng</label>
                            <input type="text" className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-sky-300" value={replaceStr} onChange={e => setReplaceStr(e.target.value)} placeholder="Nhập từ thay thế..." />
                        </div>
                        <div className="flex gap-2">
                            <button onClick={() => setScope('selected')} className={`flex-1 py-2 text-xs font-bold rounded-lg border transition-all ${scope === 'selected' ? 'bg-sky-50 border-sky-200 text-sky-700' : 'bg-white border-slate-100 text-slate-400'}`}>
                                Đã chọn ({selectedCount})
                            </button>
                            <button onClick={() => setScope('all')} className={`flex-1 py-2 text-xs font-bold rounded-lg border transition-all ${scope === 'all' ? 'bg-sky-50 border-sky-200 text-sky-700' : 'bg-white border-slate-100 text-slate-400'}`}>
                                Tất cả File
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <button onClick={onClose} className="py-3 text-sm font-bold text-slate-500 hover:bg-slate-50 rounded-xl transition-colors">Hủy</button>
                        <button onClick={() => { onReplace(findStr, replaceStr, scope); onClose(); }} disabled={!findStr} className="py-3 bg-sky-500 hover:bg-sky-600 text-white rounded-xl text-sm font-bold shadow-lg shadow-sky-200/50 disabled:opacity-50 disabled:cursor-not-allowed">
                            Thực hiện
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

// ... (ConfirmationModal, ImportModal, SplitterModal definitions...)
interface ConfirmationModalProps { isOpen: boolean; title: string; message: string; onConfirm: () => void; onCancel: () => void; confirmText?: string; cancelText?: string; isDanger?: boolean; }
const ConfirmationModal: React.FC<ConfirmationModalProps> = ({ isOpen, title, message, onConfirm, onCancel, confirmText = "Đồng ý", cancelText = "Hủy", isDanger = false }) => { if (!isOpen) return null; return ( <div className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200"> <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-200"> <div className="p-6 text-center"> <div className={`w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-4 ${isDanger ? 'bg-rose-100 text-rose-500' : 'bg-sky-100 text-sky-500'}`}> {isDanger ? <AlertTriangle className="w-7 h-7" /> : <Info className="w-7 h-7" />} </div> <h3 className="text-lg font-bold text-slate-800 mb-2">{title}</h3> <p className="text-sm text-slate-500 leading-relaxed">{message}</p> </div> <div className="flex border-t border-slate-100"> <button onClick={onCancel} className="flex-1 py-4 text-sm font-bold text-slate-500 hover:bg-slate-50 transition-colors active:bg-slate-100"> {cancelText} </button> <div className="w-px bg-slate-100"></div> <button onClick={onConfirm} className={`flex-1 py-4 text-sm font-bold hover:bg-slate-50 transition-colors active:bg-slate-100 ${isDanger ? 'text-rose-600' : 'text-sky-600'}`}> {confirmText} </button> </div> </div> </div> ); };

interface ImportModalProps { isOpen: boolean; count: number; onAppend: () => void; onOverwrite: () => void; onCancel: () => void; }
const ImportModal: React.FC<ImportModalProps> = ({ isOpen, count, onAppend, onOverwrite, onCancel }) => { if (!isOpen) return null; return ( <div className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200"> <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200"> <div className="p-6"> <div className="flex items-center gap-4 mb-4"> <div className="w-12 h-12 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0"> <FileArchive className="w-6 h-6" /> </div> <div> <h3 className="text-lg font-bold text-slate-800">Phát hiện {count} file mới</h3> <p className="text-xs text-slate-500">Bạn đang có dữ liệu cũ trong danh sách.</p> </div> </div> <p className="text-sm text-slate-600 mb-6 bg-slate-50 p-3 rounded-xl border border-slate-100"> Bạn muốn làm gì với các file mới này? </p> <div className="grid grid-cols-2 gap-3"> <button onClick={onOverwrite} className="py-3 px-4 bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 rounded-xl text-sm font-bold transition-colors"> Tạo Truyện Mới (Xóa Cũ) </button> <button onClick={onAppend} className="py-3 px-4 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl text-sm font-bold transition-colors shadow-lg shadow-indigo-200/50"> Thêm Nối Tiếp (Giữ Cũ) </button> </div> <button onClick={onCancel} className="w-full mt-3 py-2 text-xs font-bold text-slate-400 hover:text-slate-600"> Hủy bỏ </button> </div> </div> </div> ); };

interface SplitterModalProps { isOpen: boolean; fileContent: string; fileName: string; onConfirmSplit: (files: FileItem[]) => void; onCancel: () => void; }
const SplitterModal: React.FC<SplitterModalProps> = ({ isOpen, fileContent, fileName, onConfirmSplit, onCancel }) => { const [mode, setMode] = useState<'regex' | 'length'>('regex'); const [charLimit, setCharLimit] = useState<number>(6000); const [customRegex, setCustomRegex] = useState<string>(''); const [previewCount, setPreviewCount] = useState<number>(0); const [isCalculating, setIsCalculating] = useState(false); useEffect(() => { if (!isOpen) return; setIsCalculating(true); const timer = setTimeout(() => { let count = 0; if (mode === 'regex') { const files = splitContentByRegex(fileContent, customRegex); count = files.length; } else { const files = splitContentByLength(fileContent, charLimit); count = files.length; } setPreviewCount(count); setIsCalculating(false); }, 500); return () => clearTimeout(timer); }, [isOpen, mode, charLimit, customRegex, fileContent]); const handleConfirm = () => { if (mode === 'regex') { onConfirmSplit(splitContentByRegex(fileContent, customRegex)); } else { onConfirmSplit(splitContentByLength(fileContent, charLimit)); } }; if (!isOpen) return null; return ( <div className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200"> <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-200"> <div className="p-6"> <div className="flex items-center gap-4 mb-4"> <div className="w-12 h-12 rounded-2xl bg-sky-100 text-sky-600 flex items-center justify-center shrink-0"> <Scissors className="w-6 h-6" /> </div> <div> <h3 className="text-lg font-bold text-slate-800">Tách Chương Tự Động</h3> <p className="text-xs text-slate-500 font-mono truncate max-w-[200px]">{fileName}</p> </div> </div> <div className="space-y-4 mb-6"> <div className="flex bg-slate-100 p-1 rounded-xl"> <button onClick={() => setMode('regex')} className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${mode === 'regex' ? 'bg-white text-sky-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Theo Tiêu Đề (Regex)</button> <button onClick={() => setMode('length')} className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${mode === 'length' ? 'bg-white text-sky-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Theo Độ Dài (Smart)</button> </div> <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-3"> {mode === 'regex' ? ( <> <p className="text-xs text-slate-500">Tự động nhận diện: Chapter, Chương, 第X章, v.v.</p> <div> <label className="text-[10px] font-bold text-slate-400 uppercase">Regex Tùy chỉnh (Tùy chọn)</label> <input type="text" className="w-full mt-1 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-mono" placeholder="Ví dụ: ^Chương \d+" value={customRegex} onChange={e => setCustomRegex(e.target.value)} /> </div> </> ) : ( <> <p className="text-xs text-slate-500">Cắt ~{charLimit} ký tự nhưng giữ nguyên đoạn văn.</p> <div className="text-[10px] bg-amber-50 text-amber-600 p-2 rounded border border-amber-100"> <strong>Lưu ý:</strong> Sẽ tự động quét và <u>xóa sạch các tiêu đề chương cũ</u> (Chapter X, 第X章...) để tránh bị lẫn lộn, sau đó đánh số lại từ đầu: Chương 1, Chương 2... </div> <div> <label className="text-[10px] font-bold text-slate-400 uppercase">Ký tự mỗi chương</label> <input type="number" className="w-full mt-1 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs" value={charLimit} onChange={e => setCharLimit(parseInt(e.target.value) || 6000)} step={500} min={1000} /> </div> </> )} </div> <div className="flex justify-between items-center px-4 py-3 bg-indigo-50 rounded-xl border border-indigo-100"> <span className="text-xs font-bold text-indigo-700">Dự kiến tách được:</span> <span className="text-lg font-bold text-indigo-600">{isCalculating ? <Loader2 className="w-4 h-4 animate-spin" /> : `${previewCount} chương`}</span> </div> </div> <div className="grid grid-cols-2 gap-3"> <button onClick={onCancel} className="py-3 text-sm font-bold text-slate-500 hover:bg-slate-50 rounded-xl transition-colors">Hủy</button> <button onClick={handleConfirm} disabled={previewCount === 0} className="py-3 bg-sky-500 hover:bg-sky-600 text-white rounded-xl text-sm font-bold shadow-lg shadow-sky-200/50 disabled:opacity-50 disabled:cursor-not-allowed"> Xác Nhận Tách </button> </div> </div> </div> </div> ); };

// --- TAG INPUT ---
interface TagInputProps {
    label: string;
    icon: React.ReactNode;
    options: string[];
    selected: string[];
    onChange: (selected: string[]) => void;
    placeholder?: string;
}

const TagInput: React.FC<TagInputProps> = ({ label, icon, options, selected, onChange, placeholder }) => {
    const [inputValue, setInputValue] = useState('');
    const [showOptions, setShowOptions] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    const handleAdd = (val: string) => {
        const trimmed = val.trim();
        if (trimmed && !selected.includes(trimmed)) {
            onChange([...selected, trimmed]);
        }
        setInputValue('');
        setShowOptions(false);
    };

    const handleRemove = (val: string) => {
        onChange(selected.filter(i => i !== val));
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleAdd(inputValue);
        }
    };

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setShowOptions(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const filteredOptions = options.filter(opt => 
        !selected.includes(opt) && opt.toLowerCase().includes(inputValue.toLowerCase())
    );

    return (
        <div className="space-y-1.5 relative" ref={containerRef}>
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                {icon} {label}
            </label>
            <div className="min-h-[38px] px-2 py-1.5 bg-white border border-slate-200 rounded-xl focus-within:ring-2 focus-within:ring-sky-200 focus-within:border-sky-300 transition-all flex flex-wrap gap-1.5">
                {selected.map(tag => (
                    <span key={tag} className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md text-[10px] font-bold border border-slate-200">
                        {tag}
                        <button onClick={() => handleRemove(tag)} className="hover:text-rose-500"><X className="w-3 h-3" /></button>
                    </span>
                ))}
                <input 
                    type="text"
                    className="flex-1 min-w-[60px] bg-transparent outline-none text-xs py-0.5"
                    placeholder={selected.length === 0 ? placeholder : ""}
                    value={inputValue}
                    onChange={e => { setInputValue(e.target.value); setShowOptions(true); }}
                    onFocus={() => setShowOptions(true)}
                    onKeyDown={handleKeyDown}
                />
            </div>
            
            {showOptions && (inputValue || filteredOptions.length > 0) && (
                <div className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-48 overflow-y-auto custom-scrollbar p-1">
                    {filteredOptions.length > 0 ? (
                        filteredOptions.map(opt => (
                            <button 
                                key={opt} 
                                onClick={() => handleAdd(opt)}
                                className="w-full text-left px-3 py-1.5 text-xs text-slate-600 hover:bg-sky-50 hover:text-sky-700 rounded-lg transition-colors"
                            >
                                {opt}
                            </button>
                        ))
                    ) : (
                        inputValue && (
                            <button onClick={() => handleAdd(inputValue)} className="w-full text-left px-3 py-1.5 text-xs text-sky-600 hover:bg-sky-50 rounded-lg font-bold">
                                Thêm mới "{inputValue}"
                            </button>
                        )
                    )}
                </div>
            )}
        </div>
    );
};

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

  // Computed state
  const isDefaultPromptUI = useMemo(() => !promptTemplate || promptTemplate.trim() === "" || promptTemplate.trim() === DEFAULT_PROMPT, [promptTemplate]);
  
  // Set default optimization state when opening modal
  useEffect(() => {
      if (showSmartStartModal) {
          // If custom prompt exists (not default), default to NOT optimizing (Use Current)
          // If default prompt, default to Optimize
          setAutoOptimizePrompt(isDefaultPromptUI);
      }
  }, [showSmartStartModal, isDefaultPromptUI]);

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
  const [showSettings, setShowSettings] = useState<boolean>(true);
  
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
  const stateRef = useRef({ files, promptTemplate, storyInfo, additionalDictionary, autoSaveInterval, enabledModels, modelConfigs });
  const promptRef = useRef<HTMLDivElement>(null); // Ref to scroll to Prompt section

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
      const currentBatchContext = lastContextRef.current; // Get the context from the previous batch completion

      try {
          const inputData = batchFiles.map(f => ({ id: f.id, content: f.content }));
          const { results, model } = await translateBatch(
              inputData,
              promptToUse,
              effectiveDictionary,
              storyInfo.contextNotes || "",
              stateRef.current.enabledModels,
              currentBatchContext // Pass previous context
          );

          // Update Context for next batch: Take the last ~500 chars of the last translated file
          if (batchFiles.length > 0) {
              const lastFileId = batchFiles[batchFiles.length - 1].id;
              const lastContent = results.get(lastFileId);
              if (lastContent && lastContent.length > 100) {
                  lastContextRef.current = lastContent.substring(Math.max(0, lastContent.length - 800));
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
                      return {
                          ...f,
                          status: FileStatus.COMPLETED,
                          translatedContent: translated,
                          remainingRawCharCount: countForeignChars(translated),
                          usedModel: model
                      };
                  } else {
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
  }, [promptTemplate, effectiveDictionary, storyInfo.contextNotes]);

  useEffect(() => {
    if (!isProcessing) return;
    
    // HARD STOP if all models depleted
    if (!quotaManager.hasAvailableModels(stateRef.current.enabledModels)) {
        setIsProcessing(false);
        setIsSmartAutoMode(false); // Disable smart mode on hard stop
        addToast("Tất cả Model đã hết Quota. Đã dừng quy trình.", "error");
        saveSession();
        setEndTime(Date.now());
        setProcessingQueue([]);
        return;
    }

    if (activeBatches < MAX_CONCURRENCY && processingQueue.length > 0) {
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
  const openEditor = (file: FileItem) => { 
      setEditingFileId(file.id); 
      setEditContent(file.translatedContent || ""); 
      setIsHighlightMode(false); // Reset highlight mode
  };
  const saveEditor = () => { if (editingFileId) { setFiles(prev => prev.map(f => f.id === editingFileId ? { ...f, translatedContent: editContent } : f)); setEditingFileId(null); addToast("Đã lưu", "success"); } };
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

  return (
    <div 
        className="min-h-screen flex flex-col font-sans text-slate-800 pb-32 relative overflow-hidden"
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
            
            {/* NEW HEADER BUTTONS */}
            <button onClick={() => setShowPasteModal(true)} className="p-3 rounded-full border border-white bg-white/80 text-slate-600 hover:text-orange-600 hover:bg-orange-50 shadow-sm transition-all active:scale-95" title="Paste văn bản">
                <Clipboard className="w-5 h-5" />
            </button>

            <label className="p-3 rounded-full border border-white bg-white/80 text-slate-600 hover:text-sky-600 hover:bg-sky-50 shadow-sm transition-all active:scale-95 cursor-pointer" title="Tải file lên">
                <Upload className="w-5 h-5" />
                <input type="file" multiple accept=".txt,.zip,.epub,.docx,.doc" className="hidden" onChange={handleFileUpload} />
            </label>

            {!isProcessing ? (
                 <button onClick={handleStartButton} disabled={files.length === 0} className={`p-3 rounded-full border border-white shadow-sm transition-all active:scale-95 ${files.length === 0 ? 'bg-slate-100 text-slate-300 cursor-not-allowed' : 'bg-white/80 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700'}`} title="Bắt đầu dịch">
                     <Play className="w-5 h-5 fill-current" />
                 </button>
            ) : (
                 <button onClick={stopProcessing} className="p-3 rounded-full border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 shadow-sm transition-all active:scale-95" title="Dừng lại">
                     <Loader2 className="w-5 h-5 animate-spin" />
                 </button>
            )}

            <div className="h-8 w-px bg-slate-200 mx-1 hidden sm:block"></div>

            {/* LOG BUTTON */}
            <button onClick={() => setShowLogs(true)} className={`p-3 rounded-full border transition-all active:scale-95 shadow-sm hover:shadow-md ${showLogs ? 'bg-indigo-500 text-white border-indigo-400' : 'bg-white/80 border-white text-slate-600 hover:text-indigo-600'}`} title="Nhật ký hệ thống">
                <ScrollText className="w-5 h-5" />
            </button>
            <button onClick={() => setShowSettings(!showSettings)} className={`p-3 rounded-full border transition-all active:scale-95 shadow-sm hover:shadow-md ${showSettings ? 'bg-sky-500 text-white border-sky-400' : 'bg-white/80 border-white text-slate-600 hover:text-sky-600'}`}>
                {showSettings ? <PanelRightClose className="w-5 h-5" /> : <PanelRightOpen className="w-5 h-5" />}
            </button>
        </div>
      </header>

      {/* SIDEBAR */}
      <div className="flex flex-1 overflow-hidden relative mx-6 mb-6 gap-6">
        <aside className={`glass-panel rounded-3xl flex flex-col z-20 transition-all duration-500 ease-[cubic-bezier(0.25,1,0.5,1)] ${showSettings ? 'w-[450px] translate-x-0 opacity-100 shadow-xl' : 'w-0 -translate-x-full opacity-0 overflow-hidden border-0'}`}>
            <div className="h-full overflow-y-auto custom-scrollbar p-6 space-y-8">
                {/* AI Models Section */}
                <div className="space-y-4">
                    <div className="flex items-center justify-between text-slate-800 pb-2 border-b border-slate-200/60">
                        <div className="flex items-center gap-2"><Cpu className="w-4 h-4 text-sky-500" /><h2 className="text-sm font-display font-bold uppercase tracking-wider">Trạng Thái AI</h2></div>
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2 py-1 rounded-lg border border-indigo-100 shadow-sm" title="Model hoạt động / Tổng model bật">
                                {enabledModels.filter(m => quotaManager.isModelAvailable(m)).length}/{enabledModels.length}
                            </span>
                            <button onClick={handleManualResetQuota} className="text-[10px] bg-slate-50 hover:bg-white text-slate-500 hover:text-sky-600 px-2 py-1 rounded-lg border border-slate-200 hover:border-sky-200 font-bold transition-all flex items-center gap-1 shadow-sm" title="Bấm để reset đếm ngày nếu qua 15:00 mà chưa tự reset">
                                <RefreshCw className="w-3 h-3" /> Check / Reset
                            </button>
                        </div>
                    </div>
                    <div className="space-y-3">
                        {modelConfigs.map(config => {
                            const isEnabled = enabledModels.includes(config.id);
                            const usage = modelUsages[config.id] || { requestsToday: 0, recentRequests: [], cooldownUntil: 0, isDepleted: false };
                            const now = Date.now();
                            const rpmCount = usage.recentRequests ? usage.recentRequests.filter((t: number) => now - t < 60000).length : 0;
                            const cooldownSeconds = Math.max(0, Math.ceil((usage.cooldownUntil - now) / 1000));
                            const dailyPercentage = Math.min(100, Math.round((usage.requestsToday / config.rpdLimit) * 100));

                            let statusColor = "bg-emerald-100 text-emerald-600";
                            let statusText = "Ready";
                            
                            if (usage.isDepleted) {
                                statusColor = "bg-rose-100 text-rose-600";
                                statusText = "Hết RPD";
                            } else if (cooldownSeconds > 0) {
                                statusColor = "bg-amber-100 text-amber-600";
                                statusText = `Cooling ${cooldownSeconds}s`;
                            }

                            return (
                                <div key={config.id} className={`p-3 rounded-xl border transition-all ${isEnabled ? 'bg-white border-slate-200 shadow-sm' : 'bg-slate-50 border-transparent opacity-60'}`}>
                                    <div className="flex items-start justify-between mb-2">
                                        <div className="flex items-center gap-2 max-w-[70%]">
                                            <input type="checkbox" checked={isEnabled} onChange={() => toggleModel(config.id)} className="w-4 h-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer shrink-0"/>
                                            <span className={`text-xs font-bold truncate ${isEnabled ? 'text-slate-700' : 'text-slate-400'}`}>{config.name}</span>
                                        </div>
                                        <div className="flex items-center gap-1">
                                            <button 
                                                onClick={() => handleTestModel(config.id)} 
                                                disabled={!!testingModelId}
                                                className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-sky-600"
                                                title="Kiểm tra kết nối"
                                            >
                                                {testingModelId === config.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Zap className="w-3 h-3" />}
                                            </button>
                                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${statusColor}`}>{statusText}</span>
                                        </div>
                                    </div>
                                    
                                    <div className="space-y-1.5 px-1">
                                        <div className="flex justify-between items-center text-[10px] text-slate-500 font-medium">
                                            <span>Giới hạn ngày</span>
                                            <span className={dailyPercentage > 90 ? "text-rose-500" : "text-slate-700"}>{usage.requestsToday}/{config.rpdLimit}</span>
                                        </div>
                                        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                                            <div 
                                                className={`h-full rounded-full transition-all duration-500 ${dailyPercentage > 90 ? 'bg-rose-500' : dailyPercentage > 75 ? 'bg-amber-500' : 'bg-emerald-500'}`} 
                                                style={{ width: `${dailyPercentage}%` }}
                                            />
                                        </div>
                                        <div className="flex justify-between items-center text-[10px] text-slate-500 font-medium pt-0.5">
                                            <span>Tốc độ (RPM)</span>
                                            <div className="flex items-center gap-1">
                                                {rpmCount >= config.rpmLimit && <AlertCircle className="w-3 h-3 text-amber-500" />}
                                                <span className={rpmCount >= config.rpmLimit ? "text-amber-500" : "text-slate-700"}>{rpmCount}/{config.rpmLimit}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* ... (Rest of sidebar components) ... */}
                {/* Story Info Section */}
                <div className="space-y-4">
                    <div className="flex items-center gap-2 text-slate-800 pb-2 border-b border-slate-200/60"><Feather className="w-4 h-4 text-indigo-500" /><h2 className="text-sm font-display font-bold uppercase tracking-wider">Thông Tin Truyện</h2></div>
                    <div className="space-y-3">
                        <div className="flex gap-3">
                            <label className="w-20 h-24 shrink-0 bg-slate-100 rounded-xl border border-dashed border-slate-300 flex flex-col items-center justify-center cursor-pointer hover:bg-slate-200 transition-colors relative overflow-hidden group">
                                {coverPreviewUrl ? (
                                    <img src={coverPreviewUrl} alt="Cover" className="w-full h-full object-cover" />
                                ) : (
                                    <>
                                        <ImageIcon className="w-6 h-6 text-slate-400 mb-1" />
                                        <span className="text-[9px] text-slate-400 font-bold uppercase">Cover</span>
                                    </>
                                )}
                                <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                    <Upload className="w-5 h-5 text-white" />
                                </div>
                                <input type="file" accept="image/*" className="hidden" onChange={handleCoverUpload} />
                            </label>
                            
                            <div className="flex-1 space-y-3">
                                <input type="text" className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-indigo-300" value={storyInfo.title} onChange={e => setStoryInfo({...storyInfo, title: e.target.value})} placeholder="Tên truyện..." />
                                <input type="text" className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-indigo-300" value={storyInfo.author} onChange={e => setStoryInfo({...storyInfo, author: e.target.value})} placeholder="Tác giả..." />
                            </div>
                        </div>

                        <div className="relative">
                            <textarea className="w-full h-16 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs resize-none outline-none focus:ring-2 focus:ring-indigo-300" placeholder="Paste nhanh thông tin..." value={quickInput} onChange={e => setQuickInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), handleQuickParse())} />
                            <button onClick={handleQuickParse} className="absolute bottom-2 right-2 p-1.5 bg-indigo-100 hover:bg-indigo-200 text-indigo-600 rounded-lg"><Wand2 className="w-3.5 h-3.5" /></button>
                        </div>
                        <div className="bg-slate-50/50 p-3 rounded-2xl border border-slate-100 space-y-4">
                            <TagInput label="Ngôn ngữ" icon={<Globe className="w-3.5 h-3.5" />} options={AVAILABLE_LANGUAGES} selected={storyInfo.languages} onChange={v => setStoryInfo({...storyInfo, languages: v})} placeholder="Chọn..." />
                            <TagInput label="Thể loại" icon={<Tags className="w-3.5 h-3.5" />} options={AVAILABLE_GENRES} selected={storyInfo.genres} onChange={v => setStoryInfo({...storyInfo, genres: v})} placeholder="+ Thể loại"/>
                            <TagInput label="Tính cách Main" icon={<Users className="w-3.5 h-3.5" />} options={AVAILABLE_PERSONALITIES} selected={storyInfo.mcPersonality} onChange={v => setStoryInfo({...storyInfo, mcPersonality: v})} placeholder="+ Tính cách"/>
                            <TagInput label="Bối cảnh" icon={<Palette className="w-3.5 h-3.5" />} options={AVAILABLE_SETTINGS} selected={storyInfo.worldSetting} onChange={v => setStoryInfo({...storyInfo, worldSetting: v})} placeholder="+ Bối cảnh"/>
                            <TagInput label="Lưu phái" icon={<Sword className="w-3.5 h-3.5" />} options={AVAILABLE_FLOWS} selected={storyInfo.sectFlow} onChange={v => setStoryInfo({...storyInfo, sectFlow: v})} placeholder="+ Lưu phái"/>
                        </div>
                        <div className="bg-amber-50/50 p-3 rounded-2xl border border-amber-100">
                             <div className="flex items-center justify-between mb-2">
                                <label className="text-[10px] font-bold text-amber-600/80 uppercase flex items-center gap-1"><StickyNote className="w-3 h-3" /> Ngữ cảnh bổ sung</label>
                                <div className="flex gap-1">
                                    <button onClick={() => setShowContextBuilder(true)} className="text-[9px] font-bold text-white bg-amber-500 hover:bg-amber-600 px-2 py-1 rounded-lg flex items-center gap-1 shadow-sm"><Users className="w-3 h-3" /> Hồ Sơ</button>
                                    <button onClick={handleAnalyzeContext} disabled={isAnalyzingContext} className="text-[9px] font-bold text-amber-600 bg-amber-100 hover:bg-amber-200 px-2 py-1 rounded-lg flex items-center gap-1">{isAnalyzingContext ? <Loader2 className="w-3 h-3 animate-spin" /> : <Brain className="w-3 h-3" />} AI Phân Tích</button>
                                </div>
                             </div>
                             <textarea className="w-full h-20 bg-white/50 border-0 ring-1 ring-amber-200 rounded-xl text-xs p-2 resize-none focus:ring-2 focus:ring-amber-300 outline-none" placeholder="Ghi chú thêm..." value={storyInfo.contextNotes || ''} onChange={e => setStoryInfo({...storyInfo, contextNotes: e.target.value})}/>
                        </div>
                    </div>
                </div>

                {/* Prompt Section */}
                <div className="space-y-4" ref={promptRef}>
                     <div className="flex items-center justify-between text-slate-800 pb-2 border-b border-slate-200/60">
                         <div className="flex items-center gap-2"><Zap className="w-4 h-4 text-amber-500" /><h2 className="text-sm font-display font-bold uppercase tracking-wider">Prompt</h2></div>
                         <div className="flex gap-1">
                             <label className="p-1.5 hover:bg-slate-100 rounded-lg cursor-pointer" title="Tải Prompt"><Upload className="w-3.5 h-3.5 text-slate-400 hover:text-sky-600" /><input type="file" accept=".txt" className="hidden" onChange={handlePromptUpload} /></label>
                             <button onClick={resetPrompt} className="p-1.5 hover:bg-slate-100 rounded-lg"><RotateCcw className="w-3.5 h-3.5 text-slate-400 hover:text-sky-600" /></button>
                         </div>
                     </div>
                     <button onClick={handleOptimizePrompt} disabled={isOptimizingPrompt} className="w-full py-3 bg-gradient-to-r from-amber-400 to-orange-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-orange-200/50 hover:shadow-orange-200/80 transition-all flex items-center justify-center gap-2">
                        {isOptimizingPrompt ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wrench className="w-4 h-4" />} {isOptimizingPrompt ? "Đang Tối Ưu..." : "Tối Ưu Hóa Prompt (AI)"}
                     </button>
                     <div className="relative group">
                         <div className="flex items-center justify-between mb-1">
                             <span className="text-[10px] font-bold text-slate-400">Prompt hiện tại</span>
                             <button onClick={() => setViewOriginalPrompt(!viewOriginalPrompt)} className="text-[10px] font-bold text-sky-600 hover:underline">{viewOriginalPrompt ? "Ẩn Prompt Gốc" : "Xem Prompt Gốc"}</button>
                         </div>
                         {viewOriginalPrompt && <textarea className="w-full h-32 px-3 py-2 mb-2 bg-slate-100 border-0 rounded-xl text-[10px] font-mono resize-none text-slate-500" value={DEFAULT_PROMPT} readOnly />}
                         <textarea className="w-full h-40 px-4 py-3 bg-slate-50 border-0 ring-1 ring-slate-200 rounded-xl text-xs font-mono resize-none focus:ring-2 focus:ring-sky-300 outline-none text-slate-600" value={promptTemplate} onChange={e => setPromptTemplate(e.target.value)} placeholder="Dán Prompt tùy chỉnh vào đây..." />
                     </div>
                </div>

                {/* Dictionary Section */}
                <div className="space-y-4">
                     <div className="flex items-center justify-between text-slate-800 pb-2 border-b border-slate-200/60">
                         <div className="flex items-center gap-2"><BookA className="w-4 h-4 text-emerald-500" /><h2 className="text-sm font-display font-bold uppercase tracking-wider">Từ Điển</h2></div>
                         <div className="flex gap-1">
                             <label className="p-1.5 hover:bg-slate-100 rounded-lg cursor-pointer" title="Tải Từ điển"><Upload className="w-3.5 h-3.5 text-slate-400 hover:text-sky-600" /><input type="file" multiple accept=".txt" className="hidden" onChange={handleDictionaryUpload} /></label>
                         </div>
                     </div>
                     <div className="bg-emerald-50/50 p-3 rounded-2xl border border-emerald-100">
                         <div className="flex items-center justify-between mb-2">
                            <label className="text-[10px] font-bold text-emerald-600/80 uppercase">Tùy chỉnh</label>
                            <button onClick={() => setDictTab(dictTab === 'custom' ? 'default' : 'custom')} className="text-[9px] font-bold text-emerald-600 hover:underline">{dictTab === 'custom' ? "Xem Mặc định" : "Xem Tùy chỉnh"}</button>
                         </div>
                         {dictTab === 'custom' ? (
                             <textarea className="w-full h-32 bg-white/50 border-0 ring-1 ring-emerald-200 rounded-xl text-xs p-2 resize-none focus:ring-2 focus:ring-emerald-300 outline-none font-mono text-slate-600 whitespace-pre" placeholder="Trung=Việt" value={additionalDictionary} onChange={e => setAdditionalDictionary(e.target.value)} />
                         ) : (
                             <textarea className="w-full h-32 bg-slate-100 border-0 rounded-xl text-[10px] p-2 resize-none font-mono text-slate-500" value={DEFAULT_DICTIONARY} readOnly />
                         )}
                     </div>
                </div>

                {/* System Config - Updated Reset Button */}
                <div className="space-y-4">
                     <div className="flex items-center gap-2 text-slate-800 pb-2 border-b border-slate-200/60"><Settings className="w-4 h-4 text-slate-500" /><h2 className="text-sm font-display font-bold uppercase tracking-wider">Hệ Thống</h2></div>
                    <div className="grid grid-cols-2 gap-3">
                        <button onClick={handleExportSession} className="flex items-center justify-center gap-2 p-3 bg-white hover:bg-sky-50 border border-slate-200 hover:border-sky-200 rounded-xl transition-all shadow-sm group">
                            <HardDriveDownload className="w-4 h-4 text-slate-400 group-hover:text-sky-600" /> <span className="text-xs font-bold text-slate-600 group-hover:text-sky-700">Backup</span>
                        </button>
                        <label className="flex items-center justify-center gap-2 p-3 bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-200 rounded-xl transition-all shadow-sm cursor-pointer group">
                            <HardDriveUpload className="w-4 h-4 text-slate-400 group-hover:text-emerald-600" /> <span className="text-xs font-bold text-slate-600 group-hover:text-emerald-700">Restore</span>
                            <input type="file" accept=".json" onChange={handleImportSession} className="hidden" />
                        </label>
                    </div>
                    <button onClick={requestResetApp} className="w-full py-3 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl font-bold text-xs transition-colors flex items-center justify-center gap-2 border border-rose-100 hover:border-rose-200">
                        <Trash2 className="w-4 h-4" /> Reset Data (Xóa Hết)
                    </button>
                </div>
            </div>
        </aside>

        {/* ... (Main Content remains unchanged) ... */}
        <main className="flex-1 flex flex-col min-w-0 relative gap-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="glass-panel p-4 rounded-2xl flex flex-col justify-between h-24 relative overflow-hidden group">
                     <div className="absolute right-0 top-0 p-3 opacity-10"><FileText className="w-12 h-12" /></div>
                     <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Tổng số File</span>
                     <span className="text-3xl font-display font-bold text-slate-700">{formatNumber(stats.total)}</span>
                </div>
                <div className="glass-panel p-4 rounded-2xl flex flex-col justify-between h-24 border-emerald-100 bg-emerald-50/30">
                     <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider">Hoàn thành</span>
                     <span className="text-3xl font-display font-bold text-emerald-600">{formatNumber(stats.completed)}</span>
                </div>
                <div className="glass-panel p-4 rounded-2xl flex flex-col justify-between h-24 border-sky-100 bg-sky-50/30">
                     <span className="text-xs font-bold text-sky-600 uppercase tracking-wider">Đang xử lý</span>
                     <span className="text-3xl font-display font-bold text-sky-600">{formatNumber(stats.processing)}</span>
                </div>
                <div className="glass-panel p-4 rounded-2xl flex flex-col justify-between h-24 border-rose-100 bg-rose-50/30">
                     <span className="text-xs font-bold text-rose-500 uppercase tracking-wider">Lỗi / Chờ</span>
                     <div className="flex items-baseline gap-1">
                        <span className="text-3xl font-display font-bold text-rose-500">{formatNumber(stats.failed)}</span>
                        <span className="text-sm font-medium text-slate-400">/ {stats.pending}</span>
                     </div>
                </div>
            </div>

            {/* Timer & Progress */}
            {(isProcessing || startTime) && (
                 <div className="glass-panel px-6 py-3 rounded-2xl flex items-center justify-between animate-in slide-in-from-top-4">
                     <div className="flex items-center gap-6 text-xs font-medium text-slate-500">
                         <div className="flex items-center gap-2"><Clock className="w-4 h-4 text-sky-500" /> <span>Bắt đầu: {new Date(startTime!).toLocaleTimeString()}</span></div>
                         <div className="flex items-center gap-2"><Hourglass className={`w-4 h-4 ${!endTime ? 'animate-spin text-amber-500' : 'text-slate-400'}`} /> 
                            <span className="font-mono text-slate-700 text-sm font-bold">
                                {(() => {
                                    const end = endTime || Date.now();
                                    const diff = Math.max(0, end - startTime!);
                                    const h = Math.floor(diff / 3600000);
                                    const m = Math.floor((diff % 3600000) / 60000);
                                    const s = Math.floor((diff % 60000) / 1000);
                                    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
                                })()}
                            </span>
                         </div>
                     </div>
                     <div className="w-48 h-2 bg-slate-100 rounded-full overflow-hidden">
                         <div className="h-full bg-gradient-to-r from-sky-400 to-indigo-500 transition-all duration-500" style={{ width: `${progressPercentage}%` }} />
                     </div>
                 </div>
            )}

            {/* Toolbar - Updated with Fix Raw Button and Counter */}
            <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                     <button onClick={selectAll} className="p-2.5 bg-white hover:bg-slate-50 rounded-xl border border-transparent hover:border-slate-200 text-slate-500 hover:text-sky-600 shadow-sm"><Square className="w-5 h-5" /></button>
                     <div className="flex items-center bg-white rounded-xl p-1 shadow-sm border border-transparent hover:border-slate-200 transition-colors">
                         <input type="number" placeholder="Start" className="w-12 px-2 py-1.5 text-center text-xs outline-none bg-transparent" value={rangeStart} onChange={(e) => setRangeStart(e.target.value)} />
                         <ArrowRight className="w-3 h-3 text-slate-300" />
                         <input type="number" placeholder="End" className="w-12 px-2 py-1.5 text-center text-xs outline-none bg-transparent" value={rangeEnd} onChange={(e) => setRangeEnd(e.target.value)} />
                         <button onClick={handleRangeSelect} className="p-1.5 bg-slate-100 hover:bg-sky-100 text-slate-400 hover:text-sky-600 rounded-lg transition-colors"><Check className="w-3.5 h-3.5" /></button>
                     </div>
                     {selectedFiles.size > 0 && !isProcessing && (
                         <button onClick={() => setShowRetranslateModal(true)} className="px-3 py-2 bg-white hover:bg-indigo-50 border border-transparent hover:border-indigo-200 text-slate-500 hover:text-indigo-600 rounded-xl shadow-sm transition-all flex items-center gap-2 text-xs font-bold">
                             <RefreshCw className="w-4 h-4" /> Dịch Lại ({selectedFiles.size})
                         </button>
                     )}
                     <button onClick={() => setShowFindReplace(true)} className="px-3 py-2 bg-white hover:bg-slate-50 border border-transparent hover:border-slate-200 text-slate-500 hover:text-sky-600 rounded-xl shadow-sm transition-all flex items-center gap-2 text-xs font-bold">
                         <Search className="w-4 h-4" /> Tìm & Thay Thế
                     </button>
                     {/* STUCK FILE RESCUE BUTTON */}
                     {!isProcessing && stats.processing > 0 && (
                         <button onClick={handleResetStuck} className="px-4 py-2 bg-rose-100 text-rose-700 hover:bg-rose-200 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 animate-pulse border border-rose-200">
                             <RotateCcw className="w-3.5 h-3.5" /> Cứu {stats.processing} File Treo
                         </button>
                     )}
                     {stats.failed > 0 && !isProcessing && (
                         <button onClick={handleRetryAllFailed} className="px-4 py-2 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded-xl text-xs font-bold transition-colors flex items-center gap-2"><RefreshCw className="w-3.5 h-3.5" /> Thử lại {stats.failed} lỗi</button>
                     )}
                     
                     {/* Updated Smart Fix & Polish Button */}
                     <button 
                        onClick={runSmartAutomation} 
                        disabled={isProcessing}
                        className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shadow-sm border group ${
                            isProcessing 
                            ? 'bg-slate-50 text-slate-400 border-slate-200 opacity-80' 
                            : 'bg-purple-50 text-purple-600 hover:bg-purple-100 border-purple-200'
                        }`}
                     >
                         {isProcessing ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                         ) : (
                            <Sparkles className="w-3.5 h-3.5 group-hover:text-purple-700" />
                         )}
                         {isProcessing ? "Đang xử lý..." : "Smart Fix & Polish"}
                         {stats.rawRemaining > 0 && !isProcessing && (
                            <span className="ml-1 px-1.5 py-0.5 bg-rose-100 text-rose-600 rounded-full text-[10px] font-extrabold animate-pulse">
                                {stats.rawRemaining}
                            </span>
                         )}
                     </button>
                </div>
                <div className="flex items-center gap-2">
                     <button onClick={() => setShowPasteModal(true)} className="p-2.5 text-slate-400 hover:text-orange-600 hover:bg-orange-50 rounded-xl transition-colors" title="Paste văn bản">
                        <Clipboard className="w-5 h-5" />
                     </button>
                     <label className="p-2.5 text-slate-400 hover:text-sky-600 hover:bg-sky-50 rounded-xl transition-colors cursor-pointer" title="Thêm file">
                        <Plus className="w-5 h-5" />
                        <input type="file" multiple accept=".txt,.zip,.epub,.docx,.doc" className="hidden" onChange={handleFileUpload} />
                     </label>
                     <button onClick={handleSmartDelete} className="p-2.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-colors" title={selectedFiles.size > 0 ? `Xóa ${selectedFiles.size} chương` : "Xóa tất cả"}><Trash2 className="w-5 h-5" /></button>
                     {!isProcessing ? (
                         <button onClick={handleStartButton} className={`flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-white shadow-lg shadow-sky-200/50 transition-all hover:-translate-y-0.5 active:translate-y-0 ${files.length === 0 ? 'bg-slate-300 cursor-not-allowed' : 'bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500'}`}>
                             <Play className="w-4 h-4 fill-current" /> {selectedFiles.size > 0 ? `Dịch ${selectedFiles.size} File` : "Bắt Đầu"}
                         </button>
                     ) : (
                         <button onClick={stopProcessing} className="flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-white bg-gradient-to-r from-rose-400 to-rose-500 shadow-lg shadow-rose-200/50 hover:-translate-y-0.5">
                             <Loader2 className="w-4 h-4 animate-spin" /> Dừng Lại
                         </button>
                     )}
                </div>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-1">
                {files.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-400 border-2 border-dashed border-slate-300/50 rounded-3xl bg-white/30 transition-all hover:border-sky-300/50 hover:bg-sky-50/10">
                        <div className="p-8 bg-white rounded-full shadow-lg shadow-sky-100 mb-6 animate-in zoom-in duration-500"><FileArchive className="w-16 h-16 text-sky-200" /></div>
                        <h3 className="text-xl font-display font-bold text-slate-600 mb-2">Chưa có chương truyện nào</h3>
                        <p className="text-sm text-slate-400 mb-8 max-w-xs text-center leading-relaxed">Kéo thả file .txt, .zip, .epub, .docx vào đây để bắt đầu dịch.</p>
                        <div className="flex gap-3">
                            <label className="group relative px-6 py-3 bg-gradient-to-r from-sky-500 to-blue-600 text-white rounded-2xl font-bold shadow-xl shadow-sky-200/50 hover:shadow-sky-300/60 transition-all cursor-pointer hover:-translate-y-1 active:translate-y-0 active:scale-95 flex items-center gap-2 overflow-hidden">
                                <div className="absolute inset-0 bg-white/20 translate-y-full group-hover:translate-y-0 transition-transform duration-300"></div>
                                <FileUp className="w-4 h-4" /> <span>Tải Truyện Lên</span>
                                <input type="file" multiple accept=".txt,.zip,.epub,.docx,.doc" className="hidden" onChange={handleFileUpload} />
                            </label>
                            <button onClick={() => setShowPasteModal(true)} className="px-6 py-3 bg-white border border-slate-200 text-slate-600 hover:text-orange-600 hover:border-orange-200 rounded-2xl font-bold shadow-sm hover:shadow-md transition-all flex items-center gap-2">
                                <Clipboard className="w-4 h-4" /> <span>Paste Văn Bản</span>
                            </button>
                        </div>
                        <p className="text-[10px] font-medium text-slate-300 mt-6 uppercase tracking-widest">Hỗ trợ Batch Processing</p>
                    </div>
                ) : (
                    <div className="grid gap-4 grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 pb-24">
                        {files.map(file => {
                            const isSelected = selectedFiles.has(file.id);
                            // Visuals for Repairing state
                            const isRepairing = file.status === FileStatus.REPAIRING;
                            const isProcessing = file.status === FileStatus.PROCESSING;
                            
                            return (
                                <div key={file.id} onClick={(e) => { if(!(e.target as HTMLElement).closest('button')) handleSelectFile(file.id, e.shiftKey) }} className={`group relative bg-white/80 backdrop-blur-sm p-4 rounded-2xl border transition-all duration-300 hover:shadow-lg cursor-pointer ${isSelected ? 'ring-2 ring-sky-400 border-sky-400 bg-sky-50/50' : 'border-white/50 hover:border-sky-200 shadow-sm'} ${(isProcessing || isRepairing) ? 'ring-1 ring-sky-300' : ''}`}>
                                    <div className="flex items-start gap-4">
                                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 shadow-inner transition-transform group-hover:scale-105 ${
                                            file.status === FileStatus.COMPLETED ? 'bg-emerald-100 text-emerald-600' : 
                                            file.status === FileStatus.ERROR ? 'bg-rose-100 text-rose-500' : 
                                            isRepairing ? 'bg-purple-100 text-purple-600 animate-pulse' :
                                            isProcessing ? 'bg-sky-100 text-sky-600 animate-pulse' : 
                                            'bg-slate-100 text-slate-400'}`}>
                                            {file.status === FileStatus.COMPLETED ? <Check className="w-6 h-6" /> : 
                                             file.status === FileStatus.ERROR ? <AlertTriangle className="w-6 h-6" /> : 
                                             isRepairing ? <Hammer className="w-6 h-6 animate-bounce" /> :
                                             isProcessing ? <Loader2 className="w-6 h-6 animate-spin" /> : 
                                             <FileText className="w-6 h-6" />}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex justify-between items-start mb-1">
                                                <h3 className="font-bold text-slate-700 truncate text-sm flex-1 mr-2">{file.name}</h3>
                                                {file.usedModel && (<span className="text-[9px] font-bold text-white bg-gradient-to-r from-indigo-500 to-purple-500 px-2 py-0.5 rounded-full shadow-sm font-mono flex items-center gap-1"><Activity className="w-3 h-3" /> {modelConfigs.find(m => m.id === file.usedModel)?.name.split('(')[0] || 'AI'}</span>)}
                                            </div>
                                            <div className="flex items-center gap-2 mb-2"><span className={`text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider ${file.status === FileStatus.COMPLETED ? 'bg-emerald-50 text-emerald-600' : file.status === FileStatus.ERROR ? 'bg-rose-50 text-rose-600' : isRepairing ? 'bg-purple-50 text-purple-600' : isProcessing ? 'bg-sky-50 text-sky-600' : 'bg-slate-100 text-slate-500'}`}>{file.status}</span></div>
                                            <div className="flex items-center justify-between text-[10px] font-medium border-t border-slate-100 pt-2 mt-2">
                                                <div className="flex flex-col"><span className="text-slate-400">Gốc</span><span className="text-slate-600">{formatNumber(file.originalCharCount)}</span></div>
                                                {file.translatedContent && (<><ArrowRight className="w-3 h-3 text-slate-300" /><div className="flex flex-col text-right"><span className="text-slate-400">Dịch</span><span className="text-slate-600">{formatNumber(file.translatedContent.length)}</span></div></>)}
                                            </div>
                                            {(file.status === FileStatus.COMPLETED) && <div className="mt-1 flex justify-between items-center text-[10px]"><span className="text-slate-300 font-mono" title="Tỷ lệ độ dài">x{((file.translatedContent?.length || 0) / file.originalCharCount).toFixed(1)}</span><span className={file.remainingRawCharCount > 0 ? "text-rose-500 font-bold bg-rose-50 px-1 rounded" : "text-emerald-500"}>{file.remainingRawCharCount > 0 ? `${file.remainingRawCharCount} raw` : "Sạch 100%"}</span></div>}
                                            {(isProcessing || isRepairing) && (<div className="mt-2 h-1 w-full bg-slate-100 rounded-full overflow-hidden"><div className={`h-full animate-[loading_1s_ease-in-out_infinite] w-1/2 rounded-full ${isRepairing ? 'bg-purple-500' : 'bg-sky-500'}`} /></div>)}
                                        </div>
                                    </div>
                                    <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                         <button onClick={(e) => requestRetranslateSingle(e, file.id)} className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-100" title="Dịch lại chương này"><RefreshCw className="w-3.5 h-3.5" /></button>
                                         {file.status === FileStatus.ERROR && (<button onClick={(e) => {e.stopPropagation(); setErrorFileId(file.id)}} className="p-1.5 bg-rose-100 text-rose-600 rounded-lg hover:bg-rose-200"><Info className="w-3.5 h-3.5" /></button>)}
                                         {file.status === FileStatus.COMPLETED && (<button onClick={(e) => {e.stopPropagation(); openEditor(file)}} className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-100"><Edit3 className="w-3.5 h-3.5" /></button>)}
                                         <button onClick={(e) => {e.stopPropagation(); handleRemoveFile(file.id)}} className="p-1.5 bg-slate-100 text-slate-500 rounded-lg hover:bg-rose-50 hover:text-rose-600"><X className="w-3.5 h-3.5" /></button>
                                    </div>
                                    {isSelected && <div className="absolute top-0 right-0 p-2"><div className="w-3 h-3 bg-sky-500 rounded-full ring-2 ring-white"></div></div>}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </main>
      </div>
      
      {/* ... (Rest of EPUB Modal, Context Builder, etc. remain unchanged) ... */}
      {showEpubModal && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-300">
              <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200 border border-white/40 ring-1 ring-black/5">
                  <div className="p-6">
                      <div className="flex items-center gap-4 mb-6">
                          <div className="w-12 h-12 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                              <Book className="w-6 h-6" />
                          </div>
                          <div>
                              <h3 className="text-lg font-bold text-slate-800">Tạo Ebook (EPUB)</h3>
                              <p className="text-xs text-slate-500">Xuất bản {files.filter(f => f.status === FileStatus.COMPLETED).length} chương đã dịch.</p>
                          </div>
                      </div>
                      
                      <div className="space-y-4 mb-6">
                          <div className="flex gap-4">
                              <label className="w-20 h-28 bg-slate-100 rounded-lg border border-dashed border-slate-300 overflow-hidden flex-shrink-0 cursor-pointer hover:bg-slate-200 transition-colors relative group">
                                  {coverPreviewUrl ? (
                                      <img src={coverPreviewUrl} alt="Cover" className="w-full h-full object-cover" />
                                  ) : (
                                      <div className="w-full h-full flex flex-col items-center justify-center text-slate-400">
                                          <ImageIcon className="w-6 h-6 mb-1" />
                                          <span className="text-[8px] font-bold uppercase">No Cover</span>
                                      </div>
                                  )}
                                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                      <Upload className="w-5 h-5 text-white" />
                                  </div>
                                  <input type="file" accept="image/*" className="hidden" onChange={handleCoverUpload} />
                              </label>
                              <div className="flex-1 space-y-3">
                                  <div>
                                      <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Tiêu đề Ebook</label>
                                      <input type="text" className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-300" value={storyInfo.title} onChange={e => setStoryInfo({...storyInfo, title: e.target.value})} placeholder="Nhập tên truyện" />
                                  </div>
                                  <div>
                                      <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Tác giả</label>
                                      <input type="text" className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-300" value={storyInfo.author} onChange={e => setStoryInfo({...storyInfo, author: e.target.value})} placeholder="Nhập tên tác giả" />
                                  </div>
                              </div>
                          </div>
                          <div className="text-xs text-slate-500 bg-blue-50 p-3 rounded-xl border border-blue-100 flex gap-2">
                              <Info className="w-4 h-4 text-blue-500 shrink-0" />
                              <p>File EPUB sẽ được tạo tự động với Mục lục và Metadata chuẩn. Có thể đọc trên Apple Books, Google Play Books, Kindle (cần convert).</p>
                          </div>
                      </div>

                      <div className="flex gap-3">
                          <button onClick={() => setShowEpubModal(false)} className="flex-1 py-3 text-slate-500 font-bold hover:bg-slate-50 rounded-xl transition-colors text-xs border border-transparent hover:border-slate-200">Đóng</button>
                          <button onClick={executeDownloadEpub} disabled={isGeneratingEpub} className="flex-[2] py-3 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white rounded-xl font-bold shadow-lg shadow-indigo-200/50 flex items-center justify-center gap-2 text-xs transition-all active:scale-95 disabled:opacity-70 disabled:cursor-not-allowed">
                              {isGeneratingEpub ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                              {isGeneratingEpub ? "Đang đóng gói..." : "Tải Xuống Ngay"}
                          </button>
                      </div>
                  </div>
              </div>
          </div>
      )}

      {showContextBuilder && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-300">
               <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl h-[80vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 border border-white/40 ring-1 ring-black/5 relative">
                   <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-gradient-to-r from-amber-50 to-orange-50">
                       <div className="flex items-center gap-3">
                           <div className="p-2 bg-white rounded-xl shadow-sm"><Users className="w-6 h-6 text-amber-500" /></div>
                           <div><h3 className="font-display font-bold text-lg text-slate-800">Hồ Sơ Nhân Vật & Quan Hệ</h3><p className="text-xs text-slate-500">Giúp AI hiểu rõ Giới tính, Vai vế và cách Xưng hô</p></div>
                       </div>
                       <button onClick={() => setShowContextBuilder(false)} className="p-2 hover:bg-slate-100 rounded-full text-slate-400"><X className="w-5 h-5" /></button>
                   </div>
                   <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50">
                       <div className="space-y-6">
                           <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-4">
                               <div className="grid grid-cols-2 gap-4">
                                   <div><label className="text-xs font-bold text-slate-400 uppercase ml-1 mb-1 block">Tên nhân vật</label><input type="text" className="w-full px-4 py-2.5 bg-slate-50 focus:bg-white ring-1 ring-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-amber-300 transition-all" value={newChar.name} onChange={e => setNewChar({...newChar, name: e.target.value})} placeholder="VD: Tiêu Viêm" /></div>
                                   <div><label className="text-xs font-bold text-slate-400 uppercase ml-1 mb-1 block">Giới tính</label><select className="w-full px-4 py-2.5 bg-slate-50 focus:bg-white ring-1 ring-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-amber-300 transition-all" value={newChar.gender} onChange={e => setNewChar({...newChar, gender: e.target.value as any})}><option value="Nam">Nam (Hắn, Y, Gã...)</option><option value="Nữ">Nữ (Nàng, Cô ấy, Thị...)</option><option value="Khác">Khác / Chưa rõ</option></select></div>
                               </div>
                               <div className="grid grid-cols-2 gap-4">
                                   <div><label className="text-xs font-bold text-slate-400 uppercase ml-1 mb-1 block">Vai trò / Quan hệ chính</label><input type="text" className="w-full px-4 py-2.5 bg-slate-50 focus:bg-white ring-1 ring-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-amber-300 transition-all" value={newChar.role} onChange={e => setNewChar({...newChar, role: e.target.value})} placeholder="VD: Nhân vật chính, Sư phụ..." /></div>
                                   <div><label className="text-xs font-bold text-slate-400 uppercase ml-1 mb-1 block">Xưng hô đặc biệt</label><input type="text" className="w-full px-4 py-2.5 bg-slate-50 focus:bg-white ring-1 ring-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-amber-300 transition-all" value={newChar.pronouns} onChange={e => setNewChar({...newChar, pronouns: e.target.value})} placeholder="VD: Ta - Nàng, Đệ tử - Sư tôn" /></div>
                               </div>
                               <div><label className="text-xs font-bold text-slate-400 uppercase ml-1 mb-1 block">Ghi chú thêm</label><input type="text" className="w-full px-4 py-2.5 bg-slate-50 focus:bg-white ring-1 ring-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-amber-300 transition-all" value={newChar.notes} onChange={e => setNewChar({...newChar, notes: e.target.value})} placeholder="VD: Tính cách lạnh lùng, hay cười..." /></div>
                               <button onClick={addCharacter} className="w-full py-2.5 bg-amber-100 hover:bg-amber-200 text-amber-700 font-bold rounded-xl transition-colors flex items-center justify-center gap-2"><UserPlus className="w-4 h-4" /> Thêm Nhân Vật</button>
                           </div>
                           <div className="space-y-2">
                               {charProfiles.length === 0 ? (<div className="text-center py-8 text-slate-400 text-sm">Chưa có hồ sơ nào. Hãy thêm nhân vật quan trọng.</div>) : (charProfiles.map(char => (<div key={char.id} className="bg-white p-3 rounded-xl border border-slate-100 flex items-center justify-between group hover:border-amber-200 transition-colors"><div className="flex items-center gap-3"><div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ${char.gender === 'Nam' ? 'bg-blue-100 text-blue-600' : char.gender === 'Nữ' ? 'bg-pink-100 text-pink-600' : 'bg-slate-100 text-slate-500'}`}>{char.name.charAt(0)}</div><div><div className="font-bold text-sm text-slate-700 flex items-center gap-2">{char.name}<span className="text-[10px] font-normal px-1.5 py-0.5 bg-slate-100 rounded text-slate-500">{char.gender}</span></div><div className="text-xs text-slate-500">{char.role} {char.pronouns && <span className="mx-1.5 text-slate-300">|</span>} {char.pronouns && <span className="text-amber-600 italic">"{char.pronouns}"</span>}</div></div></div><button onClick={() => removeCharacter(char.id)} className="p-2 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"><Trash2 className="w-4 h-4" /></button></div>)))}
                           </div>
                       </div>
                   </div>
                   <div className="px-6 py-4 border-t border-slate-100 bg-white flex justify-end gap-3">
                       <button onClick={() => setShowContextBuilder(false)} className="px-5 py-2.5 text-slate-500 font-bold hover:bg-slate-50 rounded-xl transition-colors text-xs">Đóng</button>
                       <button onClick={saveContextFromBuilder} className="px-6 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold shadow-lg shadow-amber-200/50 transition-all flex items-center gap-2 text-xs"><Save className="w-4 h-4" /> Lưu vào Ngữ Cảnh</button>
                   </div>
               </div>
          </div>
      )}

      {showSmartStartModal && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-300">
           <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto custom-scrollbar animate-in zoom-in-95 duration-200 border border-white/40 ring-1 ring-black/5 relative">
              <div className="absolute top-0 inset-x-0 h-32 bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 opacity-10"></div>
              <div className="px-8 py-6 relative">
                 <div className="w-12 h-12 bg-gradient-to-tr from-indigo-500 to-purple-600 rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-200 mb-4"><Wand2 className="w-6 h-6 text-white" /></div>
                 <h2 className="text-2xl font-display font-bold text-slate-800 mb-2">Thiết lập AI Thông minh</h2>
                 <p className="text-sm text-slate-500 leading-relaxed">{!isDefaultPromptUI ? "Bạn đã có Prompt tùy chỉnh, nhưng hệ thống chưa có thông tin Ngữ cảnh/Glossary. Để đảm bảo chất lượng, hãy để AI phân tích trước." : "Hệ thống nhận thấy bạn chưa cấu hình đầy đủ. Hãy cung cấp thông tin để AI tự động tối ưu Prompt và Ngữ cảnh trước khi dịch."}</p>
              </div>
              {smartStartStep === 'idle' ? (
                  <div className="px-8 pb-8 space-y-4 relative">
                      <div className="space-y-4">
                          <input type="text" className="w-full px-4 py-3 bg-slate-50 focus:bg-white ring-1 ring-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-400 transition-all placeholder:font-normal" value={storyInfo.title} onChange={e => setStoryInfo({...storyInfo, title: e.target.value})} placeholder="Nhập tên truyện..." autoFocus />
                          <input type="text" className="w-full px-4 py-3 bg-slate-50 focus:bg-white ring-1 ring-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-400 transition-all placeholder:font-normal" value={storyInfo.author} onChange={e => setStoryInfo({...storyInfo, author: e.target.value})} placeholder="Nhập tên tác giả..." />
                          <TagInput label="Ngôn ngữ gốc" icon={<Globe className="w-3.5 h-3.5" />} options={AVAILABLE_LANGUAGES} selected={storyInfo.languages} onChange={v => setStoryInfo({...storyInfo, languages: v})} placeholder="Chọn ngôn ngữ..." />
                          <TagInput label="Thể loại" icon={<Tags className="w-3.5 h-3.5" />} options={AVAILABLE_GENRES} selected={storyInfo.genres} onChange={v => setStoryInfo({...storyInfo, genres: v})} placeholder="+ Thể loại"/>
                           <TagInput label="Tính cách Main" icon={<Users className="w-3.5 h-3.5" />} options={AVAILABLE_PERSONALITIES} selected={storyInfo.mcPersonality} onChange={v => setStoryInfo({...storyInfo, mcPersonality: v})} placeholder="+ Tính cách"/>
                            <div className="grid grid-cols-2 gap-3">
                                 <TagInput label="Bối cảnh" icon={<Palette className="w-3.5 h-3.5" />} options={AVAILABLE_SETTINGS} selected={storyInfo.worldSetting} onChange={v => setStoryInfo({...storyInfo, worldSetting: v})} placeholder="+ Bối cảnh"/>
                                 <TagInput label="Lưu phái" icon={<Sword className="w-3.5 h-3.5" />} options={AVAILABLE_FLOWS} selected={storyInfo.sectFlow} onChange={v => setStoryInfo({...storyInfo, sectFlow: v})} placeholder="+ Lưu phái"/>
                            </div>
                      </div>
                      
                      {!isDefaultPromptUI ? (
                        <div className="bg-indigo-50/50 p-3 rounded-xl border border-indigo-100 mb-3 space-y-2 mt-2">
                            <div className="flex items-center gap-2">
                                <span className="text-[10px] font-bold bg-indigo-100 text-indigo-600 px-2 py-0.5 rounded flex items-center gap-1"><PenTool className="w-3 h-3" /> Phát hiện Prompt tùy chỉnh</span>
                            </div>
                            <label className="flex items-start gap-3 p-2 bg-white rounded-lg border border-indigo-100 cursor-pointer hover:border-indigo-300 transition-all shadow-sm">
                                <input type="radio" name="promptMode" className="mt-1 w-4 h-4 text-indigo-600 focus:ring-indigo-500"
                                    checked={!autoOptimizePrompt}
                                    onChange={() => setAutoOptimizePrompt(false)}
                                />
                                <div>
                                    <span className="block text-xs font-bold text-slate-700">Sử dụng Prompt hiện tại</span>
                                    <span className="block text-[10px] text-slate-500 leading-tight">Dùng nguyên văn prompt bạn đã chỉnh sửa để phân tích ngữ cảnh và dịch.</span>
                                </div>
                            </label>
                            <label className="flex items-start gap-3 p-2 bg-white rounded-lg border border-indigo-100 cursor-pointer hover:border-indigo-300 transition-all shadow-sm">
                                <input type="radio" name="promptMode" className="mt-1 w-4 h-4 text-indigo-600 focus:ring-indigo-500"
                                    checked={autoOptimizePrompt}
                                    onChange={() => setAutoOptimizePrompt(true)}
                                />
                                <div>
                                    <span className="block text-xs font-bold text-slate-700">AI Viết lại Prompt (Nâng cao)</span>
                                    <span className="block text-[10px] text-slate-500 leading-tight">AI sẽ đọc prompt của bạn + thông tin truyện để tối ưu hóa chuyên sâu hơn.</span>
                                </div>
                            </label>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 px-1 pt-1">
                            <input type="checkbox" id="autoOptimize" className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500" checked={autoOptimizePrompt} onChange={e => setAutoOptimizePrompt(e.target.checked)} />
                            <label htmlFor="autoOptimize" className="text-xs font-bold text-indigo-600 cursor-pointer select-none">Tự động viết lại Prompt chuyên sâu (Khuyên dùng)</label>
                        </div>
                      )}

                      <div className="pt-2 flex gap-3">
                          <button onClick={handleSkipSmartStart} className="flex-1 py-3 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl font-bold transition-all text-xs" title="Sử dụng Prompt mặc định và không phân tích ngữ cảnh">Dịch luôn (Prompt Gốc)</button>
                          <button onClick={handleSmartStartRun} className="flex-[2] py-3 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white rounded-xl font-bold shadow-lg shadow-indigo-200/50 active:scale-95 transition-all flex items-center justify-center gap-2"><Sparkles className="w-4 h-4 fill-white/20" /> {!isDefaultPromptUI ? "Phân tích Ngữ Cảnh & Dịch" : "Tự Động Thiết Lập & Dịch"}</button>
                      </div>
                  </div>
              ) : (
                  <div className="px-8 pb-10 pt-2 flex flex-col items-center justify-center text-center space-y-6">
                      <div className="relative"><div className="w-20 h-20 rounded-full border-4 border-indigo-100 border-t-indigo-500 animate-spin"></div><div className="absolute inset-0 flex items-center justify-center">{smartStartStep === 'optimizing' ? <Wrench className="w-8 h-8 text-indigo-500" /> : <Brain className="w-8 h-8 text-purple-500" />}</div></div>
                      <div><h3 className="text-lg font-bold text-slate-800 mb-1">{smartStartStep === 'optimizing' ? "Đang thiết kế Prompt..." : "Đang đọc & phân tích ngữ cảnh..."}</h3><p className="text-xs text-slate-400 uppercase tracking-wider font-medium">Vui lòng đợi giây lát</p></div>
                  </div>
              )}
           </div>
        </div>
      )}
      
      {editingFileId && editingFile && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
              <div className="bg-white rounded-3xl shadow-2xl w-full max-w-6xl h-[85vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 border border-white/20 ring-1 ring-black/5">
                  <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-white">
                      <div className="flex items-center gap-3">
                          <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl"><Columns className="w-5 h-5" /></div>
                          <div>
                              <h3 className="font-display font-bold text-lg text-slate-800">So Sánh & Biên Tập</h3>
                              <p className="text-xs text-slate-500 flex items-center gap-1 font-mono">{editingFile.name} <span className="w-1 h-1 rounded-full bg-slate-300"></span> Split View</p>
                          </div>
                      </div>
                      <div className="flex gap-2 items-center">
                          {glossarySelection && (
                              <button onClick={addToGlossary} className="px-3 py-2 bg-emerald-50 text-emerald-600 border border-emerald-200 rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-emerald-100 mr-2 animate-in fade-in slide-in-from-top-2">
                                  <Link2 className="w-3.5 h-3.5" /> Thêm "{glossarySelection.raw}={glossarySelection.edit}"
                              </button>
                          )}
                          <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl mr-2">
                              <button onClick={() => setIsHighlightMode(false)} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${!isHighlightMode ? 'bg-white text-slate-700 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>Edit</button>
                              <button onClick={() => setIsHighlightMode(true)} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${isHighlightMode ? 'bg-white text-rose-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}><Bug className="w-3 h-3" /> Check Raw</button>
                          </div>
                          <button onClick={copyToClipboard} className="p-2.5 hover:bg-slate-100 rounded-xl text-slate-500 transition-colors border border-transparent hover:border-slate-200" title="Copy bản dịch"><Copy className="w-4 h-4" /></button>
                          <button onClick={saveEditor} className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-lg shadow-indigo-200/50 transition-all flex items-center gap-2 text-xs"><Save className="w-4 h-4" /> Lưu Lại</button>
                          <button onClick={() => setEditingFileId(null)} className="p-2.5 hover:bg-slate-100 rounded-full text-slate-400 hover:text-slate-600 transition-colors"><X className="w-5 h-5" /></button>
                      </div>
                  </div>
                  
                  <div className="flex-1 bg-slate-50 relative overflow-hidden flex flex-col md:flex-row">
                       <div className="flex-1 border-r border-slate-200/60 flex flex-col h-1/2 md:h-auto min-h-0">
                           <div className="px-4 py-2.5 bg-slate-100/50 border-b border-slate-200/60 text-xs font-bold text-slate-500 uppercase tracking-wider flex justify-between items-center backdrop-blur-sm sticky top-0 z-10">
                               <span className="flex items-center gap-1.5"><FileText className="w-3.5 h-3.5" /> Bản Gốc (Raw)</span>
                               <span className="text-[10px] bg-slate-200 px-1.5 py-0.5 rounded text-slate-600 font-mono">Read-only</span>
                           </div>
                           <div 
                               className="flex-1 overflow-y-auto p-6 bg-slate-50/30 custom-scrollbar"
                               ref={rawPanelRef}
                               onScroll={(e) => handleSyncScroll(e, true)}
                               onMouseUp={() => handleSelection(true)}
                           >
                               <div className="whitespace-pre-wrap font-mono text-sm leading-relaxed text-slate-600 selection:bg-slate-200">
                                   {editingFile.content}
                               </div>
                           </div>
                       </div>

                       <div className="flex-1 flex flex-col h-1/2 md:h-auto min-h-0 bg-white relative group/editor">
                           <div className="px-4 py-2.5 bg-white border-b border-slate-100 text-xs font-bold text-indigo-600 uppercase tracking-wider flex justify-between items-center sticky top-0 z-10">
                               <span className="flex items-center gap-1.5"><Edit3 className="w-3.5 h-3.5" /> Bản Dịch (Editor)</span>
                               <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${isHighlightMode ? 'bg-rose-100 text-rose-600' : 'bg-indigo-50 text-indigo-600'}`}>{isHighlightMode ? 'Checking Raw' : 'Editable'}</span>
                           </div>
                           
                           {isHighlightMode && (
                               <div 
                                   ref={highlightOverlayRef}
                                   className="absolute inset-0 top-[41px] p-6 whitespace-pre-wrap font-serif text-lg leading-loose text-transparent pointer-events-none z-0 overflow-hidden"
                                   aria-hidden="true"
                               >
                                   {editContent.split('').map((char, index) => {
                                       const isForeign = FOREIGN_CHARS_REGEX.test(char);
                                       return (
                                           <span key={index} className={isForeign ? "bg-rose-300 text-transparent" : ""}>{char}</span>
                                       );
                                   })}
                               </div>
                           )}

                           <textarea 
                               ref={editPanelRef}
                               className={`flex-1 w-full h-full p-6 resize-none outline-none font-serif text-lg leading-loose bg-transparent custom-scrollbar selection:bg-indigo-100 selection:text-indigo-900 z-10 ${isHighlightMode ? 'text-slate-800/50' : 'text-slate-800'}`}
                               value={editContent} 
                               onChange={e => setEditContent(e.target.value)} 
                               onScroll={(e) => handleSyncScroll(e, false)}
                               onMouseUp={() => handleSelection(false)}
                               spellCheck={false}
                               placeholder="Nhập nội dung dịch tại đây..."
                           ></textarea>
                       </div>
                  </div>
              </div>
          </div>
      )}
      
      {errorFileId && errorFile && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/20 backdrop-blur-sm p-4 animate-in fade-in duration-200">
              <div className="bg-white/90 backdrop-blur-xl rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden animate-in zoom-in-95 duration-200 border border-white/40 ring-1 ring-black/5">
                  <div className="px-6 py-5 border-b border-slate-100 flex justify-between items-center">
                      <div className="flex items-center gap-3">
                          <div className="p-2 bg-rose-100 rounded-xl"><ShieldAlert className="w-6 h-6 text-rose-600" /></div>
                          <div><h3 className="font-display font-bold text-lg text-slate-800">Chi tiết lỗi</h3><p className="text-xs text-slate-500 font-mono">{errorFile.name}</p></div>
                      </div>
                      <button onClick={() => setErrorFileId(null)} className="p-2 hover:bg-slate-100 rounded-full text-slate-400"><X className="w-5 h-5" /></button>
                  </div>
                  <div className="p-6 space-y-4">
                      <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 font-mono text-sm text-rose-600 break-words max-h-60 overflow-y-auto custom-scrollbar">{errorFile.errorMessage || "Unknown error"}</div>
                  </div>
                  <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-3">
                      <button onClick={() => retrySingleFile(errorFile.id)} className="px-6 py-2.5 bg-rose-500 hover:bg-rose-600 text-white rounded-xl font-bold shadow-lg shadow-rose-200/50 flex items-center gap-2"><RefreshCw className="w-4 h-4" /> Thử lại</button>
                  </div>
              </div>
          </div>
      )}
      
      {files.length > 0 && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 animate-in slide-in-from-bottom-10 fade-in duration-500">
              <div className="glass-panel px-2 py-2 rounded-full shadow-2xl flex items-center gap-2 border border-white/50 bg-white/80">
                  <div className="px-4 py-2 flex flex-col items-center justify-center border-r border-slate-200 pr-4 mr-1">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Tiến độ</span>
                      <span className="text-sm font-bold text-slate-700">{files.filter(f => f.status === FileStatus.COMPLETED).length} / {files.length}</span>
                  </div>
                  <label className="flex flex-col items-center justify-center w-16 h-14 rounded-2xl hover:bg-slate-100 cursor-pointer transition-colors group relative">
                      <FileUp className="w-6 h-6 text-slate-400 group-hover:text-sky-600 transition-colors mb-1" />
                      <span className="text-[9px] font-medium text-slate-500">Thêm</span>
                      <input type="file" multiple accept=".txt,.zip,.epub,.docx,.doc" className="hidden" onChange={handleFileUpload} />
                  </label>
                  <button onClick={handleDownloadRaw} className="flex flex-col items-center justify-center w-16 h-14 rounded-2xl hover:bg-amber-50 cursor-pointer transition-colors group">
                      <FileDown className="w-6 h-6 text-slate-400 group-hover:text-amber-600 transition-colors mb-1" />
                      <span className="text-[9px] font-medium text-slate-500 group-hover:text-amber-700">Raw</span>
                  </button>
                  <button onClick={handleDownloadMerged} disabled={stats.completed === 0} className="flex flex-col items-center justify-center w-16 h-14 rounded-2xl hover:bg-emerald-50 disabled:opacity-50 disabled:hover:bg-transparent cursor-pointer transition-colors group">
                      <Download className="w-6 h-6 text-slate-400 group-hover:text-emerald-600 transition-colors mb-1" />
                      <span className="text-[9px] font-medium text-slate-500 group-hover:text-emerald-700">Gộp</span>
                  </button>
                  {/* NEW DOWNLOAD SELECTED BUTTON */}
                  <button onClick={handleDownloadSelected} disabled={selectedFiles.size === 0} className="flex flex-col items-center justify-center w-16 h-14 rounded-2xl hover:bg-cyan-50 disabled:opacity-50 disabled:hover:bg-transparent cursor-pointer transition-colors group" title="Tải File Đã Chọn">
                      <FileOutput className="w-6 h-6 text-slate-400 group-hover:text-cyan-600 transition-colors mb-1" />
                      <span className="text-[9px] font-medium text-slate-500 group-hover:text-cyan-700">Chọn</span>
                  </button>
                  <button onClick={() => setShowEpubModal(true)} disabled={stats.completed === 0} className="flex flex-col items-center justify-center w-16 h-14 rounded-2xl hover:bg-indigo-50 disabled:opacity-50 disabled:hover:bg-transparent cursor-pointer transition-colors group">
                      <Book className="w-6 h-6 text-slate-400 group-hover:text-indigo-600 transition-colors mb-1" />
                      <span className="text-[9px] font-medium text-slate-500 group-hover:text-indigo-700">Ebook</span>
                  </button>
                  {isProcessing ? (
                      <button onClick={stopProcessing} className="w-14 h-14 bg-rose-500 hover:bg-rose-600 rounded-full flex items-center justify-center text-white shadow-lg shadow-rose-200 transition-transform hover:scale-105 active:scale-95 ml-2"><Loader2 className="w-6 h-6 animate-spin" /></button>
                  ) : (
                      <button onClick={handleStartButton} className="w-14 h-14 bg-gradient-to-br from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 rounded-full flex items-center justify-center text-white shadow-lg shadow-sky-200 transition-transform hover:scale-105 active:scale-95 ml-2"><Play className="w-6 h-6 fill-current ml-0.5" /></button>
                  )}
              </div>
          </div>
      )}

    </div>
  );
};

export default App;