import React from 'react';
import { AlertTriangle, Info } from 'lucide-react';

export interface ConfirmationModalProps {
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    onCancel: () => void;
    confirmText?: string;
    cancelText?: string;
    isDanger?: boolean;
}

export const ConfirmationModal: React.FC<ConfirmationModalProps> = ({ 
    isOpen, 
    title, 
    message, 
    onConfirm, 
    onCancel, 
    confirmText = "Đồng ý", 
    cancelText = "Hủy", 
    isDanger = false 
}) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-200">
                <div className="p-6 text-center">
                    <div className={`w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-4 ${isDanger ? 'bg-rose-100 text-rose-500' : 'bg-sky-100 text-sky-500'}`}>
                        {isDanger ? <AlertTriangle className="w-7 h-7" /> : <Info className="w-7 h-7" />}
                    </div>
                    <h3 className="text-lg font-bold text-slate-800 mb-2">{title}</h3>
                    <p className="text-sm text-slate-500 leading-relaxed">{message}</p>
                </div>
                <div className="flex border-t border-slate-100">
                    <button onClick={onCancel} className="flex-1 py-4 text-sm font-bold text-slate-500 hover:bg-slate-50 transition-colors active:bg-slate-100">
                        {cancelText}
                    </button>
                    <div className="w-px bg-slate-100"></div>
                    <button onClick={onConfirm} className={`flex-1 py-4 text-sm font-bold hover:bg-slate-50 transition-colors active:bg-slate-100 ${isDanger ? 'text-rose-600' : 'text-sky-600'}`}>
                        {confirmText}
                    </button>
                </div>
            </div>
        </div>
    );
};
