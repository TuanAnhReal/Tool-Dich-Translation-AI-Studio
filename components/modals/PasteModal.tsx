import React, { useState } from 'react';
import { Clipboard } from 'lucide-react';

interface PasteModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (title: string, content: string) => void;
}

export const PasteModal: React.FC<PasteModalProps> = ({ isOpen, onClose, onConfirm }) => {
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
