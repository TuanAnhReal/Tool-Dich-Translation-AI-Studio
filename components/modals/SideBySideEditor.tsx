import React from 'react';
import { Columns, ChevronLeft, ChevronRight, AlertTriangle, CheckCircle, Link2, Loader2, Sparkles, Bug, Copy, Save, X, FileText, Edit3 } from 'lucide-react';
import { FileItem } from '../../types';

export interface SideBySideEditorProps {
    editingFileId: string | null;
    setEditingFileId: (id: string | null) => void;
    editingFile: FileItem | null;
    files: FileItem[];
    editContent: string;
    setEditContent: (val: string) => void;
    countForeignChars: (text: string) => number;
    goToPrevChapter: () => void;
    goToNextChapter: () => void;
    formatNumber: (num: number) => string;
    glossarySelection: any;
    addToGlossary: () => void;
    handleEditorPolish: () => void;
    isPolishingInEditor: boolean;
    isHighlightMode: boolean;
    setIsHighlightMode: (val: boolean) => void;
    copyToClipboard: () => void;
    saveEditor: () => void;
    saveCurrentEditingFileSilently: () => void;
    rawPanelRef: React.RefObject<HTMLDivElement | null>;
    editPanelRef: React.RefObject<HTMLTextAreaElement | null>;
    highlightOverlayRef: React.RefObject<HTMLDivElement | null>;
    handleSyncScroll: (e: React.UIEvent, isRaw: boolean) => void;
    handleSelection: (isRaw: boolean) => void;
    FOREIGN_CHARS_REGEX: RegExp;
}

