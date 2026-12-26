import React, { useCallback, useEffect, useId, useState } from 'react';
import { ChevronLeft, ChevronRight, X, Check } from 'lucide-react';
import { PRODUCT_TOUR_STEPS, TourPlacement } from '../data/tourSteps';
import { TabId } from '../types/erpi';

interface ProductTourProps {
  open: boolean;
  activeTab: TabId;
  onNavigateTab: (tab: TabId) => void;
  onClose: () => void;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function findVisibleElement(selector: string, fallbackSelector?: string): HTMLElement | null {
  const primary = document.querySelector(selector) as HTMLElement | null;
  if (primary && primary.getBoundingClientRect().width > 0 && primary.getBoundingClientRect().height > 0) {
    return primary;
  }
  if (fallbackSelector) {
    const fb = document.querySelector(fallbackSelector) as HTMLElement | null;
    if (fb && fb.getBoundingClientRect().width > 0 && fb.getBoundingClientRect().height > 0) {
      return fb;
    }
  }
  return primary;
}

function computePopoverStyle(
  rect: SpotlightRect | null,
  placement: TourPlacement,
  viewportW: number,
  viewportH: number
): React.CSSProperties {
  const popW = Math.min(390, viewportW - 24);
  const popH = 275;
  const gap = 14;

  if (!rect || placement === 'center') {
    return {
      width: popW,
      left: Math.max(12, (viewportW - popW) / 2),
      top: Math.max(12, (viewportH - popH) / 2),
    };
  }

  let left = rect.left + rect.width / 2 - popW / 2;
  let top = rect.top + rect.height + gap;

  const fitsBottom = rect.top + rect.height + gap + popH <= viewportH - 12;
  const fitsTop = rect.top - gap - popH >= 12;
  const fitsRight = rect.left + rect.width + gap + popW <= viewportW - 12;
  const fitsLeft = rect.left - gap - popW >= 12;

  if (placement === 'right' && fitsRight) {
    left = rect.left + rect.width + gap;
    top = rect.top + rect.height / 2 - popH / 2;
  } else if (placement === 'left' && fitsLeft) {
    left = rect.left - gap - popW;
    top = rect.top + rect.height / 2 - popH / 2;
  } else if (placement === 'top' && fitsTop) {
    top = rect.top - gap - popH;
  } else if (placement === 'bottom' && fitsBottom) {
    top = rect.top + rect.height + gap;
  } else if (fitsBottom) {
    top = rect.top + rect.height + gap;
  } else if (fitsTop) {
    top = rect.top - gap - popH;
  } else if (fitsRight) {
    left = rect.left + rect.width + gap;
    top = rect.top;
  } else if (fitsLeft) {
    left = rect.left - gap - popW;
    top = rect.top;
  } else {
    top = Math.max(12, viewportH - popH - 16);
  }

  return {
    width: popW,
    left: Math.max(12, Math.min(left, viewportW - popW - 12)),
    top: Math.max(12, Math.min(top, viewportH - popH - 12)),
  };
}

export const ProductTour: React.FC<ProductTourProps> = ({
  open,
  activeTab,
  onNavigateTab,
  onClose,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));
  const maskId = useId().replace(/:/g, '_');

  const step = PRODUCT_TOUR_STEPS[stepIndex];

  useEffect(() => {
    if (open) {
      setStepIndex(0);
    }
  }, [open]);

  const measureTarget = useCallback(() => {
    if (!open || !step) return;
    setViewport({ w: window.innerWidth, h: window.innerHeight });
    const el = findVisibleElement(step.targetSelector, step.fallbackSelector);
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    const pad = step.highlightPadding ?? 8;
    setRect({
      top: Math.max(4, r.top - pad),
      left: Math.max(4, r.left - pad),
      width: Math.max(24, r.width + pad * 2),
      height: Math.max(24, r.height + pad * 2),
    });
  }, [open, step]);

