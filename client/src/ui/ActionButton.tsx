import React, { useEffect, useState } from 'react';
import { Bath, ChevronUp, Lock, MoreHorizontal, X } from 'lucide-react';
import type { NearbyInteractTarget } from '../world3d/LocalPlayer';
import {
  INTERACTION_BALANCE_CONFIG,
  type NearbyInteractAction,
} from '../world3d/interactions/sensorTypes';
import {
  getActionShortcutLabel,
  getActionSubtitleText,
  matchActionShortcutIndex,
  partitionVisibleActions,
  resolveActionList,
  summarizeNearbyObjects,
} from './actionButtonUtils';
import { ActionTileIcon, type ActionIconKind } from './GameIcons';
import { useViewportMode } from './useViewportMode';

interface ActionButtonProps {
  actions?: NearbyInteractAction[];
  target?: NearbyInteractTarget;
  busy: boolean;
  keyboardDisabled?: boolean;
  largeTouchControls?: boolean;
  highContrastMode?: boolean;
  largeTextMode?: boolean;
  onTrigger: (action?: NearbyInteractAction) => void;
  onBathAtKontrakan?: () => void;
}

function mapTargetToActionIcon(target: NonNullable<NearbyInteractTarget>): ActionIconKind {
  switch (target.type) {
    case 'warung':
    case 'biz_cashier':
    case 'pasar_grosir':
    case 'balai_lelang':
      return 'buy';
    case 'interior_eat':
      return 'eat';
    case 'bath':
    case 'interior_bath':
    case 'interior_sleep':
    case 'kontrakan':
    case 'penampungan':
    case 'emperan':
      return 'sleep';
    case 'clinic':
      return 'visit_clinic';
    case 'school':
      return 'apply_job';
    case 'station':
      return 'ride_train';
    case 'job_site':
    case 'biz_craft':
    case 'biz_work':
    case 'construction':
      return 'work';
    case 'property':
    case 'interior_exit':
    case 'business':
    case 'biz_manage':
    case 'kantor_desa':
      return 'enter_house';
    case 'bank':
    case 'atm':
    case 'toko_mebel':
    case 'agent_office':
      return 'trade';
    case 'land_plot':
      return 'map';
    case 'polsek':
      return 'settings';
    case 'vehicle_board':
      return 'ride_train';
    case 'dealer':
      return 'buy';
    case 'spbu':
      return 'trade';
    case 'workshop':
      return 'work';
    case 'samsat_sim':
      return 'apply_job';
    case 'building_enter':
    case 'building_exit':
      return 'enter_house';
    case 'highway_gate':
      return 'map';
    case 'minigame_arena':
    case 'work_station':
      return 'work';
    case 'building_counter': {
      switch (target.action) {
        case 'train':
          return 'ride_train';
        case 'clinic':
          return 'visit_clinic';
        case 'bank':
        case 'atm':
        case 'apply_mortgage':
        case 'dealer':
          return 'trade';
        case 'shop_primary':
        case 'market_primary':
          return 'buy';
        case 'job_kasir':
        case 'job_pabrik':
        case 'workshop':
          return 'work';
        case 'penampungan':
        case 'bath':
        case 'kontrakan_rest':
        case 'kontrakan_bath':
        case 'masjid_pray':
          return 'sleep';
        case 'school':
          return 'apply_job';
        case 'polsek':
        case 'law_jail':
          return 'settings';
        case 'gov_main':
        case 'gov_secondary':
        default:
          return 'enter_house';
      }
    }
    case 'npc':
    default:
      return 'chat';
  }
}

