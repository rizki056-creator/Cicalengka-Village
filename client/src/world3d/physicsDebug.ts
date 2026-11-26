import type Rapier from '@dimforge/rapier3d-compat';
import { useEffect, useState } from 'react';

export interface Vec3TupleObj {
  x: number;
  y: number;
  z: number;
}

export interface PhysicsFrameSample {
  tMs: number;
  dtMs: number;
  rawDeltaMs: number;
  fps: number;
  sceneLabel: string;
  rbPos: Vec3TupleObj;
  visualPos: Vec3TupleObj;
  playerPosRef: Vec3TupleObj;
  camPos: Vec3TupleObj;
  camDeltaY: number;
  linvel: Vec3TupleObj;
  isGrounded: boolean;
  contactCount: number;
  vySignFlip: boolean;
  clamped: boolean;
}

export type PhysicsCorrectionSource =
  | 'server_rejected_teleport'
  | 'server_sync'
  | 'boundary_clamp'
  | 'jail_clamp'
  | 'spawn_relocate';

export interface PhysicsCorrectionEvent {
  id: number;
  tMs: number;
  source: PhysicsCorrectionSource;
  detail: string;
  before?: Vec3TupleObj;
  after?: Vec3TupleObj;
}

export interface PhysicsRecordingSummary {
  sceneLabel: string;
  startedAtIso: string;
  durationSec: number;
  sampleCount: number;
  minRbY: number;
  maxRbY: number;
  rangeRbY: number;
  minVisualY: number;
  maxVisualY: number;
  rangeVisualY: number;
  maxVisualRbDiffY: number;
  minVy: number;
  maxVy: number;
  maxAbsVy: number;
  vySignFlips: number;
  groundedRatio: number;
  avgContactCount: number;
  maxCamDeltaY: number;
  maxRawDeltaMs: number;
  avgFps: number;
  correctionCount: number;
  clampCount: number;
}

export interface PhysicsRecordingResult {
  summary: PhysicsRecordingSummary;
  samples: PhysicsFrameSample[];
  corrections: PhysicsCorrectionEvent[];
}

export interface PhysicsDebugUiSnapshot {
  latest: PhysicsFrameSample | null;
  corrections: PhysicsCorrectionEvent[];
  totalCorrections: number;
  recordingActive: boolean;
  recordingElapsedMs: number;
  recordingTargetMs: number;
  recordingSampleCount: number;
  lastRecording: PhysicsRecordingResult | null;
}

export const PHYSICS_RECORD_DURATION_MS = 10_000;

/**
 * Mengaktifkan mode debug fisika bila URL memiliki ?debug=physics
 * (atau ?debug=interaction,physics / ?debug=all). Aman di Node/Vitest.
 */
export function isPhysicsDebugEnabled(search?: string): boolean {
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
  const tokens = val.split(',').map((part) => part.trim().toLowerCase());
  return tokens.includes('physics') || tokens.includes('all');
}

/**
 * Membaca kontak aktual collider milik RigidBody dari Rapier World tanpa alokasi array.
 * `isGrounded` bernilai true bila ada kontak dengan normal vertikal |ny| > 0.5.
 */
export function inspectRapierBodyContacts(
  world: Rapier.World | null | undefined,
  body: Rapier.RigidBody | null | undefined
): { isGrounded: boolean; contactCount: number } {
  if (!world || !body) {
    return { isGrounded: false, contactCount: 0 };
  }
  const numColliders = body.numColliders();
  if (numColliders <= 0) {
    return { isGrounded: false, contactCount: 0 };
  }

  let contactCount = 0;
  let isGrounded = false;

  for (let i = 0; i < numColliders; i++) {
    const col = body.collider(i);
    if (!col) continue;
    world.contactPairsWith(col, (otherCol) => {
      if (otherCol.isSensor()) return;
      world.contactPair(col, otherCol, (manifold, flipped) => {
        const nPts = manifold.numContacts();
        if (nPts <= 0) return;
        contactCount += 1;
        const normal = manifold.normal();
        const ny = flipped ? -normal.y : normal.y;
        if (Math.abs(ny) > 0.5) {
          isGrounded = true;
        }
      });
    });
  }

  return { isGrounded, contactCount };
}

type Listener = (snapshot: PhysicsDebugUiSnapshot) => void;

const listeners = new Set<Listener>();
let latestSample: PhysicsFrameSample | null = null;
let correctionsLog: PhysicsCorrectionEvent[] = [];
let totalCorrections = 0;
let nextCorrectionId = 1;
let prevNonZeroVySign = 0;

