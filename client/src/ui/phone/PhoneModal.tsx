import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  BatteryCharging,
  Bell,
  Bike,
  Briefcase,
  Camera,
  Car,
  ChevronLeft,
  Circle,
  Eye,
  Landmark,
  LayoutGrid,
  Lock,
  Map as MapIcon,
  MessageSquare,
  Receipt,
  Scale,
  ScrollText,
  Settings,
  Signal,
  Store,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  formatRupiah,
  getPerpetualDayClockInfo,
  type GameClockInfo,
  type RealClockInfo,
} from '../../firebase/gameTime';
import { localSimulation } from '../../firebase/localSimulation';
import { getDefaultPhase2Config } from '../../firebase/phase2ConfigCache';
import type { VehicleNotificationItem } from '../../firebase/vehicleNotifications';
import {
  getVitalWarningTier,
  type VitalKey,
  type WarningTier,
} from '../../firebase/vitalsUiHelpers';
import type { CameraModeId } from '../../world3d/camera/CameraRig';
import type { ActiveNavigationState } from '../../world3d/interactions/useLocationGate';
import type { ObserveTargetChoice } from '../CameraObserveControls';
import { StatusTileIcon } from '../GameIcons';
import type { WeatherSetting } from '../SettingsModal';
import type { WorldMusicThemeMode } from '../../world3d/worldMusic';
import type {
  ActivePhoneP2pTarget,
  BalanceConfig,
  BankAccountDoc,
  BillDoc,
  BlockedPlayerDoc,
  BusinessPartnershipDoc,
  CharacterDoc,
  CharacterStatsDoc,
  ComputedStats,
  DmMessageDoc,
  DmThreadDoc,
  EconomyConfig,
  FriendDoc,
  FriendRequestDoc,
  GameConfigDoc,
  GraphicsQuality,
  GroupMemberDoc,
  GroupMessageDoc,
  GroupSavingDoc,
  HousingConfigDoc,
  InventoryItemDoc,
  OfferDoc,
  P2pGiftDoc,
  P2pInvoiceDoc,
  P2pLoanDoc,
  P2pSplitBillDoc,
  P2pTradeDoc,
  PhoneNotificationCategory,
  PhoneNotificationItem,
  PlayerGigDoc,
  PlayerQuestLogDoc,
  PropertyDoc,
  TypingEntry,
  VehicleDoc,
  ZoneId,
} from '../../types/game';
import {
  PHONE_APP_REGISTRY,
  type PhoneAppDefinition,
  type PhoneAppId,
  type PhoneAppScreen,
  getPhoneAppAccess,
  getPhoneAppById,
} from './appRegistry';
import type { CityMenuDistanceMap } from './PhoneCityMenuApp';
import type { PhoneMapPointTarget } from './MapApp';
import type { ActivePhoneChatTarget } from './MessagesApp';
import type { MapRemotePlayerPin } from '../map/CityMapCanvas';
import {
  buildPhoneNotifications,
  countUnmutedUnreadNotifications,
  loadMutedNotificationCategories,
  loadSeenNotificationIds,
  saveMutedNotificationCategories,
  saveSeenNotificationIds,
} from './notificationsHelper';

export type { PhoneAppScreen } from './appRegistry';

const LazyMessagesApp = lazy(() => import('./MessagesApp'));
const LazyContactsApp = lazy(() => import('./ContactsApp'));
const LazyNotificationsApp = lazy(() => import('./NotificationsApp'));
const LazyMapApp = lazy(() => import('./MapApp'));
const LazyPhoneSettingsApp = lazy(() => import('./PhoneSettingsApp'));
const LazyP2pEconomyApp = lazy(() => import('./P2pEconomyApp'));
const LazyOjekApp = lazy(() => import('./OjekApp'));
const LazyCameraApp = lazy(() => import('./CameraApp'));
const LazyStatsApp = lazy(() => import('./PhoneStatsApp'));
const LazyCityMenuApp = lazy(() => import('./PhoneCityMenuApp'));

