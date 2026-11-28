import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type * as THREE from 'three';
import housingConfig from '../../../../functions/src/config/housing.json';
import type { NpcsConfigBundle } from '../../firebase/npcDeterminism';
import type {
  BusinessDoc,
  BusinessJobPostDoc,
  CharacterDoc,
  JobConfigItem,
  LandPlotDoc,
  PropertyDoc,
  ZoneId,
} from '../../types/game';
import { NAVIGATION_FEATURE_FLAGS, NAVIGATION_TUNING } from './navigationConfig';
import {
  computePathLengthMeters,
  estimateWalkTimeSeconds,
  findNavigationPath,
} from './pathfinder';
import {
  getDestinationsForMenu,
  getDistanceToDestination,
  getMenuLocationMeta,
  getNearestValidDestination,
  INTERACT_HYSTERESIS_METERS,
  isWithinDestination,
  type InteractionContext,
  type InteractionDestination,
  type InteractionMenuId,
  type WorldPoint2D,
} from './registry';
import { parseBaseBuildingId } from '../interiors/registry';

const BUILDING_ALLOWED_MENUS: Record<string, InteractionMenuId[]> = {
  stasiun: ['train'],
  loket_tiket: ['train'],
  station_rancaekek: ['train'],
  station_bandung: ['train'],
  station_nagreg: ['train'],
  puskesmas: ['clinic'],
  klinik_swasta: ['clinic'],
  bank: ['bank', 'apply_mortgage', 'mortgage_security'],
  kantor_desa: ['business', 'business_create', 'apply_imb', 'buy_land', 'samsat_sim'],
  kantor_agen: ['agent_developer', 'apply_mortgage', 'mortgage_security', 'jobs', 'start_shift'],
  polsek: ['law', 'police', 'jobs', 'start_shift'],
  sekolah: ['courses', 'jobs', 'start_shift'],
  school_bandung: ['courses', 'jobs', 'start_shift'],
  penampungan: ['penampungan'],
  bath_mck: ['bath_mck'],
  warung: ['warung'],
  toko_mebel: ['furniture_shop'],
  minimarket: ['jobs', 'start_shift', 'warung'],
  pasar: ['jobs', 'start_shift'],
  pasar_grosir: ['wholesale', 'jobs', 'start_shift'],
  balai_lelang: ['auction'],
  dealer_motor_baru: ['dealer'],
  lapak_motor_bekas: ['dealer'],
  showroom_mobil_baru: ['dealer'],
  showroom_mobil_bekas: ['dealer'],
  bengkel_umum: ['workshop'],
  pabrik_reserved: ['jobs', 'start_shift'],
  factory_rancaekek: ['jobs', 'start_shift'],
  masjid_reserved: ['bath_mck', 'penampungan'],
  kontrakan_1: ['kontrakan'],
  kontrakan_2: ['kontrakan'],
  kontrakan_3: ['kontrakan'],
  kontrakan_4: ['kontrakan'],
  kontrakan_5: ['kontrakan'],
  gedung_sate: ['jobs', 'start_shift', 'apply_mortgage', 'mortgage_security', 'agent_developer'],
  koridor_braga: ['warung', 'jobs', 'start_shift'],
  plaza_cibiru: ['warung', 'jobs', 'start_shift'],
  soekarno_hatta: ['business', 'business_create', 'agent_developer', 'jobs', 'start_shift'],
  antapani_square: ['warung', 'furniture_shop', 'jobs', 'start_shift'],
  kuliner_buah_batu: ['warung'],
  klinik_bandung: ['clinic'],
  bank_bandung: ['bank', 'apply_mortgage', 'mortgage_security'],
  bengkel_bandung: ['workshop'],
  pvj_mall_bandung: ['furniture_shop', 'auction', 'warung', 'jobs', 'start_shift'],
  pasteur_mart: ['jobs', 'start_shift', 'warung'],
  pasar_kosambi_bandung: ['wholesale', 'jobs', 'start_shift'],
  masjid_raya_bandung: ['bath_mck', 'penampungan'],
  balai_kota_bandung: [
    'business',
    'business_create',
    'agent_developer',
    'auction',
    'penampungan',
    'apply_imb',
    'buy_land',
    'apply_mortgage',
    'mortgage_security',
  ],
  gudang_ekspedisi_rancaekek: ['jobs', 'start_shift'],
  ruko_dangdeur: ['jobs', 'start_shift', 'warung', 'wholesale', 'furniture_shop'],
  perumahan_kencana: ['business', 'business_create', 'agent_developer', 'jobs', 'start_shift'],
  warung_kencana: ['warung'],
  klinik_rancaekek: ['clinic'],
  bank_rancaekek: ['bank', 'apply_mortgage', 'mortgage_security'],
  bengkel_rancaekek: ['workshop'],
  minimarket_rancaekek: ['jobs', 'start_shift', 'warung'],
  kecamatan_rancaekek: [
    'business',
    'business_create',
    'agent_developer',
    'auction',
    'penampungan',
    'apply_imb',
    'buy_land',
    'apply_mortgage',
    'mortgage_security',
  ],
  masjid_rancaekek: ['bath_mck', 'penampungan'],
  rest_area_nagreg: ['warung', 'bath_mck'],
  gardu_pandang_nagreg: [
    'business',
    'business_create',
    'agent_developer',
    'apply_mortgage',
    'mortgage_security',
    'auction',
    'penampungan',
    'apply_imb',
    'buy_land',
    'jobs',
    'start_shift',
  ],
  puskesmas_nagreg: ['clinic'],
  bengkel_nagreg: ['workshop', 'jobs', 'start_shift'],
  kios_oleh_oleh_nagreg: ['warung', 'furniture_shop', 'jobs', 'start_shift'],
  bank_nagreg: ['bank', 'apply_mortgage', 'mortgage_security'],
  minimarket_nagreg: ['jobs', 'start_shift', 'warung'],
  masjid_nagreg: ['bath_mck', 'penampungan'],
  pasar_wisata_nagreg: ['wholesale', 'furniture_shop', 'jobs', 'start_shift'],
  pos_terpadu_nagreg: [
    'business',
    'business_create',
    'agent_developer',
    'auction',
    'penampungan',
    'apply_imb',
    'buy_land',
    'apply_mortgage',
    'mortgage_security',
  ],
  warung_sate_nagreg: ['warung'],
  kedai_kopi_nagreg: ['warung'],
};

