import type { GraphicsQuality } from '../types/game';

export interface QualityPerformanceProfile {
  /** Batas DPR [min, max] yang dikirim ke R3F <Canvas> */
  dpr: [number, number];
  /** Aktifkan MSAA WebGL */
  antialias: boolean;
  /** Aktifkan shadow map global */
  shadowsEnabled: boolean;
  /** Resolusi peta bayangan directional light (px) */
  shadowMapSize: number;
  /** Setengah ukuran kotak frustum bayangan mengikuti pemain (meter) */
  shadowFrustumHalf: number;
  /** Frustum khusus mode drone overview agar seluruh kota tetap konsisten */
  droneShadowFrustumHalf: number;
  /** Grid snap (meter) untuk mencegah shadow shimmering saat pemain bergerak */
  shadowTexelSnapMeters: number;
  /** Bayangan untuk detail kecil (tiang, pagar, bangku, trafik jauh) */
  detailShadowsEnabled: boolean;
  /** Jumlah maksimal PointLight aktif di dunia pada malam hari (0 saat siang) */
  maxActivePointLights: number;
  /** Tambahan ambient malam saat PointLight dinonaktifkan (mode low) */
  noPointLightNightAmbientBoost: number;
  /** Aktifkan PointLight tambahan di teras bangunan malam (Bank/Polsek/Penampungan/Pasar Malam) */
  enableNightPorchLights: boolean;
  /** Pengali jarak culling bangunan berbasis assetManifest */
  buildingLodCullMultiplier: number;
  /** Radius visibilitas label teks 3D & papan nama properti/kavling/bisnis (meter) */
  labelCullRadiusMeters: number;
  /** Radius munculnya DOM FloatingTag (<Html>) di atas NPC/Satpam/Pemain Lain (meter) */
  floatingTagRadiusMeters: number;
  /** Histeresis tambahan (meter) sebelum FloatingTag yang sudah aktif disembunyikan */
  floatingTagHysteresisMeters: number;
  /** Jumlah maksimal DOM FloatingTag NPC aktif bersamaan */
  maxFloatingTags: number;
  /** Interval update posisi JS (detik) untuk NPC LOD menengah */
  npcMidLodTickIntervalSec: number;
  /** Interval update posisi JS (detik) untuk kendaraan lalu lintas LOD sederhana */
  trafficSimpleLodTickIntervalSec: number;
  /** Pengali jumlah garis hujan saat cuaca hujan */
  rainStreakMultiplier: number;
  /** Jumlah cincin riak air hujan di sekitar pemain */
  rippleCount: number;
  /** Tampilkan awan low-poly di langit */
  showFloatingClouds: boolean;
  /** Tampilkan label teks tiang CCTV publik */
  showCctvLabels: boolean;
  /** Tampilkan sisi belakang papan teks ganda (2x Text per papan) */
  showBackSigns: boolean;
}

