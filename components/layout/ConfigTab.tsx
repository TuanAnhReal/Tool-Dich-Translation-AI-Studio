import React, { useState } from 'react';
import { Cpu, RefreshCw, Zap, Loader2, AlertCircle, Database, Sparkles, BookOpen, Wand2, Feather, Image as ImageIcon, Upload, Users, Brain, StickyNote, RotateCcw, Wrench, BookA, Settings, HardDriveDownload, HardDriveUpload, Trash2, Globe, Tags, Palette, Sword } from 'lucide-react';
import { TagInput } from '../common/TagInput';
import { FileItem, FileStatus, StoryInfo, ModelUsage, ModelQuota } from '../../types';
import { AVAILABLE_LANGUAGES, AVAILABLE_GENRES, AVAILABLE_PERSONALITIES, AVAILABLE_SETTINGS, AVAILABLE_FLOWS, DEFAULT_PROMPT, DEFAULT_DICTIONARY } from '../../constants';
import { quotaManager } from '../../utils/quotaManager';

export interface ConfigTabProps {
    activeTab: 'config' | 'chapters';
    enabledModels: string[];
    modelConfigs: ModelQuota[];
    modelUsages: Record<string, any>;
    testingModelId: string | null;
    toggleModel: (id: string) => void;
    handleTestModel: (id: string) => void;
    handleManualResetQuota: () => void;
    
    isCacheEnabled: boolean;
    setIsCacheEnabled: (val: boolean) => void;
    cacheHitCount: number;
    setCacheHitCount: (val: number) => void;
    clearTranslationCache: () => Promise<void>;
    addToast: (msg: string, type: 'success'|'error'|'info') => void;
    
    isTwoPassMode: boolean;
    setIsTwoPassMode: (val: boolean) => void;
    
    discoveredTerms: any[];
    setShowGlossaryModal: (val: boolean) => void;
    isExtractingGlossary: boolean;
    handleExtractGlossaryManual: () => void;
    files: FileItem[];
    
    coverPreviewUrl: string | null;
    handleCoverUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
    storyInfo: StoryInfo;
    setStoryInfo: (info: StoryInfo) => void;
    quickInput: string;
    setQuickInput: (val: string) => void;
    handleQuickParse: () => void;
    setShowContextBuilder: (val: boolean) => void;
    isAnalyzingContext: boolean;
    handleAnalyzeContext: () => void;
    
    promptRef: React.RefObject<HTMLDivElement>;
    handlePromptUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
    resetPrompt: () => void;
    isOptimizingPrompt: boolean;
    handleOptimizePrompt: () => void;
    viewOriginalPrompt: boolean;
    setViewOriginalPrompt: (val: boolean) => void;
    promptTemplate: string;
    setPromptTemplate: (val: string) => void;
    
    handleDictionaryUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
    dictTab: 'default' | 'custom';
    setDictTab: (val: 'default' | 'custom') => void;
    additionalDictionary: string;
    setAdditionalDictionary: (val: string) => void;
    
    handleExportSession: () => void;
    handleImportSession: (e: React.ChangeEvent<HTMLInputElement>) => void;
    requestResetApp: () => void;
}