export const ActionButton: React.FC<ActionButtonProps> = ({
  actions = [],
  target = null,
  busy,
  keyboardDisabled = false,
  largeTouchControls = false,
  highContrastMode = false,
  largeTextMode = false,
  onTrigger,
  onBathAtKontrakan,
}) => {
  const { isCompactHud, isMobileLandscape, showTouchControls } = useViewportMode();
  const [overflowOpen, setOverflowOpen] = useState(false);

  const resolvedActions = resolveActionList(actions, target);
  const directActionCap = isCompactHud ? 1 : INTERACTION_BALANCE_CONFIG.maxVisibleButtons;
  const { visibleActions, overflowActions } = partitionVisibleActions(
    resolvedActions,
    directActionCap
  );

  useEffect(() => {
    if (overflowActions.length === 0 && overflowOpen) {
      setOverflowOpen(false);
    }
  }, [overflowActions.length, overflowOpen]);

  useEffect(() => {
    if (keyboardDisabled && overflowOpen) {
      setOverflowOpen(false);
    }
  }, [keyboardDisabled, overflowOpen]);

  useEffect(() => {
    if (keyboardDisabled || visibleActions.length === 0) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && overflowOpen) {
        e.preventDefault();
        setOverflowOpen(false);
        return;
      }

      if (busy) return;
      const idx = matchActionShortcutIndex(
        e,
        visibleActions.length,
        INTERACTION_BALANCE_CONFIG.actionKeyBindings
      );
      if (idx === null) return;
      const chosen = visibleActions[idx];
      if (!chosen) return;
      e.preventDefault();
      setOverflowOpen(false);
      onTrigger(chosen);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, keyboardDisabled, onTrigger, overflowOpen, visibleActions]);

  if (visibleActions.length === 0) return null;

  const primary = visibleActions[0];
  const secondaryTopFirst = visibleActions.slice(1).reverse();
  const showDesktopShortcuts = !showTouchControls;
  const objectSummary = summarizeNearbyObjects(resolvedActions);

  const triggerAndClose = (act: NearbyInteractAction) => {
    setOverflowOpen(false);
    onTrigger(act);
  };

  const containerPositionClass = isMobileLandscape
    ? 'bottom-2.5 right-2.5 max-w-[min(228px,calc(100vw-120px))] gap-1'
    : isCompactHud
      ? 'bottom-3 right-2.5 max-w-[min(218px,calc(100vw-124px))] gap-1'
      : 'bottom-5 right-5 max-w-[310px] gap-1.5';

  const primarySubtitle = getActionSubtitleText(primary);
  const primaryShortcut = getActionShortcutLabel(0);
  const primaryIsEmergency = primary.category === 'emergency' && !primary.locked;

  return (
    <>
      {overflowOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/20"
          onClick={() => setOverflowOpen(false)}
          aria-hidden="true"
        />
      )}

      <div
        className={`pointer-events-none fixed ${
          overflowOpen ? 'z-40' : 'z-30'
        } flex flex-col items-end touch-manipulation select-none ${containerPositionClass}`}
      >
        {/* Menu Popover "Lainnya (+k)" */}
        {overflowOpen && overflowActions.length > 0 && (
          <div
            role="menu"
            aria-label="Aksi sekitar lainnya"
            className={`pointer-events-auto w-[min(320px,calc(100vw-24px))] rounded-2xl border border-[#F5EFE0]/30 bg-[#161E38]/96 backdrop-blur-md shadow-2xl overflow-hidden ${
              isMobileLandscape ? 'fixed bottom-3 right-3 z-40' : 'mb-1'
            }`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
              <span className="text-xs font-semibold text-[#FFFDF8] tabular-nums">
                Aksi Lainnya ({overflowActions.length})
              </span>
              <button
                type="button"
                onClick={() => setOverflowOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7D166]"
                aria-label="Tutup daftar aksi lainnya"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div
              className={`divide-y divide-white/10 overflow-y-auto p-1.5 ${
                isMobileLandscape
                  ? 'max-h-[calc(100dvh-118px)]'
                  : 'max-h-[min(260px,calc(100dvh-260px))]'
              }`}
            >
              {overflowActions.map((act) => {
                const iconKind = mapTargetToActionIcon(act.target);
                const subtitle = getActionSubtitleText(act);
                return (
                  <button
                    key={act.id}
                    type="button"
                    role="menuitem"
                    aria-disabled={act.locked}
                    disabled={busy}
                    onClick={() => triggerAndClose(act)}
                    title={act.locked ? act.lockReason || 'Terkunci' : `${act.objectName} · ${act.label}`}
                    className={`w-full min-h-[44px] flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7D166] ${
                      act.locked
                        ? 'text-slate-300 hover:bg-white/5'
                        : 'text-[#FFFDF8] hover:bg-white/10'
                    }`}
                  >
                    {act.locked ? (
                      <Lock className="h-4 w-4 shrink-0 text-amber-300" />
                    ) : (
                      <ActionTileIcon kind={iconKind} className="h-5 w-5 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold">{act.label}</div>
                      {subtitle && (
                        <div
                          className={`truncate text-[11px] ${
                            act.locked ? 'text-amber-200/90' : 'text-slate-300/90'
                          }`}
                        >
                          {subtitle}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Header Konteks Multi-Objek (desktop / layar lebar) */}
        {!isCompactHud && objectSummary.hasMultipleObjects && objectSummary.summaryText && (
          <div className="pointer-events-auto max-w-full rounded-xl bg-[#161E38]/85 backdrop-blur-sm border border-[#F5EFE0]/20 px-2.5 py-1 text-[11px] font-medium text-[#FFFDF8] shadow-md truncate">
            {objectSummary.summaryText}
          </div>
        )}

        {/* Tombol Overflow "Lainnya (+k)" bila total aksi > maxVisibleButtons */}
        {overflowActions.length > 0 && (
          <button
            type="button"
            disabled={busy}
            aria-expanded={overflowOpen}
            aria-haspopup="menu"
            onClick={() => setOverflowOpen((prev) => !prev)}
            className={`pointer-events-auto ${
              isCompactHud ? 'min-h-[34px] px-2.5 py-1 text-[11px] rounded-xl' : 'min-h-[38px] px-3 py-1.5 text-xs rounded-2xl'
            } max-w-full flex items-center gap-1.5 border border-[#F5EFE0]/35 bg-[#161E38]/92 font-semibold text-[#FFFDF8] shadow-xl hover:bg-[#1E2A4D] active:scale-95 disabled:opacity-60 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7D166]`}
          >
            <MoreHorizontal className="h-4 w-4 shrink-0 text-[#F7D166]" />
            <span className="whitespace-nowrap tabular-nums">
              Lainnya (+{overflowActions.length})
            </span>
            <ChevronUp
              className={`h-3.5 w-3.5 shrink-0 text-slate-300 transition-transform duration-150 ${
                overflowOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
        )}

        {/* Tombol Sekunder (maks maxVisibleButtons - 1, di atas tombol utama) */}
        {secondaryTopFirst.map((act) => {
          const originalIndex = visibleActions.findIndex((a) => a.id === act.id);
          const shortcut = showDesktopShortcuts ? getActionShortcutLabel(originalIndex) : null;
          const secIcon = mapTargetToActionIcon(act.target);
          const subtitle = getActionSubtitleText(act);

          return (
            <button
              key={act.id}
              type="button"
              aria-disabled={act.locked}
              aria-keyshortcuts={
                shortcut ? `${shortcut} ${originalIndex + 1}` : undefined
              }
              disabled={busy}
              onClick={() => triggerAndClose(act)}
              title={
                act.locked
                  ? act.lockReason || `${act.objectName} terkunci`
                  : `${act.objectName} · ${act.label}${shortcut ? ` (${shortcut} / ${originalIndex + 1})` : ''}`
              }
              className={`pointer-events-auto ${
                isCompactHud ? 'min-h-[36px] px-2.5 py-1 rounded-xl' : 'min-h-[40px] px-3 py-1.5 rounded-2xl'
              } max-w-full flex items-center gap-2 border-2 text-left shadow-xl active:scale-95 disabled:opacity-60 transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7D166] ${
                act.locked
                  ? 'border-amber-200/45 bg-[#161E38]/92 text-slate-100 hover:bg-[#1E2949]'
                  : 'border-white/90 bg-[#1D2B4D]/95 text-white hover:bg-[#273964]'
              }`}
            >
              {act.locked ? (
                <Lock className="h-4 w-4 shrink-0 text-amber-300" />
              ) : (
                <ActionTileIcon kind={secIcon} className="h-5 w-5 shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-bold leading-tight">{act.label}</div>
                {subtitle && (
                  <div
                    className={`truncate text-[10px] leading-tight ${
                      act.locked ? 'text-amber-200' : 'text-slate-300'
                    }`}
                  >
                    {subtitle}
                  </div>
                )}
              </div>
              {shortcut && (
                <kbd className="ml-0.5 shrink-0 rounded-md border border-white/25 bg-[#161E38]/90 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#F7D166]">
                  {shortcut}
                </kbd>
              )}
            </button>
          );
        })}

        {/* Fallback tombol mandi kontrakan untuk mode target tunggal lama */}
        {actions.length === 0 && primary.target.type === 'kontrakan' && onBathAtKontrakan && (
          <button
            type="button"
            disabled={busy}
            onClick={onBathAtKontrakan}
            className="pointer-events-auto min-h-[44px] flex items-center gap-2 rounded-2xl border-2 border-white bg-[#5EB3D6] px-3.5 py-1.5 text-xs font-bold text-[#161E38] shadow-xl hover:bg-[#7BC4EB] active:scale-95 disabled:opacity-60 whitespace-nowrap"
          >
            <Bath className="h-4 w-4 shrink-0" />
            <span className="truncate">Mandi di Kontrakan</span>
          </button>
        )}

        {/* Tombol Aksi Utama (selalu di posisi paling bawah-kanan, terdekat dari jempol) */}
        <button
          type="button"
          aria-disabled={primary.locked}
          aria-keyshortcuts={primaryShortcut ? `${primaryShortcut} 1` : undefined}
          disabled={busy}
          onClick={() => triggerAndClose(primary)}
          title={
            primary.locked
              ? primary.lockReason || `${primary.objectName} terkunci`
              : `${primary.objectName} · ${primary.label}${primaryShortcut ? ` (${primaryShortcut} / 1)` : ''}`
          }
          className={`pointer-events-auto ${
            largeTouchControls
              ? 'min-h-[54px] px-4.5 py-2.5 text-sm rounded-2xl border-2'
              : isCompactHud
                ? 'min-h-[42px] px-3 py-1.5 text-xs rounded-xl border-2'
                : 'min-h-[46px] px-3.5 py-1.5 text-xs sm:text-sm rounded-2xl border-2'
          } ${largeTextMode ? 'text-sm sm:text-base' : ''} max-w-full flex items-center gap-2 text-left font-bold shadow-2xl ${
            highContrastMode ? 'ring-3 ring-[#FFFDF8]' : 'ring-2 ring-[#25314D]/25'
          } active:scale-95 disabled:opacity-60 transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7D166] ${
            primary.locked
              ? 'border-amber-200/70 bg-[#161E38]/95 text-slate-100 hover:bg-[#1E2949]'
              : primaryIsEmergency
                ? 'border-[#F7D166] bg-[#C8322E] text-white hover:bg-[#DC3D38]'
                : 'border-white bg-[#EC7C70] text-white hover:bg-[#F28C80]'
          }`}
        >
          {primary.locked ? (
            <Lock className={`${isCompactHud ? 'h-4 w-4' : 'h-5 w-5'} shrink-0 text-amber-300`} />
          ) : (
            <ActionTileIcon
              kind={mapTargetToActionIcon(primary.target)}
              className={`${isCompactHud ? 'h-5 w-5' : 'h-5 w-5 sm:h-6 sm:w-6'} shrink-0`}
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate drop-shadow-[0_1px_1px_rgba(22,30,56,0.55)] leading-tight">
              {busy ? 'Memproses...' : primary.label}
            </div>
            {primarySubtitle && (
              <div
                className={`truncate text-[10px] font-medium leading-tight ${
                  primary.locked
                    ? 'text-amber-200'
                    : 'text-[#FFFDF8]/95 drop-shadow-[0_1px_1px_rgba(22,30,56,0.45)]'
                }`}
              >
                {primarySubtitle}
              </div>
            )}
          </div>
          {showDesktopShortcuts && primaryShortcut && (
            <kbd
              className={`ml-0.5 shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-extrabold ${
                primary.locked
                  ? 'border-white/25 bg-[#1D2B4D] text-[#F7D166]'
                  : 'border-white/40 bg-[#161E38]/85 text-[#FFFDF8]'
              }`}
            >
              {primaryShortcut}
            </kbd>
          )}
        </button>
      </div>
    </>
  );
};