export const QUALITY_PRESETS: Record<GraphicsQuality, QualityPerformanceProfile> = {
  low: {
    dpr: [0.65, 0.9],
    antialias: false,
    shadowsEnabled: false,
    shadowMapSize: 256,
    shadowFrustumHalf: 20,
    droneShadowFrustumHalf: 44,
    shadowTexelSnapMeters: 2,
    detailShadowsEnabled: false,
    maxActivePointLights: 0,
    noPointLightNightAmbientBoost: 0.1,
    enableNightPorchLights: false,
    buildingLodCullMultiplier: 0.65,
    labelCullRadiusMeters: 38,
    floatingTagRadiusMeters: 18,
    floatingTagHysteresisMeters: 2.5,
    maxFloatingTags: 4,
    npcMidLodTickIntervalSec: 0.12,
    trafficSimpleLodTickIntervalSec: 0.12,
    rainStreakMultiplier: 0.55,
    rippleCount: 6,
    showFloatingClouds: false,
    showCctvLabels: false,
    showBackSigns: false,
  },
  medium: {
    dpr: [0.85, 1.15],
    antialias: false,
    shadowsEnabled: true,
    shadowMapSize: 512,
    shadowFrustumHalf: 24,
    droneShadowFrustumHalf: 52,
    shadowTexelSnapMeters: 2,
    detailShadowsEnabled: false,
    maxActivePointLights: 2,
    noPointLightNightAmbientBoost: 0,
    enableNightPorchLights: false,
    buildingLodCullMultiplier: 0.85,
    labelCullRadiusMeters: 46,
    floatingTagRadiusMeters: 22,
    floatingTagHysteresisMeters: 3.0,
    maxFloatingTags: 5,
    npcMidLodTickIntervalSec: 0.08,
    trafficSimpleLodTickIntervalSec: 0.08,
    rainStreakMultiplier: 0.9,
    rippleCount: 10,
    showFloatingClouds: true,
    showCctvLabels: true,
    showBackSigns: false,
  },
  high: {
    dpr: [1.0, 2.0],
    antialias: true,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    shadowFrustumHalf: 48,
    droneShadowFrustumHalf: 62,
    shadowTexelSnapMeters: 1,
    detailShadowsEnabled: true,
    maxActivePointLights: 6,
    noPointLightNightAmbientBoost: 0,
    enableNightPorchLights: true,
    buildingLodCullMultiplier: 1.0,
    labelCullRadiusMeters: 88,
    floatingTagRadiusMeters: 48,
    floatingTagHysteresisMeters: 3.5,
    maxFloatingTags: 12,
    npcMidLodTickIntervalSec: 0.04,
    trafficSimpleLodTickIntervalSec: 0.04,
    rainStreakMultiplier: 1.2,
    rippleCount: 12,
    showFloatingClouds: true,
    showCctvLabels: true,
    showBackSigns: true,
  },
};

export const PERFORMANCE_THRESHOLDS = {
  /** Kunci penyimpanan pilihan kualitas grafis di browser */
  storageKey: 'cicalengka_graphics_quality',
  /** Frekuensi cek jarak LOD per N frame (dengan fase staggered) */
  distanceLodSkipFrames: 8,
  /** Frekuensi cek LOD bangunan GLB/prosedural */
  buildingLodSkipFrames: 6,
  /** Interval animasi bernapas karakter saat idle (~20 Hz, bukan 60 Hz) */
  idleAnimTickIntervalSec: 0.05,
  /** Frekuensi kedip LED CCTV (Hz) */
  cctvBlinkHz: 4,
  /** Interval evaluasi lampu lalu lintas deterministik (detik) */
  trafficLightEvalIntervalSec: 0.2,
  /** Kuantisasi waktu server untuk elemen dunia non-realtime (konstruksi/promo) agar tick 1 detik HUD tidak memicu diff dunia 3D */
  serverNowQuantizeMs: 10_000,
  /** Ambang lampGlow di atas 0 agar PointLight tidak dipasang sama sekali saat siang hari */
  nightLightIntensityThreshold: 0.01,
  /** DPR fallback aman saat renderer terdeteksi Software WebGL (SwiftShader/llvmpipe) */
  softwareGlDpr: [0.65, 0.85] as [number, number],
  /** Ambang batas hardwareConcurrency HP kelas bawah/menengah-bawah */
  lowEndMaxCpuCores: 4,
  /** Ambang batas RAM perangkat (GB) untuk auto-pilih mode hemat */
  lowEndMaxDeviceMemoryGb: 3,
  /** Lebar viewport maksimum yang dianggap perangkat ponsel/tablet ringkas */
  mobileMaxViewportWidthPx: 820,
} as const;

export interface DeviceCapabilitySample {
  isMobile: boolean;
  hardwareConcurrency?: number;
  deviceMemory?: number;
  isSoftwareGl?: boolean;
}

const SOFTWARE_GL_PATTERN = /swiftshader|llvmpipe|software|mesa offscreen|microsoft basic render/i;