export function isMenuAllowedInsideBuilding(menuId: InteractionMenuId, buildingId: string): boolean {
  const baseId = parseBaseBuildingId(buildingId);
  const allowed = BUILDING_ALLOWED_MENUS[baseId];
  return Array.isArray(allowed) ? allowed.includes(menuId) : false;
}

const ZONE_DISPLAY_NAMES: Record<ZoneId, string> = {
  cicalengka: 'Cicalengka',
  rancaekek: 'Rancaekek',
  bandung: 'Bandung',
  nagreg: 'Nagreg',
};

export interface PendingGatePrompt {
  menuId: InteractionMenuId;
  destinations: InteractionDestination[];
  selectedDestination: InteractionDestination;
  waypoints: WorldPoint2D[];
  distanceMeters: number;
  etaSeconds: number;
  routeNote?: string;
  crossZoneTarget?: ZoneId;
  onArrive: (dest: InteractionDestination) => void;
}

export interface ActiveNavigationState {
  menuId: InteractionMenuId;
  destination: InteractionDestination;
  waypoints: WorldPoint2D[];
  autoWalk: boolean;
  openOnArrival: boolean;
  crossZoneTarget?: ZoneId;
  routeNote?: string;
  onArrive: (dest: InteractionDestination) => void;
}

export interface OpenGatedSession {
  key: string;
  destination: InteractionDestination;
  onAutoClose: () => void;
}