  // Cross-tab navigation + smooth scroll + measure
  useEffect(() => {
    if (!open || !step) return;

    if (activeTab !== step.routeTab) {
      onNavigateTab(step.routeTab);
    }

    let rafId = 0;
    const timerId = window.setTimeout(() => {
      rafId = window.requestAnimationFrame(() => {
        const el = findVisibleElement(step.targetSelector, step.fallbackSelector);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        }
        window.setTimeout(measureTarget, 160);
      });
    }, 120);

    return () => {
      window.clearTimeout(timerId);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [open, step, activeTab, onNavigateTab, measureTarget]);

  // Re-measure on resize & scroll
  useEffect(() => {
    if (!open) return;
    const handleUpdate = () => measureTarget();
    window.addEventListener('resize', handleUpdate);
    window.addEventListener('scroll', handleUpdate, true);
    return () => {
      window.removeEventListener('resize', handleUpdate);
      window.removeEventListener('scroll', handleUpdate, true);
    };
  }, [open, measureTarget]);

  // Keyboard navigation: Esc (Skip), ArrowRight/Enter (Next/Finish), ArrowLeft (Back)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        if (stepIndex >= PRODUCT_TOUR_STEPS.length - 1) {
          onClose();
        } else {
          setStepIndex((i) => i + 1);
        }
      } else if (e.key === 'ArrowLeft' && stepIndex > 0) {
        e.preventDefault();
        setStepIndex((i) => i - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, stepIndex, onClose]);

  if (!open || !step) return null;

  const progressPct = Math.round(((stepIndex + 1) / PRODUCT_TOUR_STEPS.length) * 100);
  const popoverStyle = computePopoverStyle(rect, step.placement, viewport.w, viewport.h);
  const isLast = stepIndex === PRODUCT_TOUR_STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-[70] pointer-events-auto" role="dialog" aria-modal="true">
      {/* SVG Mask Spotlight Overlay */}
      <svg className="fixed inset-0 w-full h-full pointer-events-auto">
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {rect && (
              <rect
                x={rect.left}
                y={rect.top}
                width={rect.width}
                height={rect.height}
                rx="12"
                ry="12"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(15, 23, 42, 0.62)"
          mask={`url(#${maskId})`}
        />
      </svg>

      {/* Glowing Spotlight Ring */}
      {rect && (
        <div
          className="fixed pointer-events-none rounded-[12px] border-2 border-[#38BDF8] shadow-[0_0_0_4px_rgba(56,189,248,0.22)] transition-all duration-200"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          }}
        />
      )}

      {/* Interactive Popover Card */}
      <div
        className="fixed z-[71] rounded-2xl border border-[#BFC9D6] bg-[#EDF1F6] p-5 shadow-2xl transition-all duration-200"
        style={popoverStyle}
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#0284C7]">
            Bước {step.stepNumber} / {step.totalSteps}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-200/60 transition"
          >
            Bỏ qua
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden mb-3.5">
          <div
            className="h-full bg-[#1D4ED8] transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <h3 className="text-[18px] font-bold text-[#1E293B] leading-snug">{step.title}</h3>
        <p className="text-[15.5px] sm:text-[16px] text-[#475569] mt-2 leading-relaxed">
          {step.description}
        </p>

        <div className="mt-5 flex items-center justify-between gap-2">
          <div>
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-slate-100 text-sm font-semibold text-[#1E293B] inline-flex items-center gap-1 transition"
              >
                <ChevronLeft className="w-4 h-4" />
                Quay lại
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              if (isLast) {
                onClose();
              } else {
                setStepIndex((i) => i + 1);
              }
            }}
            className="px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-bold inline-flex items-center gap-1.5 shadow-xs transition"
          >
            {isLast ? (
              <>
                <Check className="w-4 h-4" />
                Hoàn tất
              </>
            ) : (
              <>
                Tiếp theo
                <ChevronRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
