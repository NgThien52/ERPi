import React, { useEffect } from 'react';
import { Info, Lightbulb, X } from 'lucide-react';
import { TAB_INFO_MAP } from '../data/tabInfoContent';
import { TabId } from '../types/erpi';

interface TabInfoModalProps {
  open: boolean;
  tabId: TabId;
  onClose: () => void;
}

export const TabInfoModal: React.FC<TabInfoModalProps> = ({ open, tabId, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const info = TAB_INFO_MAP[tabId];

  return (
    <div
      className="fixed inset-0 z-[65] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 erpi-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border border-[#BFC9D6] bg-[#EDF1F6] p-6 shadow-2xl space-y-4 erpi-modal-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#CED6E2] pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#DCE6F7] text-[#0369A1] flex items-center justify-center shrink-0">
              <Info className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#1E293B]">
                Giải thích tính năng: {info.tabTitle}
              </h2>
              <p className="text-[14.5px] sm:text-[15px] text-[#475569] mt-0.5">{info.overview}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#1E293B] hover:bg-[#E1E7F0] transition"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2.5">
          {info.features.map((feat) => (
            <div
              key={feat.name}
              className="rounded-xl border border-[#BFC9D6] bg-[#E6EBF2] p-3.5 space-y-1"
            >
              <div className="text-[15px] font-bold text-[#1E293B]">{feat.name}</div>
              <p className="text-[14.5px] sm:text-[15.5px] text-[#475569] leading-relaxed">
                {feat.detail}
              </p>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-[#BFC9D6] bg-[#DCE6F7]/70 p-3.5 flex items-start gap-2.5 text-[14.5px] text-[#1E293B]">
          <Lightbulb className="w-5 h-5 text-[#0369A1] shrink-0 mt-0.5" />
          <div>
            <span className="font-bold text-[#0369A1]">Mẹo vận hành: </span>
            {info.workflowTip}
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold transition"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
