import React from 'react';
import { BookOpen, X, Loader2, Wand2, BookmarkCheck, ArrowRight, Plus } from 'lucide-react';
import { FileItem, FileStatus } from '../../types';

export interface DynamicGlossaryModalProps {
    showGlossaryModal: boolean;
    setShowGlossaryModal: (val: boolean) => void;
    discoveredTerms: any[];
    handleExtractGlossaryManual: () => void;
    isExtractingGlossary: boolean;
    files: FileItem[];
    handleAcceptAllGlossaryTerms: () => void;
    handleAcceptGlossaryTerm: (term: any) => void;
    handleDismissGlossaryTerm: (termRaw: string) => void;
}

export const DynamicGlossaryModal: React.FC<DynamicGlossaryModalProps> = ({
    showGlossaryModal, setShowGlossaryModal, discoveredTerms, handleExtractGlossaryManual,
    isExtractingGlossary, files, handleAcceptAllGlossaryTerms, handleAcceptGlossaryTerm,
    handleDismissGlossaryTerm
}) => {
    if (!showGlossaryModal) return null;

    return (
        <div className="fixed inset-0 z-[160] flex items-center justify-center bg-slate-900/70 backdrop-blur-md p-4 animate-in fade-in duration-200">
            <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 border border-white/20 dark:border-slate-800 ring-1 ring-black/10">
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-white/90 dark:bg-slate-900/90 backdrop-blur">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 rounded-2xl">
                            <BookOpen className="w-6 h-6" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h3 className="font-display font-bold text-lg text-slate-800 dark:text-slate-100">Thuật Ngữ Động (Dynamic Glossary)</h3>
                                <span className="text-[10px] font-bold px-2 py-0.5 bg-purple-100 dark:bg-purple-950 text-purple-600 dark:text-purple-300 rounded-full">
                                    {discoveredTerms.length} từ
                                </span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Các thực thể AI tự động trích xuất và học được trong quá trình dịch.</p>
                        </div>
                    </div>
                    <button onClick={() => setShowGlossaryModal(false)} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Actions Bar */}
                <div className="px-6 py-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-200/60 dark:border-slate-800 flex flex-wrap justify-between items-center gap-2">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                        Bấm <strong>"+ Thêm"</strong> để đưa thuật ngữ vào Từ điển quy chuẩn của truyện.
                    </div>
                    <div className="flex items-center gap-2">
                        <button 
                            onClick={handleExtractGlossaryManual}
                            disabled={isExtractingGlossary || files.filter(f => f.status === FileStatus.COMPLETED).length === 0}
                            className="px-3 py-1.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50"
                        >
                            {isExtractingGlossary ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                            Quét Thêm (AI)
                        </button>
                        {discoveredTerms.length > 0 && (
                            <button 
                                onClick={handleAcceptAllGlossaryTerms}
                                className="px-4 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
                            >
                                <BookmarkCheck className="w-4 h-4" /> Thêm Tất Cả Vào Từ Điển
                            </button>
                        )}
                    </div>
                </div>

                {/* Body List */}
                <div className="flex-1 overflow-y-auto p-6 space-y-2 custom-scrollbar bg-slate-50/30 dark:bg-slate-950/30">
                    {discoveredTerms.length === 0 ? (
                        <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-3">
                            <BookOpen className="w-12 h-12 opacity-30" />
                            <p className="text-sm font-medium">Chưa phát hiện thuật ngữ mới nào.</p>
                            <p className="text-xs text-slate-500 max-w-sm">Hệ thống sẽ tự động trích xuất các tên nhân vật, địa danh, chiêu thức sau mỗi batch dịch hoặc khi bạn bấm "Quét Thêm (AI)".</p>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {discoveredTerms.map((term, idx) => {
                                const catColor = 
                                    term.category === 'Nhân vật' ? 'bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800' :
                                    term.category === 'Môn phái' ? 'bg-purple-100 dark:bg-purple-950 text-purple-600 dark:text-purple-400 border-purple-200 dark:border-purple-800' :
                                    term.category === 'Địa danh' ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800' :
                                    'bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800';

                                return (
                                    <div 
                                        key={idx}
                                        className="p-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between gap-3 hover:border-indigo-300 transition-all"
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${catColor} shrink-0`}>
                                                {term.category || 'Thuật ngữ'}
                                            </span>
                                            <div className="flex items-center gap-2 text-sm font-mono truncate">
                                                <span className="font-bold text-slate-700 dark:text-slate-200">{term.raw}</span>
                                                <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                                <span className="font-bold text-indigo-600 dark:text-indigo-400">{term.translated}</span>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            <button 
                                                onClick={() => handleAcceptGlossaryTerm(term)}
                                                className="px-3 py-1 bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 dark:hover:bg-purple-900/60 text-purple-600 dark:text-purple-300 rounded-xl text-xs font-bold transition-all flex items-center gap-1"
                                                title="Thêm vào Từ điển"
                                            >
                                                <Plus className="w-3.5 h-3.5" /> Thêm
                                            </button>
                                            <button 
                                                onClick={() => handleDismissGlossaryTerm(term.raw)}
                                                className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors"
                                                title="Bỏ qua"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
