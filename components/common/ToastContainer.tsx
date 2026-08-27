import React from 'react';
import { CheckCircle, AlertCircle, Info, X } from 'lucide-react';

export interface Toast {
    id: string;
    message: string;
    type: 'success' | 'error' | 'info';
}

export const ToastContainer: React.FC<{ toasts: Toast[], removeToast: (id: string) => void }> = ({ toasts, removeToast }) => {
    return (
        <div className="fixed top-6 right-6 z-[100] flex flex-col gap-3 pointer-events-none">
            {toasts.map(toast => (
                <div key={toast.id} 
                     className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl border animate-in slide-in-from-right-full duration-300 max-w-sm backdrop-blur-md ${
                         toast.type === 'success' ? 'bg-white/90 border-emerald-100 text-emerald-700' :
                         toast.type === 'error' ? 'bg-white/90 border-rose-100 text-rose-700' :
                         'bg-white/90 border-sky-100 text-sky-700'
                     }`}>
                    {toast.type === 'success' && <div className="p-1 bg-emerald-100 rounded-full"><CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" /></div>}
                    {toast.type === 'error' && <div className="p-1 bg-rose-100 rounded-full"><AlertCircle className="w-4 h-4 text-rose-600 shrink-0" /></div>}
                    {toast.type === 'info' && <div className="p-1 bg-sky-100 rounded-full"><Info className="w-4 h-4 text-sky-600 shrink-0" /></div>}
                    <p className="text-sm font-medium leading-relaxed">{toast.message}</p>
                    <button onClick={() => removeToast(toast.id)} className="ml-auto p-1 hover:bg-slate-100 rounded-full text-slate-400 hover:text-slate-600 transition-colors">
                        <X className="w-3 h-3" />
                    </button>
                </div>
            ))}
        </div>
    );
};
