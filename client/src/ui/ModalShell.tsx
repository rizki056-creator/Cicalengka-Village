import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  iconBgClass?: string;
  headerExtra?: React.ReactNode;
  maxWidthClass?: string;
  accentBorderClass?: string;
  zIndexClass?: string;
  bodyClassName?: string;
  disableBackdropClose?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/**
 * Kerangka modal serbaguna: bottom-sheet lega di layar HP (<640px) dengan pegangan atas
 * & padding safe-area, serta kartu terpusat rapi di layar desktop/tablet.
 */
export const ModalShell: React.FC<ModalShellProps> = ({
  open,
  onClose,
  title,
  subtitle,
  icon,
  iconBgClass = 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300',
  headerExtra,
  maxWidthClass = 'sm:max-w-lg',
  accentBorderClass = 'border-[#F5EFE0]/20',
  zIndexClass = 'z-40',
  bodyClassName = 'overflow-y-auto overscroll-contain',
  disableBackdropClose = false,
  children,
  footer,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !disableBackdropClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, disableBackdropClose]);

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-sm sm:p-4`}
      onClick={() => {
        if (!disableBackdropClose) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} max-h-[92dvh] sm:max-h-[86vh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-b-0 sm:border-b ${accentBorderClass} bg-[#141C33] text-[#FFFDF8] shadow-2xl overflow-hidden`}
      >
        {/* Handle bar khusus mobile */}
        <div className="flex justify-center pt-2 pb-1 sm:hidden shrink-0" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-white/25" />
        </div>

        {/* Sticky Header */}
        <div className="flex items-center justify-between gap-2.5 border-b border-white/10 bg-[#18223D]/85 px-4 py-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {icon && (
              <div
                className={`h-9 w-9 sm:h-10 sm:w-10 rounded-xl border flex items-center justify-center shrink-0 ${iconBgClass}`}
              >
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[#FFFDF8] leading-tight truncate">
                {title}
              </h2>
              {subtitle && (
                <p className="text-[11px] text-slate-300/90 leading-snug truncate mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {headerExtra}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] rounded-xl border border-white/10 bg-white/5 flex items-center justify-center text-slate-300 hover:bg-white/15 hover:text-white active:scale-95 transition cursor-pointer"
              aria-label="Tutup jendela"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className={`flex-1 min-h-0 ${bodyClassName}`}>
          {children}
        </div>

        {/* Optional Footer with Safe-area padding */}
        {footer ? (
          <div className="border-t border-white/10 bg-[#10172B] px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))] shrink-0">
            {footer}
          </div>
        ) : (
          <div className="h-[env(safe-area-inset-bottom)] shrink-0 sm:hidden" />
        )}
      </div>
    </div>
  );
};
