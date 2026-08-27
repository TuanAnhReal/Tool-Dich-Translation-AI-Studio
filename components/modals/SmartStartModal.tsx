import React from 'react';
import { Wand2, Globe, Tags, Users, Palette, Sword, PenTool, Sparkles, Wrench, Brain } from 'lucide-react';
import { TagInput } from '../common/TagInput';
import { AVAILABLE_LANGUAGES, AVAILABLE_GENRES, AVAILABLE_PERSONALITIES, AVAILABLE_SETTINGS, AVAILABLE_FLOWS } from '../../constants';

export interface SmartStartModalProps {
    showSmartStartModal: boolean;
    smartStartStep: 'idle' | 'optimizing' | 'translating';
    storyInfo: any;
    setStoryInfo: (info: any) => void;
    isDefaultPromptUI: boolean;
    autoOptimizePrompt: boolean;
    setAutoOptimizePrompt: (val: boolean) => void;
    handleSkipSmartStart: () => void;
    handleSmartStartRun: () => void;
}

export const SmartStartModal: React.FC<SmartStartModalProps> = ({
    showSmartStartModal, smartStartStep, storyInfo, setStoryInfo, isDefaultPromptUI, autoOptimizePrompt, setAutoOptimizePrompt, handleSkipSmartStart, handleSmartStartRun
}) => {
    if (!showSmartStartModal) return null;

    return (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-300">
           <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto custom-scrollbar animate-in zoom-in-95 duration-200 border border-white/40 ring-1 ring-black/5 relative">
              <div className="absolute top-0 inset-x-0 h-32 bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 opacity-10"></div>
              <div className="px-8 py-6 relative">
                 <div className="w-12 h-12 bg-gradient-to-tr from-indigo-500 to-purple-600 rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-200 mb-4"><Wand2 className="w-6 h-6 text-white" /></div>
                 <h2 className="text-2xl font-display font-bold text-slate-800 mb-2">Thiết lập AI Thông minh</h2>
                 <p className="text-sm text-slate-500 leading-relaxed">{!isDefaultPromptUI ? "Bạn đã có Prompt tùy chỉnh, nhưng hệ thống chưa có thông tin Ngữ cảnh/Glossary. Để đảm bảo chất lượng, hãy để AI phân tích trước." : "Hệ thống nhận thấy bạn chưa cấu hình đầy đủ. Hãy cung cấp thông tin để AI tự động tối ưu Prompt và Ngữ cảnh trước khi dịch."}</p>
              </div>
              {smartStartStep === 'idle' ? (
                  <div className="px-8 pb-8 space-y-4 relative">
                      <div className="space-y-4">
                          <input type="text" className="w-full px-4 py-3 bg-slate-50 focus:bg-white ring-1 ring-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-400 transition-all placeholder:font-normal" value={storyInfo.title} onChange={e => setStoryInfo({...storyInfo, title: e.target.value})} placeholder="Nhập tên truyện..." autoFocus />
                          <input type="text" className="w-full px-4 py-3 bg-slate-50 focus:bg-white ring-1 ring-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-400 transition-all placeholder:font-normal" value={storyInfo.author} onChange={e => setStoryInfo({...storyInfo, author: e.target.value})} placeholder="Nhập tên tác giả..." />
                          <TagInput label="Ngôn ngữ gốc" icon={<Globe className="w-3.5 h-3.5" />} options={AVAILABLE_LANGUAGES} selected={storyInfo.languages} onChange={v => setStoryInfo({...storyInfo, languages: v})} placeholder="Chọn ngôn ngữ..." />
                          <TagInput label="Thể loại" icon={<Tags className="w-3.5 h-3.5" />} options={AVAILABLE_GENRES} selected={storyInfo.genres} onChange={v => setStoryInfo({...storyInfo, genres: v})} placeholder="+ Thể loại"/>
                           <TagInput label="Tính cách Main" icon={<Users className="w-3.5 h-3.5" />} options={AVAILABLE_PERSONALITIES} selected={storyInfo.mcPersonality} onChange={v => setStoryInfo({...storyInfo, mcPersonality: v})} placeholder="+ Tính cách"/>
                            <div className="grid grid-cols-2 gap-3">
                                 <TagInput label="Bối cảnh" icon={<Palette className="w-3.5 h-3.5" />} options={AVAILABLE_SETTINGS} selected={storyInfo.worldSetting} onChange={v => setStoryInfo({...storyInfo, worldSetting: v})} placeholder="+ Bối cảnh"/>
                                 <TagInput label="Lưu phái" icon={<Sword className="w-3.5 h-3.5" />} options={AVAILABLE_FLOWS} selected={storyInfo.sectFlow} onChange={v => setStoryInfo({...storyInfo, sectFlow: v})} placeholder="+ Lưu phái"/>
                            </div>
                      </div>
                      
                      {!isDefaultPromptUI ? (
                        <div className="bg-indigo-50/50 p-3 rounded-xl border border-indigo-100 mb-3 space-y-2 mt-2">
                            <div className="flex items-center gap-2">
                                <span className="text-[10px] font-bold bg-indigo-100 text-indigo-600 px-2 py-0.5 rounded flex items-center gap-1"><PenTool className="w-3 h-3" /> Phát hiện Prompt tùy chỉnh</span>
                            </div>
                            <label className="flex items-start gap-3 p-2 bg-white rounded-lg border border-indigo-100 cursor-pointer hover:border-indigo-300 transition-all shadow-sm">
                                <input type="radio" name="promptMode" className="mt-1 w-4 h-4 text-indigo-600 focus:ring-indigo-500"
                                    checked={!autoOptimizePrompt}
                                    onChange={() => setAutoOptimizePrompt(false)}
                                />
                                <div>
                                    <span className="block text-xs font-bold text-slate-700">Sử dụng Prompt hiện tại</span>
                                    <span className="block text-[10px] text-slate-500 leading-tight">Dùng nguyên văn prompt bạn đã chỉnh sửa để phân tích ngữ cảnh và dịch.</span>
                                </div>
                            </label>
                            <label className="flex items-start gap-3 p-2 bg-white rounded-lg border border-indigo-100 cursor-pointer hover:border-indigo-300 transition-all shadow-sm">
                                <input type="radio" name="promptMode" className="mt-1 w-4 h-4 text-indigo-600 focus:ring-indigo-500"
                                    checked={autoOptimizePrompt}
                                    onChange={() => setAutoOptimizePrompt(true)}
                                />
                                <div>
                                    <span className="block text-xs font-bold text-slate-700">AI Viết lại Prompt (Nâng cao)</span>
                                    <span className="block text-[10px] text-slate-500 leading-tight">AI sẽ đọc prompt của bạn + thông tin truyện để tối ưu hóa chuyên sâu hơn.</span>
                                </div>
                            </label>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 px-1 pt-1">
                            <input type="checkbox" id="autoOptimize" className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500" checked={autoOptimizePrompt} onChange={e => setAutoOptimizePrompt(e.target.checked)} />
                            <label htmlFor="autoOptimize" className="text-xs font-bold text-indigo-600 cursor-pointer select-none">Tự động viết lại Prompt chuyên sâu (Khuyên dùng)</label>
                        </div>
                      )}

                      <div className="pt-2 flex gap-3">
                          <button onClick={handleSkipSmartStart} className="flex-1 py-3 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl font-bold transition-all text-xs" title="Sử dụng Prompt mặc định và không phân tích ngữ cảnh">Dịch luôn (Prompt Gốc)</button>
                          <button onClick={handleSmartStartRun} className="flex-[2] py-3 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white rounded-xl font-bold shadow-lg shadow-indigo-200/50 active:scale-95 transition-all flex items-center justify-center gap-2"><Sparkles className="w-4 h-4 fill-white/20" /> {!isDefaultPromptUI ? "Phân tích Ngữ Cảnh & Dịch" : "Tự Động Thiết Lập & Dịch"}</button>
                      </div>
                  </div>
              ) : (
                  <div className="px-8 pb-10 pt-2 flex flex-col items-center justify-center text-center space-y-6">
                      <div className="relative"><div className="w-20 h-20 rounded-full border-4 border-indigo-100 border-t-indigo-500 animate-spin"></div><div className="absolute inset-0 flex items-center justify-center">{smartStartStep === 'optimizing' ? <Wrench className="w-8 h-8 text-indigo-500" /> : <Brain className="w-8 h-8 text-purple-500" />}</div></div>
                      <div><h3 className="text-lg font-bold text-slate-800 mb-1">{smartStartStep === 'optimizing' ? "Đang thiết kế Prompt..." : "Đang đọc & phân tích ngữ cảnh..."}</h3><p className="text-xs text-slate-400 uppercase tracking-wider font-medium">Vui lòng đợi giây lát</p></div>
                  </div>
              )}
           </div>
        </div>
    );
};
