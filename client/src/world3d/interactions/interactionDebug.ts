import { useEffect, useState } from 'react';
import type { RejectedSensorInfo } from './sensorEvaluator';
import type { NearbyInteractAction } from './sensorTypes';

export interface InteractionDebugState {
  sceneLabel: string;
  playerPos: { x: number; y: number; z: number };
  totalSensors: number;
  activeSensorIds: string[];
  actions: NearbyInteractAction[];
  rejectedNear: RejectedSensorInfo[];
  evalMs: number;
  updatedAtMs: number;
}

/**
 * Mengaktifkan mode debug sensor bila URL memiliki ?debug=interaction
 * (atau ?debug=...,interaction). Aman dipanggil di lingkungan non-browser (Vitest/SSR).
 */
export function isInteractionDebugEnabled(search?: string): boolean {
  const raw =
    typeof search === 'string'
      ? search
      : typeof window !== 'undefined'
        ? window.location.search
        : '';
  if (!raw) return false;
  const params = new URLSearchParams(raw.startsWith('?') ? raw : `?${raw}`);
  const val = params.get('debug');
  if (!val) return false;
  return val
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .includes('interaction');
}

type Listener = (state: InteractionDebugState | null) => void;

let currentState: InteractionDebugState | null = null;
const listeners = new Set<Listener>();

export function publishInteractionDebugState(next: InteractionDebugState): void {
  currentState = next;
  listeners.forEach((fn) => fn(currentState));
}

export function clearInteractionDebugState(): void {
  if (currentState === null) return;
  currentState = null;
  listeners.forEach((fn) => fn(null));
}

export function useInteractionDebugState(): InteractionDebugState | null {
  const [state, setState] = useState<InteractionDebugState | null>(() => currentState);

  useEffect(() => {
    setState(currentState);
    const onChange: Listener = (next) => setState(next);
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }, []);

  return state;
}