let recordingActive = false;
let recordingSceneLabel = '';
let recordingStartMs = 0;
let recordingStartedIso = '';
let recordingTargetMs = PHYSICS_RECORD_DURATION_MS;
let recordingSamples: PhysicsFrameSample[] = [];
let recordingCorrections: PhysicsCorrectionEvent[] = [];
let lastRecording: PhysicsRecordingResult | null = null;
let lastNotifyMs = 0;

function buildUiSnapshot(): PhysicsDebugUiSnapshot {
  const elapsed = recordingActive ? Math.max(0, performance.now() - recordingStartMs) : 0;
  return {
    latest: latestSample,
    corrections: correctionsLog,
    totalCorrections,
    recordingActive,
    recordingElapsedMs: elapsed,
    recordingTargetMs,
    recordingSampleCount: recordingSamples.length,
    lastRecording,
  };
}

function notifyListeners(force = false): void {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (!force && now - lastNotifyMs < 75) return;
  lastNotifyMs = now;
  const snap = buildUiSnapshot();
  listeners.forEach((fn) => fn(snap));
}

export function summarizePhysicsRecording(
  sceneLabel: string,
  startedAtIso: string,
  samples: PhysicsFrameSample[],
  corrections: PhysicsCorrectionEvent[]
): PhysicsRecordingResult {
  if (samples.length === 0) {
    return {
      summary: {
        sceneLabel,
        startedAtIso,
        durationSec: 0,
        sampleCount: 0,
        minRbY: 0,
        maxRbY: 0,
        rangeRbY: 0,
        minVisualY: 0,
        maxVisualY: 0,
        rangeVisualY: 0,
        maxVisualRbDiffY: 0,
        minVy: 0,
        maxVy: 0,
        maxAbsVy: 0,
        vySignFlips: 0,
        groundedRatio: 0,
        avgContactCount: 0,
        maxCamDeltaY: 0,
        maxRawDeltaMs: 0,
        avgFps: 0,
        correctionCount: corrections.length,
        clampCount: 0,
      },
      samples: [],
      corrections: [...corrections],
    };
  }

  let minRbY = Infinity;
  let maxRbY = -Infinity;
  let minVisualY = Infinity;
  let maxVisualY = -Infinity;
  let maxVisualRbDiffY = 0;
  let minVy = Infinity;
  let maxVy = -Infinity;
  let vySignFlips = 0;
  let groundedFrames = 0;
  let totalContacts = 0;
  let maxCamDeltaY = 0;
  let maxRawDeltaMs = 0;
  let sumFps = 0;
  let clampCount = 0;

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (s.rbPos.y < minRbY) minRbY = s.rbPos.y;
    if (s.rbPos.y > maxRbY) maxRbY = s.rbPos.y;
    if (s.visualPos.y < minVisualY) minVisualY = s.visualPos.y;
    if (s.visualPos.y > maxVisualY) maxVisualY = s.visualPos.y;
    const diffY = Math.abs(s.visualPos.y - s.rbPos.y);
    if (diffY > maxVisualRbDiffY) maxVisualRbDiffY = diffY;
    if (s.linvel.y < minVy) minVy = s.linvel.y;
    if (s.linvel.y > maxVy) maxVy = s.linvel.y;
    if (s.vySignFlip) vySignFlips += 1;
    if (s.isGrounded) groundedFrames += 1;
    totalContacts += s.contactCount;
    if (Math.abs(s.camDeltaY) > maxCamDeltaY) maxCamDeltaY = Math.abs(s.camDeltaY);
    if (s.rawDeltaMs > maxRawDeltaMs) maxRawDeltaMs = s.rawDeltaMs;
    sumFps += s.fps;
    if (s.clamped) clampCount += 1;
  }

  const firstT = samples[0].tMs;
  const lastT = samples[samples.length - 1].tMs;
  const durationSec = Number(Math.max(0, (lastT - firstT) / 1000).toFixed(3));

  return {
    summary: {
      sceneLabel,
      startedAtIso,
      durationSec,
      sampleCount: samples.length,
      minRbY: Number(minRbY.toFixed(5)),
      maxRbY: Number(maxRbY.toFixed(5)),
      rangeRbY: Number((maxRbY - minRbY).toFixed(5)),
      minVisualY: Number(minVisualY.toFixed(5)),
      maxVisualY: Number(maxVisualY.toFixed(5)),
      rangeVisualY: Number((maxVisualY - minVisualY).toFixed(5)),
      maxVisualRbDiffY: Number(maxVisualRbDiffY.toFixed(5)),
      minVy: Number(minVy.toFixed(4)),
      maxVy: Number(maxVy.toFixed(4)),
      maxAbsVy: Number(Math.max(Math.abs(minVy), Math.abs(maxVy)).toFixed(4)),
      vySignFlips,
      groundedRatio: Number((groundedFrames / samples.length).toFixed(4)),
      avgContactCount: Number((totalContacts / samples.length).toFixed(3)),
      maxCamDeltaY: Number(maxCamDeltaY.toFixed(5)),
      maxRawDeltaMs: Number(maxRawDeltaMs.toFixed(2)),
      avgFps: Number((sumFps / samples.length).toFixed(1)),
      correctionCount: corrections.length,
      clampCount,
    },
    samples: [...samples],
    corrections: [...corrections],
  };
}

