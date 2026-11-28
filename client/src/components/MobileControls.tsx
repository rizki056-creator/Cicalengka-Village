import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Car, Fuel, Lightbulb, LogOut, Volume2 } from 'lucide-react';
import type { TurnSignalMode } from '../world3d/vehicles/vehiclePhysics';
import { useViewportMode } from '../ui/useViewportMode';

export interface PlayerInputState {
  moveX: number;
  moveY: number;
  camDeltaYaw: number;
  camDeltaPitch: number;
  driveThrottle?: number;
  driveBrake?: number;
  driveSteer?: number;
}

interface MobileControlsProps {
  inputRef: React.MutableRefObject<PlayerInputState>;
  onZoomStep: (delta: number) => void;
  hideZoom?: boolean;
  drivingMode?: boolean;
  movementLocked?: boolean;
  resetKey?: string;
  largeTouchControls?: boolean;
  isHeadlightsOn?: boolean;
  turnSignal?: TurnSignalMode;
  onToggleTurnSignal?: (mode: 'left' | 'right' | 'hazard') => void;
  onHorn?: () => void;
  onToggleHeadlights?: () => void;
  onDismount?: () => void;
}

const DIR_THRESHOLD_PX = 7;
const ARROW_IDLE_COLOR = 'rgba(255, 255, 255, 0.75)';
const ARROW_ACTIVE_COLOR = '#F7D166';

function hasActiveTouchId(touches: React.TouchList, id: number): boolean {
  for (let i = 0; i < touches.length; i++) {
    if (touches[i].identifier === id) return true;
  }
  return false;
}

/**
 * Kontrol HP (Portrait & Landscape): Joystick virtual / kontrol setir-pedal saat mengemudi + area geser kamera di kanan.
 * Menyimpan vektor ke ref dan memperbarui visual joystick langsung via DOM ref agar bebas re-render 60 FPS.
 */