export const ConfigTab: React.FC<ConfigTabProps> = ({
    activeTab, enabledModels, modelConfigs, modelUsages, testingModelId, toggleModel, handleTestModel, handleManualResetQuota,
    isCacheEnabled, setIsCacheEnabled, cacheHitCount, setCacheHitCount, clearTranslationCache, addToast,
    isTwoPassMode, setIsTwoPassMode,
    discoveredTerms, setShowGlossaryModal, isExtractingGlossary, handleExtractGlossaryManual, files,
    coverPreviewUrl, handleCoverUpload, storyInfo, setStoryInfo, quickInput, setQuickInput, handleQuickParse, setShowContextBuilder, isAnalyzingContext, handleAnalyzeContext,
    promptRef, handlePromptUpload, resetPrompt, isOptimizingPrompt, handleOptimizePrompt, viewOriginalPrompt, setViewOriginalPrompt, promptTemplate, setPromptTemplate,
    handleDictionaryUpload, dictTab, setDictTab, additionalDictionary, setAdditionalDictionary,
    handleExportSession, handleImportSession, requestResetApp
}) => {
    return (
        <div className={`w-full h-full glass-panel rounded-3xl flex flex-col z-20 ${activeTab === 'config' ? 'flex' : 'hidden'}`}>
            <div className="h-full overflow-y-auto custom-scrollbar p-6 md:p-8 space-y-8 max-w-5xl mx-auto w-full">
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

                            const providerBadge = config.provider === 'groq'
                                ? 'bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800'
                                : config.provider === 'openrouter'
                                ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                                : 'bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800';

                            return (
                                <div key={config.id} className={`p-3 rounded-xl border transition-all ${isEnabled ? 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 shadow-sm' : 'bg-slate-50 dark:bg-slate-900 border-transparent opacity-60'}`}>
                                    <div className="flex items-start justify-between mb-2 gap-1">
                                        <div className="flex items-center gap-2 max-w-[65%]">
                                            <input type="checkbox" checked={isEnabled} onChange={() => toggleModel(config.id)} className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-sky-600 focus:ring-sky-500 cursor-pointer shrink-0"/>
                                            <div className="truncate">
                                                <span className={`text-xs font-bold truncate block ${isEnabled ? 'text-slate-700 dark:text-slate-200' : 'text-slate-400 dark:text-slate-500'}`}>{config.name}</span>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                            <span className={`text-[8px] font-extrabold px-1.5 py-0.5 rounded border uppercase tracking-wider ${providerBadge}`}>
                                                {config.provider || 'gemini'}
                                            </span>
                                            <button 
                                                onClick={() => handleTestModel(config.id)} 
                                                disabled={!!testingModelId}
                                                className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded text-slate-400 hover:text-sky-600"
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

                {/* === SPRINT 3: TÙY CHỌN NÂNG CAO (CACHE, 2-PASS, GLOSSARY) === */}
                <div className="space-y-4">
                    <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200 pb-2 border-b border-slate-200/60 dark:border-slate-800">
                        <Zap className="w-4 h-4 text-amber-500" />
                        <h2 className="text-sm font-display font-bold uppercase tracking-wider">Tối Ưu & Nâng Cao (Sprint 3)</h2>
                    </div>

                    <div className="space-y-3">
                        {/* 1. Translation Cache */}
                        <div className="p-3.5 bg-white dark:bg-slate-800/80 rounded-2xl border border-slate-200/80 dark:border-slate-700/60 shadow-sm space-y-2">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Database className="w-4 h-4 text-sky-500" />
                                    <div>
                                        <div className="text-xs font-bold text-slate-700 dark:text-slate-200">Translation Cache</div>
                                        <div className="text-[10px] text-slate-400">0 token cho chương đã dịch</div>
                                    </div>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input 
                                        type="checkbox" 
                                        checked={isCacheEnabled} 
                                        onChange={e => {
                                            setIsCacheEnabled(e.target.checked);
                                            try { localStorage.setItem('cache_enabled', String(e.target.checked)); } catch {}
                                        }} 
                                        className="sr-only peer" 
                                    />
                                    <div className="w-9 h-5 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-sky-500"></div>
                                </label>
                            </div>
                            {isCacheEnabled && (
                                <div className="pt-2 border-t border-slate-100 dark:border-slate-700 flex justify-between items-center text-[11px]">
                                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">⚡ Hit: <strong>{cacheHitCount}</strong> chương</span>
                                    <button 
                                        onClick={async () => { await clearTranslationCache(); setCacheHitCount(0); addToast("Đã xóa toàn bộ bộ nhớ đệm Cache", "info"); }} 
                                        className="text-[10px] text-slate-400 hover:text-rose-500 transition-colors"
                                    >
                                        Xóa Cache
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* 2. 2-Pass Translation */}
                        <div className="p-3.5 bg-white dark:bg-slate-800/80 rounded-2xl border border-slate-200/80 dark:border-slate-700/60 shadow-sm space-y-2">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Sparkles className="w-4 h-4 text-purple-500" />
                                    <div>
                                        <div className="text-xs font-bold text-slate-700 dark:text-slate-200">2-Pass Translation</div>
                                        <div className="text-[10px] text-slate-400">Pass 1 Flash &rarr; Pass 2 Pro biên tập</div>
                                    </div>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input 
                                        type="checkbox" 
                                        checked={isTwoPassMode} 
                                        onChange={e => {
                                            setIsTwoPassMode(e.target.checked);
                                            try { localStorage.setItem('two_pass_mode', String(e.target.checked)); } catch {}
                                        }} 
                                        className="sr-only peer" 
                                    />
                                    <div className="w-9 h-5 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                                </label>
                            </div>
                        </div>

                        {/* 3. Dynamic Glossary Extractor */}
                        <div className="p-3.5 bg-white dark:bg-slate-800/80 rounded-2xl border border-slate-200/80 dark:border-slate-700/60 shadow-sm space-y-2.5">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <BookOpen className="w-4 h-4 text-indigo-500" />
                                    <div className="text-xs font-bold text-slate-700 dark:text-slate-200">Glossary Động ({discoveredTerms.length})</div>
                                </div>
                                <button 
                                    onClick={() => setShowGlossaryModal(true)}
                                    className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                                >
                                    Xem bảng
                                </button>
                            </div>
                            <button 
                                onClick={handleExtractGlossaryManual}
                                disabled={isExtractingGlossary || files.filter(f => f.status === FileStatus.COMPLETED).length === 0}
                                className="w-full py-2 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                            >
                                {isExtractingGlossary ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                                <span>{isExtractingGlossary ? "Đang quét AI..." : "Quét Thuật Ngữ Mới"}</span>
                            </button>
                        </div>
                    </div>
                </div>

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
        </div>
    );
};