export function startPhysicsRecording(
  sceneLabel: string,
  durationMs = PHYSICS_RECORD_DURATION_MS
): void {
  recordingActive = true;
  recordingSceneLabel = sceneLabel;
  recordingStartMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  recordingStartedIso = new Date().toISOString();
  recordingTargetMs = durationMs;
  recordingSamples = [];
  recordingCorrections = [];
  prevNonZeroVySign = 0;
  notifyListeners(true);
}

export function stopPhysicsRecording(logToConsole = true): PhysicsRecordingResult | null {
  if (!recordingActive && lastRecording) {
    return lastRecording;
  }
  recordingActive = false;
  const result = summarizePhysicsRecording(
    recordingSceneLabel || latestSample?.sceneLabel || 'Unknown',
    recordingStartedIso || new Date().toISOString(),
    recordingSamples,
    recordingCorrections
  );
  lastRecording = result;
  if (logToConsole && typeof console !== 'undefined') {
    console.info('[PHYSICS_DEBUG_10S_REPORT]', result.summary, {
      corrections: result.corrections,
      samplePreview: result.samples.slice(0, 20),
    });
  }
  syncWindowDebugBridge();
  notifyListeners(true);
  return result;
}

export function pushPhysicsDebugSample(input: {
  sceneLabel: string;
  dtMs: number;
  rawDeltaMs: number;
  rbPos: Vec3TupleObj;
  visualPos: Vec3TupleObj;
  playerPosRef: Vec3TupleObj;
  camPos: Vec3TupleObj;
  camDeltaY: number;
  linvel: Vec3TupleObj;
  isGrounded: boolean;
  contactCount: number;
  clamped?: boolean;
}): void {
  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const sign = Math.abs(input.linvel.y) > 0.015 ? Math.sign(input.linvel.y) : 0;
  const vySignFlip = sign !== 0 && prevNonZeroVySign !== 0 && sign !== prevNonZeroVySign;
  if (sign !== 0) {
    prevNonZeroVySign = sign;
  }

  const fps = input.rawDeltaMs > 0.5 ? Math.min(240, 1000 / input.rawDeltaMs) : 60;

  const sample: PhysicsFrameSample = {
    tMs: Number(nowMs.toFixed(2)),
    dtMs: Number(input.dtMs.toFixed(2)),
    rawDeltaMs: Number(input.rawDeltaMs.toFixed(2)),
    fps: Number(fps.toFixed(1)),
    sceneLabel: input.sceneLabel,
    rbPos: {
      x: Number(input.rbPos.x.toFixed(4)),
      y: Number(input.rbPos.y.toFixed(4)),
      z: Number(input.rbPos.z.toFixed(4)),
    },
    visualPos: {
      x: Number(input.visualPos.x.toFixed(4)),
      y: Number(input.visualPos.y.toFixed(4)),
      z: Number(input.visualPos.z.toFixed(4)),
    },
    playerPosRef: {
      x: Number(input.playerPosRef.x.toFixed(4)),
      y: Number(input.playerPosRef.y.toFixed(4)),
      z: Number(input.playerPosRef.z.toFixed(4)),
    },
    camPos: {
      x: Number(input.camPos.x.toFixed(4)),
      y: Number(input.camPos.y.toFixed(4)),
      z: Number(input.camPos.z.toFixed(4)),
    },
    camDeltaY: Number(input.camDeltaY.toFixed(5)),
    linvel: {
      x: Number(input.linvel.x.toFixed(3)),
      y: Number(input.linvel.y.toFixed(4)),
      z: Number(input.linvel.z.toFixed(3)),
    },
    isGrounded: input.isGrounded,
    contactCount: input.contactCount,
    vySignFlip,
    clamped: Boolean(input.clamped),
  };

  latestSample = sample;

  if (recordingActive) {
    recordingSamples.push(sample);
    if (nowMs - recordingStartMs >= recordingTargetMs) {
      stopPhysicsRecording(true);
      return;
    }
  }

  notifyListeners(false);
}

