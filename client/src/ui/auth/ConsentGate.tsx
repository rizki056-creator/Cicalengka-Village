import React from 'react';
import type { AuthDictionary, AuthModalTopic } from '../../i18n/auth';

interface ConsentGateProps {
  acceptedTermsAndPrivacy: boolean;
  confirmedMinimumAge: boolean;
  minimumAge: number;
  dictionary: AuthDictionary;
  disabled?: boolean;
  onToggleTermsAndPrivacy: (checked: boolean) => void;
  onToggleMinimumAge: (checked: boolean) => void;
  onOpenTopic: (topic: AuthModalTopic) => void;
}

export const ConsentGate: React.FC<ConsentGateProps> = ({
  acceptedTermsAndPrivacy,
  confirmedMinimumAge,
  minimumAge,
  dictionary,
  disabled = false,
  onToggleTermsAndPrivacy,
  onToggleMinimumAge,
  onOpenTopic,
}) => {
  return (
    <fieldset
      disabled={disabled}
      className="space-y-1.5 rounded-xl border border-white/10 bg-[#081018]/85 p-3.5 text-left"
    >
      <legend className="px-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-300">
        {dictionary.consentSectionTitle}
      </legend>

      <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-white/[0.04]">
        <input
          type="checkbox"
          checked={acceptedTermsAndPrivacy}
          onChange={(e) => onToggleTermsAndPrivacy(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-slate-500 bg-slate-900 text-emerald-500 accent-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        />
        <span className="text-xs leading-relaxed text-slate-200">
          {dictionary.consentTermsAndPrivacyPrefix}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              onOpenTopic('terms');
            }}
            className="font-semibold text-emerald-300 underline decoration-emerald-400/50 underline-offset-2 hover:text-emerald-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400"
          >
            {dictionary.consentTermsLink}
          </button>
          {dictionary.consentAndWord}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              onOpenTopic('privacy');
            }}
            className="font-semibold text-emerald-300 underline decoration-emerald-400/50 underline-offset-2 hover:text-emerald-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400"
          >
            {dictionary.consentPrivacyLink}
          </button>
          {dictionary.consentTermsAndPrivacySuffix}
        </span>
      </label>

      <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-white/[0.04]">
        <input
          type="checkbox"
          checked={confirmedMinimumAge}
          onChange={(e) => onToggleMinimumAge(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-slate-500 bg-slate-900 text-emerald-500 accent-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        />
        <span className="text-xs leading-relaxed text-slate-200">
          {dictionary.consentAgeLabel(minimumAge)}
        </span>
      </label>
    </fieldset>
  );
};