export interface UseLocationGateParams {
  character: CharacterDoc | null;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  hasBankAccount: boolean;
  isJailed: boolean;
  isFaintedOrCritical?: boolean;
  insideInterior?: boolean;
  insideBusinessId?: string | null;
  insideBuildingId?: string | null;
  activeShiftLocked?: boolean;
  jobs: JobConfigItem[];
  businessJobPosts: BusinessJobPostDoc[];
  businesses: BusinessDoc[];
  properties: PropertyDoc[];
  landPlots: LandPlotDoc[];
  npcsConfig?: NpcsConfigBundle;
  serverNowMs: number;
  gameHour: number;
  onNotify: (msg: string) => void;
  onOpenTrainForZone?: (targetZone: ZoneId) => void;
}

export interface OpenGatedMenuOptions {
  targetPropertyId?: string | null;
  targetBusinessId?: string | null;
  targetPlotId?: string | null;
  targetNpcId?: string | null;
  targetClinicId?: string | null;
  targetJobId?: string | null;
  targetSpotId?: string | null;
  targetDealerId?: string | null;
  requiresBankBranch?: boolean;
  /** Bypass gate (misal untuk klaim antrean klinik/kursus yang sudah selesai dari banner) */
  allowDirectIfClaimReady?: boolean;
  /** Paksa hanya mengarahkan jalan tanpa langsung membuka modal saat tiba */
  guideOnly?: boolean;
  /** Catatan khusus yang ditampilkan di kartu tujuan */
  routeNoteOverride?: string;
  onOpen: (ctx: { destination: InteractionDestination | null }) => void;
}