export const SideBySideEditor: React.FC<SideBySideEditorProps> = ({
    editingFileId, setEditingFileId, editingFile, files, editContent, setEditContent,
    countForeignChars, goToPrevChapter, goToNextChapter, formatNumber, glossarySelection,
    addToGlossary, handleEditorPolish, isPolishingInEditor, isHighlightMode, setIsHighlightMode,
    copyToClipboard, saveEditor, saveCurrentEditingFileSilently, rawPanelRef, editPanelRef,
    highlightOverlayRef, handleSyncScroll, handleSelection, FOREIGN_CHARS_REGEX
}) => {
    if (!editingFileId || !editingFile) return null;

    const currentIdx = files.findIndex(f => f.id === editingFileId);
    const rawRemaining = countForeignChars(editContent);
    const isFirst = currentIdx === 0;
    const isLast = currentIdx === files.length - 1;

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/70 backdrop-blur-md p-2 sm:p-4 animate-in fade-in duration-200">
            <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-7xl h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 border border-white/20 dark:border-slate-800 ring-1 ring-black/10">
                {/* TOP HEADER */}
                <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800/80 flex flex-wrap justify-between items-center bg-white/90 dark:bg-slate-900/90 backdrop-blur gap-3">
                    {/* Left: Title & Chapter Navigation */}
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 rounded-xl">
                            <Columns className="w-5 h-5" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h3 className="font-display font-bold text-base text-slate-800 dark:text-slate-100 leading-tight">So Sánh & Biên Tập</h3>
                                <span className="text-[10px] font-bold px-2 py-0.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 rounded-full border border-indigo-100 dark:border-indigo-800/50">
                                    Chương {currentIdx + 1} / {files.length}
                                </span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate max-w-xs sm:max-w-md">{editingFile.name}</p>
                        </div>

                        {/* Chapter Switcher Buttons */}
                        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl ml-2">
                            <button 
                                onClick={goToPrevChapter} 
                                disabled={isFirst}
                                className={`p-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-0.5 ${isFirst ? 'text-slate-300 dark:text-slate-600 cursor-not-allowed' : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 shadow-sm'}`}
                                title="Chương trước (Alt + Mũi tên Trái)"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </button>
                            <button 
                                onClick={goToNextChapter} 
                                disabled={isLast}
                                className={`p-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-0.5 ${isLast ? 'text-slate-300 dark:text-slate-600 cursor-not-allowed' : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 shadow-sm'}`}
                                title="Chương sau (Alt + Mũi tên Phải)"
                            >
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>
                    </div>

                    {/* Middle: Metrics Badges */}
                    <div className="hidden lg:flex items-center gap-2 text-xs">
                        <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg font-mono">
                            Gốc: <strong>{formatNumber(editingFile.originalCharCount || 0)}</strong> kt
                        </span>
                        <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg font-mono">
                            Dịch: <strong>{formatNumber(editContent.length)}</strong> kt
                        </span>
                        {rawRemaining > 0 ? (
                            <span className="px-2.5 py-1 bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 font-bold rounded-lg border border-rose-200 dark:border-rose-800/50 flex items-center gap-1 animate-pulse">
                                <AlertTriangle className="w-3.5 h-3.5" /> Còn {rawRemaining} ký tự raw
                            </span>
                        ) : (
                            <span className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 font-bold rounded-lg border border-emerald-200 dark:border-emerald-800/50 flex items-center gap-1">
                                <CheckCircle className="w-3.5 h-3.5" /> Bản dịch sạch
                            </span>
                        )}
                    </div>

                    {/* Right: Actions */}
                    <div className="flex gap-2 items-center">
                        {glossarySelection && (
                            <button onClick={addToGlossary} className="px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-emerald-100 animate-in fade-in slide-in-from-top-2 shadow-sm">
                                <Link2 className="w-3.5 h-3.5" /> + Từ Điển "{glossarySelection.raw}={glossarySelection.edit}"
                            </button>
                        )}

                        {/* AI Polish Button */}
                        <button 
                            onClick={handleEditorPolish} 
                            disabled={isPolishingInEditor || !editContent}
                            className="px-3 py-1.5 bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all active:scale-95 disabled:opacity-50"
                            title="Dùng AI trau chuốt câu từ tự nhiên và xử lý triệt để ký tự ngoại ngữ"
                        >
                            {isPolishingInEditor ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                            <span>{isPolishingInEditor ? "Đang trau chuốt..." : "AI Trau Chuốt"}</span>
                        </button>

                        {/* Check Raw mode toggle */}
                        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                            <button onClick={() => setIsHighlightMode(false)} className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${!isHighlightMode ? 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>Edit</button>
                            <button onClick={() => setIsHighlightMode(true)} className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${isHighlightMode ? 'bg-white dark:bg-slate-700 text-rose-600 dark:text-rose-400 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}><Bug className="w-3 h-3" /> Check Raw</button>
                        </div>

                        <button onClick={copyToClipboard} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-slate-500 dark:text-slate-400 transition-colors border border-transparent hover:border-slate-200 dark:hover:border-slate-700" title="Copy bản dịch"><Copy className="w-4 h-4" /></button>
                        <button onClick={saveEditor} className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-lg shadow-indigo-200/50 dark:shadow-none transition-all flex items-center gap-1.5 text-xs active:scale-95" title="Lưu lại (Ctrl+S)"><Save className="w-4 h-4" /> Lưu Lại</button>
                        <button onClick={() => { saveCurrentEditingFileSilently(); setEditingFileId(null); }} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-400 hover:text-slate-600 transition-colors" title="Đóng (Escape)"><X className="w-5 h-5" /></button>
                    </div>
                </div>
                
                {/* MAIN SPLIT PANELS */}
                <div className="flex-1 bg-slate-50 dark:bg-slate-950 relative overflow-hidden flex flex-col md:flex-row min-h-0">
                     {/* LEFT PANEL: RAW TEXT */}
                     <div className="flex-1 border-r border-slate-200/60 dark:border-slate-800/80 flex flex-col h-1/2 md:h-auto min-h-0">
                         <div className="px-4 py-2 bg-slate-100/70 dark:bg-slate-900/70 border-b border-slate-200/60 dark:border-slate-800/80 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex justify-between items-center backdrop-blur-sm sticky top-0 z-10">
                             <span className="flex items-center gap-1.5"><FileText className="w-3.5 h-3.5 text-slate-400" /> Bản Gốc (Raw / Convert)</span>
                             <span className="text-[10px] bg-slate-200 dark:bg-slate-800 px-2 py-0.5 rounded text-slate-600 dark:text-slate-400 font-mono">Read-only</span>
                         </div>
                         <div 
                             className="flex-1 overflow-y-auto p-6 bg-slate-50/40 dark:bg-slate-950/40 custom-scrollbar"
                             ref={rawPanelRef}
                             onScroll={(e) => handleSyncScroll(e, true)}
                             onMouseUp={() => handleSelection(true)}
                         >
                             <div className="whitespace-pre-wrap font-mono text-sm leading-relaxed text-slate-600 dark:text-slate-300 selection:bg-indigo-100 dark:selection:bg-indigo-900">
                                 {editingFile.content}
                             </div>
                         </div>
                     </div>

                     {/* RIGHT PANEL: TRANSLATION EDITOR */}
                     <div className="flex-1 flex flex-col h-1/2 md:h-auto min-h-0 bg-white dark:bg-slate-900 relative group/editor">
                         <div className="px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider flex justify-between items-center sticky top-0 z-10">
                             <span className="flex items-center gap-1.5"><Edit3 className="w-3.5 h-3.5 text-indigo-500" /> Bản Dịch (Biên tập)</span>
                             <span className={`text-[10px] px-2 py-0.5 rounded font-mono ${isHighlightMode ? 'bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400' : 'bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300'}`}>{isHighlightMode ? 'Checking Raw' : 'Editable'}</span>
                         </div>
                         
                         {isHighlightMode && (
                             <div 
                                 ref={highlightOverlayRef}
                                 className="absolute inset-0 top-[37px] p-6 whitespace-pre-wrap font-serif text-lg leading-loose text-transparent pointer-events-none z-0 overflow-hidden"
                                 aria-hidden="true"
                             >
                                 {editContent.split('').map((char, index) => {
                                     const isForeign = FOREIGN_CHARS_REGEX.test(char);
                                     return (
                                         <span key={index} className={isForeign ? "bg-rose-400 dark:bg-rose-600 text-transparent rounded px-0.5" : ""}>{char}</span>
                                     );
                                 })}
                             </div>
                         )}

                         <textarea 
                             ref={editPanelRef}
                             className={`flex-1 w-full h-full p-6 resize-none outline-none font-serif text-lg leading-loose bg-transparent custom-scrollbar selection:bg-indigo-100 dark:selection:bg-indigo-900 selection:text-indigo-900 dark:selection:text-indigo-100 z-10 ${isHighlightMode ? 'text-slate-800/40 dark:text-slate-200/40' : 'text-slate-800 dark:text-slate-100'}`}
                             value={editContent} 
                             onChange={e => setEditContent(e.target.value)} 
                             onScroll={(e) => handleSyncScroll(e, false)}
                             onMouseUp={() => handleSelection(false)}
                             spellCheck={false}
                             placeholder="Nhập hoặc chỉnh sửa nội dung dịch tại đây..."
                         ></textarea>
                     </div>
                </div>

                {/* BOTTOM HINT BAR */}
                <div className="px-5 py-2 bg-slate-100/70 dark:bg-slate-900/80 border-t border-slate-200/60 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap justify-between items-center">
                    <div className="flex items-center gap-4">
                        <span>💡 <strong>Alt + ← / →</strong>: Chuyển chương</span>
                        <span><strong>Ctrl + S</strong>: Lưu nhanh</span>
                        <span>Bôi đen từ ở 2 bên để thêm nhanh vào Từ Điển</span>
                    </div>
                    <div className="font-mono text-[10px] text-slate-400">
                        Đồng bộ cuộn (Sync Scroll) đang kích hoạt
                    </div>
                </div>
            </div>
        </div>
    );
};
