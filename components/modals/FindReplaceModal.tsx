import React, { useState } from 'react';
import { Search } from 'lucide-react';

export interface FindReplaceModalProps {
    isOpen: boolean;
    onClose: () => void;
    onReplace: (find: string, replace: string, scope: 'all' | 'selected') => void;
    selectedCount: number;
}

export const FindReplaceModal: React.FC<FindReplaceModalProps> = ({ isOpen, onClose, onReplace, selectedCount }) => {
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