export function useLocationGate({
  character,
  playerPosRef,
  hasBankAccount,
  isJailed,
  insideInterior = false,
  insideBusinessId = null,
  insideBuildingId = null,
  activeShiftLocked = false,
  jobs,
  businessJobPosts,
  businesses,
  properties,
  landPlots,
  npcsConfig,
  serverNowMs,
  gameHour,
  onNotify,
  onOpenTrainForZone,
}: UseLocationGateParams) {
  const [pendingPrompt, setPendingPrompt] = useState<PendingGatePrompt | null>(null);
  const [activeNav, setActiveNav] = useState<ActiveNavigationState | null>(null);
  const [openGatedSession, setOpenGatedSession] = useState<OpenGatedSession | null>(null);
  const [livePosTick, setLivePosTick] = useState<WorldPoint2D>({ x: 0, z: 0 });
  const arrivalHandledRef = useRef<string | null>(null);

  const buildContext = useCallback(
    (opts?: OpenGatedMenuOptions): InteractionContext | null => {
      if (!character) return null;
      return {
        character,
        hasBankAccount,
        requiresBankBranch: opts?.requiresBankBranch,
        isJailed,
        jobs,
        businessJobPosts,
        businesses,
        properties,
        landPlots,
        npcsConfig,
        serverNowMs,
        targetPropertyId: opts?.targetPropertyId,
        targetBusinessId: opts?.targetBusinessId,
        targetPlotId: opts?.targetPlotId,
        targetNpcId: opts?.targetNpcId,
        targetClinicId: opts?.targetClinicId,
        targetJobId: opts?.targetJobId,
        targetSpotId: opts?.targetSpotId,
        targetDealerId: opts?.targetDealerId,
      };
    },
    [
      character,
      hasBankAccount,
      isJailed,
      jobs,
      businessJobPosts,
      businesses,
      properties,
      landPlots,
      npcsConfig,
      serverNowMs,
    ]
  );

  // Perbarui jarak minimap/kartu/navigasi secara hemat (350ms saat navigasi aktif, 700ms saat berjalan normal)
  const hasActiveNav = Boolean(activeNav);
  useEffect(() => {
    if (!character) return;
    const intervalMs = hasActiveNav ? 350 : 700;
    const minDelta = hasActiveNav ? 0.4 : 0.75;
    const timer = window.setInterval(() => {
      const px = playerPosRef.current.x;
      const pz = playerPosRef.current.z;
      setLivePosTick((prev) =>
        Math.abs(prev.x - px) > minDelta || Math.abs(prev.z - pz) > minDelta
          ? { x: px, z: pz }
          : prev
      );
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [character, hasActiveNav, playerPosRef]);

  // Pantau kedatangan tujuan navigasi aktif
  useEffect(() => {
    if (!character || !activeNav) {
      arrivalHandledRef.current = null;
      return;
    }

    const pos = { x: playerPosRef.current.x, z: playerPosRef.current.z };
    const currentZone = (character.currentZone || 'cicalengka') as ZoneId;
    if (currentZone !== activeNav.destination.zone) return;

    if (isWithinDestination(pos, activeNav.destination, 0)) {
      const arrivalSignature = `${activeNav.menuId}:${activeNav.destination.id}`;
      if (arrivalHandledRef.current === arrivalSignature) return;
      arrivalHandledRef.current = arrivalSignature;

      const arrivedNav = activeNav;
      setActiveNav(null);
      onNotify(`Sudah sampai di ${arrivedNav.destination.label}!`);
      if (arrivedNav.openOnArrival) {
        arrivedNav.onArrive(arrivedNav.destination);
      }
    }
  }, [activeNav, character, livePosTick, onNotify, playerPosRef]);

  // Histeresis: tutup otomatis modal golongan A jika pemain menjauh (> radius + 2m)
  useEffect(() => {
    if (!character || !openGatedSession) return;
    if (openGatedSession.key === 'law' && isJailed) return;
    if (insideBusinessId && openGatedSession.key === 'business') return;
    if (insideBuildingId) return;

    const currentZone = (character.currentZone || 'cicalengka') as ZoneId;
    const pos = { x: playerPosRef.current.x, z: playerPosRef.current.z };

    const leftZone = currentZone !== openGatedSession.destination.zone;
    const walkedAway = !isWithinDestination(
      pos,
      openGatedSession.destination,
      INTERACT_HYSTERESIS_METERS
    );

    if (leftZone || walkedAway) {
      const label = openGatedSession.destination.label;
      const closeFn = openGatedSession.onAutoClose;
      setOpenGatedSession(null);
      closeFn();
      onNotify(`Kamu menjauh dari ${label}.`);
    }
  }, [character, insideBuildingId, insideBusinessId, isJailed, livePosTick, onNotify, openGatedSession, playerPosRef]);

  // Batalkan navigasi/prompt otomatis jika pemain tertahan, tidur, atau naik kereta
  useEffect(() => {
    if (!character) return;
    if (character.activeTrip || character.activeSleep || isJailed) {
      setPendingPrompt(null);
      setActiveNav(null);
    }
  }, [character, isJailed]);

  const registerOpenGatedModal = useCallback(
    (key: string, destination: InteractionDestination | null, onAutoClose: () => void) => {
      if (!destination) {
        setOpenGatedSession(null);
        return;
      }
      setOpenGatedSession({ key, destination, onAutoClose });
    },
    []
  );

  const clearOpenGatedModal = useCallback((key?: string) => {
    setOpenGatedSession((prev) => {
      if (!prev) return null;
      if (key && prev.key !== key) return prev;
      return null;
    });
  }, []);

  const openGatedMenu = useCallback(
    (menuId: InteractionMenuId, opts: OpenGatedMenuOptions) => {
      if (!character) return;

      const policy = getMenuLocationMeta(menuId);

      // 1. Cek kondisi blokir status pemain (Langkah 3 poin 5)
      if (character.activeTrip) {
        onNotify('Kamu sedang di dalam kereta api. Tunggu hingga tiba di stasiun tujuan.');
        return;
      }
      if (character.activeSleep) {
        onNotify(
          `Kamu sedang tidur di ${character.activeSleep.label}. Bangun dulu sebelum melakukan aktivitas lain.`
        );
        return;
      }
      if (isJailed && menuId !== 'law' && menuId !== 'settings' && menuId !== 'profile') {
        onNotify(
          'Kamu sedang menjalani hukuman di sel Polsek. Gunakan panel Tahanan untuk kerja sosial atau jaminan.'
        );
        return;
      }
      if (activeShiftLocked && !policy.allowRemote) {
        onNotify('Selesaikan shift kerja yang sedang berjalan terlebih dahulu.');
        return;
      }
      if (opts.allowDirectIfClaimReady) {
        opts.onOpen({ destination: null });
        return;
      }

      // Pengecualian saat berada di dalam interior rumah atau interior toko 3D
      if (insideInterior && !policy.allowRemote && menuId !== 'furniture_inventory') {
        onNotify('Keluar dari interior rumah terlebih dahulu sebelum menuju lokasi lain.');
        return;
      }
      const isEmployeeInsideBiz = Boolean(
        insideBusinessId &&
          (menuId === 'jobs' || menuId === 'start_shift') &&
          character.currentJob?.jobId === `biz_${insideBusinessId}` &&
          (!opts.targetJobId || opts.targetJobId === `biz_${insideBusinessId}`)
      );
      if (
        insideBusinessId &&
        !policy.allowRemote &&
        !isEmployeeInsideBiz &&
        !(
          (menuId === 'business' || menuId === 'business_shop') &&
          (!opts.targetBusinessId || opts.targetBusinessId === insideBusinessId)
        )
      ) {
        onNotify('Keluar dari interior toko terlebih dahulu untuk menuju lokasi lain.');
        return;
      }
      if (insideBuildingId && !policy.allowRemote) {
        if (isMenuAllowedInsideBuilding(menuId, insideBuildingId)) {
          opts.onOpen({ destination: null });
          return;
        }
        onNotify('Keluar dari dalam bangunan terlebih dahulu untuk menuju lokasi lain.');
        return;
      }

      // Golongan B (atau tahanan membuka panel Polsek langsung)
      if (policy.allowRemote || (isJailed && menuId === 'law')) {
        opts.onOpen({ destination: null });
        return;
      }

      const ctx = buildContext(opts);
      if (!ctx) return;

      const pos = { x: playerPosRef.current.x, z: playerPosRef.current.z };
      const currentZone = (character.currentZone || 'cicalengka') as ZoneId;
      const lookup = getNearestValidDestination(menuId, pos, ctx);

      // Jika sudah berada di dalam radius tujuan valid
      if (lookup.inRange && lookup.nearest && !opts.guideOnly) {
        setPendingPrompt(null);
        setActiveNav(null);
        opts.onOpen({ destination: lookup.nearest });
        return;
      }

      // Jika tujuan berada di zona lain (misal kerja pabrik Rancaekek / sekolah Bandung),
      // arahkan pemain ke Stasiun zona saat ini sebagai langkah 1 (Langkah 7)
      let targetDestinations = lookup.destinations;
      let selectedDest = lookup.nearest;
      let crossZoneTarget: ZoneId | undefined;
      let routeNote = opts.routeNoteOverride;
      let onArriveHandler = (dest: InteractionDestination) => opts.onOpen({ destination: dest });

      if (lookup.requiresTrain && lookup.nearest) {
        crossZoneTarget = lookup.targetZone;
        const trainLookup = getNearestValidDestination('train', pos, ctx);
        if (trainLookup.inRange && trainLookup.nearest && onOpenTrainForZone) {
          onNotify(
            `${lookup.nearest.label} berada di ${ZONE_DISPLAY_NAMES[crossZoneTarget]}. Naik kereta atau kendarai motor/mobil lewat Gerbang Jalan Raya!`
          );
          onOpenTrainForZone(crossZoneTarget);
          return;
        }
        if (trainLookup.nearest) {
          targetDestinations = trainLookup.destinations;
          selectedDest = trainLookup.nearest;
          routeNote =
            routeNote ||
            `Tujuanmu (${lookup.nearest.label}) berada di ${ZONE_DISPLAY_NAMES[crossZoneTarget]}. Pergi ke ${trainLookup.nearest.label} untuk naik kereta atau berkendara lewat Gerbang Jalan Raya.`;
          if (onOpenTrainForZone) {
            onArriveHandler = () => onOpenTrainForZone(crossZoneTarget!);
          }
        }
      }

      if (!selectedDest) {
        opts.onOpen({ destination: null });
        return;
      }

      // Catatan jam operasional Penampungan sesuai config/housing.json (19:00 - 07:00)
      const shelterCfg = housingConfig.homelessSettings.shelter;
      const shelterIsOpen =
        shelterCfg.openStartHour > shelterCfg.openEndHour
          ? gameHour >= shelterCfg.openStartHour || gameHour < shelterCfg.openEndHour
          : gameHour >= shelterCfg.openStartHour && gameHour < shelterCfg.openEndHour;
      if (menuId === 'penampungan' && !shelterIsOpen && !routeNote) {
        routeNote = `Catatan: Penampungan sosial hanya menerima tidur malam pukul ${String(shelterCfg.openStartHour).padStart(2, '0')}:00 – ${String(shelterCfg.openEndHour).padStart(2, '0')}:00.`;
      }

      const waypoints = findNavigationPath(pos, selectedDest.arrivalPoint, currentZone);
      const pathDist = Math.round(computePathLengthMeters(waypoints));
      const etaSec = estimateWalkTimeSeconds(waypoints);

      setPendingPrompt({
        menuId,
        destinations: targetDestinations,
        selectedDestination: selectedDest,
        waypoints,
        distanceMeters: Math.max(1, pathDist),
        etaSeconds: etaSec,
        routeNote,
        crossZoneTarget,
        onArrive: onArriveHandler,
      });
    },
    [
      activeShiftLocked,
      buildContext,
      character,
      gameHour,
      insideBuildingId,
      insideBusinessId,
      insideInterior,
      isJailed,
      onNotify,
      onOpenTrainForZone,
      playerPosRef,
    ]
  );

  const selectPromptDestination = useCallback(
    (destId: string) => {
      if (!pendingPrompt || !character) return;
      const found = pendingPrompt.destinations.find((d) => d.id === destId);
      if (!found) return;

      const pos = { x: playerPosRef.current.x, z: playerPosRef.current.z };
      const currentZone = (character.currentZone || 'cicalengka') as ZoneId;

      if (found.zone === currentZone && isWithinDestination(pos, found, 0)) {
        const cb = pendingPrompt.onArrive;
        setPendingPrompt(null);
        setActiveNav(null);
        cb(found);
        return;
      }

      const waypoints = findNavigationPath(pos, found.arrivalPoint, currentZone);
      const pathDist = Math.round(computePathLengthMeters(waypoints));
      const etaSec = estimateWalkTimeSeconds(waypoints);

      setPendingPrompt({
        ...pendingPrompt,
        selectedDestination: found,
        waypoints,
        distanceMeters: Math.max(1, pathDist),
        etaSeconds: etaSec,
      });
    },
    [character, pendingPrompt, playerPosRef]
  );

  const startGuidance = useCallback(
    (autoWalk: boolean) => {
      if (!pendingPrompt || !character) return;
      if (autoWalk && !NAVIGATION_FEATURE_FLAGS.AUTO_WALK_ENABLED) {
        onNotify('Fitur jalan otomatis sedang dinonaktifkan; ikuti penunjuk arah di layar.');
        autoWalk = false;
      }
      const pos = { x: playerPosRef.current.x, z: playerPosRef.current.z };
      const currentZone = (character.currentZone || 'cicalengka') as ZoneId;
      const waypoints = findNavigationPath(
        pos,
        pendingPrompt.selectedDestination.arrivalPoint,
        currentZone
      );

      arrivalHandledRef.current = null;
      setActiveNav({
        menuId: pendingPrompt.menuId,
        destination: pendingPrompt.selectedDestination,
        waypoints,
        autoWalk,
        openOnArrival: true,
        crossZoneTarget: pendingPrompt.crossZoneTarget,
        routeNote: pendingPrompt.routeNote,
        onArrive: pendingPrompt.onArrive,
      });
      setPendingPrompt(null);
      onNotify(
        autoWalk
          ? `Berjalan otomatis menuju ${pendingPrompt.selectedDestination.label}...`
          : `Ikuti penunjuk arah menuju ${pendingPrompt.selectedDestination.label}.`
      );
    },
    [character, onNotify, pendingPrompt, playerPosRef]
  );

  const cancelPrompt = useCallback(() => {
    setPendingPrompt(null);
  }, []);

  const cancelNavigation = useCallback(() => {
    setActiveNav(null);
    setPendingPrompt(null);
  }, []);

  const stopAutoWalk = useCallback(
    (reason?: string) => {
      setActiveNav((prev) => {
        if (!prev || !prev.autoWalk) return prev;
        return { ...prev, autoWalk: false };
      });
      if (reason) {
        onNotify(reason);
      }
    },
    [onNotify]
  );

  const toggleAutoWalk = useCallback(() => {
    if (!activeNav) return;
    if (!activeNav.autoWalk && !NAVIGATION_FEATURE_FLAGS.AUTO_WALK_ENABLED) {
      onNotify('Fitur jalan otomatis sedang dinonaktifkan.');
      return;
    }
    setActiveNav((prev) => (prev ? { ...prev, autoWalk: !prev.autoWalk } : null));
  }, [activeNav, onNotify]);

  const guideToWorldPoint = useCallback(
    (opts: {
      id: string;
      label: string;
      subtitle?: string;
      x: number;
      z: number;
      zone: ZoneId;
      autoWalk?: boolean;
    }) => {
      if (!character) return;
      const currentZone = (character.currentZone || 'cicalengka') as ZoneId;
      const pos = { x: playerPosRef.current.x, z: playerPosRef.current.z };

      if (currentZone !== opts.zone) {
        const ctx = buildContext();
        const trainLookup = ctx ? getNearestValidDestination('train', pos, ctx) : null;
        if (trainLookup?.nearest) {
          const waypoints = findNavigationPath(pos, trainLookup.nearest.arrivalPoint, currentZone);
          arrivalHandledRef.current = null;
          setPendingPrompt(null);
          setActiveNav({
            menuId: 'train',
            destination: trainLookup.nearest,
            waypoints,
            autoWalk: Boolean(opts.autoWalk && NAVIGATION_FEATURE_FLAGS.AUTO_WALK_ENABLED),
            openOnArrival: Boolean(onOpenTrainForZone),
            crossZoneTarget: opts.zone,
            routeNote: `${opts.label} berada di ${ZONE_DISPLAY_NAMES[opts.zone]}. Menuju ${trainLookup.nearest.label} untuk naik kereta atau kendarai lewat Gerbang Jalan Raya.`,
            onArrive: () => onOpenTrainForZone?.(opts.zone),
          });
          onNotify(
            `${opts.label} berada di ${ZONE_DISPLAY_NAMES[opts.zone]}. GPS diarahkan ke ${trainLookup.nearest.label}.`
          );
          return;
        }
        onNotify(
          `${opts.label} berada di ${ZONE_DISPLAY_NAMES[opts.zone]}. Naik kereta atau lewat Gerbang Jalan Raya dulu.`
        );
        return;
      }

      const targetPoint: WorldPoint2D = { x: opts.x, z: opts.z };
      const dest: InteractionDestination = {
        id: opts.id,
        label: opts.label,
        subtitle: opts.subtitle,
        iconKind: 'vehicle',
        zone: opts.zone,
        arrivalPoint: targetPoint,
        centerPoint: targetPoint,
        radius: 4.5,
      };
      const waypoints = findNavigationPath(pos, targetPoint, currentZone);
      const useAutoWalk = Boolean(opts.autoWalk && NAVIGATION_FEATURE_FLAGS.AUTO_WALK_ENABLED);
      arrivalHandledRef.current = null;
      setPendingPrompt(null);
      setActiveNav({
        menuId: 'vehicles_garage',
        destination: dest,
        waypoints,
        autoWalk: useAutoWalk,
        openOnArrival: false,
        onArrive: () => {},
      });
      onNotify(
        useAutoWalk
          ? `Berjalan otomatis menuju ${opts.label}...`
          : `Penunjuk arah aktif menuju ${opts.label}.`
      );
    },
    [buildContext, character, onNotify, onOpenTrainForZone, playerPosRef]
  );

  // Hitung badge ringkas untuk tombol menu HUD (Golongan A & B)
  const menuDistances = useMemo(() => {
    if (!character) return {} as Partial<Record<InteractionMenuId, { distanceMeters: number | null; inRange: boolean; requiresTrain: boolean }>>;
    const ctx = buildContext();
    if (!ctx) return {};
    const pos = { x: playerPosRef.current.x, z: playerPosRef.current.z };
    const ids: InteractionMenuId[] = [
      'jobs',
      'clinic',
      'courses',
      'train',
      'bank',
      'business',
      'auction',
      'law',
      'agent_developer',
      'dealer',
      'spbu',
      'workshop',
      'samsat_sim',
    ];
    const result: Partial<
      Record<InteractionMenuId, { distanceMeters: number | null; inRange: boolean; requiresTrain: boolean }>
    > = {};
    for (const id of ids) {
      const lookup = getNearestValidDestination(id, pos, ctx);
      result[id] = {
        distanceMeters: lookup.distanceMeters,
        inRange: lookup.inRange || (id === 'law' && isJailed),
        requiresTrain: lookup.requiresTrain,
      };
    }
    return result;
  }, [buildContext, character, isJailed, livePosTick, playerPosRef]);

  const activeNavDistanceMeters = useMemo(() => {
    if (!activeNav) return 0;
    const pos = { x: playerPosRef.current.x, z: playerPosRef.current.z };
    return Math.max(0, Math.round(getDistanceToDestination(pos, activeNav.destination)));
  }, [activeNav, livePosTick, playerPosRef]);

  const activeNavEtaSeconds = Math.max(
    1,
    Math.round(activeNavDistanceMeters / NAVIGATION_TUNING.WALK_SPEED_MPS)
  );

  return {
    pendingPrompt,
    activeNav,
    activeNavDistanceMeters,
    activeNavEtaSeconds,
    menuDistances,
    openGatedMenu,
    selectPromptDestination,
    startGuidance,
    cancelPrompt,
    cancelNavigation,
    stopAutoWalk,
    toggleAutoWalk,
    guideToWorldPoint,
    registerOpenGatedModal,
    clearOpenGatedModal,
    isLocationWithin: (menuId: InteractionMenuId) => {
      const ctx = buildContext();
      if (!ctx) return false;
      const pos = { x: playerPosRef.current.x, z: playerPosRef.current.z };
      const currentZone = (ctx.character.currentZone || 'cicalengka') as ZoneId;
      return getDestinationsForMenu(menuId, ctx).some(
        (d) => d.zone === currentZone && isWithinDestination(pos, d, 0)
      );
    },
  };
}