/**
 * Mendeteksi apakah konteks WebGL berjalan di atas software rasterizer (SwiftShader / llvmpipe).
 * Aman dipanggil di environment Node/Vitest (mengembalikan false saat document tidak tersedia).
 */
export function detectIsSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('webgl', {
        failIfMajorPerformanceCaveat: false,
      })) as WebGLRenderingContext | WebGL2RenderingContext | null;
    if (!gl) return false;

    let renderer = '';
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    if (debugExt) {
      renderer = String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || '');
    }
    if (!renderer) {
      renderer = String(gl.getParameter(gl.RENDERER) || '');
    }

    const loseExt = gl.getExtension('WEBGL_lose_context');
    loseExt?.loseContext();

    return SOFTWARE_GL_PATTERN.test(renderer);
  } catch {
    return false;
  }
}

export function sampleDeviceCapabilities(): DeviceCapabilitySample {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { isMobile: false, isSoftwareGl: false };
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  const isMobile =
    window.innerWidth <= PERFORMANCE_THRESHOLDS.mobileMaxViewportWidthPx ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');

  return {
    isMobile,
    hardwareConcurrency: typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : undefined,
    deviceMemory: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined,
    isSoftwareGl: detectIsSoftwareWebGL(),
  };
}

/**
 * Memilih preset kualitas awal terbaik berdasarkan kemampuan GPU/CPU perangkat.
 */
export function detectDefaultGraphicsQuality(sample?: DeviceCapabilitySample): GraphicsQuality {
  const cap = sample ?? sampleDeviceCapabilities();
  if (cap.isSoftwareGl) return 'low';
  if (cap.isMobile) {
    const lowCores =
      typeof cap.hardwareConcurrency === 'number' &&
      cap.hardwareConcurrency <= PERFORMANCE_THRESHOLDS.lowEndMaxCpuCores;
    const lowRam =
      typeof cap.deviceMemory === 'number' &&
      cap.deviceMemory <= PERFORMANCE_THRESHOLDS.lowEndMaxDeviceMemoryGb;
    if (lowCores || lowRam) {
      return 'low';
    }
  }
  return 'medium';
}

export function loadSavedGraphicsQuality(): GraphicsQuality | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = window.localStorage.getItem(PERFORMANCE_THRESHOLDS.storageKey);
    if (saved === 'low' || saved === 'medium' || saved === 'high') {
      return saved;
    }
  } catch {
    // Abaikan kegagalan storage
  }
  return null;
}

export function saveGraphicsQuality(quality: GraphicsQuality): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PERFORMANCE_THRESHOLDS.storageKey, quality);
  } catch {
    // Abaikan kegagalan storage
  }
}

/**
 * Menyelesaikan profil performa efektif dengan penjagaan Software WebGL agar tetap responsif.
 */
export function resolveEffectiveGraphicsProfile(
  quality: GraphicsQuality,
  isSoftwareGl: boolean
): QualityPerformanceProfile {
  const base = QUALITY_PRESETS[quality];
  if (!isSoftwareGl) return base;
  return {
    ...base,
    dpr: PERFORMANCE_THRESHOLDS.softwareGlDpr,
    antialias: false,
    shadowsEnabled: false,
    detailShadowsEnabled: false,
    maxActivePointLights: 0,
    noPointLightNightAmbientBoost: Math.max(base.noPointLightNightAmbientBoost, 0.1),
    enableNightPorchLights: false,
    showFloatingClouds: false,
    showBackSigns: false,
  };
}

/**
 * Mengkuantisasi timestamp server ke langkah konfigurasi (default 10 detik)
 * agar pembaruan HUD per 1 detik tidak memicu re-render komponen dunia 3D statis.
 */
export function quantizeServerNowMs(
  serverNowMs: number,
  stepMs: number = PERFORMANCE_THRESHOLDS.serverNowQuantizeMs
): number {
  const safeStep = Math.max(1000, stepMs);
  return Math.floor(serverNowMs / safeStep) * safeStep;
}
