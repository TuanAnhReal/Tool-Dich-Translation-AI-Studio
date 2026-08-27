import React, { useState, useEffect } from 'react';
import { Scissors, Loader2 } from 'lucide-react';
import { FileItem } from '../../types';
import { splitContentByRegex, splitContentByLength } from '../../utils/fileHelpers';

export interface SplitterModalProps {
    isOpen: boolean;
    fileContent: string;
    fileName: string;
    onConfirmSplit: (files: FileItem[]) => void;
    onCancel: () => void;
}

export const SplitterModal: React.FC<SplitterModalProps> = ({ isOpen, fileContent, fileName, onConfirmSplit, onCancel }) => {
    const [mode, setMode] = useState<'regex' | 'length'>('regex');
    const [charLimit, setCharLimit] = useState<number>(6000);
    const [customRegex, setCustomRegex] = useState<string>('');
    const [previewCount, setPreviewCount] = useState<number>(0);
    const [isCalculating, setIsCalculating] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        setIsCalculating(true);
        const timer = setTimeout(() => {
            let count = 0;
            if (mode === 'regex') {
                const files = splitContentByRegex(fileContent, customRegex);
                count = files.length;
            } else {
                const files = splitContentByLength(fileContent, charLimit);
                count = files.length;
            }
            setPreviewCount(count);
            setIsCalculating(false);
        }, 500);
        return () => clearTimeout(timer);
    }, [isOpen, mode, charLimit, customRegex, fileContent]);

    const handleConfirm = () => {
        if (mode === 'regex') {
            onConfirmSplit(splitContentByRegex(fileContent, customRegex));
        } else {
            onConfirmSplit(splitContentByLength(fileContent, charLimit));
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-200">
                <div className="p-6">
                    <div className="flex items-center gap-4 mb-4">
                        <div className="w-12 h-12 rounded-2xl bg-sky-100 text-sky-600 flex items-center justify-center shrink-0">
                            <Scissors className="w-6 h-6" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-slate-800">Tách Chương Tự Động</h3>
                            <p className="text-xs text-slate-500 font-mono truncate max-w-[200px]">{fileName}</p>
                        </div>
                    </div>
                    
                    <div className="space-y-4 mb-6">
                        <div className="flex bg-slate-100 p-1 rounded-xl">
                            <button onClick={() => setMode('regex')} className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${mode === 'regex' ? 'bg-white text-sky-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                                Theo Tiêu Đề (Regex)
                            </button>
                            <button onClick={() => setMode('length')} className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${mode === 'length' ? 'bg-white text-sky-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                                Theo Độ Dài (Smart)
                            </button>
                        </div>
                        
                        <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-3">
                            {mode === 'regex' ? (
                                <>
                                    <p className="text-xs text-slate-500">Tự động nhận diện: Chapter, Chương, 第X章, v.v.</p>
                                    <div>
                                        <label className="text-[10px] font-bold text-slate-400 uppercase">Regex Tùy chỉnh (Tùy chọn)</label>
                                        <input type="text" className="w-full mt-1 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-mono" placeholder="Ví dụ: ^Chương \d+" value={customRegex} onChange={e => setCustomRegex(e.target.value)} />
                                    </div>
                                </>
                            ) : (
                                <>
                                    <p className="text-xs text-slate-500">Cắt ~{charLimit} ký tự nhưng giữ nguyên đoạn văn.</p>
                                    <div className="text-[10px] bg-amber-50 text-amber-600 p-2 rounded border border-amber-100">
                                        <strong>Lưu ý:</strong> Sẽ tự động quét và <u>xóa sạch các tiêu đề chương cũ</u> (Chapter X, 第X章...) để tránh bị lẫn lộn, sau đó đánh số lại từ đầu: Chương 1, Chương 2...
                                    </div>
                                    <div>
                                        <label className="text-[10px] font-bold text-slate-400 uppercase">Ký tự mỗi chương</label>
                                        <input type="number" className="w-full mt-1 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs" value={charLimit} onChange={e => setCharLimit(parseInt(e.target.value) || 6000)} step={500} min={1000} />
                                    </div>
                                </>
                            )}
                        </div>
                        
                        <div className="flex justify-between items-center px-4 py-3 bg-indigo-50 rounded-xl border border-indigo-100">
                            <span className="text-xs font-bold text-indigo-700">Dự kiến tách được:</span>
                            <span className="text-lg font-bold text-indigo-600">
                                {isCalculating ? <Loader2 className="w-4 h-4 animate-spin" /> : `${previewCount} chương`}
                            </span>
                        </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-3">
                        <button onClick={onCancel} className="py-3 text-sm font-bold text-slate-500 hover:bg-slate-50 rounded-xl transition-colors">Hủy</button>
                        <button onClick={handleConfirm} disabled={previewCount === 0} className="py-3 bg-sky-500 hover:bg-sky-600 text-white rounded-xl text-sm font-bold shadow-lg shadow-sky-200/50 disabled:opacity-50 disabled:cursor-not-allowed">
                            Xác Nhận Tách
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};
