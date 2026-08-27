import React from 'react';
import { Users, X, UserPlus, Trash2, Save } from 'lucide-react';

export interface ContextBuilderModalProps {
    showContextBuilder: boolean;
    setShowContextBuilder: (val: boolean) => void;
    newChar: any;
    setNewChar: (val: any) => void;
    addCharacter: () => void;
    charProfiles: any[];
    removeCharacter: (id: string) => void;
    saveContextFromBuilder: () => void;
}

export const ContextBuilderModal: React.FC<ContextBuilderModalProps> = ({
    showContextBuilder, setShowContextBuilder, newChar, setNewChar, addCharacter, charProfiles, removeCharacter, saveContextFromBuilder
}) => {
    if (!showContextBuilder) return null;

    return (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-300">
             <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl h-[80vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 border border-white/40 ring-1 ring-black/5 relative">
                 <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-gradient-to-r from-amber-50 to-orange-50">
                     <div className="flex items-center gap-3">
                         <div className="p-2 bg-white rounded-xl shadow-sm"><Users className="w-6 h-6 text-amber-500" /></div>
                         <div><h3 className="font-display font-bold text-lg text-slate-800">Hồ Sơ Nhân Vật & Quan Hệ</h3><p className="text-xs text-slate-500">Giúp AI hiểu rõ Giới tính, Vai vế và cách Xưng hô</p></div>
                     </div>
                     <button onClick={() => setShowContextBuilder(false)} className="p-2 hover:bg-slate-100 rounded-full text-slate-400"><X className="w-5 h-5" /></button>
                 </div>
                 <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50">
                     <div className="space-y-6">
                         <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-4">
                             <div className="grid grid-cols-2 gap-4">
                                 <div><label className="text-xs font-bold text-slate-400 uppercase ml-1 mb-1 block">Tên nhân vật</label><input type="text" className="w-full px-4 py-2.5 bg-slate-50 focus:bg-white ring-1 ring-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-amber-300 transition-all" value={newChar.name} onChange={e => setNewChar({...newChar, name: e.target.value})} placeholder="VD: Tiêu Viêm" /></div>
                                 <div><label className="text-xs font-bold text-slate-400 uppercase ml-1 mb-1 block">Giới tính</label><select className="w-full px-4 py-2.5 bg-slate-50 focus:bg-white ring-1 ring-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-amber-300 transition-all" value={newChar.gender} onChange={e => setNewChar({...newChar, gender: e.target.value as any})}><option value="Nam">Nam (Hắn, Y, Gã...)</option><option value="Nữ">Nữ (Nàng, Cô ấy, Thị...)</option><option value="Khác">Khác / Chưa rõ</option></select></div>
                             </div>
                             <div className="grid grid-cols-2 gap-4">
                                 <div><label className="text-xs font-bold text-slate-400 uppercase ml-1 mb-1 block">Vai trò / Quan hệ chính</label><input type="text" className="w-full px-4 py-2.5 bg-slate-50 focus:bg-white ring-1 ring-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-amber-300 transition-all" value={newChar.role} onChange={e => setNewChar({...newChar, role: e.target.value})} placeholder="VD: Nhân vật chính, Sư phụ..." /></div>
                                 <div><label className="text-xs font-bold text-slate-400 uppercase ml-1 mb-1 block">Xưng hô đặc biệt</label><input type="text" className="w-full px-4 py-2.5 bg-slate-50 focus:bg-white ring-1 ring-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-amber-300 transition-all" value={newChar.pronouns} onChange={e => setNewChar({...newChar, pronouns: e.target.value})} placeholder="VD: Ta - Nàng, Đệ tử - Sư tôn" /></div>
                             </div>
                             <div><label className="text-xs font-bold text-slate-400 uppercase ml-1 mb-1 block">Ghi chú thêm</label><input type="text" className="w-full px-4 py-2.5 bg-slate-50 focus:bg-white ring-1 ring-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-amber-300 transition-all" value={newChar.notes} onChange={e => setNewChar({...newChar, notes: e.target.value})} placeholder="VD: Tính cách lạnh lùng, hay cười..." /></div>
                             <button onClick={addCharacter} className="w-full py-2.5 bg-amber-100 hover:bg-amber-200 text-amber-700 font-bold rounded-xl transition-colors flex items-center justify-center gap-2"><UserPlus className="w-4 h-4" /> Thêm Nhân Vật</button>
                         </div>
                         <div className="space-y-2">
                             {charProfiles.length === 0 ? (<div className="text-center py-8 text-slate-400 text-sm">Chưa có hồ sơ nào. Hãy thêm nhân vật quan trọng.</div>) : (charProfiles.map(char => (<div key={char.id} className="bg-white p-3 rounded-xl border border-slate-100 flex items-center justify-between group hover:border-amber-200 transition-colors"><div className="flex items-center gap-3"><div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ${char.gender === 'Nam' ? 'bg-blue-100 text-blue-600' : char.gender === 'Nữ' ? 'bg-pink-100 text-pink-600' : 'bg-slate-100 text-slate-500'}`}>{char.name.charAt(0)}</div><div><div className="font-bold text-sm text-slate-700 flex items-center gap-2">{char.name}<span className="text-[10px] font-normal px-1.5 py-0.5 bg-slate-100 rounded text-slate-500">{char.gender}</span></div><div className="text-xs text-slate-500">{char.role} {char.pronouns && <span className="mx-1.5 text-slate-300">|</span>} {char.pronouns && <span className="text-amber-600 italic">"{char.pronouns}"</span>}</div></div></div><button onClick={() => removeCharacter(char.id)} className="p-2 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"><Trash2 className="w-4 h-4" /></button></div>)))}
                         </div>
                     </div>
                 </div>
                 <div className="px-6 py-4 border-t border-slate-100 bg-white flex justify-end gap-3">
                     <button onClick={() => setShowContextBuilder(false)} className="px-5 py-2.5 text-slate-500 font-bold hover:bg-slate-50 rounded-xl transition-colors text-xs">Đóng</button>
                     <button onClick={saveContextFromBuilder} className="px-6 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold shadow-lg shadow-amber-200/50 transition-all flex items-center gap-2 text-xs"><Save className="w-4 h-4" /> Lưu vào Ngữ Cảnh</button>
                 </div>
             </div>
        </div>
    );
};