export const MobileControls: React.FC<MobileControlsProps> = ({
  inputRef,
  onZoomStep,
  hideZoom = false,
  drivingMode = false,
  movementLocked = false,
  resetKey = '',
  largeTouchControls = false,
  isHeadlightsOn = false,
  turnSignal = 'off',
  onToggleTurnSignal,
  onHorn,
  onToggleHeadlights,
  onDismount,
}) => {
  const { showTouchControls, isMobileLandscape } = useViewportMode();
  const [steerLeftHeld, setSteerLeftHeld] = useState(false);
  const [steerRightHeld, setSteerRightHeld] = useState(false);
  const [gasHeld, setGasHeld] = useState(false);
  const [brakeHeld, setBrakeHeld] = useState(false);

  const joyTouchId = useRef<number | null>(null);
  const joyCenter = useRef({ x: 0, y: 0 });
  const knobRef = useRef<HTMLDivElement | null>(null);
  const upArrowRef = useRef<HTMLSpanElement | null>(null);
  const downArrowRef = useRef<HTMLSpanElement | null>(null);
  const leftArrowRef = useRef<HTMLSpanElement | null>(null);
  const rightArrowRef = useRef<HTMLSpanElement | null>(null);

  const camTouchId = useRef<number | null>(null);
  const lastCamPos = useRef({ x: 0, y: 0 });

  const maxRadius = largeTouchControls ? 28 : isMobileLandscape ? 21 : 24;

  const applyJoystickVisual = useCallback((kx: number, ky: number) => {
    if (knobRef.current) {
      knobRef.current.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;
    }
    if (upArrowRef.current) {
      upArrowRef.current.style.color = ky < -DIR_THRESHOLD_PX ? ARROW_ACTIVE_COLOR : ARROW_IDLE_COLOR;
    }
    if (downArrowRef.current) {
      downArrowRef.current.style.color = ky > DIR_THRESHOLD_PX ? ARROW_ACTIVE_COLOR : ARROW_IDLE_COLOR;
    }
    if (leftArrowRef.current) {
      leftArrowRef.current.style.color = kx < -DIR_THRESHOLD_PX ? ARROW_ACTIVE_COLOR : ARROW_IDLE_COLOR;
    }
    if (rightArrowRef.current) {
      rightArrowRef.current.style.color = kx > DIR_THRESHOLD_PX ? ARROW_ACTIVE_COLOR : ARROW_IDLE_COLOR;
    }
  }, []);

  const resetTouchInputs = useCallback(() => {
    joyTouchId.current = null;
    camTouchId.current = null;
    inputRef.current.moveX = 0;
    inputRef.current.moveY = 0;
    inputRef.current.camDeltaYaw = 0;
    inputRef.current.camDeltaPitch = 0;
    inputRef.current.driveSteer = 0;
    inputRef.current.driveThrottle = 0;
    inputRef.current.driveBrake = 0;
    setSteerLeftHeld(false);
    setSteerRightHeld(false);
    setGasHeld(false);
    setBrakeHeld(false);
    applyJoystickVisual(0, 0);
  }, [applyJoystickVisual, inputRef]);

  useEffect(() => {
    if (!showTouchControls) return;
    inputRef.current.driveSteer = (steerRightHeld ? 1 : 0) - (steerLeftHeld ? 1 : 0);
  }, [inputRef, showTouchControls, steerLeftHeld, steerRightHeld]);

  useEffect(() => {
    if (!showTouchControls) return;
    inputRef.current.driveThrottle = gasHeld ? 1 : 0;
  }, [gasHeld, inputRef, showTouchControls]);

  useEffect(() => {
    if (!showTouchControls) return;
    inputRef.current.driveBrake = brakeHeld ? 1 : 0;
  }, [brakeHeld, inputRef, showTouchControls]);

  useEffect(() => {
    resetTouchInputs();
  }, [drivingMode, resetKey, resetTouchInputs]);

  useEffect(() => {
    if (movementLocked) {
      resetTouchInputs();
    }
  }, [movementLocked, resetTouchInputs]);

  useEffect(() => {
    const handleFocusLoss = () => resetTouchInputs();
    const handleVisibility = () => {
      if (document.hidden) resetTouchInputs();
    };
    window.addEventListener('blur', handleFocusLoss);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('blur', handleFocusLoss);
      document.removeEventListener('visibilitychange', handleVisibility);
      resetTouchInputs();
    };
  }, [resetTouchInputs]);

  if (!showTouchControls) return null;

  const handleJoyStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (movementLocked) return;
    if (joyTouchId.current !== null && hasActiveTouchId(e.touches, joyTouchId.current)) {
      return;
    }
    const touch = e.changedTouches[0];
    if (!touch) return;
    const rect = e.currentTarget.getBoundingClientRect();
    joyTouchId.current = touch.identifier;
    joyCenter.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
  };

  const handleJoyMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (movementLocked || joyTouchId.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (touch.identifier !== joyTouchId.current) continue;
      const dx = touch.clientX - joyCenter.current.x;
      const dy = touch.clientY - joyCenter.current.y;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxRadius);
      const angle = Math.atan2(dy, dx);
      const kx = Math.cos(angle) * clamped;
      const ky = Math.sin(angle) * clamped;

      applyJoystickVisual(kx, ky);
      inputRef.current.moveX = kx / maxRadius;
      inputRef.current.moveY = ky / maxRadius;
      return;
    }
  };

  const handleJoyEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const curId = joyTouchId.current;
    if (curId === null) return;
    let ended = e.touches.length === 0 || !hasActiveTouchId(e.touches, curId);
    if (!ended) {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === curId) {
          ended = true;
          break;
        }
      }
    }
    if (ended) {
      joyTouchId.current = null;
      applyJoystickVisual(0, 0);
      inputRef.current.moveX = 0;
      inputRef.current.moveY = 0;
    }
  };

  const handleCamStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (movementLocked) return;
    if (camTouchId.current !== null && hasActiveTouchId(e.touches, camTouchId.current)) {
      return;
    }
    const touch = e.changedTouches[0];
    if (!touch) return;
    camTouchId.current = touch.identifier;
    lastCamPos.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleCamMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (movementLocked || camTouchId.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (touch.identifier !== camTouchId.current) continue;
      const dx = touch.clientX - lastCamPos.current.x;
      const dy = touch.clientY - lastCamPos.current.y;
      lastCamPos.current = { x: touch.clientX, y: touch.clientY };
      inputRef.current.camDeltaYaw += dx * 0.007;
      inputRef.current.camDeltaPitch += dy * 0.005;
      return;
    }
  };

  const handleCamEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const curId = camTouchId.current;
    if (curId === null) return;
    let ended = e.touches.length === 0 || !hasActiveTouchId(e.touches, curId);
    if (!ended) {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === curId) {
          ended = true;
          break;
        }
      }
    }
    if (ended) {
      camTouchId.current = null;
    }
  };

  return (
    <>
      {/* Area Geser Kamera Kanan */}
      <div
        onTouchStart={handleCamStart}
        onTouchMove={handleCamMove}
        onTouchEnd={handleCamEnd}
        onTouchCancel={handleCamEnd}
        className={`fixed right-0 bottom-0 w-1/2 z-10 touch-none ${
          isMobileLandscape ? 'top-14' : 'top-16'
        }`}
        aria-label="Geser untuk memutar kamera"
      />

      {/* Tombol Zoom Cepat HP */}
      {!hideZoom && (
        <div
          className={`fixed right-2 z-20 flex flex-row-reverse gap-1.5 ${
            isMobileLandscape ? 'top-[52px]' : 'top-[56px]'
          }`}
        >
          <button
            type="button"
            onClick={() => onZoomStep(-1.5)}
            className="h-8 w-8 rounded-xl bg-[#161E38]/92 border border-[#F5EFE0]/25 text-[#FFFDF8] flex items-center justify-center shadow-lg active:scale-95 transition-transform"
            aria-label="Perdekat kamera"
          >
            <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <line x1="10" y1="4" x2="10" y2="16" />
              <line x1="4" y1="10" x2="16" y2="10" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => onZoomStep(1.5)}
            className="h-8 w-8 rounded-xl bg-[#161E38]/92 border border-[#F5EFE0]/25 text-[#FFFDF8] flex items-center justify-center shadow-lg active:scale-95 transition-transform"
            aria-label="Perjauh kamera"
          >
            <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <line x1="4" y1="10" x2="16" y2="10" />
            </svg>
          </button>
        </div>
      )}

      {drivingMode ? (
        <>
          {/* Kontrol Kemudi Kiri-Kanan + Sein Saat Mengemudi */}
          <div
            className={`fixed z-20 flex flex-col items-start gap-1 touch-none select-none ${
              isMobileLandscape ? 'left-2.5 bottom-2.5' : 'left-3 bottom-3'
            }`}
          >
            {onToggleTurnSignal && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onToggleTurnSignal('left')}
                  className={`h-6 px-2 rounded-lg border text-[9px] font-extrabold shadow ${
                    turnSignal === 'left' || turnSignal === 'hazard'
                      ? 'bg-amber-400 border-white text-slate-950 animate-pulse'
                      : 'bg-[#161E38]/90 border-white/30 text-slate-200'
                  }`}
                  aria-label="Sein kiri"
                >
                  ◀ Sein
                </button>
                <button
                  type="button"
                  onClick={() => onToggleTurnSignal('right')}
                  className={`h-6 px-2 rounded-lg border text-[9px] font-extrabold shadow ${
                    turnSignal === 'right' || turnSignal === 'hazard'
                      ? 'bg-amber-400 border-white text-slate-950 animate-pulse'
                      : 'bg-[#161E38]/90 border-white/30 text-slate-200'
                  }`}
                  aria-label="Sein kanan"
                >
                  Sein ▶
                </button>
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  setSteerLeftHeld(true);
                }}
                onTouchEnd={() => setSteerLeftHeld(false)}
                onTouchCancel={() => setSteerLeftHeld(false)}
                className={`${
                  largeTouchControls ? 'h-14 w-14' : isMobileLandscape ? 'h-11 w-11' : 'h-12 w-12'
                } rounded-xl border-2 font-black text-white shadow-lg transition-transform flex flex-col items-center justify-center ${
                  steerLeftHeld
                    ? 'bg-[#E5B84B] border-white scale-95 text-[#161E38]'
                    : 'bg-[#161E38]/88 border-white/45'
                }`}
                aria-label="Belok kiri"
              >
                <span className="text-sm leading-none">◀</span>
                <span className="text-[9px] mt-0.5">Kiri</span>
              </button>
              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  setSteerRightHeld(true);
                }}
                onTouchEnd={() => setSteerRightHeld(false)}
                onTouchCancel={() => setSteerRightHeld(false)}
                className={`${
                  largeTouchControls ? 'h-14 w-14' : isMobileLandscape ? 'h-11 w-11' : 'h-12 w-12'
                } rounded-xl border-2 font-black text-white shadow-lg transition-transform flex flex-col items-center justify-center ${
                  steerRightHeld
                    ? 'bg-[#E5B84B] border-white scale-95 text-[#161E38]'
                    : 'bg-[#161E38]/88 border-white/45'
                }`}
                aria-label="Belok kanan"
              >
                <span className="text-sm leading-none">▶</span>
                <span className="text-[9px] mt-0.5">Kanan</span>
              </button>
            </div>
          </div>

          {/* Pedal Gas, Rem, Klakson, Lampu & Turun di Kanan */}
          <div
            className={`fixed z-20 flex flex-col items-end gap-1.5 touch-none select-none ${
              isMobileLandscape ? 'right-2.5 bottom-2.5' : 'right-3 bottom-3'
            }`}
          >
            <div className="flex items-center gap-1">
              {onHorn && (
                <button
                  type="button"
                  onClick={onHorn}
                  className="h-8 w-8 rounded-lg bg-[#161E38]/90 border border-white/35 text-amber-300 flex items-center justify-center shadow active:scale-95"
                  aria-label="Klakson"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                </button>
              )}
              {onToggleHeadlights && (
                <button
                  type="button"
                  onClick={onToggleHeadlights}
                  className={`h-8 w-8 rounded-lg border flex items-center justify-center shadow active:scale-95 ${
                    isHeadlightsOn
                      ? 'bg-amber-400 border-white text-slate-950'
                      : 'bg-[#161E38]/90 border-white/35 text-slate-200'
                  }`}
                  aria-label="Lampu depan"
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                </button>
              )}
              {onDismount && (
                <button
                  type="button"
                  onClick={onDismount}
                  className="h-8 px-2.5 rounded-lg bg-[#EC7C70] border border-white text-white text-[10.5px] font-bold flex items-center gap-1 shadow active:scale-95"
                  aria-label="Turun dan parkir"
                >
                  <LogOut className="h-3 w-3" />
                  <span>Parkir</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  setBrakeHeld(true);
                }}
                onTouchEnd={() => setBrakeHeld(false)}
                onTouchCancel={() => setBrakeHeld(false)}
                className={`${
                  largeTouchControls ? 'h-14 w-14' : isMobileLandscape ? 'h-11 w-11' : 'h-12 w-12'
                } rounded-xl border-2 font-black text-white shadow-lg transition-transform flex flex-col items-center justify-center ${
                  brakeHeld
                    ? 'bg-rose-500 border-white scale-95'
                    : 'bg-rose-900/90 border-rose-200/50'
                }`}
                aria-label="Rem dan mundur"
              >
                <Fuel className="h-4 w-4 hidden" />
                <span className="text-[10.5px] font-extrabold leading-none">REM</span>
                <span className="text-[8px] opacity-85 mt-0.5 leading-none">Mundur</span>
              </button>
              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  setGasHeld(true);
                }}
                onTouchEnd={() => setGasHeld(false)}
                onTouchCancel={() => setGasHeld(false)}
                className={`${
                  largeTouchControls ? 'h-16 w-16' : isMobileLandscape ? 'h-12 w-12' : 'h-14 w-14'
                } rounded-xl border-2 font-black text-white shadow-lg transition-transform flex flex-col items-center justify-center ${
                  gasHeld
                    ? 'bg-emerald-500 border-white scale-95 text-slate-950'
                    : 'bg-emerald-700/92 border-emerald-200/60'
                }`}
                aria-label="Gas maju"
              >
                <Car className="h-3.5 w-3.5 mb-0.5" />
                <span className="text-[10.5px] font-extrabold leading-none">GAS</span>
              </button>
            </div>
          </div>
        </>
      ) : (
        /* Joystick Virtual Kiri saat berjalan kaki */
        <div
          onTouchStart={handleJoyStart}
          onTouchMove={handleJoyMove}
          onTouchEnd={handleJoyEnd}
          onTouchCancel={handleJoyEnd}
          className={`fixed z-20 rounded-full bg-[#161E38]/65 border-2 border-white/50 flex items-center justify-center touch-none shadow-lg select-none ${
            largeTouchControls
              ? 'left-3 bottom-3 h-[110px] w-[110px]'
              : isMobileLandscape
                ? 'left-3 bottom-2.5 h-[82px] w-[82px]'
                : 'left-3 bottom-3 h-[90px] w-[90px]'
          }`}
          aria-label="Joystick gerak"
        >
          <span
            ref={upArrowRef}
            style={{ color: ARROW_IDLE_COLOR }}
            className={`pointer-events-none absolute left-1/2 -translate-x-1/2 ${
              isMobileLandscape ? 'top-1' : 'top-1.5'
            }`}
            aria-hidden="true"
          >
            <svg viewBox="0 0 12 12" className="h-2 w-2" fill="currentColor">
              <path d="M6 2L11 9H1L6 2Z" />
            </svg>
          </span>
          <span
            ref={downArrowRef}
            style={{ color: ARROW_IDLE_COLOR }}
            className={`pointer-events-none absolute left-1/2 -translate-x-1/2 ${
              isMobileLandscape ? 'bottom-1' : 'bottom-1.5'
            }`}
            aria-hidden="true"
          >
            <svg viewBox="0 0 12 12" className="h-2 w-2" fill="currentColor">
              <path d="M6 10L1 3H11L6 10Z" />
            </svg>
          </span>
          <span
            ref={leftArrowRef}
            style={{ color: ARROW_IDLE_COLOR }}
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 ${
              isMobileLandscape ? 'left-1' : 'left-1.5'
            }`}
            aria-hidden="true"
          >
            <svg viewBox="0 0 12 12" className="h-2 w-2" fill="currentColor">
              <path d="M2 6L9 1V11L2 6Z" />
            </svg>
          </span>
          <span
            ref={rightArrowRef}
            style={{ color: ARROW_IDLE_COLOR }}
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 ${
              isMobileLandscape ? 'right-1' : 'right-1.5'
            }`}
            aria-hidden="true"
          >
            <svg viewBox="0 0 12 12" className="h-2 w-2" fill="currentColor">
              <path d="M10 6L3 11V1L10 6Z" />
            </svg>
          </span>
          <div
            ref={knobRef}
            style={{ transform: 'translate3d(0px, 0px, 0)' }}
            className={`${
              isMobileLandscape ? 'h-8 w-8' : 'h-9 w-9'
            } rounded-full bg-[#F5EFE0] border-2 border-white shadow-md will-change-transform`}
          />
        </div>
      )}
    </>
  );
};
