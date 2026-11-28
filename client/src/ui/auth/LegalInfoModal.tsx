import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import type { AuthDictionary, AuthModalTopic } from '../../i18n/auth';

interface LegalInfoModalProps {
  topic: AuthModalTopic | null;
  dictionary: AuthDictionary;
  consentVersion: string;
  onClose: () => void;
}

export const LegalInfoModal: React.FC<LegalInfoModalProps> = ({
  topic,
  dictionary,
  consentVersion,
  onClose,
}) => {
  useEffect(() => {
    if (!topic) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [topic, onClose]);

  if (!topic) return null;

  const content = dictionary.legalTopics[topic];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#070E16]/85 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/14 bg-[#0D1620] text-slate-100 shadow-2xl max-h-[85dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 w-full shrink-0 bg-emerald-400" />
        <div className="overflow-y-auto p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div>
              <h2 id="legal-modal-title" className="font-display text-lg font-bold text-white">
                {content.title}
              </h2>
              {(topic === 'privacy' || topic === 'terms') && (
                <p className="mt-0.5 text-xs text-slate-400">Versi dokumen: {consentVersion}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={dictionary.closeModal}
              className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-white/12 bg-[#081018] text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-300">
            {content.paragraphs.map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>

          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] cursor-pointer rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 whitespace-nowrap"
            >
              {dictionary.closeModal}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
