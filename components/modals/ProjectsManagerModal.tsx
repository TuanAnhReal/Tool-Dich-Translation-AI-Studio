import React from 'react';
import { FolderOpen, X, FolderPlus, Plus, RefreshCw, BookOpen, Trash2 } from 'lucide-react';

export interface ProjectsManagerModalProps {
    showProjectsModal: boolean;
    setShowProjectsModal: (val: boolean) => void;
    newProjectTitle: string;
    setNewProjectTitle: (val: string) => void;
    newProjectAuthor: string;
    setNewProjectAuthor: (val: string) => void;
    handleCreateNewProject: () => void;
    projectsList: any[];
    loadProjects: () => void;
    currentProjectId: string | null;
    handleDeleteProject: (id: string, storageKey: string) => void;
    handleSwitchProject: (proj: any) => void;
    handleSaveCurrentProjectMeta: (id: string) => void;
}

export const ProjectsManagerModal: React.FC<ProjectsManagerModalProps> = ({
    showProjectsModal, setShowProjectsModal, newProjectTitle, setNewProjectTitle,
    newProjectAuthor, setNewProjectAuthor, handleCreateNewProject, projectsList, loadProjects,
    currentProjectId, handleDeleteProject, handleSwitchProject, handleSaveCurrentProjectMeta
}) => {
    if (!showProjectsModal) return null;

    return (
        <div className="fixed inset-0 z-[160] flex items-center justify-center bg-slate-900/70 backdrop-blur-md p-4 animate-in fade-in duration-200">
            <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 border border-white/20 dark:border-slate-800 ring-1 ring-black/10">
                {/* Modal Header */}
                <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-white/90 dark:bg-slate-900/90 backdrop-blur">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 rounded-2xl">
                            <FolderOpen className="w-6 h-6" />
                        </div>
                        <div>
                            <h3 className="font-display font-bold text-lg text-slate-800 dark:text-slate-100">Quản Lý Dự Án Truyện</h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Lưu và chuyển đổi linh hoạt giữa các bộ truyện khác nhau.</p>
                        </div>
                    </div>
                    <button onClick={() => setShowProjectsModal(false)} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Modal Body */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar bg-slate-50/50 dark:bg-slate-950/50">
                    {/* Create New Project Form */}
                    <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                            <FolderPlus className="w-4 h-4 text-indigo-500" /> Tạo Dự Án Mới
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <input 
                                type="text" 
                                placeholder="Tên bộ truyện mới..." 
                                value={newProjectTitle} 
                                onChange={e => setNewProjectTitle(e.target.value)}
                                className="sm:col-span-2 px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none focus:ring-2 focus:ring-indigo-300 dark:text-slate-100"
                            />
                            <input 
                                type="text" 
                                placeholder="Tác giả (tùy chọn)..." 
                                value={newProjectAuthor} 
                                onChange={e => setNewProjectAuthor(e.target.value)}
                                className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none focus:ring-2 focus:ring-indigo-300 dark:text-slate-100"
                            />
                        </div>
                        <div className="flex justify-end">
                            <button 
                                onClick={handleCreateNewProject}
                                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-200 dark:shadow-none transition-all flex items-center gap-2 active:scale-95"
                            >
                                <Plus className="w-4 h-4" /> Tạo & Mở Dự Án
                            </button>
                        </div>
                    </div>

                    {/* Projects List */}
                    <div className="space-y-3">
                        <div className="flex justify-between items-center text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                            <span>Danh Sách Dự Án ({projectsList.length})</span>
                            <button onClick={loadProjects} className="text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1">
                                <RefreshCw className="w-3 h-3" /> Làm mới
                            </button>
                        </div>

                        {projectsList.length === 0 ? (
                            <div className="p-8 text-center bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400 text-xs">
                                Chưa có dự án nào được lưu. Tạo dự án mới ở trên để bắt đầu!
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {projectsList.map(proj => {
                                    const isCurrent = proj.id === currentProjectId;
                                    const pct = proj.totalFiles > 0 ? Math.round((proj.completedFiles / proj.totalFiles) * 100) : 0;

                                    return (
                                        <div 
                                            key={proj.id} 
                                            className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                                                isCurrent 
                                                    ? 'bg-indigo-50/50 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800 shadow-sm ring-1 ring-indigo-500/20' 
                                                    : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-sm'
                                            }`}
                                        >
                                            <div className="flex items-start gap-3">
                                                <div className="w-12 h-16 rounded-xl bg-slate-100 dark:bg-slate-800 shrink-0 overflow-hidden border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                                                    {proj.coverPreviewUrl ? (
                                                        <img src={proj.coverPreviewUrl} alt="" className="w-full h-full object-cover" />
                                                    ) : (
                                                        <BookOpen className="w-5 h-5 text-slate-400" />
                                                    )}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <h4 className="font-bold text-sm text-slate-800 dark:text-slate-100 truncate">{proj.title}</h4>
                                                        {isCurrent && (
                                                            <span className="text-[10px] px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-300 font-bold rounded-full shrink-0">
                                                                Đang mở
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{proj.author || 'Chưa rõ tác giả'}</p>
                                                    <div className="mt-2 space-y-1">
                                                        <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                                                            <span>Tiến độ: {proj.completedFiles}/{proj.totalFiles} chương</span>
                                                            <span>{pct}%</span>
                                                        </div>
                                                        <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                                            <div className="h-full bg-indigo-500 rounded-full transition-all duration-300" style={{ width: `${pct}%` }}></div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
                                                <span className="text-[10px] text-slate-400 font-mono">
                                                    {proj.lastUpdated ? new Date(proj.lastUpdated).toLocaleDateString('vi-VN') : ''}
                                                </span>
                                                <div className="flex items-center gap-2">
                                                    {!isCurrent && (
                                                        <button 
                                                            onClick={() => handleDeleteProject(proj.id, proj.storageKey)}
                                                            className="p-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-400 hover:text-rose-500 rounded-lg transition-colors text-xs"
                                                            title="Xóa dự án này"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                    {!isCurrent ? (
                                                        <button 
                                                            onClick={() => handleSwitchProject(proj)}
                                                            className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm active:scale-95"
                                                        >
                                                            Mở Dự Án
                                                        </button>
                                                    ) : (
                                                        <button 
                                                            onClick={() => handleSaveCurrentProjectMeta(proj.id)}
                                                            className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-all"
                                                        >
                                                            Lưu lại
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
