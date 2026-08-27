import React from 'react';
import { FileText, Clock, Hourglass, Gauge, Timer, Zap, Square, ArrowRight, Check, RefreshCw, Search, RotateCcw, Sparkles, Clipboard, Plus, Trash2, Play, Loader2, FileArchive, FileUp, AlertTriangle, Hammer, Activity, Info, Edit3, X } from 'lucide-react';
import { FileItem, FileStatus, ModelQuota } from '../../types';

export interface ChaptersTabProps {
    activeTab: 'config' | 'chapters';
    stats: any;
    formatNumber: (n: number) => string;
    isProcessing: boolean;
    startTime: number | null;
    endTime: number | null;
    translationSpeed: number;
    eta: string;
    activeBatches: number;
    getAdaptiveConcurrency: () => number;
    translatedCharsTotal: number;
    progressPercentage: number;
    
    selectAll: () => void;
    rangeStart: string;
    setRangeStart: (val: string) => void;
    rangeEnd: string;
    setRangeEnd: (val: string) => void;
    handleRangeSelect: () => void;
    
    selectedFiles: Set<string>;
    setShowRetranslateModal: (val: boolean) => void;
    setShowFindReplace: (val: boolean) => void;
    handleResetStuck: () => void;
    handleRetryAllFailed: () => void;
    runSmartAutomation: () => void;
    
    setShowPasteModal: (val: boolean) => void;
    handleFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
    handleSmartDelete: () => void;
    handleStartButton: () => void;
    stopProcessing: () => void;
    
    files: FileItem[];
    handleSelectFile: (id: string, isShiftMode: boolean) => void;
    modelConfigs: ModelQuota[];
    requestRetranslateSingle: (e: React.MouseEvent, id: string) => void;
    setErrorFileId: (id: string | null) => void;
    openEditor: (file: FileItem) => void;
    handleRemoveFile: (id: string) => void;
}

export const ChaptersTab: React.FC<ChaptersTabProps> = ({
    activeTab, stats, formatNumber, isProcessing, startTime, endTime, translationSpeed, eta, activeBatches, getAdaptiveConcurrency, translatedCharsTotal, progressPercentage,
    selectAll, rangeStart, setRangeStart, rangeEnd, setRangeEnd, handleRangeSelect,
    selectedFiles, setShowRetranslateModal, setShowFindReplace, handleResetStuck, handleRetryAllFailed, runSmartAutomation,
    setShowPasteModal, handleFileUpload, handleSmartDelete, handleStartButton, stopProcessing,
    files, handleSelectFile, modelConfigs, requestRetranslateSingle, setErrorFileId, openEditor, handleRemoveFile
}) => {
    return (
        <div className={`w-full h-full flex-col min-w-0 relative gap-6 ${activeTab === 'chapters' ? 'flex' : 'hidden'}`}>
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
                 <div className="glass-panel px-6 py-3 rounded-2xl flex flex-wrap items-center justify-between gap-4 animate-in slide-in-from-top-4">
                     <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-500">
                         <div className="flex items-center gap-2"><Clock className="w-4 h-4 text-sky-500" /> <span>Bắt đầu: {new Date(startTime!).toLocaleTimeString()}</span></div>
                         <div className="flex items-center gap-2"><Hourglass className={`w-4 h-4 ${!endTime ? 'animate-spin text-amber-500' : 'text-slate-400'}`} /> 
                            <span className="font-mono text-slate-700 font-bold">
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
                         {translationSpeed > 0 && isProcessing && (
                            <div className="flex items-center gap-1.5 text-emerald-600 font-bold bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-100" title="Tốc độ dịch 3 phút gần nhất">
                                <Gauge className="w-3.5 h-3.5" />
                                <span>{formatNumber(translationSpeed)} ký tự/phút</span>
                            </div>
                         )}
                         {eta && isProcessing && (
                            <div className="flex items-center gap-1.5 text-sky-600 font-bold bg-sky-50 px-2.5 py-1 rounded-lg border border-sky-100" title="Thời gian ước tính còn lại">
                                <Timer className="w-3.5 h-3.5" />
                                <span>Còn: {eta}</span>
                            </div>
                         )}
                         {isProcessing && (
                            <div className="flex items-center gap-1 text-indigo-600 font-semibold bg-indigo-50 px-2 py-1 rounded-lg border border-indigo-100 text-[11px]" title="Số luồng dịch song song thích ứng theo RPM">
                                <Zap className="w-3 h-3 text-indigo-500" />
                                <span>Luồng: {activeBatches}/{getAdaptiveConcurrency()}</span>
                            </div>
                         )}
                         {translatedCharsTotal > 0 && (
                            <span className="text-[11px] text-slate-400 font-mono hidden xl:inline">
                                ({formatNumber(translatedCharsTotal)} ký tự đã dịch)
                            </span>
                         )}
                     </div>
                     <div className="flex items-center gap-3">
                         <span className="text-xs font-bold text-slate-600 font-mono">{progressPercentage}%</span>
                         <div className="w-40 sm:w-48 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                             <div className="h-full bg-gradient-to-r from-sky-400 via-indigo-500 to-emerald-500 transition-all duration-500" style={{ width: `${progressPercentage}%` }} />
                         </div>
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
        </div>
    );
};