export function recordPhysicsCorrectionEvent(params: {
  source: PhysicsCorrectionSource;
  detail: string;
  before?: Vec3TupleObj;
  after?: Vec3TupleObj;
}): void {
  if (!isPhysicsDebugEnabled()) return;
  const evt: PhysicsCorrectionEvent = {
    id: nextCorrectionId++,
    tMs: Number((typeof performance !== 'undefined' ? performance.now() : Date.now()).toFixed(2)),
    source: params.source,
    detail: params.detail,
    before: params.before
      ? {
          x: Number(params.before.x.toFixed(3)),
          y: Number(params.before.y.toFixed(3)),
          z: Number(params.before.z.toFixed(3)),
        }
      : undefined,
    after: params.after
      ? {
          x: Number(params.after.x.toFixed(3)),
          y: Number(params.after.y.toFixed(3)),
          z: Number(params.after.z.toFixed(3)),
        }
      : undefined,
  };
  totalCorrections += 1;
  correctionsLog = [evt, ...correctionsLog].slice(0, 25);
  if (recordingActive) {
    recordingCorrections.push(evt);
  }
  if (typeof console !== 'undefined') {
    console.warn('[PHYSICS_CORRECTION]', evt);
  }
  notifyListeners(true);
}

export function clearPhysicsDebugState(): void {
  latestSample = null;
  recordingActive = false;
  notifyListeners(true);
}

export function dumpPhysicsRecordingToConsole(): void {
  const result =
    lastRecording ??
    summarizePhysicsRecording(
      recordingSceneLabel || latestSample?.sceneLabel || 'Active',
      recordingStartedIso || new Date().toISOString(),
      recordingSamples,
      recordingCorrections
    );
  if (typeof console !== 'undefined') {
    console.info('[PHYSICS_DEBUG_DUMP]', result);
  }
}

export function buildPhysicsRecordingCsv(result: PhysicsRecordingResult): string {
  const header = [
    'tMs',
    'dtMs',
    'rawDeltaMs',
    'fps',
    'scene',
    'rbX',
    'rbY',
    'rbZ',
    'visualY',
    'playerPosRefY',
    'camX',
    'camY',
    'camZ',
    'camDeltaY',
    'vx',
    'vy',
    'vz',
    'isGrounded',
    'contactCount',
    'vySignFlip',
    'clamped',
  ].join(',');
  const rows = result.samples.map((s) =>
    [
      s.tMs,
      s.dtMs,
      s.rawDeltaMs,
      s.fps,
      `"${s.sceneLabel.replace(/"/g, '""')}"`,
      s.rbPos.x,
      s.rbPos.y,
      s.rbPos.z,
      s.visualPos.y,
      s.playerPosRef.y,
      s.camPos.x,
      s.camPos.y,
      s.camPos.z,
      s.camDeltaY,
      s.linvel.x,
      s.linvel.y,
      s.linvel.z,
      s.isGrounded ? 1 : 0,
      s.contactCount,
      s.vySignFlip ? 1 : 0,
      s.clamped ? 1 : 0,
    ].join(',')
  );
  return [header, ...rows].join('\n');
}

export function triggerPhysicsLogDownload(format: 'json' | 'csv'): void {
  if (typeof document === 'undefined') return;
  const result =
    lastRecording ??
    summarizePhysicsRecording(
      recordingSceneLabel || latestSample?.sceneLabel || 'active',
      recordingStartedIso || new Date().toISOString(),
      recordingSamples,
      recordingCorrections
    );
  const content =
    format === 'json'
      ? JSON.stringify(result, null, 2)
      : buildPhysicsRecordingCsv(result);
  const blob = new Blob([content], {
    type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeScene = (result.summary.sceneLabel || 'scene')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_');
  a.href = url;
  a.download = `physics_debug_${safeScene}_${Date.now()}.${format}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function syncWindowDebugBridge(): void {
  if (typeof window === 'undefined' || !isPhysicsDebugEnabled()) return;
  (window as unknown as Record<string, unknown>).__CICALENGKA_PHYSICS_DEBUG__ = {
    getSnapshot: buildUiSnapshot,
    startRecording: startPhysicsRecording,
    stopRecording: () => stopPhysicsRecording(true),
    dumpToConsole: dumpPhysicsRecordingToConsole,
  };
}

export function usePhysicsDebugState(): PhysicsDebugUiSnapshot {
  const [snap, setSnap] = useState<PhysicsDebugUiSnapshot>(() => buildUiSnapshot());

  useEffect(() => {
    syncWindowDebugBridge();
    setSnap(buildUiSnapshot());
    const onChange: Listener = (next) => setSnap(next);
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }, []);

  return snap;
}
