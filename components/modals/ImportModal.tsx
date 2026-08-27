import React from 'react';
import { FileArchive } from 'lucide-react';

export interface ImportModalProps {
    isOpen: boolean;
    count: number;
    onAppend: () => void;
    onOverwrite: () => void;
    onCancel: () => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({ isOpen, count, onAppend, onOverwrite, onCancel }) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
                <div className="p-6">
                    <div className="flex items-center gap-4 mb-4">
                        <div className="w-12 h-12 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                            <FileArchive className="w-6 h-6" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-slate-800">Phát hiện {count} file mới</h3>
                            <p className="text-xs text-slate-500">Bạn đang có dữ liệu cũ trong danh sách.</p>
                        </div>
                    </div>
                    
                    <p className="text-sm text-slate-600 mb-6 bg-slate-50 p-3 rounded-xl border border-slate-100">
                        Bạn muốn làm gì với các file mới này?
                    </p>
                    
                    <div className="grid grid-cols-2 gap-3">
                        <button onClick={onOverwrite} className="py-3 px-4 bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 rounded-xl text-sm font-bold transition-colors">
                            Tạo Truyện Mới (Xóa Cũ)
                        </button>
                        <button onClick={onAppend} className="py-3 px-4 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl text-sm font-bold transition-colors shadow-lg shadow-indigo-200/50">
                            Thêm Nối Tiếp (Giữ Cũ)
                        </button>
                    </div>
                    
                    <button onClick={onCancel} className="w-full mt-3 py-2 text-xs font-bold text-slate-400 hover:text-slate-600">
                        Hủy bỏ
                    </button>
                </div>
            </div>
        </div>
    );
};