interface PhoneModalProps {
  open: boolean;
  initialApp: PhoneAppScreen;
  initialTarget: ActivePhoneChatTarget | null;
  onConsumeInitialTarget: () => void;
  initialP2pTarget?: ActivePhoneP2pTarget | null;
  onConsumeInitialP2pTarget?: () => void;
  onClose: () => void;
  character: CharacterDoc;
  stats?: ComputedStats;
  rawStats?: CharacterStatsDoc | null;
  gameConfig?: GameConfigDoc;
  balance?: BalanceConfig;
  economy?: EconomyConfig;
  housing?: HousingConfigDoc;
  homeProperty?: PropertyDoc | null;
  bankAccount?: BankAccountDoc | null;
  inventory?: InventoryItemDoc[];
  onlinePlayers?: Array<{ uid: string; name: string; currentZone?: string }>;
  p2pInvoices?: P2pInvoiceDoc[];
  p2pSplitBills?: P2pSplitBillDoc[];
  p2pGifts?: P2pGiftDoc[];
  p2pTrades?: P2pTradeDoc[];
  p2pLoans?: P2pLoanDoc[];
  p2pGigs?: PlayerGigDoc[];
  businessPartnerships?: BusinessPartnershipDoc[];
  groupSavings?: GroupSavingDoc[];
  clock: GameClockInfo;
  realClock?: RealClockInfo;
  serverNowMs: number;
  onlineCount: number;
  friends: FriendDoc[];
  friendRequests: FriendRequestDoc[];
  blockedPlayers: BlockedPlayerDoc[];
  dmThreads: DmThreadDoc[];
  myGroupMemberships: GroupMemberDoc[];
  onlineUidSet: Record<string, boolean>;
  onlinePresenceByUid?: Record<string, { currentZone?: ZoneId | string; activity?: string }>;
  playerPos?: { x: number; z: number };
  playerYaw?: number;
  activeNav?: ActiveNavigationState | null;
  remotePlayers?: MapRemotePlayerPin[];
  weather?: string;
  initialOjekPangkalanId?: string | null;
  onConsumeInitialOjekPangkalanId?: () => void;
  bills?: BillDoc[];
  offers?: OfferDoc[];
  vehicleNotifications?: VehicleNotificationItem[];
  questLogs?: PlayerQuestLogDoc[];
  properties?: PropertyDoc[];
  vehicles?: VehicleDoc[];
  wantedLevel?: number;
  isJailed?: boolean;
  isDriving?: boolean;
  isShiftLocked?: boolean;
  simActive: boolean;
  simDmMessages: Record<string, DmMessageDoc[]>;
  simGroupMembers: Record<string, GroupMemberDoc[]>;
  simGroupMessages: Record<string, GroupMessageDoc[]>;
  simTypingByRoom: Record<string, Record<string, TypingEntry>>;
  unpaidBillsCount: number;
  housingNotifCount?: number;
  businessNotifCount?: number;
  auctionNotifCount?: number;
  activeQuestsCount: number;
  menuDistances?: CityMenuDistanceMap;
  onOpenProfileFinance: (tab?: 'profile' | 'bills' | 'tx') => void;
  onOpenBank: () => void;
  onOpenMarketplace?: () => void;
  onOpenOffers?: () => void;
  onOpenJobs: () => void;
  onOpenCourses?: () => void;
  onOpenTrain?: () => void;
  onOpenClinic?: () => void;
  onOpenMinigames?: () => void;
  onOpenHouseSearch?: () => void;
  onOpenMyProperty?: () => void;
  onOpenBusiness?: () => void;
  onOpenAuction?: () => void;
  onOpenEconomy?: () => void;
  onOpenLandConstruction?: () => void;
  onOpenMortgageSecurity?: () => void;
  onOpenAgentDeveloper?: () => void;
  onOpenPolice?: () => void;
  onOpenDealer?: () => void;
  onOpenWorkshop?: () => void;
  onOpenQuests: () => void;
  onOpenVehiclesGarage?: () => void;
  onOpenSamsatSim?: () => void;
  onOpenSpbu?: () => void;
  onOpenLaw: () => void;
  quality?: GraphicsQuality;
  weatherMode?: WeatherSetting;
  workHintsEnabled?: boolean;
  textSizeMode?: import('../../types/game').TextSizeMode;
  highContrastMode?: boolean;
  largeTouchControls?: boolean;
  musicEnabled?: boolean;
  musicVolume?: number;
  musicTheme?: WorldMusicThemeMode;
  onChangeQuality?: (q: GraphicsQuality) => void;
  onChangeWeatherMode?: (w: WeatherSetting) => void;
  onChangeWorkHints?: (enabled: boolean) => void;
  onChangeTextSize?: (mode: import('../../types/game').TextSizeMode) => void;
  onChangeHighContrast?: (enabled: boolean) => void;
  onChangeLargeTouch?: (enabled: boolean) => void;
  onChangeMusicEnabled?: (enabled: boolean) => void;
  onChangeMusicVolume?: (vol: number) => void;
  onChangeMusicTheme?: (theme: WorldMusicThemeMode) => void;
  onReplayIntro?: () => void;
  onLogout?: () => void;
  cameraMode?: CameraModeId;
  onSelectCameraMode?: (mode: CameraModeId) => void;
  observeTarget?: ObserveTargetChoice | null;
  availableObserveTargets?: ObserveTargetChoice[];
  canObserve?: boolean;
  onRefreshObserveTargets?: () => void;
  onSelectObserveTarget?: (target: ObserveTargetChoice) => void;
  onStopObserving?: () => void;
  canUseDrone?: boolean;
  onToggleDrone?: () => void;
  onGuideToPoint?: (target: PhoneMapPointTarget) => void;
  onOpenFullMap?: () => void;
  onNotificationPrefsChange?: () => void;
  onNotify: (msg: string) => void;
}

const ZONE_SHORT: Record<ZoneId, string> = {
  cicalengka: 'Cicalengka',
  rancaekek: 'Rancaekek',
  bandung: 'Bandung',
  nagreg: 'Nagreg',
};

const SCREEN_TITLES: Record<Exclude<PhoneAppScreen, 'home'>, string> = {
  messages: 'Pesan & Grup',
  contacts: 'Kontak Warga',
  p2p: 'Pay & Trade (P2P)',
  ojek: 'CikOjek · Ojek NPC',
  notifications: 'Notifikasi',
  map: 'Peta & GPS',
  city_menu: 'Menu Kota Cicalengka',
  stats: 'Statistik & Kondisi Tubuh',
  camera: 'Kamera & Amati',
  settings: 'Pengaturan',
};

function renderAppIcon(id: PhoneAppId) {
  const cls = 'h-4 w-4 sm:h-5 sm:w-5 text-[#0D1326]';
  switch (id) {
    case 'messages':
      return <MessageSquare className={cls} />;
    case 'contacts':
      return <Users className={cls} />;
    case 'p2p':
      return <ArrowLeftRight className={cls} />;
    case 'ojek':
      return <Bike className={cls} />;
    case 'notifications':
      return <Bell className={cls} />;
    case 'map':
      return <MapIcon className={cls} />;
    case 'city_menu':
      return <LayoutGrid className={cls} />;
    case 'stats':
      return <Activity className={cls} />;
    case 'wallet':
      return <Wallet className={cls} />;
    case 'bank':
      return <Landmark className={cls} />;
    case 'marketplace':
      return <Store className={cls} />;
    case 'jobs':
      return <Briefcase className={cls} />;
    case 'quests':
      return <ScrollText className={cls} />;
    case 'garage':
      return <Car className={cls} />;
    case 'law':
      return <Scale className={cls} />;
    case 'camera':
      return <Camera className={cls} />;
    case 'settings':
      return <Settings className={cls} />;
  }
}

