import React from 'react';
import { ShieldAlert, X, RefreshCw } from 'lucide-react';
import { FileItem } from '../../types';

export interface ErrorDetailModalProps {
    errorFileId: string | null;
    errorFile: FileItem | null;
    setErrorFileId: (id: string | null) => void;
    retrySingleFile: (id: string) => void;
}

export const ErrorDetailModal: React.FC<ErrorDetailModalProps> = ({
    errorFileId, errorFile, setErrorFileId, retrySingleFile
}) => {
    if (!errorFileId || !errorFile) return null;

    return (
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
    );
};
