import React from 'react';
import { Book, ImageIcon, Upload, Info, Loader2, Download } from 'lucide-react';
import { FileItem, FileStatus } from '../../types';

export interface EpubModalProps {
    showEpubModal: boolean;
    setShowEpubModal: (val: boolean) => void;
    files: FileItem[];
    coverPreviewUrl: string | null;
    handleCoverUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
    storyInfo: any;
    setStoryInfo: (val: any) => void;
    isGeneratingEpub: boolean;
    executeDownloadEpub: () => void;
}

export const EpubModal: React.FC<EpubModalProps> = ({
    showEpubModal, setShowEpubModal, files, coverPreviewUrl, handleCoverUpload, storyInfo, setStoryInfo, isGeneratingEpub, executeDownloadEpub
}) => {
    if (!showEpubModal) return null;

    return (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-300">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200 border border-white/40 ring-1 ring-black/5">
                <div className="p-6">
                    <div className="flex items-center gap-4 mb-6">
                        <div className="w-12 h-12 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                            <Book className="w-6 h-6" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-slate-800">Tạo Ebook (EPUB)</h3>
                            <p className="text-xs text-slate-500">Xuất bản {files.filter(f => f.status === FileStatus.COMPLETED).length} chương đã dịch.</p>
                        </div>
                    </div>
                    
                    <div className="space-y-4 mb-6">
                        <div className="flex gap-4">
                            <label className="w-20 h-28 bg-slate-100 rounded-lg border border-dashed border-slate-300 overflow-hidden flex-shrink-0 cursor-pointer hover:bg-slate-200 transition-colors relative group">
                                {coverPreviewUrl ? (
                                    <img src={coverPreviewUrl} alt="Cover" className="w-full h-full object-cover" />
                                ) : (
                                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-400">
                                        <ImageIcon className="w-6 h-6 mb-1" />
                                        <span className="text-[8px] font-bold uppercase">No Cover</span>
                                    </div>
                                )}
                                <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                    <Upload className="w-5 h-5 text-white" />
                                </div>
                                <input type="file" accept="image/*" className="hidden" onChange={handleCoverUpload} />
                            </label>
                            <div className="flex-1 space-y-3">
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Tiêu đề Ebook</label>
                                    <input type="text" className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-300" value={storyInfo.title} onChange={e => setStoryInfo({...storyInfo, title: e.target.value})} placeholder="Nhập tên truyện" />
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Tác giả</label>
                                    <input type="text" className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-300" value={storyInfo.author} onChange={e => setStoryInfo({...storyInfo, author: e.target.value})} placeholder="Nhập tên tác giả" />
                                </div>
                            </div>
                        </div>
                        <div className="text-xs text-slate-500 bg-blue-50 p-3 rounded-xl border border-blue-100 flex gap-2">
                            <Info className="w-4 h-4 text-blue-500 shrink-0" />
                            <p>File EPUB sẽ được tạo tự động với Mục lục và Metadata chuẩn. Có thể đọc trên Apple Books, Google Play Books, Kindle (cần convert).</p>
                        </div>
                    </div>

                    <div className="flex gap-3">
                        <button onClick={() => setShowEpubModal(false)} className="flex-1 py-3 text-slate-500 font-bold hover:bg-slate-50 rounded-xl transition-colors text-xs border border-transparent hover:border-slate-200">Đóng</button>
                        <button onClick={executeDownloadEpub} disabled={isGeneratingEpub} className="flex-[2] py-3 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white rounded-xl font-bold shadow-lg shadow-indigo-200/50 flex items-center justify-center gap-2 text-xs transition-all active:scale-95 disabled:opacity-70 disabled:cursor-not-allowed">
                            {isGeneratingEpub ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                            {isGeneratingEpub ? "Đang đóng gói..." : "Tải Xuống Ngay"}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};