export const PhoneModal: React.FC<PhoneModalProps> = ({
  open,
  initialApp,
  initialTarget,
  onConsumeInitialTarget,
  initialP2pTarget = null,
  onConsumeInitialP2pTarget,
  onClose,
  character,
  stats,
  rawStats,
  gameConfig,
  balance,
  economy,
  housing,
  homeProperty,
  bankAccount = null,
  inventory = [],
  onlinePlayers = [],
  p2pInvoices = [],
  p2pSplitBills = [],
  p2pGifts = [],
  p2pTrades = [],
  p2pLoans = [],
  p2pGigs = [],
  businessPartnerships = [],
  groupSavings = [],
  clock,
  realClock,
  serverNowMs,
  onlineCount,
  friends,
  friendRequests,
  blockedPlayers,
  dmThreads,
  myGroupMemberships,
  onlineUidSet,
  onlinePresenceByUid = {},
  playerPos = { x: 0, z: 0 },
  playerYaw = 0,
  activeNav = null,
  remotePlayers = [],
  weather = 'cerah',
  initialOjekPangkalanId = null,
  onConsumeInitialOjekPangkalanId,
  bills = [],
  offers = [],
  vehicleNotifications = [],
  questLogs = [],
  properties = [],
  vehicles = [],
  wantedLevel = 0,
  isJailed = false,
  isDriving = false,
  isShiftLocked = false,
  simActive,
  simDmMessages,
  simGroupMembers,
  simGroupMessages,
  simTypingByRoom,
  unpaidBillsCount,
  housingNotifCount = 0,
  businessNotifCount = 0,
  auctionNotifCount = 0,
  activeQuestsCount,
  menuDistances,
  onOpenProfileFinance,
  onOpenBank,
  onOpenMarketplace,
  onOpenOffers,
  onOpenJobs,
  onOpenCourses,
  onOpenTrain,
  onOpenClinic,
  onOpenMinigames,
  onOpenHouseSearch,
  onOpenMyProperty,
  onOpenBusiness,
  onOpenAuction,
  onOpenEconomy,
  onOpenLandConstruction,
  onOpenMortgageSecurity,
  onOpenAgentDeveloper,
  onOpenPolice,
  onOpenDealer,
  onOpenWorkshop,
  onOpenQuests,
  onOpenVehiclesGarage,
  onOpenSamsatSim,
  onOpenSpbu,
  onOpenLaw,
  quality,
  weatherMode,
  workHintsEnabled,
  textSizeMode,
  highContrastMode,
  largeTouchControls,
  musicEnabled,
  musicVolume,
  musicTheme,
  onChangeQuality,
  onChangeWeatherMode,
  onChangeWorkHints,
  onChangeTextSize,
  onChangeHighContrast,
  onChangeLargeTouch,
  onChangeMusicEnabled,
  onChangeMusicVolume,
  onChangeMusicTheme,
  onReplayIntro,
  onLogout,
  cameraMode = 'third_person',
  onSelectCameraMode,
  observeTarget = null,
  availableObserveTargets = [],
  canObserve = false,
  onRefreshObserveTargets,
  onSelectObserveTarget,
  onStopObserving,
  canUseDrone = false,
  onToggleDrone,
  onGuideToPoint,
  onOpenFullMap,
  onNotificationPrefsChange,
  onNotify,
}) => {
  const [screen, setScreen] = useState<PhoneAppScreen>(initialApp);
  const [chatTarget, setChatTarget] = useState<ActivePhoneChatTarget | null>(initialTarget);
  const [p2pTarget, setP2pTarget] = useState<ActivePhoneP2pTarget | null>(initialP2pTarget);
  const [ojekPangkalanId, setOjekPangkalanId] = useState<string | null>(initialOjekPangkalanId);
  const [mutedCategories, setMutedCategories] = useState<PhoneNotificationCategory[]>(() =>
    loadMutedNotificationCategories(character.uid)
  );
  const [seenNotifIds, setSeenNotifIds] = useState<string[]>(() =>
    loadSeenNotificationIds(character.uid)
  );

  useEffect(() => {
    setMutedCategories(loadMutedNotificationCategories(character.uid));
    setSeenNotifIds(loadSeenNotificationIds(character.uid));
  }, [character.uid]);

  useEffect(() => {
    if (!open || onlinePlayers.length === 0) return;
    localSimulation.syncDiscoveredPeers(onlinePlayers);
  }, [open, onlinePlayers]);

  const phoneContext = useMemo(
    () => ({ isJailed, isDriving, isShiftLocked }),
    [isJailed, isDriving, isShiftLocked]
  );

  useEffect(() => {
    if (!open) return;
    if (initialApp === 'home') {
      setScreen('home');
      return;
    }
    const appDef = getPhoneAppById(initialApp);
    if (appDef) {
      const access = getPhoneAppAccess(appDef, phoneContext);
      if (!access.allowed) {
        onNotify(access.reason || `${appDef.label} tidak tersedia saat ini.`);
        setScreen('home');
        return;
      }
    }
    setScreen(initialApp);
  }, [open, initialApp, phoneContext, onNotify]);

  useEffect(() => {
    if (!open || !initialTarget) return;
    setChatTarget(initialTarget);
    setScreen('messages');
    onConsumeInitialTarget();
  }, [open, initialTarget, onConsumeInitialTarget]);

  useEffect(() => {
    if (!open || !initialP2pTarget) return;
    setP2pTarget(initialP2pTarget);
    setScreen('p2p');
    onConsumeInitialP2pTarget?.();
  }, [open, initialP2pTarget, onConsumeInitialP2pTarget]);

  useEffect(() => {
    if (!open || !initialOjekPangkalanId) return;
    setOjekPangkalanId(initialOjekPangkalanId);
    setScreen('ojek');
    onConsumeInitialOjekPangkalanId?.();
  }, [open, initialOjekPangkalanId, onConsumeInitialOjekPangkalanId]);

  const handleConsumeChatTarget = useCallback(() => {
    setChatTarget(null);
  }, []);

  const handleConsumeP2pTarget = useCallback(() => {
    setP2pTarget(null);
  }, []);

  const unreadMessagesCount = useMemo(() => {
    const dmUnread = dmThreads.reduce(
      (acc, t) => acc + Math.max(0, Number(t.unreadCounts?.[character.uid] || 0)),
      0
    );
    const grpUnread = myGroupMemberships.reduce(
      (acc, g) => acc + Math.max(0, Number(g.unreadCount || 0)),
      0
    );
    return dmUnread + grpUnread;
  }, [dmThreads, myGroupMemberships, character.uid]);

  const pendingIncomingFriends = useMemo(
    () =>
      friendRequests.filter(
        (r) => r.status === 'pending' && r.toUid === character.uid
      ).length,
    [friendRequests, character.uid]
  );

  const p2pPendingCount = useMemo(() => {
    const invCount = p2pInvoices.filter(
      (i) => i.toUid === character.uid && i.status === 'pending' && serverNowMs <= i.expiresAtMs
    ).length;
    const sbCount = p2pSplitBills.filter(
      (sb) =>
        sb.status === 'open' &&
        serverNowMs <= sb.expiresAtMs &&
        sb.shares?.[character.uid]?.status === 'pending'
    ).length;
    const trCount = p2pTrades.filter(
      (t) =>
        t.status === 'open' &&
        serverNowMs <= t.expiresAtMs &&
        !t.confirmedUids?.includes(character.uid)
    ).length;
    const loanCount = p2pLoans.filter(
      (l) =>
        (l.status === 'pending' && serverNowMs <= l.expiresAtMs && l.proposerUid !== character.uid) ||
        ((l.status === 'active' || l.status === 'defaulted') &&
          l.borrowerUid === character.uid &&
          (l.status === 'defaulted' || (l.nextDueAtMs !== null && serverNowMs > l.nextDueAtMs)))
    ).length;
    const gigCount = p2pGigs.filter(
      (g) => g.status === 'submitted' && g.posterUid === character.uid
    ).length;
    const partCount = businessPartnerships.filter(
      (p) => p.status === 'pending' && serverNowMs <= p.expiresAtMs && p.partnerUid === character.uid
    ).length;
    return invCount + sbCount + trCount + loanCount + gigCount + partCount;
  }, [
    p2pInvoices,
    p2pSplitBills,
    p2pTrades,
    p2pLoans,
    p2pGigs,
    businessPartnerships,
    character.uid,
    serverNowMs,
  ]);

  const notifications = useMemo(
    () =>
      buildPhoneNotifications({
        character,
        friendRequests,
        dmThreads,
        myGroupMemberships,
        bills,
        offers,
        vehicleNotifications,
        questLogs,
        p2pInvoices,
        p2pSplitBills,
        p2pTrades,
        p2pLoans,
        p2pGigs,
        businessPartnerships,
        isJailed,
        wantedLevel,
        nowMs: serverNowMs,
      }),
    [
      character,
      friendRequests,
      dmThreads,
      myGroupMemberships,
      bills,
      offers,
      vehicleNotifications,
      questLogs,
      p2pInvoices,
      p2pSplitBills,
      p2pTrades,
      p2pLoans,
      p2pGigs,
      businessPartnerships,
      isJailed,
      wantedLevel,
      serverNowMs,
    ]
  );

  const unreadNotificationsCount = useMemo(
    () => countUnmutedUnreadNotifications(notifications, mutedCategories, seenNotifIds),
    [notifications, mutedCategories, seenNotifIds]
  );

  const handleToggleMuteCategory = useCallback(
    (cat: PhoneNotificationCategory) => {
      setMutedCategories((prev) => {
        const next = prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat];
        saveMutedNotificationCategories(character.uid, next);
        return next;
      });
      onNotificationPrefsChange?.();
    },
    [character.uid, onNotificationPrefsChange]
  );

  const handleMarkAllSeen = useCallback(() => {
    const allIds = notifications.map((n) => n.id);
    setSeenNotifIds((prev) => {
      const merged = Array.from(new Set([...prev, ...allIds]));
      saveSeenNotificationIds(character.uid, merged);
      return merged;
    });
    onNotificationPrefsChange?.();
  }, [notifications, character.uid, onNotificationPrefsChange]);

  const markSingleSeen = useCallback(
    (id: string) => {
      setSeenNotifIds((prev) => {
        if (prev.includes(id)) return prev;
        const next = [...prev, id];
        saveSeenNotificationIds(character.uid, next);
        return next;
      });
      onNotificationPrefsChange?.();
    },
    [character.uid, onNotificationPrefsChange]
  );

  if (!open) return null;

  const zone = (character.currentZone || 'cicalengka') as ZoneId;
  const effectiveRealClock = realClock ?? getPerpetualDayClockInfo(serverNowMs);

  const launchExternalModal = (fn?: () => void, fallbackMsg?: string) => {
    if (!fn) {
      if (fallbackMsg) onNotify(fallbackMsg);
      return;
    }
    onClose();
    fn();
  };

  const cityMenuBadgeTotal =
    unpaidBillsCount +
    housingNotifCount +
    businessNotifCount +
    auctionNotifCount +
    vehicleNotifications.length +
    (isJailed ? 1 : 0);

  const getBadgeForApp = (id: PhoneAppId): number => {
    switch (id) {
      case 'messages':
        return unreadMessagesCount;
      case 'contacts':
        return pendingIncomingFriends;
      case 'p2p':
        return p2pPendingCount;
      case 'ojek':
        return character.activeOjekRide ? 1 : 0;
      case 'notifications':
        return unreadNotificationsCount;
      case 'city_menu':
        return cityMenuBadgeTotal;
      case 'stats':
        return stats?.isCritical ? 1 : 0;
      case 'wallet':
        return unpaidBillsCount;
      case 'quests':
        return activeQuestsCount;
      case 'garage':
        return vehicleNotifications.length;
      case 'law':
        return isJailed || wantedLevel > 0 ? 1 : 0;
      default:
        return 0;
    }
  };

  const handlePressApp = (app: PhoneAppDefinition) => {
    const access = getPhoneAppAccess(app, phoneContext);
    if (!access.allowed) {
      onNotify(access.reason || `${app.label} tidak tersedia saat ini.`);
      return;
    }
    if (app.kind === 'internal' && app.screen) {
      setScreen(app.screen);
      return;
    }
    switch (app.id) {
      case 'wallet':
        launchExternalModal(() =>
          onOpenProfileFinance(unpaidBillsCount > 0 ? 'bills' : 'profile')
        );
        break;
      case 'bank':
        launchExternalModal(onOpenBank);
        break;
      case 'marketplace':
        launchExternalModal(onOpenMarketplace, 'Pasar warga belum tersedia di sini.');
        break;
      case 'jobs':
        launchExternalModal(onOpenJobs);
        break;
      case 'quests':
        launchExternalModal(onOpenQuests);
        break;
      case 'garage':
        launchExternalModal(onOpenVehiclesGarage, 'Garasi kendaraan belum tersedia.');
        break;
      case 'law':
        launchExternalModal(onOpenLaw);
        break;
    }
  };

  const handleActivateNotification = (item: PhoneNotificationItem) => {
    markSingleSeen(item.id);
    switch (item.actionType) {
      case 'phone_messages':
        if (item.targetChat) setChatTarget(item.targetChat);
        setScreen('messages');
        break;
      case 'phone_contacts':
        setScreen('contacts');
        break;
      case 'phone_p2p':
        if (item.targetP2p) setP2pTarget(item.targetP2p);
        setScreen('p2p');
        break;
      case 'modal_bills':
        launchExternalModal(() => onOpenProfileFinance('bills'));
        break;
      case 'modal_offers':
        launchExternalModal(
          onOpenOffers || (() => onOpenProfileFinance('profile'))
        );
        break;
      case 'modal_garage':
        launchExternalModal(onOpenVehiclesGarage);
        break;
      case 'modal_samsat':
        launchExternalModal(onOpenSamsatSim);
        break;
      case 'modal_spbu':
        launchExternalModal(onOpenSpbu);
        break;
      case 'modal_quests':
        launchExternalModal(onOpenQuests);
        break;
      case 'modal_law':
        launchExternalModal(onOpenLaw);
        break;
    }
  };

  const currentInternalApp = screen !== 'home' ? getPhoneAppById(screen) : undefined;
  const currentInternalAccess = currentInternalApp
    ? getPhoneAppAccess(currentInternalApp, phoneContext)
    : { allowed: true, readOnly: false };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="HP Pintar Warga Cicalengka"
        onClick={(e) => e.stopPropagation()}
        className="w-full h-[100dvh] sm:w-[min(416px,calc(100vw-1.5rem))] sm:h-[min(760px,calc(100dvh-2rem))] rounded-none sm:rounded-[32px] border-0 sm:border-[3px] border-slate-500/75 bg-[#0B1020] shadow-[0_24px_64px_rgba(0,0,0,0.65)] flex flex-col overflow-hidden"
      >
        {/* Status Bar */}
        <div className="flex items-center justify-between px-4 py-2 pt-[max(8px,env(safe-area-inset-top))] sm:pt-2 bg-[#0F162B] border-b border-white/10 text-[11px] font-semibold text-[#FFFDF8] shrink-0">
          <div className="flex items-center gap-1.5 font-mono tabular-nums min-w-0">
            <span className="font-bold">{effectiveRealClock.formattedTime}</span>
            <span className="text-[9px] font-sans font-semibold text-amber-300">WIB</span>
            <span className="text-[10px] font-sans text-slate-300 truncate">
              · {effectiveRealClock.compactLabel} · {ZONE_SHORT[zone]}
            </span>
          </div>
          <div className="hidden sm:block h-2.5 w-14 rounded-full bg-slate-800 border border-white/10" aria-hidden="true" />
          <div className="flex items-center gap-1.5 text-slate-200">
            <span className="text-[10px] text-[#86C76D] font-mono tabular-nums">{onlineCount}</span>
            <Signal className="h-3.5 w-3.5 text-[#7BC4EB]" />
            <BatteryCharging className="h-3.5 w-3.5 text-[#86C76D]" />
          </div>
        </div>

        {/* Header Aplikasi Saat Ini */}
        {screen !== 'home' && (
          <div className="flex items-center justify-between px-3 py-1.5 bg-[#161E38] border-b border-white/10 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setScreen('home')}
                className="h-8 w-8 rounded-lg bg-white/5 flex items-center justify-center text-slate-300 hover:bg-white/15 hover:text-white cursor-pointer shrink-0"
                aria-label="Kembali ke beranda HP"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-xs font-extrabold tracking-wide text-[#FFFDF8] truncate">
                {SCREEN_TITLES[screen]}
              </span>
              {currentInternalAccess.readOnly && (
                <span className="rounded-md bg-amber-500/20 border border-amber-400/40 px-1.5 py-0.5 text-[9px] font-bold text-amber-200 shrink-0">
                  Baca
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="h-8 w-8 rounded-lg bg-white/10 flex items-center justify-center text-slate-300 hover:bg-white/20 hover:text-white cursor-pointer shrink-0"
              aria-label="Tutup HP"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Layar Utama HP */}
        <div className="flex-1 min-h-0 overflow-hidden bg-[#121931]">
          {screen === 'home' && (() => {
            const effectiveBalance = balance ?? getDefaultPhase2Config().balance;
            const effectiveStats: ComputedStats = stats ?? {
              health: character.health ?? 100,
              hunger: 100,
              thirst: 100,
              energy: 100,
              hygiene: character.hygiene ?? 100,
              mood: character.mood ?? 80,
              isCritical: false,
              didFaint: false,
            };
            const vitalItems: Array<{
              key: VitalKey;
              label: string;
              value: number;
              defaultBar: string;
            }> = [
              { key: 'health', label: 'Sehat', value: effectiveStats.health, defaultBar: 'bg-[#4B96E8]' },
              { key: 'hunger', label: 'Lapar', value: effectiveStats.hunger, defaultBar: 'bg-[#F39A68]' },
              { key: 'thirst', label: 'Haus', value: effectiveStats.thirst, defaultBar: 'bg-[#5EB3D6]' },
              { key: 'energy', label: 'Energi', value: effectiveStats.energy, defaultBar: 'bg-[#56C25E]' },
              { key: 'hygiene', label: 'Bersih', value: effectiveStats.hygiene, defaultBar: 'bg-[#7BC4EB]' },
              { key: 'mood', label: 'Mood', value: effectiveStats.mood, defaultBar: 'bg-[#F7D166]' },
            ];
            const tierColor = (tier: WarningTier, def: string) =>
              tier === 'red'
                ? 'bg-[#EC7C70]'
                : tier === 'orange'
                  ? 'bg-orange-400'
                  : tier === 'yellow'
                    ? 'bg-yellow-400'
                    : def;

            return (
              <div className="flex h-full flex-col justify-between overflow-y-auto p-3 space-y-2.5">
                {/* Widget Profil, Uang & Statistik Tubuh */}
                <div className="rounded-3xl border border-[#F5EFE0]/15 bg-gradient-to-br from-[#1B2547] via-[#161E38] to-[#111932] p-3 shadow-lg space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] font-semibold text-[#7BC4EB]">
                        <span>{effectiveRealClock.fullDateLabel}</span>
                        <span className="text-slate-500">·</span>
                        <span className="text-amber-200/90 font-mono tabular-nums">
                          {effectiveRealClock.formattedTime} WIB ({effectiveRealClock.phaseLabel})
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-300 truncate mt-0.5">
                        <span className="text-sky-200 font-medium">{ZONE_SHORT[zone]}</span>
                        <span className="text-slate-500">·</span>
                        <span className="truncate">
                          {character.currentJob ? character.currentJob.title : 'Belum bekerja'}
                        </span>
                      </div>
                      <h2 className="mt-0.5 text-sm sm:text-base font-extrabold text-[#FFFDF8] truncate">
                        {character.name}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setScreen('contacts')}
                        className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#7ECBA1] hover:underline cursor-pointer"
                      >
                        {character.username ? `@${character.username}` : 'Pasang @username'}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={onClose}
                      className="h-9 w-9 rounded-xl bg-white/10 flex items-center justify-center text-slate-300 hover:bg-white/20 hover:text-white cursor-pointer shrink-0"
                      aria-label="Tutup HP"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Saldo Tunai & Bank */}
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">
                    <div className="rounded-xl bg-[#0F162B]/70 px-2.5 py-1.5">
                      <div className="text-[10px] text-slate-400">Tunai</div>
                      <div className="text-xs font-mono font-bold text-[#F7D166] tabular-nums truncate">
                        {formatRupiah(character.money)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#0F162B]/70 px-2.5 py-1.5">
                      <div className="text-[10px] text-slate-400">Bank</div>
                      <div className="text-xs font-mono font-bold text-[#7BC4EB] tabular-nums truncate">
                        {bankAccount ? formatRupiah(bankAccount.balance) : 'Belum buka'}
                      </div>
                    </div>
                  </div>

                  {/* 6 Status Tubuh -> Buka Tab Statistik Internal HP */}
                  <button
                    type="button"
                    onClick={() => setScreen('stats')}
                    className="w-full rounded-xl bg-[#0F162B]/70 border border-white/10 p-2 text-left hover:border-[#7ECBA1]/50 transition-colors cursor-pointer"
                    title="Lihat detail statistik tubuh, kuota, dan skill"
                  >
                    <div className="grid grid-cols-3 gap-x-2.5 gap-y-1.5">
                      {vitalItems.map((v) => {
                        const pct = Math.max(0, Math.min(100, Math.round(v.value)));
                        const tier = getVitalWarningTier(v.key, v.value, effectiveBalance);
                        return (
                          <div key={v.key} className="min-w-0">
                            <div className="flex items-center justify-between gap-1 text-[10px] leading-none mb-1">
                              <span className="flex items-center gap-1 text-slate-200 truncate">
                                <StatusTileIcon kind={v.key} className="h-3 w-3 shrink-0" />
                                <span className="truncate">{v.label}</span>
                              </span>
                              <span
                                className={`font-mono tabular-nums font-bold ${
                                  tier === 'red'
                                    ? 'text-[#EC7C70]'
                                    : tier === 'orange'
                                      ? 'text-orange-300'
                                      : 'text-[#FFFDF8]'
                                }`}
                              >
                                {pct}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                              <div
                                style={{ width: `${pct}%` }}
                                className={`h-full ${tierColor(tier, v.defaultBar)}`}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </button>

                  {/* Akses Cepat Tagihan & Kamera/Amati */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        launchExternalModal(() =>
                          onOpenProfileFinance(unpaidBillsCount > 0 ? 'bills' : 'profile')
                        )
                      }
                      className="min-h-[38px] flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 text-[11px] font-bold text-[#FFFDF8] hover:bg-white/10 cursor-pointer"
                    >
                      <Receipt className="h-3.5 w-3.5 text-[#86C76D] shrink-0" />
                      <span className="truncate">Tagihan &amp; Mutasi</span>
                      {unpaidBillsCount > 0 && (
                        <span className="rounded-full bg-[#EC7C70] px-1.5 text-[9px] text-white tabular-nums">
                          {unpaidBillsCount}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onRefreshObserveTargets?.();
                        setScreen('camera');
                      }}
                      className="min-h-[38px] flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 text-[11px] font-bold text-[#FFFDF8] hover:bg-white/10 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5 text-[#F2B84B] shrink-0" />
                      <span className="truncate">
                        {observeTarget ? 'Sedang Amati' : 'Kamera & Amati'}
                      </span>
                    </button>
                  </div>
                </div>

                {(isJailed || isDriving || isShiftLocked) && (
                  <div className="rounded-2xl border border-amber-400/35 bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-200">
                    {isJailed
                      ? 'Mode Tahanan: sebagian aplikasi dikunci.'
                      : isDriving
                        ? 'Mode Berkendara: transaksi ekonomi dikunci.'
                        : 'Shift Aktif: layanan luar kota dikunci.'}
                  </div>
                )}

                {/* Grid Aplikasi Launcher 4x4 */}
                <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                  {PHONE_APP_REGISTRY.map((app) => {
                    const access = getPhoneAppAccess(app, phoneContext);
                    return (
                      <PhoneAppTile
                        key={app.id}
                        label={app.label}
                        badge={getBadgeForApp(app.id)}
                        badgeColor={app.badgeColor}
                        bgClass={app.bgClass}
                        locked={!access.allowed}
                        readOnlyTag={access.allowed && access.readOnly}
                        icon={renderAppIcon(app.id)}
                        onClick={() => {
                          if (app.id === 'camera') onRefreshObserveTargets?.();
                          handlePressApp(app);
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {screen !== 'home' && (
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center text-xs font-semibold text-slate-400">
                  Membuka {SCREEN_TITLES[screen]}...
                </div>
              }
            >
              {screen === 'messages' && (
                <LazyMessagesApp
                  character={character}
                  friends={friends}
                  blockedPlayers={blockedPlayers}
                  dmThreads={dmThreads}
                  myGroupMemberships={myGroupMemberships}
                  onlineUidSet={onlineUidSet}
                  onlinePlayers={onlinePlayers}
                  readOnly={currentInternalAccess.readOnly}
                  playerPos={playerPos}
                  properties={properties}
                  simActive={simActive}
                  simDmMessages={simDmMessages}
                  simGroupMembers={simGroupMembers}
                  simGroupMessages={simGroupMessages}
                  simTypingByRoom={simTypingByRoom}
                  initialTarget={chatTarget}
                  onConsumeTarget={handleConsumeChatTarget}
                  onOpenContacts={() => setScreen('contacts')}
                  onOpenP2p={(target) => {
                    setP2pTarget(target);
                    setScreen('p2p');
                  }}
                  onGuideToPoint={onGuideToPoint}
                  onClosePhone={onClose}
                  onNotify={onNotify}
                />
              )}

              {screen === 'contacts' && (
                <LazyContactsApp
                  character={character}
                  friends={friends}
                  friendRequests={friendRequests}
                  blockedPlayers={blockedPlayers}
                  onlineUidSet={onlineUidSet}
                  onlinePresenceByUid={onlinePresenceByUid}
                  onlinePlayers={onlinePlayers}
                  properties={properties}
                  readOnly={currentInternalAccess.readOnly}
                  serverNowMs={serverNowMs}
                  onOpenDirectChat={(targetUid, peerName, peerUsername) => {
                    setChatTarget({
                      kind: 'dm',
                      targetId: targetUid,
                      peerName,
                      peerUsername,
                    });
                    setScreen('messages');
                  }}
                  onOpenP2p={(target) => {
                    setP2pTarget(target);
                    setScreen('p2p');
                  }}
                  onNotify={onNotify}
                />
              )}

              {screen === 'city_menu' && (
                <LazyCityMenuApp
                  character={character}
                  menuDistances={menuDistances}
                  unpaidBillsCount={unpaidBillsCount}
                  housingNotifCount={housingNotifCount}
                  businessNotifCount={businessNotifCount}
                  auctionNotifCount={auctionNotifCount}
                  wantedLevel={wantedLevel}
                  isJailed={isJailed}
                  activeQuestsCount={activeQuestsCount}
                  ownedVehiclesCount={vehicles.length}
                  vehicleNotifCount={vehicleNotifications.length}
                  canUseDrone={canUseDrone}
                  onLaunchModal={launchExternalModal}
                  onOpenJobs={onOpenJobs}
                  onOpenCourses={onOpenCourses || (() => onNotify('Balai Kursus belum tersedia.'))}
                  onOpenTrain={onOpenTrain || (() => onNotify('Stasiun kereta belum tersedia.'))}
                  onOpenClinic={onOpenClinic}
                  onOpenMinigames={onOpenMinigames}
                  onOpenVehiclesGarage={onOpenVehiclesGarage}
                  onOpenDealer={onOpenDealer}
                  onOpenSpbu={onOpenSpbu}
                  onOpenWorkshop={onOpenWorkshop}
                  onOpenSamsatSim={onOpenSamsatSim}
                  onOpenHouseSearch={onOpenHouseSearch || (() => onNotify('Cari Rumah belum tersedia.'))}
                  onOpenMyProperty={onOpenMyProperty || (() => onNotify('Hunian Saya belum tersedia.'))}
                  onOpenOffers={onOpenOffers || (() => onNotify('Tawaran belum tersedia.'))}
                  onOpenLandConstruction={onOpenLandConstruction}
                  onOpenMortgageSecurity={onOpenMortgageSecurity}
                  onOpenAgentDeveloper={onOpenAgentDeveloper}
                  onOpenProfileFinance={onOpenProfileFinance}
                  onOpenBank={onOpenBank}
                  onOpenBusiness={onOpenBusiness || (() => onNotify('Bisnis belum tersedia.'))}
                  onOpenMarketplace={onOpenMarketplace}
                  onOpenAuction={onOpenAuction || (() => onNotify('Balai Lelang belum tersedia.'))}
                  onOpenEconomy={onOpenEconomy || (() => onNotify('Pantau Ekonomi belum tersedia.'))}
                  onOpenQuests={onOpenQuests}
                  onOpenLaw={onOpenLaw}
                  onOpenPolice={onOpenPolice}
                  onToggleDrone={onToggleDrone}
                />
              )}

              {screen === 'stats' && (
                <LazyStatsApp
                  character={character}
                  stats={stats}
                  rawStats={rawStats}
                  serverNowMs={serverNowMs}
                  gameConfig={gameConfig}
                  balance={balance}
                  economy={economy}
                  housing={housing}
                  homeProperty={homeProperty}
                  unpaidBillsCount={unpaidBillsCount}
                  onOpenProfileFinance={(tab) =>
                    launchExternalModal(() => onOpenProfileFinance(tab))
                  }
                  onOpenClinic={
                    onOpenClinic ? () => launchExternalModal(onOpenClinic) : undefined
                  }
                />
              )}

              {screen === 'p2p' && (
                <LazyP2pEconomyApp
                  character={character}
                  bankAccount={bankAccount}
                  inventory={inventory}
                  friends={friends}
                  onlinePlayers={onlinePlayers}
                  p2pInvoices={p2pInvoices}
                  p2pSplitBills={p2pSplitBills}
                  p2pGifts={p2pGifts}
                  p2pTrades={p2pTrades}
                  p2pLoans={p2pLoans}
                  p2pGigs={p2pGigs}
                  businessPartnerships={businessPartnerships}
                  groupSavings={groupSavings}
                  properties={properties}
                  vehicles={vehicles}
                  serverNowMs={serverNowMs}
                  readOnly={currentInternalAccess.readOnly || isJailed}
                  initialTarget={p2pTarget}
                  onConsumeTarget={handleConsumeP2pTarget}
                  onNotify={onNotify}
                />
              )}

              {screen === 'ojek' && (
                <LazyOjekApp
                  character={character}
                  playerPos={playerPos}
                  clock={clock}
                  weather={weather}
                  serverNowMs={serverNowMs}
                  initialPangkalanId={ojekPangkalanId}
                  readOnly={currentInternalAccess.readOnly || isJailed}
                  onClosePhone={onClose}
                  onNotify={onNotify}
                />
              )}

              {screen === 'notifications' && (
                <LazyNotificationsApp
                  items={notifications}
                  mutedCategories={mutedCategories}
                  seenIds={seenNotifIds}
                  onToggleMuteCategory={handleToggleMuteCategory}
                  onMarkAllSeen={handleMarkAllSeen}
                  onActivateNotification={handleActivateNotification}
                />
              )}

              {screen === 'map' && (
                <LazyMapApp
                  currentZone={zone}
                  playerPos={playerPos}
                  playerYaw={playerYaw}
                  activeNav={activeNav}
                  vehicles={vehicles}
                  remotePlayers={remotePlayers}
                  activeOjek={character.activeOjekRide}
                  homeProperty={homeProperty}
                  readOnly={currentInternalAccess.readOnly}
                  onGuideToPoint={(target) => onGuideToPoint?.(target)}
                  onOpenFullMap={onOpenFullMap}
                  onClosePhone={onClose}
                  onNotify={onNotify}
                />
              )}

              {screen === 'camera' && (
                <LazyCameraApp
                  cameraMode={cameraMode}
                  onSelectCameraMode={(mode) => onSelectCameraMode?.(mode)}
                  observeTarget={observeTarget}
                  availableTargets={availableObserveTargets}
                  canObserve={canObserve}
                  onRefreshTargets={onRefreshObserveTargets}
                  onSelectObserveTarget={(target) => onSelectObserveTarget?.(target)}
                  onStopObserving={() => onStopObserving?.()}
                  canUseDrone={canUseDrone}
                  onToggleDrone={onToggleDrone}
                  onClosePhone={onClose}
                />
              )}

              {screen === 'settings' && (
                <LazyPhoneSettingsApp
                  character={character}
                  readOnly={currentInternalAccess.readOnly}
                  mutedCategories={mutedCategories}
                  onToggleMuteCategory={handleToggleMuteCategory}
                  onOpenUsernameEditor={() => setScreen('contacts')}
                  quality={quality}
                  weatherMode={weatherMode}
                  workHintsEnabled={workHintsEnabled}
                  textSizeMode={textSizeMode}
                  highContrastMode={highContrastMode}
                  largeTouchControls={largeTouchControls}
                  musicEnabled={musicEnabled}
                  musicVolume={musicVolume}
                  musicTheme={musicTheme}
                  onChangeQuality={onChangeQuality}
                  onChangeWeatherMode={onChangeWeatherMode}
                  onChangeWorkHints={onChangeWorkHints}
                  onChangeTextSize={onChangeTextSize}
                  onChangeHighContrast={onChangeHighContrast}
                  onChangeLargeTouch={onChangeLargeTouch}
                  onChangeMusicEnabled={onChangeMusicEnabled}
                  onChangeMusicVolume={onChangeMusicVolume}
                  onChangeMusicTheme={onChangeMusicTheme}
                  onReplayIntro={onReplayIntro}
                  onLogout={onLogout}
                  onClosePhone={onClose}
                  onNotify={onNotify}
                />
              )}
            </Suspense>
          )}
        </div>

        {/* Bottom Android System Nav Bar */}
        <div className="grid grid-cols-3 border-t border-white/10 bg-[#0F162B] px-4 py-1 pb-[max(4px,env(safe-area-inset-bottom))] shrink-0">
          <button
            type="button"
            onClick={() => {
              if (screen !== 'home') setScreen('home');
              else onClose();
            }}
            className="min-h-[44px] flex items-center justify-center gap-1 rounded-xl text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
            aria-label="Kembali"
            title="Kembali"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setScreen('home')}
            className="min-h-[44px] flex items-center justify-center rounded-xl text-slate-200 hover:bg-white/10 hover:text-white cursor-pointer"
            aria-label="Beranda HP"
            title="Beranda HP"
          >
            <Circle className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] flex items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
            aria-label="Tutup HP"
            title="Tutup HP (Esc)"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

const PhoneAppTile: React.FC<{
  label: string;
  icon: React.ReactNode;
  bgClass: string;
  badge?: number;
  badgeColor?: string;
  locked?: boolean;
  readOnlyTag?: boolean;
  onClick: () => void;
}> = ({
  label,
  icon,
  bgClass,
  badge = 0,
  badgeColor = 'bg-[#EC7C70] text-white',
  locked = false,
  readOnlyTag = false,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`group relative flex flex-col items-center gap-1 rounded-2xl p-1 transition-transform cursor-pointer ${
      locked ? 'opacity-45 hover:bg-white/5' : 'hover:bg-white/10 active:scale-95'
    }`}
  >
    <div
      className={`relative h-10 w-10 sm:h-11 sm:w-11 rounded-2xl ${bgClass} shadow-md flex items-center justify-center ${
        locked ? '' : 'group-hover:brightness-105'
      }`}
    >
      {icon}
      {locked && (
        <span className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-[#0F162B] border border-white/25 flex items-center justify-center">
          <Lock className="h-2.5 w-2.5 text-amber-300" />
        </span>
      )}
      {!locked && readOnlyTag && (
        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded bg-[#0F162B]/90 border border-amber-400/50 px-1 text-[8px] font-bold text-amber-200 leading-tight">
          Baca
        </span>
      )}
      {badge > 0 && (
        <span
          className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full border-2 border-[#121931] text-[9px] font-bold flex items-center justify-center tabular-nums ${badgeColor}`}
        >
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </div>
    <span className="text-[10.5px] sm:text-[11px] font-semibold text-[#FFFDF8] truncate max-w-full">
      {label}
    </span>
  </button>
);
