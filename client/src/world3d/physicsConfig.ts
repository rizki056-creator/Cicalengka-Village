import { CoefficientCombineRule } from '@dimforge/rapier3d-compat';

/**
 * Konfigurasi geometri kapsul & pergerakan fisik pemain (eksterior & interior).
 * Semua angka kalibrasi ditempatkan di sini agar konsisten di seluruh scene.
 */
export const PLAYER_CAPSULE_CONFIG = {
  /** Setengah tinggi silinder tengah kapsul (m) */
  halfHeight: 0.45,
  /** Jari-jari kapsul (m); tinggi total = 2 * halfHeight + 2 * radius = 1.60 m */
  radius: 0.35,
  /**
   * Offset Y lokal CapsuleCollider terhadap RigidBody:
   * halfHeight + radius = 0.80 m sehingga dasar kapsul berada tepat di local y = 0.00 m
   * (sejajar dengan telapak kaki CharacterLowPoly).
   */
  colliderOffsetY: 0.8,
  /** Margin mikro spawn di atas lantai interior datar (y = 0) agar tidak tersangkut namun tetap grounded */
  interiorFloorSpawnY: 0.001,
  /** Ketinggian minimal spawn di dunia luar */
  exteriorMinSpawnY: 0.5,
  mass: 1,
  interiorLinearDamping: 0.6,
  exteriorLinearDamping: 0.5,
  friction: 0,
  restitution: 0,
  frictionCombineRule: CoefficientCombineRule.Min,
  restitutionCombineRule: CoefficientCombineRule.Min,
} as const;

/**
 * Konfigurasi fisika, collider ruangan, spawn aman, dan urutan eksekusi frame interior.
 */
export const INTERIOR_PHYSICS_CONFIG = {
  /** Prioritas useFrame Rapier (<Physics>) agar step & interpolasi selesai sebelum pembacaan posisi visual */
  physicsUpdatePriority: -2,
  /** Prioritas useFrame sinkronisasi posisi visual -> playerPosRef & evaluasi sensor */
  playerVisualPriority: -1,
  /** Prioritas useFrame ThirdPersonCamera (harus > playerVisualPriority) */
  cameraPriority: 0,
  /** Prioritas useFrame telemetri ?debug=physics */
  debugVisualsPriority: 1,

  /** Fixed timestep Rapier (60 Hz) */
  fixedTimeStepSec: 1 / 60,
  /** Substeps CCD maksimal */
  maxCcdSubsteps: 1,
  /** Batas delta render frame maksimal (detik) */
  maxFrameDeltaSec: 0.05,
  /** Jumlah physics step awal setelah mount interior untuk menstabilkan posisi sebelum menerima input */
  mountSettlingSteps: 2,

  /** Ambang darurat jatuh menembus lantai pada interior datar sebelum di-reset ke lantai */
  fallThroughResetThresholdY: -0.8,
  /** Jarak aman tambahan di luar radius sensor pintu keluar saat spawn di dalam bangunan */
  spawnExitClearanceMarginMeters: 0.15,
  /** Jarak minimal spawn dari pusat pintu keluar rumah/bisnis */
  residentialSpawnExitClearanceMeters: 1.9,
  /** Jarak bersih minimum kapsul dari permukaan dalam dinding */
  wallInnerClearanceMeters: 0.55,
  /** Kecepatan putar karakter (rad damping) */
  rotTurnDampSpeed: 12,
  /** Kecepatan follow fallback jika visualRef belum terpasang */
  visualFollowDampSpeed: 28,
  /** Batas lompatan posisi untuk snap langsung playerPosRef */
  cameraTargetSnapDistanceMeters: 4,
  exteriorTargetSnapDistanceMeters: 6,
  /** Interval sinkronisasi multiplayer interior (detik) */
  syncIntervalSec: 0.16,

  /** Dimensi collider struktur ruangan interior residensial & bisnis */
  floorHalfThickness: 0.5,
  ceilingHalfThickness: 0.25,
  wallHalfThickness: 0.25,
  wallExteriorPadding: 0.15,
  /** Ketebalan dinding pembatas gedung publik tertutup */
  enclosedWallThickness: 0.36,

  /** Dimensi & margin collider furnitur grid interior hunian */
  furnitureColliderHeight: 0.9,
  furnitureColliderInset: 0.08,
  furnitureSpawnClearanceMeters: 0.15,
} as const;
