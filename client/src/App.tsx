import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getRedirectResult, onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  collectionGroup,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
  where,
} from 'firebase/firestore';
import * as THREE from 'three';
import balanceJson from '../../functions/src/config/balance.json';
import intercityZonesJson from '../../functions/src/config/intercityZones.json';
import workSystemJson from '../../functions/src/config/workSystem.json';
import { censorProfanity } from '../../functions/src/helpers/profanity';
import type { KasirReceiptSubmission } from '../../functions/src/helpers/kasirMinimarketRuntime';
import type { LapakServeSubmission } from '../../functions/src/helpers/lapakNiagaRuntime';
import {
  normalizeProduksiStationStates,
  type ProduksiMachineId,
  type ProduksiUnitSubmission,
} from '../../functions/src/helpers/produksiTeknisRuntime';
import {
  normalizeGuruStationStates,
  type GuruAssistDeskSubmission,
  type GuruBoardSubmission,
  type GuruDeskId,
  type GuruGradeBooksSubmission,
} from '../../functions/src/helpers/guruKelasRuntime';
import {
  isRuteArmadaWorkplace,
  normalizeRuteBatch,
  type RuteBatchStop,
  type RutePickupSubmission,
  type RuteStopSubmission,
} from '../../functions/src/helpers/ruteArmadaRuntime';
import {
  normalizePolisiTkpTask,
  normalizePolisiTrafficTask,
  type PolisiSpktSubmission,
  type PolisiTkpSubmission,
  type PolisiTrafficSubmission,
} from '../../functions/src/helpers/polisiPatroliRuntime';
import {
  normalizeGedungSateArchive,
  normalizePropertiTour,
  type GedungSateArchiveSubmission,
  type PropertiBriefPickSubmission,
  type PropertiInspectPointSubmission,
  type PropertiValuationSubmission,
} from '../../functions/src/helpers/administrasiPropertiRuntime';
import {
  getMinigameVenueById,
  type MinigameVenueDef,
} from '../../functions/src/helpers/minigamesMultiplayer';
import { MobileControls, type PlayerInputState } from './components/MobileControls';
import {
  callBatheAtHome,
  callBoardOjek,
  callCancelOjek,
  callClaimWage,
  callClockIn,
  callClockOut,
  callCompleteOjek,
  callCrossZoneByRoad,
  callDismountVehicle,
  callEndBreak,
  callEnterBuilding,
  callEnterProperty,
  callExitBuilding,
  callGetBills,
  callGetWorkState,
  callLeaveProperty,
  callMountVehicle,
  callParkVehicle,
  callPlaceFurniture,
  callReportPedestrianCollision,
  callReportTrafficAccidentOrFaint,
  callRest,
  callSleepAtHome,
  callStartBreak,
  callSubmitWorkEvents,
  callSyncPlayerState,
  callTakeBath,
  callTestDriveStart,
  fetchUserAccountFlags,
  recordUserIntroState,
  syncUserProfile,
  type UserAccountFlags,
} from './firebase/api';
import type { ClientDeterministicNpcPose } from './firebase/npcDeterminism';
import { auth, db, handleFirestoreError, OperationType } from './firebase/config';
import {
  computeClientLazyStats,
  getGameClockInfo,
  getPerpetualDayClockInfo,
} from './firebase/gameTime';
import { localSimulation, type LocalSimulationState } from './firebase/localSimulation';
import {
  getDefaultPhase2Config,
  loadPhase2ConfigCached,
  type Phase2BundleConfig,
} from './firebase/phase2ConfigCache';
import {
  getDefaultMarketStats,
  getDefaultPhase4Config,
  getDefaultTreasuryState,
  loadPhase4ConfigCached,
  type Phase4BundleConfig,
} from './firebase/phase4ConfigCache';
import {
  computeLazyWantedClient,
  getDefaultLandPlots,
  getDefaultPhase6Config,
  loadPhase6ConfigCached,
  type Phase6BundleConfig,
} from './firebase/phase6ConfigCache';
import {
  getDefaultVehicleConfig,
  getTrafficConfig,
  getVehicleModelById,
  loadVehicleConfigCached,
} from './firebase/vehicleConfigCache';
import { computeVehicleNotifications } from './firebase/vehicleNotifications';
import type {
  ActivePhoneP2pTarget,
  AgentClientRequestDoc,
  AuctionDoc,
  BankAccountDoc,
  BillDoc,
  BlockedPlayerDoc,
  BusinessDailyReportDoc,
  BusinessDoc,
  BusinessEmployeeDoc,
  BusinessJobPostDoc,
  BusinessPartnershipDoc,
  BusinessStockDoc,
  CharacterDoc,
  CharacterStatsDoc,
  ConstructionDoc,
  CrimeRecordDoc,
  DevelopmentProjectDoc,
  DmThreadDoc,
  DriverLicenseDoc,
  FriendDoc,
  FriendRequestDoc,
  FurniturePlacement,
  GameConfigDoc,
  GraphicsQuality,
  GroupMemberDoc,
  GroupSavingDoc,
  InsuranceClaimDoc,
  InsurancePolicyDoc,
  InventoryItemDoc,
  LandPlotDoc,
  LeaseDoc,
  LoanDoc,
  MarketStatDoc,
  MortgageDoc,
  OfferDoc,
  P2pGiftDoc,
  P2pInvoiceDoc,
  P2pLoanDoc,
  P2pSplitBillDoc,
  P2pTradeDoc,
  PlayerAnimState,
  PlayerGigDoc,
  PlayerQuestLogDoc,
  PoliceActionDoc,
  PropertyDoc,
  PropertyListingDoc,
  QuestTemplateDoc,
  RenovationDoc,
  RTDBVehicle,
  SecurityInstallDoc,
  SentenceDoc,
  SleepResultInfo,
  TextSizeMode,
  TransactionDoc,
  TreasuryStateDoc,
  VehicleDoc,
  VehicleLeaseDoc,
  VehicleListingDoc,
  VehicleTestDriveDoc,
  WorkplaceDoc,
  WorkRuntimeFamily,
  WorkSessionDoc,
  WorldPosition,
  ZoneId,
} from './types/game';
import { ActionButton } from './ui/ActionButton';
import {
  partitionVisibleActions,
  resolveActionList,
  shouldHideActionButtons,
  summarizeNearbyObjects,
} from './ui/actionButtonUtils';
import { AgentDeveloperModal } from './ui/AgentDeveloperModal';
import { AuctionModal } from './ui/AuctionModal';
import { AuthScreen } from './ui/AuthScreen';
import { LOGIN_CONFIG } from './config/loginConfig';
import { loadSavedLocale, mapAuthError } from './i18n/auth';
import { clearPendingConsent } from './ui/auth/consentStorage';
import { BankModal } from './ui/BankModal';
import { BusinessModal } from './ui/BusinessModal';
import { BusinessShopModal } from './ui/BusinessShopModal';
import { CameraObserveControls, type ObserveTargetChoice } from './ui/CameraObserveControls';
import { CharacterCreator } from './ui/CharacterCreator';
import { ChatBox } from './ui/ChatBox';
import { ClinicModal } from './ui/ClinicModal';
import { CourseModal } from './ui/CourseModal';
import { DecorationDockHUD } from './ui/DecorationDockHUD';
import { DestinationGuideCard } from './ui/DestinationGuideCard';
import { DrivingMiniHud } from './ui/DrivingMiniHud';
import { DroneHUD, type DronePreset } from './ui/DroneHUD';
import { EconomyMonitorModal } from './ui/EconomyMonitorModal';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { FurnitureShopModal } from './ui/FurnitureShopModal';
import { GameHUD } from './ui/GameHUD';
import { HomelessSleepModal } from './ui/HomelessSleepModal';
import { HouseSearchModal } from './ui/HouseSearchModal';
import { InteractionDebugOverlay } from './ui/InteractionDebugOverlay';
import { PhysicsDebugOverlay } from './ui/PhysicsDebugOverlay';
import { JobsModal } from './ui/JobsModal';
import { LandConstructionModal } from './ui/LandConstructionModal';
import { LawJusticeModal } from './ui/LawJusticeModal';
import { LivingNeedsModal } from './ui/LivingNeedsModal';
import { LoadingScreen } from './ui/LoadingScreen';
import { MarketplaceModal } from './ui/MarketplaceModal';
import { MinigameHUD } from './ui/MinigameHUD';
import { MinigameLobbyModal } from './ui/MinigameLobbyModal';
import { MortgageSecurityModal } from './ui/MortgageSecurityModal';
import { MyPropertyModal } from './ui/MyPropertyModal';
import { NavigationMinimap } from './ui/NavigationMinimap';
import { NearbyPlayerChatPrompt } from './ui/NearbyPlayerChatPrompt';
import { NpcDialogModal } from './ui/NpcDialogModal';
import { OffersModal } from './ui/OffersModal';
import type { ActivePhoneChatTarget } from './ui/phone/MessagesApp';
import {
  buildPhoneNotifications,
  countUnmutedUnreadNotifications,
  loadMutedNotificationCategories,
  loadSeenNotificationIds,
} from './ui/phone/notificationsHelper';
import { PhoneModal, type PhoneAppScreen } from './ui/phone/PhoneModal';
import { PoliceModal } from './ui/PoliceModal';
import { ProfileFinanceModal } from './ui/ProfileFinanceModal';
import { PropertyDetailModal } from './ui/PropertyDetailModal';
import { QuestsModal } from './ui/QuestsModal';
import { SamsatSimModal } from './ui/SamsatSimModal';
import {
  SceneLoadingOverlay,
  formatSceneLoadingMeta,
  type SceneLoadingMeta,
  type SceneLoadingState,
} from './ui/SceneLoadingOverlay';
import { SettingsModal, type WeatherSetting } from './ui/SettingsModal';
import { SleepOverlayModal } from './ui/SleepOverlayModal';
import {
  WellnessRecoveryGame,
  type WellnessGameMode,
} from './ui/minigames/WellnessRecoveryGame';
import { SpbuModal } from './ui/SpbuModal';
import { TrainModal } from './ui/TrainModal';
import { useViewportMode } from './ui/useViewportMode';
import { VehicleDealerModal } from './ui/VehicleDealerModal';
import { VehicleGarageModal } from './ui/VehicleGarageModal';
import { WarungModal } from './ui/WarungModal';
import { WholesaleMarketModal } from './ui/WholesaleMarketModal';
import { WorkPayslipModal, type WorkPayslipClaimResult } from './ui/WorkPayslipModal';
import { WorkShiftHUD } from './ui/WorkShiftHUD';
import { GuruKelasPanel } from './ui/work/GuruKelasPanel';
import { LapakTimbanganPanel } from './ui/work/LapakTimbanganPanel';
import { MinimarketPosPanel } from './ui/work/MinimarketPosPanel';
import { ProduksiMesinPanel } from './ui/work/ProduksiMesinPanel';
import { RuteArmadaPanel, type RutePanelMode } from './ui/work/RuteArmadaPanel';
import { PolisiPatroliPanel, type PolisiPanelMode } from './ui/work/PolisiPatroliPanel';
import {
  AdministrasiPropertiPanel,
  type PropertiPanelMode,
} from './ui/work/AdministrasiPropertiPanel';
import { WorkshopModal } from './ui/WorkshopModal';
import type { MapRemotePlayerPin } from './ui/map/CityMapCanvas';
import type { WeatherKind } from './world3d/assets/WeatherEffects3D';
import type { RuteProximityState } from './world3d/CourierMarkers3D';
import {
  loadWorldMusicEnabled,
  loadWorldMusicTheme,
  loadWorldMusicVolume,
  resolveWorldMusicTrack,
  saveWorldMusicEnabled,
  saveWorldMusicTheme,
  saveWorldMusicVolume,
  WORLD_MUSIC_TRACK_NAMES,
  WorldMusicController,
  type WorldMusicThemeMode,
} from './world3d/worldMusic';
import type { FieldProximityState } from './world3d/FieldWorkMarkers3D';
import { canPlaceFurnitureAt } from './world3d/DecorationGrid3D';
import type { OffscreenTargetIndicator } from './world3d/DestinationGuide3D';
import type { BuildingInteriorSessionProps, WorkSceneBridgeProps } from './world3d/GameCanvas';
import { CutscenePlayer } from './world3d/cutscene/CutscenePlayer';
import { CUTSCENES_CONFIG } from './world3d/cutscene/cutsceneConfig';
import type { CutsceneLocale } from './world3d/cutscene/cutsceneTypes';
import {
  INTERACTION_BALANCE_CONFIG,
  type InteractionSensor,
  type NearbyInteractAction,
} from './world3d/interactions/sensorTypes';
import {
  createCarriedWorkObject,
  getCarriedHeldProp,
  getCarriedMovementMultiplier,
} from './world3d/work/workCarrySystem';
import { buildWorkQueueVisualSnapshot } from './world3d/work/workNpcStateMachine';
import type { CarriedWorkObject, WorkQueueVisualSnapshot } from './world3d/work/workTypes';
import { buildWorkstationSensors, getWorkstationsForWorkplace } from './world3d/work/workstationRegistry';
import { isInteractionDebugEnabled } from './world3d/interactions/interactionDebug';
import { isPhysicsDebugEnabled } from './world3d/physicsDebug';
import {
  getNearestValidDestination,
  type InteractionDestination,
} from './world3d/interactions/registry';
import { useLocationGate } from './world3d/interactions/useLocationGate';
import {
  canSafeRestoreBuildingSession,
  computeSafeExteriorExitPosition,
  EntryFlowGuard,
  resolvePropertyDoorInfo,
} from './world3d/interiors/entryFlow';
import { getBuildingDef, parseBaseBuildingId } from './world3d/interiors/registry';
import { getInteriorTemplate } from './world3d/interiors/templates';
import type { NearbyInteractTarget } from './world3d/LocalPlayer';
import { findLotPlacement } from './world3d/layout/layoutHelpers';
import type {
  CameraModeId,
  CameraOrbitState,
  DroneCameraState,
  DroneTelemetry,
} from './world3d/ThirdPersonCamera';
import {
  CAMERA_MODE_LABELS,
  cycleCameraMode,
  loadSavedCameraMode,
  saveCameraMode,
} from './world3d/camera/CameraRig';
import { isTextInputElement } from './world3d/inputGuard';
import type { NpcWorldPositionEntry } from './world3d/NpcCrowd';
import type { NpcTrafficPositionEntry } from './world3d/vehicles/NpcTraffic3D';
import {
  detectDefaultGraphicsQuality,
  loadSavedGraphicsQuality,
  quantizeServerNowMs,
  saveGraphicsQuality,
} from './world3d/performanceConfig';
import { useMultiplayerSync } from './world3d/useMultiplayerSync';
import {
  buildNearbyPlayersSignature,
  computeNearbyPlayers,
  type NearbyPlayerInfo,
} from './world3d/nearbyPlayers';
import { useMinigameSync } from './world3d/useMinigameSync';
import type { MinigameActionControls } from './world3d/MinigameWorldController';
import {
  clearLocalLastDrivePos,
  loadLocalLastDrivePos,
  saveLocalLastDrivePos,
} from './world3d/vehicles/vehicleMultiplayer';
import type {
  ActiveDriveVehicle,
  ExitVehiclePayload,
  PedestrianCollisionInfo,
} from './world3d/vehicles/PlayerVehicleController';
import {
  getCompanionAlightPhrase,
  getCompanionBoardPhrase,
  pickMotorCompanionPartner,
  type MotorCompanionRider,
} from './world3d/vehicles/motorTandem';
import type { TrafficVehicleHitEvent } from './world3d/vehicles/trafficCollision';
import {
  getIntercityGatesForZone,
  type DrivingTelemetrySnapshot,
  type IntercityHighwayGateDef,
  type TurnSignalMode,
} from './world3d/vehicles/vehiclePhysics';
import {
  ATM_LOCATIONS,
  BANK_POS,
  DEFAULT_GAME_CONFIG,
  distance2D,
  FURNITURE_CATALOG,
  INITIAL_LISTINGS_DATA,
  INITIAL_PROPERTIES_DATA,
  INTERACT_RADIUS_METERS,
  KANTOR_DESA_POS,
  PENAMPUNGAN_POS,
} from './world3d/worldConstants';

const GameCanvas = lazy(() => import('./world3d/GameCanvas'));
const WorldMapModal = lazy(() => import('./ui/map/WorldMapModal'));

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return typeof val === 'number' ? val : Date.now();
}

function saveLocalIntroSeen(uid: string): void {
  try {
    window.localStorage.setItem(`cicalengka_intro_seen_${uid}`, '1');
  } catch {
    // Abaikan kegagalan storage
  }
}

const GameApp: React.FC = () => {
  const { isCompactHud, isMobileLandscape, showTouchControls } = useViewportMode();
  const debugInteraction = useMemo(() => isInteractionDebugEnabled(), []);
  const debugPhysics = useMemo(() => isPhysicsDebugEnabled(), []);
  const [authReady, setAuthReady] = useState(false);
  const [redirectChecked, setRedirectChecked] = useState(false);
  const [redirectAuthError, setRedirectAuthError] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [charLoading, setCharLoading] = useState(true);
  const [accountFlags, setAccountFlags] = useState<UserAccountFlags | null>(null);
  const [accountFlagsLoaded, setAccountFlagsLoaded] = useState(false);
  const [welcomeMinDone, setWelcomeMinDone] = useState(false);
  const [arrivalCutsceneActive, setArrivalCutsceneActive] = useState(false);
  const [replayCutsceneActive, setReplayCutsceneActive] = useState(false);
  const [cutsceneReducedMotion, setCutsceneReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
  const cutsceneElapsedRef = useRef<number>(0);
  const hadMissingCharUidRef = useRef<string | null>(null);
  const [fsCharacter, setFsCharacter] = useState<CharacterDoc | null>(null);
  const [fsStats, setFsStats] = useState<CharacterStatsDoc | null>(null);
  const [simState, setSimState] = useState<LocalSimulationState>(() => ({
    active: false,
    character: null,
    stats: null,
    transactions: [],
    bills: [],
    properties: [],
    listings: [],
    offers: [],
    leases: [],
    inventory: [],
    bankAccount: null,
    loans: [],
    ledger: [],
    businesses: [],
    businessStock: {},
    businessEmployees: {},
    businessReports: {},
    businessJobPosts: [],
    marketListings: [],
    auctions: [],
    auctionBids: {},
    marketStats: getDefaultMarketStats(),
    treasury: getDefaultTreasuryState(),
    crimeRecords: [],
    policeActions: [],
    sentence: null,
    securityInstalls: [],
    insurancePolicies: [],
    insuranceClaims: [],
    npcMemories: [],
    questLogs: [],
    mortgages: [],
    landPlots: getDefaultLandPlots(),
    constructions: [],
    renovations: [],
    agentClients: [],
    devProjects: [],
    vehicles: [],
    driverLicense: null,
    vehicleLeases: [],
    vehicleListings: [],
    vehicleTestDrive: null,
    vehicleServiceLogs: [],
    friends: [],
    friendRequests: [],
    blockedPlayers: [],
    socialDirectory: [],
    dmThreads: [],
    dmMessages: {},
    groups: [],
    groupMembers: {},
    groupMessages: {},
    typingByRoom: {},
    p2pInvoices: [],
    p2pSplitBills: [],
    p2pGifts: [],
    p2pTrades: [],
    p2pLoans: [],
    p2pGigs: [],
    businessPartnerships: [],
    groupSavings: [],
    p2pReports: [],
    p2pAbuseFlags: [],
    pairActivitySamples: {},
    ojekRides: [],
    minigameRooms: [],
    minigameClaims: {},
    workSessions: {},
    workplaces: {},
  }));
  const [fsTransactions, setFsTransactions] = useState<TransactionDoc[]>([]);
  const [fsBills, setFsBills] = useState<BillDoc[]>([]);

  // Data Firestore Fase 3
  const [fsOwnedProps, setFsOwnedProps] = useState<PropertyDoc[]>([]);
  const [fsHomeProp, setFsHomeProp] = useState<PropertyDoc | null>(null);
  const [fsListings, setFsListings] = useState<PropertyListingDoc[]>([]);
  const [fsBuyerOffers, setFsBuyerOffers] = useState<OfferDoc[]>([]);
  const [fsOwnerOffers, setFsOwnerOffers] = useState<OfferDoc[]>([]);
  const [fsTenantLeases, setFsTenantLeases] = useState<LeaseDoc[]>([]);
  const [fsOwnerLeases, setFsOwnerLeases] = useState<LeaseDoc[]>([]);
  const [fsRoommateLeases, setFsRoommateLeases] = useState<LeaseDoc[]>([]);
  const [fsInviteLeases, setFsInviteLeases] = useState<LeaseDoc[]>([]);
  const [fsInventory, setFsInventory] = useState<InventoryItemDoc[]>([]);
  const [fsFoodItems, setFsFoodItems] = useState<InventoryItemDoc[]>([]);

  // Data Firestore Fase 4
  const [fsBankAccount, setFsBankAccount] = useState<BankAccountDoc | null>(null);
  const [fsLoans, setFsLoans] = useState<LoanDoc[]>([]);
  const [fsBusinesses, setFsBusinesses] = useState<BusinessDoc[]>([]);
  const [fsStockByBiz, setFsStockByBiz] = useState<Record<string, BusinessStockDoc[]>>({});
  const [fsEmployeesByBiz, setFsEmployeesByBiz] = useState<Record<string, BusinessEmployeeDoc[]>>({});
  const [fsReportsByBiz, setFsReportsByBiz] = useState<Record<string, BusinessDailyReportDoc[]>>({});
  const [fsBusinessJobPosts, setFsBusinessJobPosts] = useState<BusinessJobPostDoc[]>([]);
  const [fsAuctions, setFsAuctions] = useState<AuctionDoc[]>([]);
  const [fsMarketStats, setFsMarketStats] = useState<MarketStatDoc[]>(getDefaultMarketStats);
  const [fsTreasury, setFsTreasury] = useState<TreasuryStateDoc>(getDefaultTreasuryState);

  // Data Firestore Fase 6
  const [fsCrimeRecords, setFsCrimeRecords] = useState<CrimeRecordDoc[]>([]);
  const [fsPoliceCrimeRecords, setFsPoliceCrimeRecords] = useState<CrimeRecordDoc[]>([]);
  const [fsPoliceActions, setFsPoliceActions] = useState<PoliceActionDoc[]>([]);
  const [fsSentence, setFsSentence] = useState<SentenceDoc | null>(null);
  const [fsActiveSentences, setFsActiveSentences] = useState<SentenceDoc[]>([]);
  const [fsSecurityInstalls, setFsSecurityInstalls] = useState<SecurityInstallDoc[]>([]);
  const [fsInsurancePolicies, setFsInsurancePolicies] = useState<InsurancePolicyDoc[]>([]);
  const [fsInsuranceClaims, setFsInsuranceClaims] = useState<InsuranceClaimDoc[]>([]);
  const [fsQuestTemplates, setFsQuestTemplates] = useState<QuestTemplateDoc[]>([]);
  const [fsQuestLogs, setFsQuestLogs] = useState<PlayerQuestLogDoc[]>([]);
  const [fsMortgages, setFsMortgages] = useState<MortgageDoc[]>([]);
  const [fsLandPlots, setFsLandPlots] = useState<LandPlotDoc[]>([]);
  const [fsPublicConstructions, setFsPublicConstructions] = useState<ConstructionDoc[]>([]);
  const [fsOwnedConstructions, setFsOwnedConstructions] = useState<ConstructionDoc[]>([]);
  const [fsRenovations, setFsRenovations] = useState<RenovationDoc[]>([]);
  const [fsAgentClients, setFsAgentClients] = useState<AgentClientRequestDoc[]>([]);
  const [fsDevProjects, setFsDevProjects] = useState<DevelopmentProjectDoc[]>([]);
  const [fsVehicles, setFsVehicles] = useState<VehicleDoc[]>([]);
  const [fsVehicleTestDrive, setFsVehicleTestDrive] = useState<VehicleTestDriveDoc | null>(null);
  const [fsDriverLicense, setFsDriverLicense] = useState<DriverLicenseDoc | null>(null);
  const [fsVehicleLeases, setFsVehicleLeases] = useState<VehicleLeaseDoc[]>([]);
  const [fsVehicleListings, setFsVehicleListings] = useState<VehicleListingDoc[]>([]);
  const [fsFriends, setFsFriends] = useState<FriendDoc[]>([]);
  const [fsIncomingRequests, setFsIncomingRequests] = useState<FriendRequestDoc[]>([]);
  const [fsOutgoingRequests, setFsOutgoingRequests] = useState<FriendRequestDoc[]>([]);
  const [fsBlockedPlayers, setFsBlockedPlayers] = useState<BlockedPlayerDoc[]>([]);
  const [fsDmThreads, setFsDmThreads] = useState<DmThreadDoc[]>([]);
  const [fsGroupMemberships, setFsGroupMemberships] = useState<GroupMemberDoc[]>([]);
  const [fsP2pInInvoices, setFsP2pInInvoices] = useState<P2pInvoiceDoc[]>([]);
  const [fsP2pOutInvoices, setFsP2pOutInvoices] = useState<P2pInvoiceDoc[]>([]);
  const [fsP2pSplitBills, setFsP2pSplitBills] = useState<P2pSplitBillDoc[]>([]);
  const [fsP2pInGifts, setFsP2pInGifts] = useState<P2pGiftDoc[]>([]);
  const [fsP2pOutGifts, setFsP2pOutGifts] = useState<P2pGiftDoc[]>([]);
  const [fsP2pTrades, setFsP2pTrades] = useState<P2pTradeDoc[]>([]);
  const [fsP2pLoans, setFsP2pLoans] = useState<P2pLoanDoc[]>([]);
  const [fsP2pOpenGigs, setFsP2pOpenGigs] = useState<PlayerGigDoc[]>([]);
  const [fsP2pPosterGigs, setFsP2pPosterGigs] = useState<PlayerGigDoc[]>([]);
  const [fsP2pWorkerGigs, setFsP2pWorkerGigs] = useState<PlayerGigDoc[]>([]);
  const [fsBusinessPartnerships, setFsBusinessPartnerships] = useState<BusinessPartnershipDoc[]>([]);
  const [fsGroupSavings, setFsGroupSavings] = useState<GroupSavingDoc[]>([]);

  const [gameConfig, setGameConfig] = useState<GameConfigDoc>(DEFAULT_GAME_CONFIG);
  const [phase2Config, setPhase2Config] = useState<Phase2BundleConfig>(getDefaultPhase2Config);
  const [phase4Config, setPhase4Config] = useState<Phase4BundleConfig>(getDefaultPhase4Config);
  const [phase6Config, setPhase6Config] = useState<Phase6BundleConfig>(getDefaultPhase6Config);
  const [localBubbleState, setLocalBubbleState] = useState<{ text: string; seq: number } | null>(
    null
  );
  const localBubble = localBubbleState?.text ?? null;
  const triggerLocalBubble = useCallback((text: string) => {
    const clean = censorProfanity(text.trim());
    if (!clean) return;
    setLocalBubbleState((prev) => ({ text: clean, seq: (prev?.seq ?? 0) + 1 }));
  }, []);
  const [npcBubbleMap, setNpcBubbleMap] = useState<
    Record<string, { text: string; expiresAtMs: number }>
  >({});
  const triggerNpcBubble = useCallback((npcId: string, text: string) => {
    const clean = text.trim();
    if (!npcId || !clean) return;
    setNpcBubbleMap((prev) => ({
      ...prev,
      [npcId]: { text: clean, expiresAtMs: Date.now() + 10_500 },
    }));
  }, []);
  const [nearbyNpc, setNearbyNpc] = useState<ClientDeterministicNpcPose | null>(null);
  const [trafficHitFlash, setTrafficHitFlash] = useState(false);
  const [hospitalRescueModal, setHospitalRescueModal] = useState<{
    reason: string;
    cashPaid: number;
    billedAmount: number;
    totalFee: number;
  } | null>(null);
  const faintRescueInFlightRef = useRef(false);
  const trafficHitInFlightRef = useRef(false);
  const trafficHitFlashTimerRef = useRef<number | null>(null);

  const [worldReady, setWorldReady] = useState(false);
  const [quality, setQuality] = useState<GraphicsQuality>(
    () => loadSavedGraphicsQuality() ?? detectDefaultGraphicsQuality()
  );
  const handleChangeQuality = useCallback((next: GraphicsQuality) => {
    setQuality(next);
    saveGraphicsQuality(next);
  }, []);
  const [weatherMode, setWeatherMode] = useState<WeatherSetting>(() => {
    try {
      const saved = window.localStorage.getItem('cicalengka_weather_mode');
      if (saved === 'auto' || saved === 'cerah' || saved === 'gerimis' || saved === 'hujan_deras') {
        return saved;
      }
    } catch {
      // Abaikan kegagalan storage
    }
    return 'auto';
  });
  const handleChangeWeatherMode = useCallback((next: WeatherSetting) => {
    setWeatherMode(next);
    try {
      window.localStorage.setItem('cicalengka_weather_mode', next);
    } catch {
      // Abaikan kegagalan storage
    }
  }, []);
  const [workHintsEnabled, setWorkHintsEnabled] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('cicalengka_work_hints') !== '0';
    } catch {
      return true;
    }
  });
  const handleChangeWorkHints = useCallback((enabled: boolean) => {
    setWorkHintsEnabled(enabled);
    try {
      window.localStorage.setItem('cicalengka_work_hints', enabled ? '1' : '0');
    } catch {
      // Abaikan kegagalan storage
    }
  }, []);
  const [textSizeMode, setTextSizeMode] = useState<TextSizeMode>(() => {
    try {
      return window.localStorage.getItem('cicalengka_text_size') === 'large' ? 'large' : 'normal';
    } catch {
      return 'normal';
    }
  });
  const handleChangeTextSize = useCallback((mode: TextSizeMode) => {
    setTextSizeMode(mode);
    try {
      window.localStorage.setItem('cicalengka_text_size', mode);
    } catch {
      // Abaikan kegagalan storage
    }
  }, []);
  const [highContrastMode, setHighContrastMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('cicalengka_high_contrast') === '1';
    } catch {
      return false;
    }
  });
  const handleChangeHighContrast = useCallback((enabled: boolean) => {
    setHighContrastMode(enabled);
    try {
      window.localStorage.setItem('cicalengka_high_contrast', enabled ? '1' : '0');
    } catch {
      // Abaikan kegagalan storage
    }
  }, []);
  const [largeTouchControls, setLargeTouchControls] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('cicalengka_large_touch') === '1';
    } catch {
      return false;
    }
  });
  const handleChangeLargeTouch = useCallback((enabled: boolean) => {
    setLargeTouchControls(enabled);
    try {
      window.localStorage.setItem('cicalengka_large_touch', enabled ? '1' : '0');
    } catch {
      // Abaikan kegagalan storage
    }
  }, []);
  const worldMusicRef = useRef<WorldMusicController | null>(null);
  const [musicEnabled, setMusicEnabled] = useState<boolean>(() => loadWorldMusicEnabled());
  const [musicVolume, setMusicVolume] = useState<number>(() => loadWorldMusicVolume());
  const [musicTheme, setMusicTheme] = useState<WorldMusicThemeMode>(() => loadWorldMusicTheme());
  const handleChangeMusicEnabled = useCallback((enabled: boolean) => {
    setMusicEnabled(enabled);
    saveWorldMusicEnabled(enabled);
    if (enabled) {
      worldMusicRef.current?.unlockNow();
    }
  }, []);
  const handleToggleMusic = useCallback(() => {
    setMusicEnabled((prev) => {
      const next = !prev;
      saveWorldMusicEnabled(next);
      if (next) {
        worldMusicRef.current?.unlockNow();
      }
      return next;
    });
  }, []);
  const handleChangeMusicVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, Math.round(vol * 100) / 100));
    setMusicVolume(clamped);
    saveWorldMusicVolume(clamped);
    if (clamped > 0) {
      worldMusicRef.current?.unlockNow();
    }
  }, []);
  const handleChangeMusicTheme = useCallback((theme: WorldMusicThemeMode) => {
    setMusicTheme(theme);
    saveWorldMusicTheme(theme);
    worldMusicRef.current?.unlockNow();
  }, []);
  const [nearbyActions, setNearbyActions] = useState<NearbyInteractAction[]>([]);
  const nearbyTarget: NearbyInteractTarget = nearbyActions[0]?.target ?? null;
  const lastActionTriggerAtRef = useRef(0);

  // Modals Fase 1 & 2
  const [warungOpen, setWarungOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [jobsOpen, setJobsOpen] = useState(false);
  const [highlightJobId, setHighlightJobId] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileTab, setProfileTab] = useState<'profile' | 'bills' | 'tx'>('profile');
  const [livingNeedsOpen, setLivingNeedsOpen] = useState(false);
  const [clinicOpen, setClinicOpen] = useState(false);
  const [selectedClinicId, setSelectedClinicId] = useState<string | null>(null);
  const [courseOpen, setCourseOpen] = useState(false);
  const [wellnessGameMode, setWellnessGameMode] = useState<WellnessGameMode | null>(null);
  const [trainOpen, setTrainOpen] = useState(false);
  const [trainPreselectZone, setTrainPreselectZone] = useState<ZoneId | null>(null);
  const [offscreenIndicator, setOffscreenIndicator] = useState<OffscreenTargetIndicator | null>(null);

  // Modals Fase 3
  const [houseSearchOpen, setHouseSearchOpen] = useState(false);
  const [myPropertyOpen, setMyPropertyOpen] = useState(false);
  const [offersOpen, setOffersOpen] = useState(false);
  const [furnitureModal, setFurnitureModal] = useState<{ open: boolean; tab: 'shop' | 'inventory' }>({
    open: false,
    tab: 'shop',
  });
  const [detailPropertyId, setDetailPropertyId] = useState<string | null>(null);
  const [homelessSleepTarget, setHomelessSleepTarget] = useState<{
    mode: 'shelter' | 'emperan';
    spotId?: string;
    label: string;
  } | null>(null);

  // Modals & Session Fase 4
  const [bankModal, setBankModal] = useState<{ open: boolean; mode: 'bank' | 'atm' }>({
    open: false,
    mode: 'bank',
  });
  const [businessModal, setBusinessModal] = useState<{
    open: boolean;
    view: 'manage' | 'create' | 'craft';
    businessId: string | null;
  }>({ open: false, view: 'manage', businessId: null });
  const [shopBusinessId, setShopBusinessId] = useState<string | null>(null);
  const [wholesaleModal, setWholesaleModal] = useState<{ open: boolean; businessId: string | null }>({
    open: false,
    businessId: null,
  });
  const [marketplaceOpen, setMarketplaceOpen] = useState(false);
  const [auctionOpen, setAuctionOpen] = useState(false);
  const [economyOpen, setEconomyOpen] = useState(false);
  const [businessSession, setBusinessSession] = useState<BusinessDoc | null>(null);
  const [buildingInteriorSession, setBuildingInteriorSession] =
    useState<BuildingInteriorSessionProps | null>(null);
  const exitedRoomIdRef = useRef<string | null>(null);
  const initialBuildingRestoreUidRef = useRef<string | null>(null);
  const entryGuardRef = useRef<EntryFlowGuard>(new EntryFlowGuard());
  const [isEntering, setIsEntering] = useState(false);
  const sceneLoadingTokenRef = useRef(0);
  const sceneLoadingTimersRef = useRef<number[]>([]);
  const [sceneLoading, setSceneLoading] = useState<SceneLoadingState>({
    active: false,
    kind: 'generic',
    title: '',
    subtitle: '',
    progress: 0,
  });

  // State WorkSystem Embodied 3D (Step 4)
  const [fsWorkSession, setFsWorkSession] = useState<WorkSessionDoc | null>(null);
  const [fsWorkplace, setFsWorkplace] = useState<WorkplaceDoc | null>(null);
  const [carriedWorkObject, setCarriedWorkObject] = useState<CarriedWorkObject | null>(null);
  const [workPayslipOpen, setWorkPayslipOpen] = useState(false);
  const [workPayslipClaimResult, setWorkPayslipClaimResult] = useState<WorkPayslipClaimResult | null>(null);
  const [workBusy, setWorkBusy] = useState(false);
  const [minimarketPosState, setMinimarketPosState] = useState<{
    open: boolean;
    mode: 'pos' | 'drawer';
    unitKey: string | null;
    unitIndex: number;
    openedAtMs: number;
  } | null>(null);
  const [lapakScaleState, setLapakScaleState] = useState<{
    open: boolean;
    unitKey: string | null;
    unitIndex: number;
    openedAtMs: number;
  } | null>(null);
  const [produksiPanelState, setProduksiPanelState] = useState<{
    open: boolean;
    mode: 'operate' | 'qc';
    machineId: ProduksiMachineId;
    openedAtMs: number;
  } | null>(null);
  const [guruPanelState, setGuruPanelState] = useState<{
    open: boolean;
    mode: 'board' | 'desk' | 'grading';
    deskId: GuruDeskId | null;
    openedAtMs: number;
  } | null>(null);
  const [rutePanelState, setRutePanelState] = useState<{
    open: boolean;
    mode: RutePanelMode;
    stop: RuteBatchStop | null;
    openedAtMs: number;
  } | null>(null);
  const [ruteProximity, setRuteProximity] = useState<RuteProximityState>({
    arrivedStop: null,
    nearDepotStationId: null,
    vehicleValid: true,
  });
  const [polisiPanelState, setPolisiPanelState] = useState<{
    open: boolean;
    mode: PolisiPanelMode;
    openedAtMs: number;
  } | null>(null);
  const [propertiPanelState, setPropertiPanelState] = useState<{
    open: boolean;
    mode: PropertiPanelMode;
    openedAtMs: number;
  } | null>(null);
  const [fieldProximity, setFieldProximity] = useState<FieldProximityState>({
    kind: null,
    label: '',
    x: 0,
    z: 0,
  });

  // Modals Fase 6
  const [lawOpen, setLawOpen] = useState(false);
  const [policeOpen, setPoliceOpen] = useState(false);
  const [npcDialogId, setNpcDialogId] = useState<string | null>(null);
  const [questsOpen, setQuestsOpen] = useState(false);
  const [mortgageSecurityModal, setMortgageSecurityModal] = useState<{
    open: boolean;
    tab: 'mortgage' | 'security' | 'insurance';
  }>({ open: false, tab: 'mortgage' });
  const [landConstructionModal, setLandConstructionModal] = useState<{
    open: boolean;
    tab: 'land' | 'build' | 'active';
    plotId: string | null;
  }>({ open: false, tab: 'land', plotId: null });
  const [agentDeveloperModal, setAgentDeveloperModal] = useState<{
    open: boolean;
    tab: 'agent' | 'developer' | 'furniture_sets';
  }>({ open: false, tab: 'agent' });

  // Modals Sistem Kendaraan
  const [dealerModal, setDealerModal] = useState<{ open: boolean; dealerId: string | null }>({
    open: false,
    dealerId: null,
  });
  const [spbuOpen, setSpbuOpen] = useState(false);
  const [workshopModal, setWorkshopModal] = useState<{ open: boolean; businessId: string | null }>({
    open: false,
    businessId: null,
  });
  const [samsatSimOpen, setSamsatSimOpen] = useState(false);
  const [garageOpen, setGarageOpen] = useState(false);

  // Arena Minigames Multiplayer (Futsal, Basket, Balap Motor)
  const [minigameLobby, setMinigameLobby] = useState<{ open: boolean; venueId: string | null }>({
    open: false,
    venueId: null,
  });
  const [minigameHighFreq, setMinigameHighFreq] = useState(false);
  const [minigamePrimaryNonce, setMinigamePrimaryNonce] = useState(0);
  const [minigameSecondaryNonce, setMinigameSecondaryNonce] = useState(0);
  const [minigameControlsState, setMinigameControlsState] = useState<MinigameActionControls>({
    shotMeter: 0.5,
    isAimingBasket: false,
    isCarryingBall: false,
    canSteal: false,
    raceNextLabel: '',
  });

  // HP Pintar Dalam Game (Step 5 & 6)
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [phoneInitialApp, setPhoneInitialApp] = useState<PhoneAppScreen>('home');
  const [phoneTargetChat, setPhoneTargetChat] = useState<ActivePhoneChatTarget | null>(null);
  const [phoneP2pTarget, setPhoneP2pTarget] = useState<ActivePhoneP2pTarget | null>(null);
  const [phoneOjekPangkalanId, setPhoneOjekPangkalanId] = useState<string | null>(null);
  const [phoneNotifPrefVersion, setPhoneNotifPrefVersion] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatUnreadCount, setChatUnreadCount] = useState(0);
  const [nearbyPlayers, setNearbyPlayers] = useState<NearbyPlayerInfo[]>([]);
  const [preferredNearbyUid, setPreferredNearbyUid] = useState<string | null>(null);
  const [chatFocusNonce, setChatFocusNonce] = useState(0);
  const [pendingQuickLocalMessage, setPendingQuickLocalMessage] = useState<{
    text: string;
    seq: number;
  } | null>(null);
  const nearbyPlayersRef = useRef<NearbyPlayerInfo[]>([]);
  const nearbyPlayersSigRef = useRef('');
  const [minimapVisible, setMinimapVisible] = useState(
    () => typeof window === 'undefined' || window.innerWidth >= 768
  );
  const [worldMapOpen, setWorldMapOpen] = useState(false);

  // Sistem Kamera 6 Mode & Mode Amati NPC (Step 8)
  const [cameraMode, setCameraMode] = useState<CameraModeId>(() => loadSavedCameraMode());
  const [observeTarget, setObserveTarget] = useState<ObserveTargetChoice | null>(null);
  const [observeDrawerOpen, setObserveDrawerOpen] = useState(false);
  const [observeSnapshotTick, setObserveSnapshotTick] = useState(0);
  const npcWorldPosMapRef = useRef<Record<string, NpcWorldPositionEntry>>({});
  const npcTrafficPosMapRef = useRef<Record<string, NpcTrafficPositionEntry>>({});
  const ojekAutoCompletingRef = useRef<Record<string, boolean>>({});

  const [actionBusy, setActionBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // State Interior & Mode Dekorasi (Bagian 7)
  const [interiorState, setInteriorState] = useState<{
    property: PropertyDoc;
    mode: 'resident' | 'preview';
  } | null>(null);
  const [decorationMode, setDecorationMode] = useState(false);
  const [draftFurniture, setDraftFurniture] = useState<FurniturePlacement[]>([]);
  const [selectedFurnitureId, setSelectedFurnitureId] = useState<string | null>(null);
  const [pendingFurnitureId, setPendingFurnitureId] = useState<string | null>(null);
  const [pendingRotation, setPendingRotation] = useState<0 | 90 | 180 | 270>(0);
  const [hoverCell, setHoverCell] = useState<{ gx: number; gz: number } | null>(null);
  const [savingDecoration, setSavingDecoration] = useState(false);

  const inputRef = useRef<PlayerInputState>({
    moveX: 0,
    moveY: 0,
    camDeltaYaw: 0,
    camDeltaPitch: 0,
  });
  const cameraOrbitRef = useRef<CameraOrbitState>({
    yaw: 0,
    pitch: 0.42,
    distance: 8.5,
  });
  const droneControlRef = useRef<DroneCameraState>({
    targetX: 0,
    targetZ: 0,
    altitude: 38,
    yaw: 0.45,
    pitch: 0.72,
    autoOrbit: false,
    goalX: null,
    goalZ: null,
    goalAltitude: null,
    goalPitch: null,
    goalYaw: null,
  });
  const [droneMode, setDroneMode] = useState(false);
  const [droneAutoOrbit, setDroneAutoOrbit] = useState(false);
  const [dronePresetId, setDronePresetId] = useState<string | null>('overview');
  const [droneTelemetry, setDroneTelemetry] = useState<DroneTelemetry>({
    altitude: 38,
    x: 0,
    z: 0,
    pitchDeg: 41,
  });
  const playerPosRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 1, -42));
  const playerYawRef = useRef<number>(0);
  const vehicleHeadingRef = useRef<number>(0);
  const vehicleSpeedRef = useRef<number>(0);
  const [drivingTelemetry, setDrivingTelemetry] = useState<DrivingTelemetrySnapshot | null>(null);
  const [motorCompanion, setMotorCompanion] = useState<MotorCompanionRider | null>(null);
  const [motorCompanionBubble, setMotorCompanionBubble] = useState<string | null>(null);
  const [vehicleHornNonce, setVehicleHornNonce] = useState(0);
  const [vehicleDismountNonce, setVehicleDismountNonce] = useState(0);
  const [vehicleHeadlightsManual, setVehicleHeadlightsManual] = useState<boolean | null>(null);
  const [vehicleTurnSignal, setVehicleTurnSignal] = useState<TurnSignalMode>('off');
  const syncedUidRef = useRef<string | null>(null);
  const autoWokeSleepRef = useRef<number | null>(null);
  const [sleepSummaryModal, setSleepSummaryModal] = useState<SleepResultInfo | null>(null);
  const lastFaintedCountRef = useRef<number | null>(null);
  const lastZoneRef = useRef<string | null>(null);
  const crossZoneInFlightRef = useRef(false);
  const lastCrossZoneAtRef = useRef(0);
  const [driveInitialSpeedMps, setDriveInitialSpeedMps] = useState(0);
  const crossZoneDriveCarryRef = useRef<{
    vehicleId: string;
    fuelRemaining: number;
    condition: number;
    distanceKm: number;
    offroadKm: number;
    crashDamage: number;
  } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!localBubbleState) return;
    const t = window.setTimeout(() => setLocalBubbleState(null), 9000);
    return () => window.clearTimeout(t);
  }, [localBubbleState]);

  useEffect(() => {
    if (!motorCompanionBubble) return;
    const t = window.setTimeout(() => setMotorCompanionBubble(null), 5000);
    return () => window.clearTimeout(t);
  }, [motorCompanionBubble]);

  useEffect(() => {
    const entries = Object.entries(npcBubbleMap);
    if (entries.length === 0) return;
    const now = Date.now();
    const earliestExpiry = entries.reduce(
      (min, [, val]) => Math.min(min, val.expiresAtMs),
      Infinity
    );
    const delay = Math.max(80, earliestExpiry - now + 20);
    const t = window.setTimeout(() => {
      const cutoff = Date.now();
      setNpcBubbleMap((prev) => {
        let changed = false;
        const next: Record<string, { text: string; expiresAtMs: number }> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (v.expiresAtMs > cutoff) {
            next[k] = v;
          } else {
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, delay);
    return () => window.clearTimeout(t);
  }, [npcBubbleMap]);

  useEffect(() => {
    return () => {
      if (trafficHitFlashTimerRef.current !== null) {
        window.clearTimeout(trafficHitFlashTimerRef.current);
      }
    };
  }, []);

  // Subscribe ke engine simulasi lokal (jika Cloud Functions tidak terjangkau di preview)
  useEffect(() => {
    return localSimulation.subscribe(setSimState);
  }, []);

  // Pantau status autentikasi Firebase & tangani hasil Google Sign-In redirect sebelum merender AuthScreen
  useEffect(() => {
    let active = true;
    const fallbackTimer = window.setTimeout(() => {
      if (!active) return;
      setAuthReady(true);
      setRedirectChecked(true);
    }, 4000);

    void getRedirectResult(auth)
      .then((result) => {
        if (!active) return;
        if (result?.user) {
          setRedirectAuthError(null);
        }
      })
      .catch((err) => {
        if (!active) return;
        clearPendingConsent();
        setRedirectAuthError(mapAuthError(err, loadSavedLocale()));
      })
      .finally(() => {
        if (active) {
          setRedirectChecked(true);
        }
      });

    const unsub = onAuthStateChanged(auth, (u) => {
      window.clearTimeout(fallbackTimer);
      setUser(u);
      setAuthReady(true);
      if (u) {
        setRedirectAuthError(null);
        void syncUserProfile(u).catch(() => {});
        void loadPhase2ConfigCached().then(setPhase2Config);
        void loadPhase4ConfigCached().then(setPhase4Config);
        void loadPhase6ConfigCached().then(setPhase6Config);
        void loadVehicleConfigCached();
      } else {
        localSimulation.reset();
        syncedUidRef.current = null;
        setFsCharacter(null);
        setFsStats(null);
        setFsTransactions([]);
        setFsBills([]);
        setFsOwnedProps([]);
        setFsHomeProp(null);
        setFsListings([]);
        setFsBuyerOffers([]);
        setFsOwnerOffers([]);
        setFsTenantLeases([]);
        setFsOwnerLeases([]);
        setFsRoommateLeases([]);
        setFsInviteLeases([]);
        setFsInventory([]);
        setFsFoodItems([]);
        setFsBankAccount(null);
        setFsLoans([]);
        setFsBusinesses([]);
        setFsStockByBiz({});
        setFsEmployeesByBiz({});
        setFsReportsByBiz({});
        setFsBusinessJobPosts([]);
        setFsAuctions([]);
        setFsMarketStats(getDefaultMarketStats());
        setFsTreasury(getDefaultTreasuryState());
        setFsCrimeRecords([]);
        setFsPoliceCrimeRecords([]);
        setFsPoliceActions([]);
        setFsSentence(null);
        setFsActiveSentences([]);
        setFsSecurityInstalls([]);
        setFsInsurancePolicies([]);
        setFsInsuranceClaims([]);
        setFsQuestTemplates([]);
        setFsQuestLogs([]);
        setFsMortgages([]);
        setFsLandPlots([]);
        setFsPublicConstructions([]);
        setFsOwnedConstructions([]);
        setFsRenovations([]);
        setFsAgentClients([]);
        setFsDevProjects([]);
        setFsVehicles([]);
        setFsVehicleTestDrive(null);
        setFsDriverLicense(null);
        setFsVehicleLeases([]);
        setFsVehicleListings([]);
        setFsFriends([]);
        setFsIncomingRequests([]);
        setFsOutgoingRequests([]);
        setFsBlockedPlayers([]);
        setFsDmThreads([]);
        setFsGroupMemberships([]);
        setPhoneOpen(false);
        setBusinessSession(null);
        setBuildingInteriorSession(null);
        setFsWorkSession(null);
        setFsWorkplace(null);
        setCarriedWorkObject(null);
        setWorkPayslipOpen(false);
        setWorkPayslipClaimResult(null);
        exitedRoomIdRef.current = null;
        initialBuildingRestoreUidRef.current = null;
        entryGuardRef.current.reset();
        setIsEntering(false);
        setCharLoading(false);
        setAccountFlags(null);
        setAccountFlagsLoaded(false);
        setWelcomeMinDone(false);
        setWorldMapOpen(false);
        setArrivalCutsceneActive(false);
        setReplayCutsceneActive(false);
        hadMissingCharUidRef.current = null;
        cutsceneElapsedRef.current = 0;
        setWorldReady(false);
      }
    });
    return () => {
      active = false;
      window.clearTimeout(fallbackTimer);
      unsub();
    };
  }, []);

  // Muat flag intro/consent akun + tahan layar sambutan singkat agar foto & nama Google terbaca jelas
  useEffect(() => {
    if (!user) return;
    let active = true;
    setAccountFlagsLoaded(false);
    setWelcomeMinDone(false);

    const splashDelay = Math.max(0, Math.min(2500, LOGIN_CONFIG.auth.welcomeSplashMs ?? 1200));
    const splashTimer = window.setTimeout(() => {
      if (active) setWelcomeMinDone(true);
    }, splashDelay);

    const flagFallbackTimer = window.setTimeout(() => {
      if (active) setAccountFlagsLoaded(true);
    }, 3200);

    void fetchUserAccountFlags(user.uid)
      .then((flags) => {
        if (!active) return;
        setAccountFlags(flags);
        setAccountFlagsLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        setAccountFlags(null);
        setAccountFlagsLoaded(true);
      });

    return () => {
      active = false;
      window.clearTimeout(splashTimer);
      window.clearTimeout(flagFallbackTimer);
    };
  }, [user]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setCutsceneReducedMotion(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Subscribe dokumen karakter, stats, bills, transactions, config/game, & koleksi Fase 3
  useEffect(() => {
    if (!user) return;
    setCharLoading(true);

    const safeReport = (err: unknown, path: string, op: OperationType = OperationType.GET) => {
      try {
        handleFirestoreError(err, op, path);
      } catch (wrapped) {
        showToast((wrapped as Error).message.slice(0, 140));
      }
    };

    const unsubChar = onSnapshot(
      doc(db, 'characters', user.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as CharacterDoc;
          const fsUpdatedMs = toMillis(data.updatedAt);
          const localSaved = localSimulation.hasSavedState(user.uid);
          if (localSaved && localSaved.charUpdatedAtMs > fsUpdatedMs + 5000) {
            localSimulation.restoreFromStorage(user.uid);
          } else {
            setFsCharacter(data);
            if (data.lastPosition) {
              playerPosRef.current.set(
                data.lastPosition.x,
                data.lastPosition.y,
                data.lastPosition.z
              );
            }
          }
        } else {
          setFsCharacter(null);
          localSimulation.restoreFromStorage(user.uid);
        }
        setCharLoading(false);
      },
      (err) => {
        const restored = localSimulation.restoreFromStorage(user.uid);
        setCharLoading(false);
        if (!restored) {
          safeReport(err, `characters/${user.uid}`, OperationType.GET);
        }
      }
    );

    const unsubStats = onSnapshot(
      doc(db, 'character_stats', user.uid),
      (snap) => {
        setFsStats(snap.exists() ? (snap.data() as CharacterStatsDoc) : null);
      },
      (err) => safeReport(err, `character_stats/${user.uid}`, OperationType.GET)
    );

    const unsubConfig = onSnapshot(
      doc(db, 'config', 'game'),
      (snap) => {
        if (snap.exists()) {
          setGameConfig(snap.data() as GameConfigDoc);
        }
      },
      () => {}
    );

    const unsubTx = onSnapshot(
      query(
        collection(db, 'characters', user.uid, 'transactions'),
        where('uid', '==', user.uid),
        limit(50)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<TransactionDoc, 'id'>) }))
          .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
          .slice(0, 30);
        setFsTransactions(list);
      },
      (err) => safeReport(err, `characters/${user.uid}/transactions`, OperationType.LIST)
    );

    const unsubBills = onSnapshot(
      query(
        collection(db, 'characters', user.uid, 'bills'),
        where('uid', '==', user.uid),
        limit(30)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<BillDoc, 'id'>) }))
          .sort((a, b) => (b.periodIndex || 0) - (a.periodIndex || 0))
          .slice(0, 20);
        setFsBills(list);
      },
      (err) => safeReport(err, `characters/${user.uid}/bills`, OperationType.LIST)
    );

    const unsubOwnedProps = onSnapshot(
      query(collection(db, 'properties'), where('ownerId', '==', user.uid), limit(20)),
      (snap) => {
        setFsOwnedProps(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PropertyDoc, 'id'>) })));
      },
      () => {}
    );

    const unsubListings = onSnapshot(
      query(collection(db, 'property_listings'), where('status', '==', 'active'), limit(40)),
      (snap) => {
        setFsListings(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PropertyListingDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubBuyerOffers = onSnapshot(
      query(collection(db, 'offers'), where('buyerId', '==', user.uid), limit(30)),
      (snap) => {
        setFsBuyerOffers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OfferDoc, 'id'>) })));
      },
      () => {}
    );

    const unsubOwnerOffers = onSnapshot(
      query(collection(db, 'offers'), where('ownerId', '==', user.uid), limit(30)),
      (snap) => {
        setFsOwnerOffers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OfferDoc, 'id'>) })));
      },
      () => {}
    );

    const unsubTenantLeases = onSnapshot(
      query(collection(db, 'leases'), where('tenantId', '==', user.uid), limit(10)),
      (snap) => {
        setFsTenantLeases(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LeaseDoc, 'id'>) })));
      },
      () => {}
    );

    const unsubOwnerLeases = onSnapshot(
      query(collection(db, 'leases'), where('ownerId', '==', user.uid), limit(20)),
      (snap) => {
        setFsOwnerLeases(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LeaseDoc, 'id'>) })));
      },
      () => {}
    );

    const unsubRoommateLeases = onSnapshot(
      query(collection(db, 'leases'), where('roommateIds', 'array-contains', user.uid), limit(10)),
      (snap) => {
        setFsRoommateLeases(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LeaseDoc, 'id'>) })));
      },
      () => {}
    );

    const unsubInviteLeases = onSnapshot(
      query(collection(db, 'leases'), where('pendingInviteUids', 'array-contains', user.uid), limit(10)),
      (snap) => {
        setFsInviteLeases(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LeaseDoc, 'id'>) })));
      },
      () => {}
    );

    const unsubInv = onSnapshot(
      query(
        collection(db, 'characters', user.uid, 'inventory'),
        where('uid', '==', user.uid),
        limit(50)
      ),
      (snap) => {
        setFsInventory(
          snap.docs.map((d) => {
            const raw = d.data() as Omit<InventoryItemDoc, 'id'> & { qty?: number };
            return {
              id: d.id,
              ...raw,
              quantity: Number(raw.quantity ?? raw.qty ?? 0),
            };
          })
        );
      },
      () => {}
    );

    const unsubLegacyFood = onSnapshot(
      query(collection(db, 'items'), where('uid', '==', user.uid), limit(20)),
      (snap) => {
        setFsFoodItems(
          snap.docs.map((d) => {
            const raw = d.data() as { itemId?: string; name?: string; quantity?: number; updatedAt?: unknown };
            return {
              id: d.id,
              uid: user.uid,
              itemId: String(raw.itemId || d.id),
              category: 'food' as const,
              name: String(raw.name || raw.itemId || 'Makanan'),
              quantity: Number(raw.quantity || 0),
              updatedAtMs: toMillis(raw.updatedAt),
            };
          })
        );
      },
      () => {}
    );

    // Listener koleksi Fase 4 (Bank, Pinjaman, Bisnis, Lelang, Market Stats, Treasury)
    const unsubBank = onSnapshot(
      doc(db, 'accounts', user.uid),
      (snap) => {
        setFsBankAccount(snap.exists() ? (snap.data() as BankAccountDoc) : null);
      },
      () => {}
    );

    const unsubLoans = onSnapshot(
      query(collection(db, 'loans'), where('borrowerId', '==', user.uid), limit(15)),
      (snap) => {
        setFsLoans(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LoanDoc, 'id'>) })));
      },
      () => {}
    );

    const unsubBusinesses = onSnapshot(
      query(collection(db, 'businesses'), where('status', '==', 'active'), limit(40)),
      (snap) => {
        setFsBusinesses(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BusinessDoc, 'id'>) })));
      },
      () => {}
    );

    const unsubAuctions = onSnapshot(
      query(collection(db, 'auctions'), where('status', 'in', ['active', 'settled']), limit(30)),
      (snap) => {
        setFsAuctions(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<AuctionDoc, 'id'>) }))
            .sort((a, b) => a.endsAtMs - b.endsAtMs)
        );
      },
      () => {}
    );

    const unsubJobPosts = onSnapshot(
      query(collection(db, 'business_job_posts'), where('status', '==', 'open'), limit(20)),
      (snap) => {
        setFsBusinessJobPosts(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<BusinessJobPostDoc, 'id'>) }))
            .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
        );
      },
      () => {}
    );

    const unsubMarketStats = onSnapshot(
      query(collection(db, 'market_stats'), limit(40)),
      (snap) => {
        if (snap.docs.length > 0) {
          setFsMarketStats(snap.docs.map((d) => d.data() as MarketStatDoc));
        }
      },
      () => {}
    );

    const unsubTreasury = onSnapshot(
      doc(db, 'state', 'treasury'),
      (snap) => {
        if (snap.exists()) {
          setFsTreasury(snap.data() as TreasuryStateDoc);
        }
      },
      () => {}
    );

    // Listener koleksi Fase 6 (Hukum, Tahanan, Keamanan, Asuransi, Quest, KPR, Tanah, Konstruksi, Agen)
    const unsubMyCrimes = onSnapshot(
      query(collection(db, 'crime_records'), where('characterId', '==', user.uid), limit(25)),
      (snap) => {
        setFsCrimeRecords(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<CrimeRecordDoc, 'id'>) }))
            .sort((a, b) => (b.atMs || b.createdAtMs || 0) - (a.atMs || a.createdAtMs || 0))
        );
      },
      () => {}
    );

    const unsubMySentence = onSnapshot(
      doc(db, 'sentences', user.uid),
      (snap) => {
        setFsSentence(snap.exists() ? (snap.data() as SentenceDoc) : null);
      },
      () => {}
    );

    const unsubMyPoliceActions = onSnapshot(
      query(collection(db, 'police_actions'), where('targetId', '==', user.uid), limit(20)),
      (snap) => {
        setFsPoliceActions(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<PoliceActionDoc, 'id'>) }))
            .sort((a, b) => (b.atMs || 0) - (a.atMs || 0))
        );
      },
      () => {}
    );

    const unsubSecurity = onSnapshot(
      query(collection(db, 'security_installs'), where('ownerId', '==', user.uid), limit(20)),
      (snap) => {
        setFsSecurityInstalls(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SecurityInstallDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubInsurance = onSnapshot(
      query(collection(db, 'insurance'), where('ownerId', '==', user.uid), limit(20)),
      (snap) => {
        setFsInsurancePolicies(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InsurancePolicyDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubClaims = onSnapshot(
      query(collection(db, 'insurance_claims'), where('ownerId', '==', user.uid), limit(20)),
      (snap) => {
        setFsInsuranceClaims(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InsuranceClaimDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubQuests = onSnapshot(
      query(collection(db, 'quests'), where('active', '==', true), limit(25)),
      (snap) => {
        setFsQuestTemplates(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuestTemplateDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubQuestLogs = onSnapshot(
      query(
        collection(db, 'characters', user.uid, 'quest_log'),
        where('uid', '==', user.uid),
        limit(30)
      ),
      (snap) => {
        setFsQuestLogs(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PlayerQuestLogDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubMortgages = onSnapshot(
      query(collection(db, 'mortgages'), where('borrowerId', '==', user.uid), limit(15)),
      (snap) => {
        setFsMortgages(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MortgageDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubLandPlots = onSnapshot(
      query(collection(db, 'land_plots'), limit(30)),
      (snap) => {
        setFsLandPlots(
          snap.docs.map((d) => {
            const raw = d.data() as Omit<LandPlotDoc, 'id'>;
            return {
              id: d.id,
              ...raw,
              imbStatus: raw.imbStatus ?? raw.permitStatus ?? 'none',
              permitStatus: raw.permitStatus ?? raw.imbStatus ?? 'none',
              imbReadyAtMs: raw.imbReadyAtMs ?? raw.permitReadyAtMs ?? null,
              permitReadyAtMs: raw.permitReadyAtMs ?? raw.imbReadyAtMs ?? null,
              builtPropertyId: raw.builtPropertyId ?? raw.propertyId ?? null,
              propertyId: raw.propertyId ?? raw.builtPropertyId ?? null,
            };
          })
        );
      },
      () => {}
    );

    const unsubPublicConstructions = onSnapshot(
      query(collection(db, 'constructions'), where('status', '==', 'active'), limit(25)),
      (snap) => {
        setFsPublicConstructions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ConstructionDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubOwnedConstructions = onSnapshot(
      query(collection(db, 'constructions'), where('ownerId', '==', user.uid), limit(25)),
      (snap) => {
        setFsOwnedConstructions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ConstructionDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubRenovations = onSnapshot(
      query(collection(db, 'renovations'), where('ownerId', '==', user.uid), limit(20)),
      (snap) => {
        setFsRenovations(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RenovationDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubAgentClients = onSnapshot(
      query(collection(db, 'agent_clients'), where('agentId', '==', user.uid), limit(20)),
      (snap) => {
        setFsAgentClients(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AgentClientRequestDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubDevProjects = onSnapshot(
      query(collection(db, 'dev_projects'), where('developerId', '==', user.uid), limit(15)),
      (snap) => {
        setFsDevProjects(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DevelopmentProjectDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubMyVehicles = onSnapshot(
      query(collection(db, 'vehicles'), where('ownerId', '==', user.uid), limit(12)),
      (snap) => {
        setFsVehicles(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VehicleDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubMyTestDrive = onSnapshot(
      doc(db, 'vehicle_test_drives', user.uid),
      (snap) => {
        setFsVehicleTestDrive(snap.exists() ? (snap.data() as VehicleTestDriveDoc) : null);
      },
      () => {}
    );

    const unsubMyLicense = onSnapshot(
      doc(db, 'driver_licenses', user.uid),
      (snap) => {
        setFsDriverLicense(snap.exists() ? (snap.data() as DriverLicenseDoc) : null);
      },
      () => {}
    );

    const unsubMyVehicleLeases = onSnapshot(
      query(collection(db, 'vehicle_leases'), where('borrowerId', '==', user.uid), limit(10)),
      (snap) => {
        setFsVehicleLeases(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VehicleLeaseDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubVehicleListings = onSnapshot(
      query(collection(db, 'vehicle_listings'), where('status', '==', 'active'), limit(30)),
      (snap) => {
        setFsVehicleListings(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VehicleListingDoc, 'id'>) }))
        );
      },
      () => {}
    );

    // Listener Sosial & HP (Teman, Permintaan Teman, Blokir, DM, Grup Obrolan)
    const unsubFriends = onSnapshot(
      query(collection(db, 'friends', user.uid, 'list'), limit(60)),
      (snap) => {
        setFsFriends(snap.docs.map((d) => d.data() as FriendDoc));
      },
      () => {}
    );

    const unsubIncomingReqs = onSnapshot(
      query(collection(db, 'friend_requests'), where('toUid', '==', user.uid), limit(40)),
      (snap) => {
        setFsIncomingRequests(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequestDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubOutgoingReqs = onSnapshot(
      query(collection(db, 'friend_requests'), where('fromUid', '==', user.uid), limit(40)),
      (snap) => {
        setFsOutgoingRequests(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequestDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubBlocks = onSnapshot(
      query(collection(db, 'blocks', user.uid, 'blocked'), limit(60)),
      (snap) => {
        setFsBlockedPlayers(
          snap.docs.map((d) => ({ ...(d.data() as BlockedPlayerDoc), targetUid: d.id }))
        );
      },
      () => {}
    );

    const unsubDmThreads = onSnapshot(
      query(
        collection(db, 'dm_threads'),
        where('memberUids', 'array-contains', user.uid),
        orderBy('updatedAtMs', 'desc'),
        limit(40)
      ),
      (snap) => {
        setFsDmThreads(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DmThreadDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubGroupMemberships = onSnapshot(
      query(
        collectionGroup(db, 'group_members'),
        where('uid', '==', user.uid),
        orderBy('lastMessageAtMs', 'desc'),
        limit(20)
      ),
      (snap) => {
        setFsGroupMemberships(snap.docs.map((d) => d.data() as GroupMemberDoc));
      },
      () => {}
    );

    // Listener Ekonomi P2P (Langkah 6: Tagihan, Patungan, Hadiah, Barter)
    const unsubP2pInInvoices = onSnapshot(
      query(collection(db, 'p2p_invoices'), where('toUid', '==', user.uid), limit(30)),
      (snap) => {
        setFsP2pInInvoices(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<P2pInvoiceDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubP2pOutInvoices = onSnapshot(
      query(collection(db, 'p2p_invoices'), where('fromUid', '==', user.uid), limit(30)),
      (snap) => {
        setFsP2pOutInvoices(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<P2pInvoiceDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubP2pSplits = onSnapshot(
      query(collection(db, 'p2p_split_bills'), where('memberUids', 'array-contains', user.uid), limit(25)),
      (snap) => {
        setFsP2pSplitBills(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<P2pSplitBillDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubP2pInGifts = onSnapshot(
      query(collection(db, 'p2p_gifts'), where('toUid', '==', user.uid), limit(25)),
      (snap) => {
        setFsP2pInGifts(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<P2pGiftDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubP2pOutGifts = onSnapshot(
      query(collection(db, 'p2p_gifts'), where('fromUid', '==', user.uid), limit(25)),
      (snap) => {
        setFsP2pOutGifts(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<P2pGiftDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubP2pTrades = onSnapshot(
      query(collection(db, 'p2p_trades'), where('uids', 'array-contains', user.uid), limit(20)),
      (snap) => {
        setFsP2pTrades(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<P2pTradeDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubP2pLoans = onSnapshot(
      query(
        collection(db, 'p2p_loans'),
        where('uids', 'array-contains', user.uid),
        orderBy('updatedAtMs', 'desc'),
        limit(25)
      ),
      (snap) => {
        setFsP2pLoans(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<P2pLoanDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubOpenGigs = onSnapshot(
      query(
        collection(db, 'gigs'),
        where('status', '==', 'open'),
        orderBy('updatedAtMs', 'desc'),
        limit(25)
      ),
      (snap) => {
        setFsP2pOpenGigs(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PlayerGigDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubPosterGigs = onSnapshot(
      query(
        collection(db, 'gigs'),
        where('posterUid', '==', user.uid),
        orderBy('updatedAtMs', 'desc'),
        limit(20)
      ),
      (snap) => {
        setFsP2pPosterGigs(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PlayerGigDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubWorkerGigs = onSnapshot(
      query(
        collection(db, 'gigs'),
        where('workerUid', '==', user.uid),
        orderBy('updatedAtMs', 'desc'),
        limit(20)
      ),
      (snap) => {
        setFsP2pWorkerGigs(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PlayerGigDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubPartnerships = onSnapshot(
      query(
        collection(db, 'business_partnerships'),
        where('uids', 'array-contains', user.uid),
        orderBy('updatedAtMs', 'desc'),
        limit(25)
      ),
      (snap) => {
        setFsBusinessPartnerships(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BusinessPartnershipDoc, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubGroupSavings = onSnapshot(
      query(
        collection(db, 'group_savings'),
        where('memberUids', 'array-contains', user.uid),
        orderBy('updatedAtMs', 'desc'),
        limit(20)
      ),
      (snap) => {
        setFsGroupSavings(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GroupSavingDoc, 'id'>) }))
        );
      },
      () => {}
    );

    return () => {
      unsubChar();
      unsubStats();
      unsubConfig();
      unsubTx();
      unsubBills();
      unsubOwnedProps();
      unsubListings();
      unsubBuyerOffers();
      unsubOwnerOffers();
      unsubTenantLeases();
      unsubOwnerLeases();
      unsubRoommateLeases();
      unsubInviteLeases();
      unsubInv();
      unsubLegacyFood();
      unsubBank();
      unsubLoans();
      unsubBusinesses();
      unsubAuctions();
      unsubJobPosts();
      unsubMarketStats();
      unsubTreasury();
      unsubMyCrimes();
      unsubMySentence();
      unsubMyPoliceActions();
      unsubSecurity();
      unsubInsurance();
      unsubClaims();
      unsubQuests();
      unsubQuestLogs();
      unsubMortgages();
      unsubLandPlots();
      unsubPublicConstructions();
      unsubOwnedConstructions();
      unsubRenovations();
      unsubAgentClients();
      unsubDevProjects();
      unsubMyVehicles();
      unsubMyTestDrive();
      unsubMyLicense();
      unsubMyVehicleLeases();
      unsubVehicleListings();
      unsubFriends();
      unsubIncomingReqs();
      unsubOutgoingReqs();
      unsubBlocks();
      unsubDmThreads();
      unsubGroupMemberships();
      unsubP2pInInvoices();
      unsubP2pOutInvoices();
      unsubP2pSplits();
      unsubP2pInGifts();
      unsubP2pOutGifts();
      unsubP2pTrades();
      unsubP2pLoans();
      unsubOpenGigs();
      unsubPosterGigs();
      unsubWorkerGigs();
      unsubPartnerships();
      unsubGroupSavings();
    };
  }, [user, showToast]);

  // Listener khusus Polisi aktif (patroli bukti kriminal, sel tahanan & audit Propam)
  const isPoliceJob = fsCharacter?.currentJob?.jobId === 'polisi';
  useEffect(() => {
    if (!user || !isPoliceJob || simState.active) {
      setFsPoliceCrimeRecords([]);
      setFsActiveSentences([]);
      return;
    }

    const uCrimes = onSnapshot(
      query(collection(db, 'crime_records'), limit(30)),
      (snap) => {
        setFsPoliceCrimeRecords(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<CrimeRecordDoc, 'id'>) }))
            .sort((a, b) => (b.atMs || b.createdAtMs || 0) - (a.atMs || a.createdAtMs || 0))
        );
      },
      () => {}
    );

    const uSentences = onSnapshot(
      query(collection(db, 'sentences'), where('status', '==', 'serving'), limit(20)),
      (snap) => {
        setFsActiveSentences(
          snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<SentenceDoc, 'uid'>) }))
        );
      },
      () => {}
    );

    const uActions = onSnapshot(
      query(collection(db, 'police_actions'), limit(25)),
      (snap) => {
        setFsPoliceActions(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<PoliceActionDoc, 'id'>) }))
            .sort((a, b) => (b.atMs || 0) - (a.atMs || 0))
        );
      },
      () => {}
    );

    return () => {
      uCrimes();
      uSentences();
      uActions();
    };
  }, [user, isPoliceJob, simState.active]);

  // Listen properti rumah aktif milik/sewaan user jika tidak dimiliki langsung (untuk sync furnitur/kondisi live)
  useEffect(() => {
    if (!user || !fsCharacter?.currentHomeId || simState.active) {
      setFsHomeProp(null);
      return;
    }
    const propId = fsCharacter.currentHomeId;
    return onSnapshot(
      doc(db, 'properties', propId),
      (snap) => {
        setFsHomeProp(snap.exists() ? ({ id: snap.id, ...(snap.data() as Omit<PropertyDoc, 'id'>) }) : null);
      },
      () => setFsHomeProp(null)
    );
  }, [user, fsCharacter?.currentHomeId, simState.active]);

  // Listen subkoleksi bisnis hanya untuk bisnis milik pemain + toko yang sedang dikunjungi (hemat biaya Firestore)
  const ownedActiveBizIds = useMemo(
    () =>
      fsBusinesses
        .filter((b) => b.ownerId === user?.uid && b.status === 'active')
        .map((b) => b.id),
    [fsBusinesses, user?.uid]
  );

  const watchedBizIdsKey = useMemo(() => {
    const ids = new Set<string>(ownedActiveBizIds);
    if (shopBusinessId) ids.add(shopBusinessId);
    if (businessSession?.id) ids.add(businessSession.id);
    return Array.from(ids).sort().join(',');
  }, [ownedActiveBizIds, shopBusinessId, businessSession?.id]);

  useEffect(() => {
    if (!user || simState.active || !watchedBizIdsKey) return;
    const targetIds = watchedBizIdsKey.split(',').filter(Boolean);
    const unsubs: Array<() => void> = [];

    for (const bizId of targetIds) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'businesses', bizId, 'stock'), limit(40)),
          (snap) => {
            setFsStockByBiz((prev) => ({
              ...prev,
              [bizId]: snap.docs.map((d) => d.data() as BusinessStockDoc),
            }));
          },
          () => {}
        )
      );

      if (ownedActiveBizIds.includes(bizId)) {
        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'businesses', bizId, 'employees'),
              where('ownerId', '==', user.uid),
              limit(20)
            ),
            (snap) => {
              setFsEmployeesByBiz((prev) => ({
                ...prev,
                [bizId]: snap.docs.map((d) => d.data() as BusinessEmployeeDoc),
              }));
            },
            () => {}
          )
        );
        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'businesses', bizId, 'daily_reports'),
              where('ownerId', '==', user.uid),
              limit(14)
            ),
            (snap) => {
              setFsReportsByBiz((prev) => ({
                ...prev,
                [bizId]: snap.docs
                  .map((d) => d.data() as BusinessDailyReportDoc)
                  .sort((a, b) => b.dayKey.localeCompare(a.dayKey)),
              }));
            },
            () => {}
          )
        );
      }
    }

    return () => {
      for (const u of unsubs) u();
    };
  }, [user, simState.active, watchedBizIdsKey, ownedActiveBizIds]);

  // Sinkronkan konteks fallback agar data Firestore terhidrasi mulus jika CF tidak aktif
  useEffect(() => {
    localSimulation.setFallbackContext(fsCharacter, fsStats);
  }, [fsCharacter, fsStats]);

  const character = simState.active ? simState.character : fsCharacter;
  const rawStats = simState.active ? simState.stats : fsStats;
  const transactions = simState.active ? simState.transactions : fsTransactions;
  const bills = simState.active ? simState.bills : fsBills;

  // Tandai intro selesai tanpa memutar cutscene otomatis saat login pertama kali
  useEffect(() => {
    if (!user || charLoading || !accountFlagsLoaded) return;
    if (!character) {
      hadMissingCharUidRef.current = user.uid;
      return;
    }
    if (hadMissingCharUidRef.current === user.uid) {
      hadMissingCharUidRef.current = null;
      saveLocalIntroSeen(user.uid);
      if (!accountFlags?.introSeen) {
        void recordUserIntroState(user.uid, {
          seen: true,
          skipped: true,
          version: CUTSCENES_CONFIG.version,
        }).catch(() => {});
      }
      showToast('Selamat datang di Cicalengka! Gunakan WASD atau joystick kiri untuk menjelajah.');
    }
  }, [accountFlags?.introSeen, accountFlagsLoaded, charLoading, character, showToast, user]);

  const properties = useMemo<PropertyDoc[]>(() => {
    if (simState.active) return simState.properties;
    const map = new Map<string, PropertyDoc>();
    for (const p of INITIAL_PROPERTIES_DATA) map.set(p.id, p);
    for (const p of fsOwnedProps) map.set(p.id, p);
    if (fsHomeProp) map.set(fsHomeProp.id, fsHomeProp);
    return Array.from(map.values());
  }, [simState.active, simState.properties, fsOwnedProps, fsHomeProp]);

  const listings = useMemo<PropertyListingDoc[]>(() => {
    if (simState.active) return simState.listings;
    return fsListings.length > 0 ? fsListings : INITIAL_LISTINGS_DATA;
  }, [simState.active, simState.listings, fsListings]);

  const offers = useMemo<OfferDoc[]>(() => {
    if (simState.active) return simState.offers;
    const map = new Map<string, OfferDoc>();
    for (const o of [...fsBuyerOffers, ...fsOwnerOffers]) map.set(o.id, o);
    return Array.from(map.values());
  }, [simState.active, simState.offers, fsBuyerOffers, fsOwnerOffers]);

  const leases = useMemo<LeaseDoc[]>(() => {
    if (simState.active) return simState.leases;
    const map = new Map<string, LeaseDoc>();
    for (const l of [...fsTenantLeases, ...fsOwnerLeases, ...fsRoommateLeases, ...fsInviteLeases]) {
      map.set(l.id, l);
    }
    return Array.from(map.values());
  }, [simState.active, simState.leases, fsTenantLeases, fsOwnerLeases, fsRoommateLeases, fsInviteLeases]);

  const inventory = useMemo<InventoryItemDoc[]>(() => {
    if (simState.active) return simState.inventory;
    const map = new Map<string, InventoryItemDoc>();
    for (const item of fsFoodItems) {
      if (item.quantity > 0) map.set(`food_${item.itemId}`, item);
    }
    for (const item of fsInventory) {
      if (item.quantity > 0) map.set(`${item.category}_${item.itemId}`, item);
    }
    return Array.from(map.values());
  }, [simState.active, simState.inventory, fsInventory, fsFoodItems]);

  const bankAccount = simState.active ? simState.bankAccount : fsBankAccount;
  const loans = simState.active ? simState.loans : fsLoans;
  const businesses = simState.active ? simState.businesses : fsBusinesses;
  const stockByBiz = simState.active ? simState.businessStock : fsStockByBiz;
  const employeesByBiz = simState.active ? simState.businessEmployees : fsEmployeesByBiz;
  const reportsByBiz = simState.active ? simState.businessReports : fsReportsByBiz;
  const auctions = simState.active ? simState.auctions : fsAuctions;
  const marketStats = simState.active ? simState.marketStats : fsMarketStats;
  const treasury = simState.active ? simState.treasury : fsTreasury;

  // Data gabungan Fase 6 (Server Firestore atau Local Simulation)
  const crimeRecords = useMemo<CrimeRecordDoc[]>(() => {
    if (simState.active) return simState.crimeRecords;
    const map = new Map<string, CrimeRecordDoc>();
    for (const r of [...fsCrimeRecords, ...fsPoliceCrimeRecords]) map.set(r.id, r);
    return Array.from(map.values()).sort(
      (a, b) => (b.atMs || b.createdAtMs || 0) - (a.atMs || a.createdAtMs || 0)
    );
  }, [simState.active, simState.crimeRecords, fsCrimeRecords, fsPoliceCrimeRecords]);

  const policeActions = simState.active ? simState.policeActions : fsPoliceActions;
  const sentence = simState.active ? simState.sentence : fsSentence;
  const activeSentences = useMemo<SentenceDoc[]>(() => {
    if (simState.active) {
      return simState.sentence && simState.sentence.status === 'serving' ? [simState.sentence] : [];
    }
    return fsActiveSentences;
  }, [simState.active, simState.sentence, fsActiveSentences]);
  const securityInstalls = simState.active ? simState.securityInstalls : fsSecurityInstalls;
  const insurancePolicies = simState.active ? simState.insurancePolicies : fsInsurancePolicies;
  const insuranceClaims = simState.active ? simState.insuranceClaims : fsInsuranceClaims;
  const questLogs = simState.active ? simState.questLogs : fsQuestLogs;
  const mortgages = simState.active ? simState.mortgages : fsMortgages;

  const landPlots = useMemo<LandPlotDoc[]>(() => {
    if (simState.active) return simState.landPlots;
    const base = getDefaultLandPlots(phase6Config.land);
    if (fsLandPlots.length === 0) return base;
    const map = new Map<string, LandPlotDoc>();
    for (const p of base) map.set(p.id, p);
    for (const p of fsLandPlots) map.set(p.id, p);
    return Array.from(map.values());
  }, [simState.active, simState.landPlots, phase6Config.land, fsLandPlots]);

  const constructions = useMemo<ConstructionDoc[]>(() => {
    const rawList = simState.active
      ? simState.constructions
      : (() => {
          const map = new Map<string, ConstructionDoc>();
          for (const c of [...fsPublicConstructions, ...fsOwnedConstructions]) map.set(c.id, c);
          return Array.from(map.values());
        })();
    return rawList.map((c) => ({
      ...c,
      blueprintName:
        c.blueprintName || phase6Config.construction.blueprints[c.blueprintId]?.name || c.blueprintId,
    }));
  }, [
    simState.active,
    simState.constructions,
    fsPublicConstructions,
    fsOwnedConstructions,
    phase6Config.construction.blueprints,
  ]);

  const renovations = simState.active ? simState.renovations : fsRenovations;
  const agentClients = simState.active ? simState.agentClients : fsAgentClients;
  const devProjects = simState.active ? simState.devProjects : fsDevProjects;
  const vehicles = simState.active ? simState.vehicles : fsVehicles;
  const vehicleTestDrive = simState.active ? simState.vehicleTestDrive : fsVehicleTestDrive;
  const driverLicense = simState.active ? simState.driverLicense : fsDriverLicense;
  const vehicleLeases = simState.active ? simState.vehicleLeases : fsVehicleLeases;
  const vehicleListings = simState.active ? simState.vehicleListings : fsVehicleListings;

  const friends = simState.active ? simState.friends : fsFriends;
  const friendRequests = useMemo<FriendRequestDoc[]>(() => {
    if (simState.active) return simState.friendRequests;
    const map = new Map<string, FriendRequestDoc>();
    for (const r of [...fsIncomingRequests, ...fsOutgoingRequests]) map.set(r.id, r);
    return Array.from(map.values());
  }, [simState.active, simState.friendRequests, fsIncomingRequests, fsOutgoingRequests]);
  const blockedPlayers = simState.active ? simState.blockedPlayers : fsBlockedPlayers;
  const dmThreads = simState.active ? simState.dmThreads : fsDmThreads;
  const myGroupMemberships = useMemo<GroupMemberDoc[]>(() => {
    if (!simState.active) return fsGroupMemberships;
    const uid = simState.character?.uid;
    if (!uid) return [];
    const list: GroupMemberDoc[] = [];
    for (const members of Object.values(simState.groupMembers)) {
      const mine = members.find((m) => m.uid === uid);
      if (mine) list.push(mine);
    }
    return list.sort((a, b) => (b.lastMessageAtMs || 0) - (a.lastMessageAtMs || 0));
  }, [simState.active, simState.character?.uid, simState.groupMembers, fsGroupMemberships]);

  const p2pInvoices = useMemo<P2pInvoiceDoc[]>(() => {
    if (simState.active) return simState.p2pInvoices;
    const map = new Map<string, P2pInvoiceDoc>();
    for (const inv of [...fsP2pInInvoices, ...fsP2pOutInvoices]) map.set(inv.id, inv);
    return Array.from(map.values()).sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  }, [simState.active, simState.p2pInvoices, fsP2pInInvoices, fsP2pOutInvoices]);

  const p2pSplitBills = useMemo<P2pSplitBillDoc[]>(() => {
    const raw = simState.active ? simState.p2pSplitBills : fsP2pSplitBills;
    return [...raw].sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  }, [simState.active, simState.p2pSplitBills, fsP2pSplitBills]);

  const p2pGifts = useMemo<P2pGiftDoc[]>(() => {
    if (simState.active) return simState.p2pGifts;
    const map = new Map<string, P2pGiftDoc>();
    for (const g of [...fsP2pInGifts, ...fsP2pOutGifts]) map.set(g.id, g);
    return Array.from(map.values()).sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  }, [simState.active, simState.p2pGifts, fsP2pInGifts, fsP2pOutGifts]);

  const p2pTrades = useMemo<P2pTradeDoc[]>(() => {
    const raw = simState.active ? simState.p2pTrades : fsP2pTrades;
    return [...raw].sort(
      (a, b) => (b.updatedAtMs || b.createdAtMs || 0) - (a.updatedAtMs || a.createdAtMs || 0)
    );
  }, [simState.active, simState.p2pTrades, fsP2pTrades]);

  const p2pLoans = useMemo<P2pLoanDoc[]>(() => {
    const raw = simState.active ? simState.p2pLoans : fsP2pLoans;
    return [...raw].sort(
      (a, b) => (b.updatedAtMs || b.createdAtMs || 0) - (a.updatedAtMs || a.createdAtMs || 0)
    );
  }, [simState.active, simState.p2pLoans, fsP2pLoans]);

  const p2pGigs = useMemo<PlayerGigDoc[]>(() => {
    if (simState.active) {
      return [...simState.p2pGigs].sort(
        (a, b) => (b.updatedAtMs || b.createdAtMs || 0) - (a.updatedAtMs || a.createdAtMs || 0)
      );
    }
    const map = new Map<string, PlayerGigDoc>();
    for (const g of [...fsP2pOpenGigs, ...fsP2pPosterGigs, ...fsP2pWorkerGigs]) {
      map.set(g.id, g);
    }
    return Array.from(map.values()).sort(
      (a, b) => (b.updatedAtMs || b.createdAtMs || 0) - (a.updatedAtMs || a.createdAtMs || 0)
    );
  }, [simState.active, simState.p2pGigs, fsP2pOpenGigs, fsP2pPosterGigs, fsP2pWorkerGigs]);

  const businessPartnerships = useMemo<BusinessPartnershipDoc[]>(() => {
    const raw = simState.active ? simState.businessPartnerships : fsBusinessPartnerships;
    return [...raw].sort(
      (a, b) => (b.updatedAtMs || b.createdAtMs || 0) - (a.updatedAtMs || a.createdAtMs || 0)
    );
  }, [simState.active, simState.businessPartnerships, fsBusinessPartnerships]);

  const groupSavings = useMemo<GroupSavingDoc[]>(() => {
    const raw = simState.active ? simState.groupSavings : fsGroupSavings;
    return [...raw].sort(
      (a, b) => (b.updatedAtMs || b.createdAtMs || 0) - (a.updatedAtMs || a.createdAtMs || 0)
    );
  }, [simState.active, simState.groupSavings, fsGroupSavings]);

  const rawWorkSession: WorkSessionDoc | null = useMemo(() => {
    if (!character) return null;
    return simState.active ? simState.workSessions[character.uid] ?? null : fsWorkSession;
  }, [character, fsWorkSession, simState.active, simState.workSessions]);

  const activeWorkSession: WorkSessionDoc | null = useMemo(() => {
    if (!rawWorkSession) return null;
    if (rawWorkSession.status === 'claimed' || rawWorkSession.status === 'abandoned') return null;
    return rawWorkSession;
  }, [rawWorkSession]);

  const activePlayerJobDef = useMemo(() => {
    const jid = character?.currentJob?.jobId;
    if (!jid) return null;
    return phase2Config.jobs.find((j) => j.id === jid) ?? null;
  }, [character?.currentJob?.jobId, phase2Config.jobs]);

  const watchedWorkplaceId: string | null = useMemo(() => {
    if (activeWorkSession?.workplaceId) return activeWorkSession.workplaceId;
    if (buildingInteriorSession) return parseBaseBuildingId(buildingInteriorSession.roomId);
    if (activePlayerJobDef?.workMode === 'embodied' && activePlayerJobDef.workplaceId) {
      return activePlayerJobDef.workplaceId;
    }
    return null;
  }, [activePlayerJobDef, activeWorkSession?.workplaceId, buildingInteriorSession]);

  const activeWorkplace: WorkplaceDoc | null = useMemo(() => {
    if (!watchedWorkplaceId) return null;
    return simState.active ? simState.workplaces[watchedWorkplaceId] ?? null : fsWorkplace;
  }, [fsWorkplace, simState.active, simState.workplaces, watchedWorkplaceId]);

  // Listen real-time workSessions/{uid} dan workplaces/{workplaceId} (saat Firestore aktif)
  useEffect(() => {
    if (!user || simState.active) {
      if (!user) setFsWorkSession(null);
      return;
    }
    return onSnapshot(
      doc(db, 'workSessions', user.uid),
      (snap) => {
        setFsWorkSession(snap.exists() ? (snap.data() as WorkSessionDoc) : null);
      },
      () => {}
    );
  }, [user, simState.active]);

  useEffect(() => {
    if (!user || simState.active || !watchedWorkplaceId) {
      if (!watchedWorkplaceId) setFsWorkplace(null);
      return;
    }
    return onSnapshot(
      doc(db, 'workplaces', watchedWorkplaceId),
      (snap) => {
        setFsWorkplace(snap.exists() ? (snap.data() as WorkplaceDoc) : null);
      },
      () => {}
    );
  }, [user, simState.active, watchedWorkplaceId]);

  // Sinkronisasi awal work state ketika memasuki tempat kerja embodied
  useEffect(() => {
    if (!user || !watchedWorkplaceId) return;
    if (activePlayerJobDef?.workMode !== 'embodied' && !activeWorkSession) return;
    let alive = true;
    void callGetWorkState(watchedWorkplaceId)
      .then((res) => {
        if (!alive || simState.active) return;
        if (res.session) setFsWorkSession(res.session);
        if (res.workplace) setFsWorkplace(res.workplace);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [activePlayerJobDef?.workMode, activeWorkSession, simState.active, user, watchedWorkplaceId]);

  // Lepaskan barang bawaan bila sesi kerja tidak lagi aktif atau pemain keluar dari gedung
  useEffect(() => {
    if (!carriedWorkObject) return;
    if (!activeWorkSession || activeWorkSession.status !== 'working') {
      setCarriedWorkObject(null);
      return;
    }
    if (!buildingInteriorSession && carriedWorkObject.kind !== 'parcel_box') {
      setCarriedWorkObject(null);
    }
  }, [activeWorkSession, buildingInteriorSession, carriedWorkObject]);

  // Sinkronisasi lazy status (pingsan / pemecatan / pengusiran / tagihan baru) saat login
  useEffect(() => {
    if (!character || !rawStats || syncedUidRef.current === character.uid) return;
    syncedUidRef.current = character.uid;
    faintRescueInFlightRef.current = true;
    void callSyncPlayerState()
      .then((res) => {
        if (res.evicted) {
          showToast('Kamu diusir dari kontrak sewa karena menunggak! Furniturmu dipindah ke gudang.');
        } else if (res.fainted) {
          const hp = res.hospitalPos ?? { x: -48, y: 1, z: -16, rotY: 0 };
          playerPosRef.current.set(hp.x, hp.y ?? 1, hp.z);
          setHospitalRescueModal({
            reason: 'Kamu pingsan karena kondisi vital habis dan dievakuasi ke Rumah Sakit.',
            cashPaid: res.cashPaid ?? 0,
            billedAmount: res.billedAmount ?? 0,
            totalFee: res.totalFee ?? ((res.cashPaid ?? 0) + (res.billedAmount ?? 0)),
          });
          showToast(
            (res.billedAmount ?? 0) > 0
              ? `Kamu pingsan & dibawa ke Rumah Sakit! Kekurangan biaya Rp${(res.billedAmount ?? 0).toLocaleString('id-ID')} masuk ke Tagihan.`
              : 'Kamu pingsan & dirawat di Rumah Sakit / Puskesmas Cicalengka.'
          );
        } else if (res.fired) {
          showToast('Pekerjaanmu diberhentikan karena terlalu sering bolos shift.');
        } else if (res.offlineSleepResolved && res.sleepSummary) {
          setSleepSummaryModal(res.sleepSummary);
          const wakeClock =
            typeof res.sleepSummary.completedWorldAtMs === 'number'
              ? getGameClockInfo(res.sleepSummary.completedWorldAtMs, gameConfig)
              : null;
          const wakeClockText = wakeClock
            ? ` Bangun pukul ${wakeClock.formattedTime} (${wakeClock.dayName}, ${wakeClock.phaseLabel}).`
            : '';
          showToast(
            `Kamu tidur ±${res.sleepSummary.sleepGameHours} jam.${wakeClockText} Energi pulih ke ${Math.round(res.sleepSummary.after.energy)}%.`
          );
        }
      })
      .catch(() => {})
      .finally(() => {
        faintRescueInFlightRef.current = false;
      });
    void callGetBills()
      .then((res) => {
        if (Array.isArray(res.bills) && !simState.active) {
          setFsBills(res.bills as BillDoc[]);
        }
      })
      .catch(() => {});
  }, [character, rawStats, showToast, simState.active]);

  useEffect(() => {
    if (!character?.lastPosition) {
      if (!character) {
        lastFaintedCountRef.current = null;
        lastZoneRef.current = null;
      }
      return;
    }
    const faintCount = character.faintedCount ?? 0;
    const zone = character.currentZone || 'cicalengka';
    if (lastFaintedCountRef.current === null || lastZoneRef.current !== zone) {
      lastFaintedCountRef.current = faintCount;
      lastZoneRef.current = zone;
      playerPosRef.current.set(
        character.lastPosition.x,
        character.lastPosition.y,
        character.lastPosition.z
      );
      return;
    }
    if (faintCount > lastFaintedCountRef.current) {
      lastFaintedCountRef.current = faintCount;
      playerPosRef.current.set(
        character.lastPosition.x,
        character.lastPosition.y,
        character.lastPosition.z
      );
    }
  }, [character, character?.currentZone, character?.faintedCount, character?.lastPosition]);

  const syncDrivingVehicleId = useMemo(() => {
    if (
      !character ||
      interiorState ||
      businessSession ||
      buildingInteriorSession ||
      character.activeTrip ||
      character.activeSleep
    ) {
      return null;
    }
    const zoneId = (character.currentZone || 'cicalengka') as ZoneId;
    if (
      vehicleTestDrive &&
      vehicleTestDrive.status === 'active' &&
      Date.now() < vehicleTestDrive.expiresAtMs &&
      (vehicleTestDrive.zone || 'cicalengka') === zoneId
    ) {
      return `td_${character.uid}`;
    }
    const owned = vehicles.find(
      (v) =>
        v.status === 'driving' &&
        v.driverId === character.uid &&
        (v.parkedPos?.zone || 'cicalengka') === zoneId
    );
    return owned?.id ?? null;
  }, [buildingInteriorSession, businessSession, character, interiorState, vehicleTestDrive, vehicles]);

  const syncPassengerVehicleId = useMemo(() => {
    if (
      !character ||
      syncDrivingVehicleId ||
      interiorState ||
      businessSession ||
      buildingInteriorSession ||
      character.activeTrip ||
      character.activeSleep
    ) {
      return null;
    }
    return character.passengerVehicleId ?? null;
  }, [buildingInteriorSession, businessSession, character, interiorState, syncDrivingVehicleId]);

  const {
    tabSessionId,
    serverOffsetMs,
    remotePlayers,
    remoteVehicles,
    rtdbVehiclesMap,
    rtdbVehiclesReady,
    playerAppearances,
    localBubbles,
    localChatHistory,
    onlineCount,
    syncTransform,
    syncVehicleTransform,
    flushWorldPosition,
  } = useMultiplayerSync(character, playerPosRef, interiorState?.property.id ?? null, {
    drivingVehicleId: syncDrivingVehicleId,
    passengerVehicleId: syncPassengerVehicleId,
    interiorRoomId: buildingInteriorSession?.roomId ?? null,
    inBusinessId: businessSession?.id ?? null,
    localBubble,
    localBubbleSeq: localBubbleState?.seq ?? 0,
    highFreqSync: minigameHighFreq,
  });

  const handleWorldSyncTransform = useCallback(
    (x: number, y: number, z: number, rotY: number, anim: PlayerAnimState) => {
      playerYawRef.current = rotY;
      syncTransform(x, y, z, rotY, anim);
    },
    [syncTransform]
  );

  const {
    rooms: minigameRooms,
    activeRoom: activeMinigameRoom,
    claimedRewards: minigameClaimedRewards,
    busy: minigameBusy,
    createRoom: createMinigameRoom,
    startSoloVsNpc: startMinigameSoloVsNpc,
    joinRoom: joinMinigameRoom,
    joinRoomByCode: joinMinigameRoomByCode,
    leaveRoom: leaveMinigameRoom,
    switchTeam: switchMinigameTeam,
    startMatch: startMinigameMatch,
    patchRoom: patchMinigameRoom,
    claimReward: claimMinigameReward,
  } = useMinigameSync({
    character,
    simActive: simState.active,
    simRooms: simState.minigameRooms,
    serverOffsetMs,
    onNotify: showToast,
  });

  const pendingRoomInviteRef = useRef<string | null>(
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('room')?.trim() || null
      : null
  );

  useEffect(() => {
    setMinigameHighFreq(
      Boolean(
        activeMinigameRoom &&
          (activeMinigameRoom.status === 'countdown' || activeMinigameRoom.status === 'playing')
      )
    );
  }, [activeMinigameRoom]);

  const staleDriveCheckedRef = useRef<string | null>(null);
  const stalePassCleanupRef = useRef<string | null>(null);
  const seenOwnRtdbVehicleRef = useRef<Set<string>>(new Set());

  // Catat kendaraan aktif yang sudah benar-benar hadir di RTDB pada sesi tab ini
  useEffect(() => {
    if (!character) {
      staleDriveCheckedRef.current = null;
      stalePassCleanupRef.current = null;
      seenOwnRtdbVehicleRef.current.clear();
      return;
    }
    for (const [vid, rv] of Object.entries(rtdbVehiclesMap)) {
      if (rv.driverId === character.uid) {
        seenOwnRtdbVehicleRef.current.add(vid);
      }
    }
  }, [character, rtdbVehiclesMap]);

  // Pulihkan otomatis sesi mengemudi yang terputus mendadak (onDisconnect sudah menghapus node RTDB)
  useEffect(() => {
    if (!character || !rtdbVehiclesReady || simState.active) return;
    const ownedDriving = vehicles.find(
      (v) => v.status === 'driving' && v.driverId === character.uid
    );
    if (!ownedDriving) return;
    if (staleDriveCheckedRef.current === ownedDriving.id) return;
    if (seenOwnRtdbVehicleRef.current.has(ownedDriving.id)) return;
    if (rtdbVehiclesMap[ownedDriving.id]) return;

    const timer = window.setTimeout(() => {
      if (staleDriveCheckedRef.current === ownedDriving.id) return;
      if (seenOwnRtdbVehicleRef.current.has(ownedDriving.id)) return;
      if (rtdbVehiclesMap[ownedDriving.id]) return;
      const ageMs = Date.now() + serverOffsetMs - (ownedDriving.updatedAtMs || 0);
      if (ageMs < 4000) return;

      staleDriveCheckedRef.current = ownedDriving.id;
      const saved = loadLocalLastDrivePos(character.uid);
      const expectedZone = (ownedDriving.parkedPos?.zone || character.currentZone || 'cicalengka') as ZoneId;
      const useSaved = Boolean(
        saved &&
          saved.vehicleId === ownedDriving.id &&
          (!saved.zone || saved.zone === expectedZone)
      );
      void callParkVehicle({
        vehicleId: ownedDriving.id,
        x: useSaved ? saved!.x : ownedDriving.parkedPos?.x ?? 0,
        y: 0,
        z: useSaved ? saved!.z : ownedDriving.parkedPos?.z ?? -20,
        rotY: useSaved ? saved!.rotY : ownedDriving.parkedPos?.rotY ?? 0,
        distanceKm: useSaved ? saved!.distanceKm : 0,
      })
        .then(() => {
          clearLocalLastDrivePos(character.uid);
          showToast('Sesi berkendara sebelumnya terputus — kendaraan diparkir otomatis.');
        })
        .catch(() => {});
    }, 1800);

    return () => window.clearTimeout(timer);
  }, [character, rtdbVehiclesMap, rtdbVehiclesReady, serverOffsetMs, showToast, simState.active, vehicles]);

  // Turunkan penumpang otomatis jika pengemudi sudah memarkir / disconnect dari RTDB
  useEffect(() => {
    if (!character || !rtdbVehiclesReady || simState.active) {
      stalePassCleanupRef.current = null;
      return;
    }
    const pVid = character.passengerVehicleId;
    if (!pVid) {
      stalePassCleanupRef.current = null;
      return;
    }
    const rv = rtdbVehiclesMap[pVid];
    const stillSeated = Boolean(rv && rv.passengers && rv.passengers[character.uid]);
    if (stillSeated) {
      stalePassCleanupRef.current = null;
      return;
    }
    if (stalePassCleanupRef.current === pVid) return;

    const timer = window.setTimeout(() => {
      const latestRv = rtdbVehiclesMap[pVid];
      if (latestRv && latestRv.passengers && latestRv.passengers[character.uid]) return;
      stalePassCleanupRef.current = pVid;
      void callDismountVehicle({ vehicleId: pVid })
        .then(() => {
          showToast('Perjalanan penumpang selesai — kendaraan telah berhenti / diparkir.');
        })
        .catch(() => {});
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [character, rtdbVehiclesMap, rtdbVehiclesReady, showToast, simState.active]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const serverNow = nowTick + serverOffsetMs;
  const personalWorldOffsetMs = serverOffsetMs + Number(character?.gameTimeOffsetMs || 0);
  const personalNow = nowTick + personalWorldOffsetMs;
  const clock = getGameClockInfo(personalNow, gameConfig);
  const realClock = getPerpetualDayClockInfo(serverNow);
  const weatherSlot = (clock.dayNumber * 7 + clock.hour) % 13;
  const effectiveWeather: WeatherKind =
    weatherMode !== 'auto'
      ? weatherMode
      : weatherSlot === 0
      ? 'hujan_deras'
      : weatherSlot === 1
      ? 'gerimis'
      : 'cerah';

  const activeSentenceEndsMs =
    sentence?.status === 'serving'
      ? sentence.endAtMs
      : character?.sentence?.active
        ? character.sentence.endAtMs ?? character.sentence.endsAtMs ?? 0
        : 0;
  const isJailed =
    Boolean(sentence?.status === 'serving' || character?.sentence?.active) &&
    activeSentenceEndsMs > 0;
  const businessJobPostsList = simState.active ? simState.businessJobPosts : fsBusinessJobPosts;
  const myBusinesses = businesses.filter(
    (b) => b.ownerId === character?.uid && b.status !== 'closed'
  );

  const {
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
  } = useLocationGate({
    character,
    playerPosRef,
    hasBankAccount: Boolean(bankAccount || character?.bankAccount?.accountNumber),
    isJailed,
    insideInterior: Boolean(interiorState),
    insideBusinessId: businessSession?.id ?? null,
    insideBuildingId: buildingInteriorSession?.building.id ?? null,
    activeShiftLocked: Boolean(
      activeWorkSession &&
        activeWorkSession.status === 'working' &&
        activeWorkSession.runtimeFamily !== 'rute_armada' &&
        activeWorkSession.runtimeFamily !== 'polisi_patroli' &&
        activeWorkSession.runtimeFamily !== 'administrasi_properti'
    ),
    jobs: phase2Config.jobs,
    businessJobPosts: businessJobPostsList,
    businesses,
    properties,
    landPlots,
    npcsConfig: phase6Config.npcs,
    serverNowMs: serverNow,
    gameHour: clock.hour,
    onNotify: showToast,
    onOpenTrainForZone: (targetZone) => {
      setTrainPreselectZone(targetZone);
      setTrainOpen(true);
      if (character) {
        const pos = { x: playerPosRef.current.x, z: playerPosRef.current.z };
        const trainLookup = getNearestValidDestination('train', pos, {
          character,
          businesses,
          properties,
        });
        registerOpenGatedModal('train', trainLookup.nearest, () => setTrainOpen(false));
      }
    },
  });

  useEffect(() => {
    if (!activeNav) setOffscreenIndicator(null);
  }, [activeNav]);

  const wasActiveTripRef = useRef<boolean>(false);
  useEffect(() => {
    const isTripActive = Boolean(character?.activeTrip);
    if (isTripActive) {
      setBuildingInteriorSession(null);
      setInteriorState(null);
      setBusinessSession(null);
      setTrainOpen(false);
      exitedRoomIdRef.current = null;
      cancelNavigation();
      clearOpenGatedModal();
    } else if (wasActiveTripRef.current && character?.lastPosition) {
      playerPosRef.current.set(
        character.lastPosition.x,
        character.lastPosition.y,
        character.lastPosition.z
      );
      lastZoneRef.current = character.currentZone || 'cicalengka';
      setSceneLoading({
        active: true,
        ...formatSceneLoadingMeta('train_arrive', null, character.currentZone || 'cicalengka'),
        progress: 72,
      });
      const arriveToken = ++sceneLoadingTokenRef.current;
      sceneLoadingTimersRef.current.forEach((id) => window.clearTimeout(id));
      sceneLoadingTimersRef.current = [
        window.setTimeout(() => {
          if (sceneLoadingTokenRef.current !== arriveToken) return;
          setSceneLoading((prev) => ({ ...prev, progress: 100 }));
        }, 380),
        window.setTimeout(() => {
          if (sceneLoadingTokenRef.current !== arriveToken) return;
          setSceneLoading((prev) => ({ ...prev, active: false, progress: 0 }));
        }, 640),
      ];
    }
    wasActiveTripRef.current = isTripActive;
  }, [
    cancelNavigation,
    character?.activeTrip,
    character?.currentZone,
    character?.lastPosition,
    clearOpenGatedModal,
  ]);

  const openJobsGated = useCallback(
    (targetJobId?: string | null) => {
      openGatedMenu('jobs', {
        targetJobId: targetJobId ?? null,
        onOpen: ({ destination }) => {
          const payloadJobId =
            typeof destination?.payload?.jobId === 'string' ? destination.payload.jobId : null;
          setHighlightJobId(targetJobId ?? payloadJobId ?? null);
          setJobsOpen(true);
          registerOpenGatedModal('jobs', destination, () => setJobsOpen(false));
        },
      });
    },
    [openGatedMenu, registerOpenGatedModal]
  );

  const openTrainGated = useCallback(
    (preselectZone?: ZoneId | null) => {
      openGatedMenu('train', {
        onOpen: ({ destination }) => {
          setTrainPreselectZone(preselectZone ?? null);
          setTrainOpen(true);
          registerOpenGatedModal('train', destination, () => setTrainOpen(false));
        },
      });
    },
    [openGatedMenu, registerOpenGatedModal]
  );

  const openCoursesGated = useCallback(() => {
    const claimReady = Boolean(
      character?.activeCourse && character.activeCourse.completesAtMs <= serverNow
    );
    openGatedMenu('courses', {
      allowDirectIfClaimReady: claimReady,
      onOpen: ({ destination }) => {
        setCourseOpen(true);
        registerOpenGatedModal('courses', destination, () => setCourseOpen(false));
      },
    });
  }, [character?.activeCourse, openGatedMenu, registerOpenGatedModal, serverNow]);

  const openClinicGated = useCallback(
    (targetClinicId?: string | null) => {
      const claimReady = Boolean(
        character?.activeClinic && character.activeClinic.completesAtMs <= serverNow
      );
      openGatedMenu('clinic', {
        targetClinicId: targetClinicId ?? null,
        allowDirectIfClaimReady: claimReady,
        onOpen: ({ destination }) => {
          const resolvedId =
            targetClinicId ??
            (typeof destination?.payload?.clinicId === 'string'
              ? destination.payload.clinicId
              : null);
          setSelectedClinicId(resolvedId);
          setClinicOpen(true);
          registerOpenGatedModal('clinic', destination, () => setClinicOpen(false));
        },
      });
    },
    [character?.activeClinic, openGatedMenu, registerOpenGatedModal, serverNow]
  );

  const openBankGated = useCallback(
    (requiresBankBranch = false) => {
      openGatedMenu('bank', {
        requiresBankBranch,
        onOpen: ({ destination }) => {
          const mode: 'bank' | 'atm' =
            destination?.payload?.mode === 'atm' ||
            (destination?.id ? !destination.id.startsWith('bank') : !requiresBankBranch)
              ? 'atm'
              : 'bank';
          setBankModal({ open: true, mode });
          registerOpenGatedModal('bank', destination, () =>
            setBankModal((prev) => ({ ...prev, open: false }))
          );
        },
      });
    },
    [openGatedMenu, registerOpenGatedModal]
  );

  const openBusinessGated = useCallback(
    (opts?: { view?: 'manage' | 'create' | 'craft'; businessId?: string | null; forceKantorDesa?: boolean }) => {
      const useKantorDesa = Boolean(opts?.forceKantorDesa || myBusinesses.length === 0 || opts?.view === 'create');
      const menuId = useKantorDesa ? 'business_create' : 'business';
      const resolvedView = opts?.view ?? (myBusinesses.length > 0 ? 'manage' : 'create');
      const resolvedBizId =
        opts?.businessId !== undefined ? opts.businessId : myBusinesses[0]?.id ?? null;

      openGatedMenu(menuId, {
        targetBusinessId: resolvedBizId,
        onOpen: ({ destination }) => {
          const destBizId =
            typeof destination?.payload?.businessId === 'string'
              ? destination.payload.businessId
              : resolvedBizId;
          setBusinessModal({
            open: true,
            view: resolvedView,
            businessId: destBizId,
          });
          registerOpenGatedModal('business', destination, () =>
            setBusinessModal((prev) => ({ ...prev, open: false }))
          );
        },
      });
    },
    [myBusinesses, openGatedMenu, registerOpenGatedModal]
  );

  const openWholesaleGated = useCallback(
    (businessId?: string | null) => {
      openGatedMenu('wholesale', {
        onOpen: ({ destination }) => {
          setWholesaleModal({
            open: true,
            businessId: businessId ?? myBusinesses[0]?.id ?? null,
          });
          registerOpenGatedModal('wholesale', destination, () =>
            setWholesaleModal((prev) => ({ ...prev, open: false }))
          );
        },
      });
    },
    [myBusinesses, openGatedMenu, registerOpenGatedModal]
  );

  const openAuctionGated = useCallback(() => {
    openGatedMenu('auction', {
      onOpen: ({ destination }) => {
        setAuctionOpen(true);
        registerOpenGatedModal('auction', destination, () => setAuctionOpen(false));
      },
    });
  }, [openGatedMenu, registerOpenGatedModal]);

  const openLawGated = useCallback(() => {
    openGatedMenu('law', {
      onOpen: ({ destination }) => {
        setLawOpen(true);
        registerOpenGatedModal('law', destination, () => setLawOpen(false));
      },
    });
  }, [openGatedMenu, registerOpenGatedModal]);

  const openAgentGated = useCallback(
    (tab: 'agent' | 'developer' | 'furniture_sets' = 'agent') => {
      const menuId = tab === 'furniture_sets' ? 'furniture_shop' : 'agent_developer';
      openGatedMenu(menuId, {
        onOpen: ({ destination }) => {
          setAgentDeveloperModal({ open: true, tab });
          registerOpenGatedModal('agent', destination, () =>
            setAgentDeveloperModal((prev) => ({ ...prev, open: false }))
          );
        },
      });
    },
    [openGatedMenu, registerOpenGatedModal]
  );

  const openTokoMebelGated = useCallback(
    (tab: 'shop' | 'inventory' = 'shop') => {
      if (tab === 'inventory') {
        setFurnitureModal({ open: true, tab: 'inventory' });
        return;
      }
      openGatedMenu('furniture_shop', {
        onOpen: ({ destination }) => {
          setFurnitureModal({ open: true, tab: 'shop' });
          registerOpenGatedModal('furniture_shop', destination, () =>
            setFurnitureModal((prev) => ({ ...prev, open: false }))
          );
        },
      });
    },
    [openGatedMenu, registerOpenGatedModal]
  );

  const openPropertyGate = useCallback(
    (prop: PropertyDoc, action: 'property_enter' | 'property_survey') => {
      openGatedMenu(action, {
        targetPropertyId: prop.id,
        onOpen: ({ destination }) => {
          setDetailPropertyId(prop.id);
          registerOpenGatedModal('property_detail', destination, () => setDetailPropertyId(null));
        },
      });
    },
    [openGatedMenu, registerOpenGatedModal]
  );

  const openNpcGated = useCallback(
    (npcId: string) => {
      openGatedMenu('npc', {
        targetNpcId: npcId,
        onOpen: ({ destination }) => {
          setNpcDialogId(npcId);
          registerOpenGatedModal('npc', destination, () => setNpcDialogId(null));
        },
      });
    },
    [openGatedMenu, registerOpenGatedModal]
  );

  const openLandBuyGated = useCallback(
    (plot: LandPlotDoc) => {
      openGatedMenu('buy_land', {
        targetPlotId: plot.id,
        onOpen: ({ destination }) => {
          setLandConstructionModal({ open: true, tab: 'land', plotId: plot.id });
          registerOpenGatedModal('land_buy', destination, () =>
            setLandConstructionModal((prev) => ({ ...prev, open: false }))
          );
        },
      });
    },
    [openGatedMenu, registerOpenGatedModal]
  );

  const openImbGated = useCallback(
    (plot: LandPlotDoc) => {
      openGatedMenu('apply_imb', {
        targetPlotId: plot.id,
        onOpen: ({ destination }) => {
          setLandConstructionModal({ open: true, tab: 'land', plotId: plot.id });
          registerOpenGatedModal('apply_imb', destination, () =>
            setLandConstructionModal((prev) => ({ ...prev, open: false }))
          );
        },
      });
    },
    [openGatedMenu, registerOpenGatedModal]
  );

  const openMortgageDeskGated = useCallback(() => {
    openGatedMenu('apply_mortgage', {
      onOpen: ({ destination }) => {
        setMortgageSecurityModal({ open: true, tab: 'mortgage' });
        registerOpenGatedModal('apply_mortgage', destination, () =>
          setMortgageSecurityModal((prev) => ({ ...prev, open: false }))
        );
      },
    });
  }, [openGatedMenu, registerOpenGatedModal]);

  const openDealerGated = useCallback(
    (targetDealerId?: string | null) => {
      openGatedMenu('dealer', {
        targetDealerId: targetDealerId ?? null,
        onOpen: ({ destination }) => {
          const destDealerId =
            targetDealerId ??
            (typeof destination?.payload?.dealerId === 'string'
              ? destination.payload.dealerId
              : null);
          setDealerModal({ open: true, dealerId: destDealerId });
          registerOpenGatedModal('dealer', destination, () =>
            setDealerModal((prev) => ({ ...prev, open: false }))
          );
        },
      });
    },
    [openGatedMenu, registerOpenGatedModal]
  );

  const openSpbuGated = useCallback(() => {
    openGatedMenu('spbu', {
      onOpen: ({ destination }) => {
        setSpbuOpen(true);
        registerOpenGatedModal('spbu', destination, () => setSpbuOpen(false));
      },
    });
  }, [openGatedMenu, registerOpenGatedModal]);

  const openWorkshopGated = useCallback(
    (businessId?: string | null) => {
      openGatedMenu('workshop', {
        targetBusinessId: businessId ?? null,
        onOpen: ({ destination }) => {
          const destBizId =
            businessId ??
            (typeof destination?.payload?.businessId === 'string'
              ? destination.payload.businessId
              : null);
          setWorkshopModal({ open: true, businessId: destBizId });
          registerOpenGatedModal('workshop', destination, () =>
            setWorkshopModal((prev) => ({ ...prev, open: false }))
          );
        },
      });
    },
    [openGatedMenu, registerOpenGatedModal]
  );

  const openSamsatSimGated = useCallback(() => {
    openGatedMenu('samsat_sim', {
      onOpen: ({ destination }) => {
        setSamsatSimOpen(true);
        registerOpenGatedModal('samsat_sim', destination, () => setSamsatSimOpen(false));
      },
    });
  }, [openGatedMenu, registerOpenGatedModal]);

  const openMinigameLobby = useCallback((venueId?: string | null) => {
    setMinigameLobby({ open: true, venueId: venueId ?? null });
  }, []);

  const guideToMinigameVenue = useCallback(
    (venue: MinigameVenueDef) => {
      guideToWorldPoint({
        id: `arena_${venue.id}`,
        label: venue.name,
        subtitle: venue.description,
        x: venue.kioskPos.x,
        z: venue.kioskPos.z,
        zone: venue.zone as ZoneId,
      });
    },
    [guideToWorldPoint]
  );

  useEffect(() => {
    const inviteToken = pendingRoomInviteRef.current;
    if (!inviteToken || !character || arrivalCutsceneActive) return;
    pendingRoomInviteRef.current = null;

    if (typeof window !== 'undefined') {
      try {
        const nextUrl = new URL(window.location.href);
        if (nextUrl.searchParams.has('room')) {
          nextUrl.searchParams.delete('room');
          window.history.replaceState({}, '', `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
        }
      } catch {
        // Abaikan jika history API dibatasi sandbox
      }
    }

    void joinMinigameRoomByCode(inviteToken).then((res) => {
      if (res.ok && res.room) {
        setMinigameLobby({ open: true, venueId: res.room.venueId });
        const v = getMinigameVenueById(res.room.venueId);
        if (v && v.zone === (character.currentZone || 'cicalengka')) {
          guideToMinigameVenue(v);
        }
      } else {
        setMinigameLobby({ open: true, venueId: null });
      }
    });
  }, [arrivalCutsceneActive, character, guideToMinigameVenue, joinMinigameRoomByCode]);

  const computedStats = rawStats
    ? computeClientLazyStats(
        rawStats.hunger,
        rawStats.thirst,
        rawStats.energy,
        toMillis(rawStats.lastCalculatedAt),
        serverNow,
        gameConfig,
        rawStats.health ?? character?.health ?? 100,
        rawStats.hygiene ?? character?.hygiene ?? 100,
        rawStats.mood ?? character?.mood ?? 80,
        Boolean(character?.homeless),
        character?.policyVersion,
        typeof character?.policyVersion !== 'number'
      )
    : {
        hunger: 100,
        thirst: 100,
        energy: 100,
        health: 100,
        hygiene: 100,
        mood: 80,
        isCritical: false,
        didFaint: false,
      };

  const handleBathAction = () => {
    if (actionBusy) return;
    setWellnessGameMode('bath');
  };

  const handleCompleteWellnessGame = async (submission: {
    completed: true;
    qualityScore: number;
  }) => {
    if (actionBusy || !wellnessGameMode) return;
    const activeMode = wellnessGameMode;
    if (activeMode === 'masjid') {
      setWellnessGameMode(null);
      triggerLocalBubble('Alhamdulillah, hati terasa damai & tenang.');
      showToast(
        `Alhamdulillah, selesai berwudhu dan beribadah di ${buildingInteriorSession?.building.name || 'Masjid'}.`
      );
      return;
    }

    setActionBusy(true);
    try {
      if (activeMode === 'bath') {
        const res = await callTakeBath(submission);
        const bonusMsg =
          (res.bonusHygiene ?? 0) > 0
            ? ` (+${res.bonusHygiene}% bonus bersih & hemat air!)`
            : '';
        showToast(`Segar! Kebersihan dan mood meningkat setelah mandi.${bonusMsg}`);
      } else {
        const res = await callRest(submission);
        const bonusMsg =
          (res.bonusEnergy ?? 0) > 0
            ? ` (+${res.bonusEnergy}% bonus relaksasi!)`
            : '';
        showToast(
          `Istirahat selesai! Energi +${balanceJson.antiFarming.restEnergyPerUse}% & Mood +${balanceJson.vitalsPolicy.dailyMoodCaps.rest.perActionGain}%.${bonusMsg}`
        );
      }
      setWellnessGameMode(null);
    } catch (err) {
      showToast((err as Error)?.message || 'Gagal menyelesaikan pemulihan.');
    } finally {
      setActionBusy(false);
    }
  };

  const applyHospitalRescueUi = useCallback(
    (
      res: {
        cashPaid?: number;
        billedAmount?: number;
        totalFee?: number;
        hospitalPos?: WorldPosition | null;
      },
      reason: string
    ) => {
      const hp = res.hospitalPos ?? { x: -48, y: 1, z: -16, rotY: 0 };
      setInteriorState(null);
      setBusinessSession(null);
      setBuildingInteriorSession(null);
      setDecorationMode(false);
      setNpcDialogId(null);
      setClinicOpen(false);
      setHomelessSleepTarget(null);
      setWellnessGameMode(null);
      setJobsOpen(false);
      setTrainOpen(false);
      setPhoneOpen(false);
      setDrivingTelemetry(null);
      setVehicleHeadlightsManual(null);
      setVehicleTurnSignal('off');
      vehicleSpeedRef.current = 0;

      playerPosRef.current.set(hp.x, hp.y ?? 1, hp.z);
      void flushWorldPosition(hp.x, hp.y ?? 1, hp.z, hp.rotY ?? 0);
      setSceneLoading({
        active: true,
        ...formatSceneLoadingMeta('hospital_rescue'),
        progress: 65,
      });
      const rescueToken = ++sceneLoadingTokenRef.current;
      sceneLoadingTimersRef.current.forEach((id) => window.clearTimeout(id));
      sceneLoadingTimersRef.current = [
        window.setTimeout(() => {
          if (sceneLoadingTokenRef.current !== rescueToken) return;
          setSceneLoading((prev) => ({ ...prev, progress: 100 }));
        }, 400),
        window.setTimeout(() => {
          if (sceneLoadingTokenRef.current !== rescueToken) return;
          setSceneLoading((prev) => ({ ...prev, active: false, progress: 0 }));
        }, 650),
      ];

      void callGetBills()
        .then((bRes) => {
          if (Array.isArray(bRes.bills) && !simState.active) {
            setFsBills(bRes.bills as BillDoc[]);
          }
        })
        .catch(() => {});

      const billed = res.billedAmount ?? 0;
      const paid = res.cashPaid ?? 0;
      const total = res.totalFee ?? paid + billed;
      setHospitalRescueModal({
        reason,
        cashPaid: paid,
        billedAmount: billed,
        totalFee: total,
      });
      showToast(
        billed > 0
          ? `Kamu pingsan & langsung dilarikan ke Rumah Sakit! Sisa biaya Rp${billed.toLocaleString('id-ID')} masuk ke Tagihan.`
          : 'Kamu pingsan & langsung dibawa ke Rumah Sakit / Puskesmas Cicalengka.'
      );
    },
    [flushWorldPosition, showToast, simState.active]
  );

  // Pantau kondisi vital live: begitu pingsan (didFaint=true), langsung bawa ke Rumah Sakit & catat tagihan jika uang tidak cukup
  useEffect(() => {
    if (
      !character ||
      !rawStats ||
      !computedStats.didFaint ||
      character.activeSleep ||
      character.activeTrip ||
      faintRescueInFlightRef.current ||
      hospitalRescueModal
    ) {
      return;
    }
    faintRescueInFlightRef.current = true;
    void callReportTrafficAccidentOrFaint({
      kind: 'faint',
      reason: 'Kondisi vital melemah hingga pingsan.',
    })
      .then((res) => {
        if (res.fainted) {
          applyHospitalRescueUi(res, res.reason || 'Kondisi vital melemah hingga pingsan.');
        }
      })
      .catch(() => {})
      .finally(() => {
        faintRescueInFlightRef.current = false;
      });
  }, [
    applyHospitalRescueUi,
    character,
    computedStats.didFaint,
    hospitalRescueModal,
    rawStats,
  ]);

  const handleWakeSleep = useCallback(
    async (earlyCancel = false) => {
      if (actionBusy || !character?.activeSleep) return;
      setActionBusy(true);
      try {
        const res = await callSleepAtHome('wake', 'home', undefined, undefined, earlyCancel);
        if (res.cancelledEarly) {
          showToast('Tidur dibatalkan lebih awal (tanpa pemulihan energi).');
        } else if (res.fainted) {
          applyHospitalRescueUi(
            res,
            'Kamu mengalami kelelahan kritis saat tidur dan langsung dibawa ke Rumah Sakit.'
          );
        } else if (res.summary) {
          setSleepSummaryModal(res.summary);
          const wakeClock =
            typeof res.summary.completedWorldAtMs === 'number'
              ? getGameClockInfo(res.summary.completedWorldAtMs, gameConfig)
              : null;
          const wakeClockText = wakeClock
            ? ` Bangun pukul ${wakeClock.formattedTime} (${wakeClock.dayName}, ${wakeClock.phaseLabel}).`
            : '';
          showToast(
            `Kamu tidur ±${res.summary.sleepGameHours} jam.${wakeClockText} Energi pulih ke ${Math.round(res.summary.after.energy)}%.`
          );
        } else {
          showToast('Bangun tidur! Stamina dan suasana hatimu diperbarui.');
        }
      } catch (err) {
        showToast((err as Error)?.message || 'Gagal bangun tidur.');
      } finally {
        setActionBusy(false);
      }
    },
    [actionBusy, applyHospitalRescueUi, character?.activeSleep, gameConfig, showToast]
  );

  // Bangun otomatis saat durasi tidur selesai
  useEffect(() => {
    const activeSleep = character?.activeSleep;
    if (!activeSleep) {
      autoWokeSleepRef.current = null;
      return;
    }
    if (
      serverNow >= activeSleep.completesAtMs &&
      !actionBusy &&
      autoWokeSleepRef.current !== activeSleep.startedAtMs
    ) {
      autoWokeSleepRef.current = activeSleep.startedAtMs;
      void handleWakeSleep();
    }
  }, [actionBusy, character?.activeSleep, handleWakeSleep, serverNow]);

  const clearSceneLoadingTimers = useCallback(() => {
    for (const timerId of sceneLoadingTimersRef.current) {
      window.clearTimeout(timerId);
    }
    sceneLoadingTimersRef.current = [];
  }, []);

  const beginSceneLoading = useCallback(
    (meta: SceneLoadingMeta): number => {
      clearSceneLoadingTimers();
      const token = ++sceneLoadingTokenRef.current;
      inputRef.current.moveX = 0;
      inputRef.current.moveY = 0;
      inputRef.current.camDeltaYaw = 0;
      inputRef.current.camDeltaPitch = 0;
      setSceneLoading({
        active: true,
        kind: meta.kind,
        title: meta.title,
        subtitle: meta.subtitle,
        progress: 24,
      });
      sceneLoadingTimersRef.current.push(
        window.setTimeout(() => {
          if (sceneLoadingTokenRef.current !== token) return;
          setSceneLoading((prev) => (prev.active ? { ...prev, progress: 58 } : prev));
        }, 120),
        window.setTimeout(() => {
          if (sceneLoadingTokenRef.current !== token) return;
          setSceneLoading((prev) => (prev.active ? { ...prev, progress: 80 } : prev));
        }, 320),
        window.setTimeout(() => {
          if (sceneLoadingTokenRef.current !== token) return;
          setSceneLoading((prev) => ({ ...prev, active: false, progress: 0 }));
        }, 9000)
      );
      return token;
    },
    [clearSceneLoadingTimers]
  );

  const finishSceneLoading = useCallback(
    (token: number, settleMs = 620) => {
      if (sceneLoadingTokenRef.current !== token) return;
      clearSceneLoadingTimers();
      setSceneLoading((prev) =>
        prev.active ? { ...prev, progress: Math.max(prev.progress, 86) } : prev
      );
      const completeStepMs = Math.max(160, settleMs - 170);
      sceneLoadingTimersRef.current.push(
        window.setTimeout(() => {
          if (sceneLoadingTokenRef.current !== token) return;
          setSceneLoading((prev) => (prev.active ? { ...prev, progress: 100 } : prev));
        }, completeStepMs),
        window.setTimeout(() => {
          if (sceneLoadingTokenRef.current !== token) return;
          inputRef.current.moveX = 0;
          inputRef.current.moveY = 0;
          inputRef.current.camDeltaYaw = 0;
          inputRef.current.camDeltaPitch = 0;
          setSceneLoading((prev) => ({ ...prev, active: false, progress: 0 }));
        }, settleMs)
      );
    },
    [clearSceneLoadingTimers]
  );

  const cancelSceneLoading = useCallback(
    (token: number) => {
      if (sceneLoadingTokenRef.current !== token) return;
      clearSceneLoadingTimers();
      setSceneLoading((prev) => ({ ...prev, active: false, progress: 0 }));
    },
    [clearSceneLoadingTimers]
  );

  const runQuickSceneLoading = useCallback(
    (meta: SceneLoadingMeta, settleMs = 620) => {
      const token = beginSceneLoading(meta);
      finishSceneLoading(token, settleMs);
    },
    [beginSceneLoading, finishSceneLoading]
  );

  useEffect(() => {
    return () => {
      clearSceneLoadingTimers();
    };
  }, [clearSceneLoadingTimers]);

  const handleExitInterior = useCallback(async () => {
    if (actionBusy || isEntering) return;
    const leavingProp = interiorState?.property ?? null;
    const zone = character?.currentZone || 'cicalengka';
    if (leavingProp) {
      const doorInfo = resolvePropertyDoorInfo(leavingProp);
      const safeOut = computeSafeExteriorExitPosition({
        ...doorInfo,
        zone,
      });
      playerPosRef.current.set(safeOut.x, safeOut.y, safeOut.z);
      void flushWorldPosition(safeOut.x, safeOut.y, safeOut.z, safeOut.rotY);
    }
    entryGuardRef.current.markExit(Date.now());
    runQuickSceneLoading(formatSceneLoadingMeta('exit_to_town', null, zone), 600);
    setDecorationMode(false);
    setInteriorState(null);
    setNearbyActions([]);
    try {
      await callLeaveProperty();
    } catch {
      // Abaikan error non-kritis saat keluar interior
    }
  }, [actionBusy, character?.currentZone, flushWorldPosition, interiorState?.property, isEntering, runQuickSceneLoading]);

  const handleExitBusiness = useCallback(() => {
    if (actionBusy || isEntering || !businessSession) return;
    const matchedProp = properties.find((p) => p.id === businessSession.propertyId);
    const zone = character?.currentZone || 'cicalengka';
    if (matchedProp) {
      const doorInfo = resolvePropertyDoorInfo(matchedProp);
      const safeOut = computeSafeExteriorExitPosition({
        ...doorInfo,
        zone,
      });
      playerPosRef.current.set(safeOut.x, safeOut.y, safeOut.z);
      void flushWorldPosition(safeOut.x, safeOut.y, safeOut.z, safeOut.rotY);
    }
    entryGuardRef.current.markExit(Date.now());
    runQuickSceneLoading(formatSceneLoadingMeta('exit_to_town', null, zone), 600);
    setBusinessSession(null);
    setNearbyActions([]);
  }, [actionBusy, businessSession, character?.currentZone, flushWorldPosition, isEntering, properties, runQuickSceneLoading]);

  // Safe-restore khusus saat login / reconnect apabila karakter terakhir berada di dalam bangunan publik
  const safeRestoreBuildingSession = useCallback(
    (charDoc: CharacterDoc) => {
      const cid = charDoc.currentInteriorId;
      if (!cid) return;
      const def = getBuildingDef(cid);
      if (!def) return;
      const tpl = getInteriorTemplate(def.templateId);
      if (!tpl) return;
      setInteriorState(null);
      setBusinessSession(null);
      setDecorationMode(false);
      setBuildingInteriorSession({ building: def, roomId: cid, template: tpl });
      entryGuardRef.current.setActiveTargetKey(`building:${def.id}`);
      setNearbyActions([]);
    },
    []
  );

  useEffect(() => {
    if (!character) {
      setBuildingInteriorSession(null);
      exitedRoomIdRef.current = null;
      initialBuildingRestoreUidRef.current = null;
      return;
    }
    const cid = character.currentInteriorId;
    if (!cid) {
      exitedRoomIdRef.current = null;
      initialBuildingRestoreUidRef.current = character.uid;
      return;
    }
    if (
      canSafeRestoreBuildingSession({
        uid: character.uid,
        alreadyCheckedUid: initialBuildingRestoreUidRef.current,
        currentInteriorId: cid,
        exitedRoomId: exitedRoomIdRef.current,
        isEntering,
        activeBuildingRoomId: buildingInteriorSession?.roomId,
      })
    ) {
      initialBuildingRestoreUidRef.current = character.uid;
      safeRestoreBuildingSession(character);
      return;
    }
    initialBuildingRestoreUidRef.current = character.uid;
  }, [
    buildingInteriorSession?.roomId,
    character,
    character?.currentInteriorId,
    character?.uid,
    isEntering,
    safeRestoreBuildingSession,
  ]);

  const handleEnterBuilding = useCallback(
    async (buildingId: string) => {
      if (actionBusy || !character) return;
      const guard = entryGuardRef.current.canAttemptEntry({
        nowMs: Date.now(),
        targetKey: `building:${buildingId}`,
      });
      if (!guard.allowed) {
        if (guard.reason === 'cooldown') {
          showToast('Tunggu sebentar sebelum masuk kembali.');
        }
        return;
      }

      const preDef = getBuildingDef(buildingId);
      const loadingToken = beginSceneLoading(
        formatSceneLoadingMeta('building_enter', preDef?.name || 'Bangunan')
      );
      entryGuardRef.current.beginEnter(Date.now());
      setIsEntering(true);
      setActionBusy(true);
      let enteredKey: string | null = null;
      try {
        const p = playerPosRef.current;
        await flushWorldPosition(p.x, p.y, p.z, 0);
        const res = await callEnterBuilding(buildingId);
        const def = getBuildingDef(res.buildingId || buildingId);
        if (!def) {
          showToast('Interior bangunan tidak tersedia.');
          return;
        }
        const tpl = getInteriorTemplate(def.templateId);
        if (!tpl) {
          showToast('Template interior belum tersedia.');
          return;
        }
        exitedRoomIdRef.current = null;
        initialBuildingRestoreUidRef.current = character.uid;
        cancelNavigation();
        inputRef.current.moveX = 0;
        inputRef.current.moveY = 0;
        inputRef.current.camDeltaYaw = 0;
        inputRef.current.camDeltaPitch = 0;
        setDroneMode(false);
        setInteriorState(null);
        setBusinessSession(null);
        setDecorationMode(false);
        setNearbyActions([]);
        setBuildingInteriorSession({
          building: def,
          roomId: res.roomId || def.id,
          template: tpl,
        });
        enteredKey = `building:${def.id}`;
        showToast(`Memasuki ${def.name}`);
      } catch (err) {
        showToast((err as Error)?.message || 'Gagal memasuki bangunan.');
      } finally {
        entryGuardRef.current.endEnter(enteredKey);
        setIsEntering(false);
        setActionBusy(false);
        if (enteredKey) {
          finishSceneLoading(loadingToken, 620);
        } else {
          cancelSceneLoading(loadingToken);
        }
      }
    },
    [
      actionBusy,
      beginSceneLoading,
      cancelNavigation,
      cancelSceneLoading,
      character,
      finishSceneLoading,
      flushWorldPosition,
      showToast,
    ]
  );

  const handleEnterPropertyDirect = useCallback(
    async (propertyId: string) => {
      if (actionBusy || !character) return;
      const guard = entryGuardRef.current.canAttemptEntry({
        nowMs: Date.now(),
        targetKey: `property:${propertyId}`,
      });
      if (!guard.allowed) {
        if (guard.reason === 'cooldown') {
          showToast('Tunggu sebentar sebelum masuk kembali.');
        }
        return;
      }
      const preProp = properties.find((pr) => pr.id === propertyId);
      const loadingToken = beginSceneLoading(
        formatSceneLoadingMeta('property_enter', preProp?.name || 'Hunian')
      );
      entryGuardRef.current.beginEnter(Date.now());
      setIsEntering(true);
      setActionBusy(true);
      let enteredKey: string | null = null;
      try {
        const p = playerPosRef.current;
        await flushWorldPosition(p.x, p.y, p.z, 0);
        const res = await callEnterProperty(propertyId);
        cancelNavigation();
        inputRef.current.moveX = 0;
        inputRef.current.moveY = 0;
        inputRef.current.camDeltaYaw = 0;
        inputRef.current.camDeltaPitch = 0;
        setBuildingInteriorSession(null);
        setBusinessSession(null);
        setInteriorState({ property: res.property, mode: 'resident' });
        setDecorationMode(false);
        setNearbyActions([]);
        enteredKey = `property:${res.property.id}`;
        showToast(`Masuk ke ${res.property.name} (akses: ${res.role}).`);
      } catch (err) {
        showToast((err as Error)?.message || 'Pintu terkunci.');
      } finally {
        entryGuardRef.current.endEnter(enteredKey);
        setIsEntering(false);
        setActionBusy(false);
        if (enteredKey) {
          finishSceneLoading(loadingToken, 620);
        } else {
          cancelSceneLoading(loadingToken);
        }
      }
    },
    [
      actionBusy,
      beginSceneLoading,
      cancelNavigation,
      cancelSceneLoading,
      character,
      finishSceneLoading,
      flushWorldPosition,
      properties,
      showToast,
    ]
  );

  const handleEnterBusiness3D = useCallback(
    (biz: BusinessDoc) => {
      if (actionBusy || !character) return;
      const guard = entryGuardRef.current.canAttemptEntry({
        nowMs: Date.now(),
        targetKey: `business:${biz.id}`,
      });
      if (!guard.allowed) {
        if (guard.reason === 'cooldown') {
          showToast('Tunggu sebentar sebelum masuk kembali.');
        }
        return;
      }
      entryGuardRef.current.beginEnter(Date.now());
      cancelNavigation();
      runQuickSceneLoading(formatSceneLoadingMeta('business_enter', biz.name), 640);
      setBuildingInteriorSession(null);
      setInteriorState(null);
      setBusinessSession(biz);
      setNearbyActions([]);
      entryGuardRef.current.endEnter(`business:${biz.id}`);
    },
    [actionBusy, cancelNavigation, character, runQuickSceneLoading, showToast]
  );

  const handleExitBuilding = useCallback(async () => {
    if (actionBusy || isEntering || !buildingInteriorSession) return;
    if (isJailed && parseBaseBuildingId(buildingInteriorSession.roomId) === 'polsek') {
      showToast('Selesaikan masa tahanan atau bayar jaminan terlebih dahulu di Polsek.');
      return;
    }
    setActionBusy(true);
    const leaving = buildingInteriorSession;
    const loadingToken = beginSceneLoading(
      formatSceneLoadingMeta('exit_to_town', null, leaving.building.zone)
    );
    let exitedOk = false;
    try {
      const res = await callExitBuilding();
      exitedRoomIdRef.current = leaving.roomId;
      const fallbackExit = computeSafeExteriorExitPosition({
        buildingX: leaving.building.entrance.buildingX,
        buildingZ: leaving.building.entrance.buildingZ,
        doorX: leaving.building.entrance.x,
        doorZ: leaving.building.entrance.z,
        zone: leaving.building.zone,
      });
      const exitPos = res.position ?? fallbackExit;
      playerPosRef.current.set(exitPos.x, Math.max(0.5, exitPos.y ?? 0.6), exitPos.z);
      entryGuardRef.current.markExit(Date.now());
      inputRef.current.moveX = 0;
      inputRef.current.moveY = 0;
      inputRef.current.camDeltaYaw = 0;
      inputRef.current.camDeltaPitch = 0;
      setBuildingInteriorSession(null);
      setNearbyActions([]);
      clearOpenGatedModal();
      exitedOk = true;
      showToast(`Keluar dari ${leaving.building.name}`);
    } catch (err) {
      showToast((err as Error)?.message || 'Gagal keluar dari bangunan.');
    } finally {
      setActionBusy(false);
      if (exitedOk) {
        finishSceneLoading(loadingToken, 580);
      } else {
        cancelSceneLoading(loadingToken);
      }
    }
  }, [
    actionBusy,
    beginSceneLoading,
    buildingInteriorSession,
    cancelSceneLoading,
    clearOpenGatedModal,
    finishSceneLoading,
    isEntering,
    isJailed,
    showToast,
  ]);

  const handleToggleTurnSignal = useCallback((mode: 'left' | 'right' | 'hazard') => {
    setVehicleTurnSignal((prev) => (prev === mode ? 'off' : mode));
  }, []);

  const handlePedestrianCollision = useCallback(
    async (info: PedestrianCollisionInfo) => {
      try {
        const res = await callReportPedestrianCollision({
          targetName: info.targetName,
          targetType: info.targetType,
          x: info.x,
          z: info.z,
          zone: info.zone,
        });
        if (!res.skipped) {
          showToast(
            `Menabrak pejalan kaki (${info.targetName})! Denda Rp${(res.fineAmount ?? 0).toLocaleString('id-ID')} & catatan lalu lintas.`
          );
        }
      } catch {
        showToast(`Hati-hati! Kamu hampir menabrak ${info.targetName}.`);
      }
    },
    [showToast]
  );

  const handleHitByTrafficVehicle = useCallback(
    async (hit: TrafficVehicleHitEvent) => {
      if (!character || character.activeSleep || character.activeTrip) return;
      setTrafficHitFlash(true);
      if (trafficHitFlashTimerRef.current !== null) {
        window.clearTimeout(trafficHitFlashTimerRef.current);
      }
      trafficHitFlashTimerRef.current = window.setTimeout(() => {
        setTrafficHitFlash(false);
        trafficHitFlashTimerRef.current = null;
      }, 450);

      showToast(
        `Tertabrak ${hit.vehicleLabel} (${hit.plateNumber})! Kesehatan -${hit.damageHealth}%, Mood -${hit.damageMood}%.`
      );
      if (trafficHitInFlightRef.current) return;
      trafficHitInFlightRef.current = true;
      try {
        const res = await callReportTrafficAccidentOrFaint({
          kind: 'traffic_hit',
          vehicleModelId: hit.modelId,
          vehicleLabel: hit.vehicleLabel,
          plateNumber: hit.plateNumber,
          speedMps: hit.speedMps,
          damageHealth: hit.damageHealth,
          damageMood: hit.damageMood,
        });
        if (res.fainted) {
          applyHospitalRescueUi(
            res,
            res.reason || `Tertabrak ${hit.vehicleLabel} hingga pingsan dan langsung dilarikan ke Rumah Sakit.`
          );
        }
      } catch {
        // Abaikan jika server sedang throttling tabrakan beruntun
      } finally {
        trafficHitInFlightRef.current = false;
      }
    },
    [applyHospitalRescueUi, character, showToast]
  );

  const handleExitVehicle = useCallback(
    async (payload: ExitVehiclePayload) => {
      setDrivingTelemetry(null);
      setMotorCompanion(null);
      setMotorCompanionBubble(null);
      setDriveInitialSpeedMps(0);
      setVehicleHeadlightsManual(null);
      setVehicleTurnSignal('off');
      vehicleSpeedRef.current = 0;

      // Geser posisi pejalan kaki ke samping kendaraan agar tidak tersangkut collider
      const exitOffsetX = Math.cos(payload.rotY) * 1.4;
      const exitOffsetZ = -Math.sin(payload.rotY) * 1.4;
      playerPosRef.current.set(
        payload.x + exitOffsetX,
        Math.max(0.5, payload.y + 0.5),
        payload.z + exitOffsetZ
      );

      crossZoneDriveCarryRef.current = null;
      if (character?.uid) {
        clearLocalLastDrivePos(character.uid);
      }

      if (payload.mode === 'race_loaner') {
        if (activeMinigameRoom && (activeMinigameRoom.status === 'countdown' || activeMinigameRoom.status === 'playing')) {
          void leaveMinigameRoom(activeMinigameRoom.id);
        }
        showToast('Keluar dari motor sirkuit & balapan.');
        return;
      }

      if (payload.mode === 'test_drive') {
        try {
          await callTestDriveStart({ action: 'end' });
        } catch {
          // Abaikan
        }
        if (payload.reason === 'test_drive_expired') {
          showToast('Waktu uji coba (test drive) selesai!');
        } else if (payload.reason === 'test_drive_out_of_bounds') {
          showToast('Melewati batas area uji coba — kendaraan dikembalikan ke dealer.');
        } else {
          showToast('Uji coba kendaraan selesai.');
        }
        return;
      }

      const terrainType =
        payload.offroadKm > payload.distanceKm * 0.45 ? ('offroad' as const) : ('road' as const);
      try {
        await callParkVehicle({
          vehicleId: payload.vehicleId,
          x: Number(payload.x.toFixed(2)),
          y: 0,
          z: Number(payload.z.toFixed(2)),
          rotY: Number(payload.rotY.toFixed(3)),
          distanceKm: payload.distanceKm,
          terrainType,
          crashDamage: payload.crashDamage,
        });
        showToast('Kendaraan diparkir & tersimpan.');
      } catch {
        try {
          await callDismountVehicle({
            vehicleId: payload.vehicleId,
            x: Number(payload.x.toFixed(2)),
            y: 0,
            z: Number(payload.z.toFixed(2)),
            rotY: Number(payload.rotY.toFixed(3)),
            distanceKm: payload.distanceKm,
            terrainType,
            crashDamage: payload.crashDamage,
          });
          showToast('Turun dari kendaraan.');
        } catch (err) {
          showToast((err as Error)?.message || 'Gagal memarkir kendaraan.');
        }
      }
    },
    [character?.uid, showToast]
  );

  const handleCrossHighwayGate = useCallback(
    async (
      gate: IntercityHighwayGateDef,
      snapshot?: {
        speedMps: number;
        rotY: number;
        distanceKm: number;
        offroadKm: number;
        fuelRemaining: number;
        condition: number;
        crashDamage: number;
      }
    ) => {
      if (crossZoneInFlightRef.current || !character) return;
      const now = Date.now();
      if (now - lastCrossZoneAtRef.current < 2500) return;
      crossZoneInFlightRef.current = true;
      lastCrossZoneAtRef.current = now;
      setDriveInitialSpeedMps(
        snapshot ? Math.max(4, Math.min(25, snapshot.speedMps || 8)) : 0
      );
      const loadingToken = beginSceneLoading(
        formatSceneLoadingMeta('zone_cross', gate.toLabel, gate.toZone)
      );
      let crossedOk = false;
      try {
        const res = await callCrossZoneByRoad(gate.id);
        const pos = res?.lastPosition ?? gate.spawnPos;
        const spawnY = Math.max(0.5, pos.y ?? 0.5);
        const spawnRotY = pos.rotY ?? gate.spawnPos.rotY;
        const activeVehId = res?.movedVehicleId ?? character.drivingVehicleId ?? null;
        if (snapshot && activeVehId && !activeVehId.startsWith('td_')) {
          crossZoneDriveCarryRef.current = {
            vehicleId: activeVehId,
            fuelRemaining: snapshot.fuelRemaining,
            condition: snapshot.condition,
            distanceKm: snapshot.distanceKm,
            offroadKm: snapshot.offroadKm,
            crashDamage: snapshot.crashDamage,
          };
          saveLocalLastDrivePos(character.uid, {
            vehicleId: activeVehId,
            zone: gate.toZone,
            x: Number(pos.x.toFixed(2)),
            y: Number(spawnY.toFixed(2)),
            z: Number(pos.z.toFixed(2)),
            rotY: Number(spawnRotY.toFixed(3)),
            distanceKm: Number(snapshot.distanceKm.toFixed(3)),
            updatedAtMs: Date.now(),
          });
        }
        lastZoneRef.current = gate.toZone;
        playerPosRef.current.set(pos.x, spawnY, pos.z);
        vehicleHeadingRef.current = spawnRotY;
        void flushWorldPosition(pos.x, spawnY, pos.z, spawnRotY, gate.toZone);
        const destLabel =
          gate.toZone === 'bandung'
            ? 'Kota Bandung'
            : gate.toZone === 'rancaekek'
              ? 'Kota Rancaekek'
              : gate.toZone === 'nagreg'
                ? 'Kawasan Nagreg'
                : 'Kota Cicalengka';
        crossedOk = true;
        showToast(
          activeVehId
            ? `Memasuki ${destLabel} lewat ${gate.roadLabel}.`
            : `Berjalan kaki memasuki ${destLabel} lewat ${gate.roadLabel}.`
        );
      } catch (err) {
        showToast((err as Error)?.message || `Belum bisa melintas menuju ${gate.toLabel}.`);
      } finally {
        crossZoneInFlightRef.current = false;
        if (crossedOk) {
          finishSceneLoading(loadingToken, 680);
        } else {
          cancelSceneLoading(loadingToken);
        }
      }
    },
    [
      beginSceneLoading,
      cancelSceneLoading,
      character,
      finishSceneLoading,
      flushWorldPosition,
      showToast,
    ]
  );

  const handleDismountPassenger = useCallback(async () => {
    const pVid = character?.passengerVehicleId;
    if (!pVid || actionBusy) return;
    setActionBusy(true);
    try {
      await callDismountVehicle({ vehicleId: pVid });
      showToast('Turun dari kendaraan.');
    } catch (err) {
      showToast((err as Error)?.message || 'Gagal turun dari kendaraan.');
    } finally {
      setActionBusy(false);
    }
  }, [actionBusy, character?.passengerVehicleId, showToast]);

  const handleCompleteOjek = useCallback(
    async (rideId: string) => {
      if (!rideId || ojekAutoCompletingRef.current[rideId]) return;
      ojekAutoCompletingRef.current[rideId] = true;
      try {
        const res = await callCompleteOjek();
        if (res?.lastPosition) {
          playerPosRef.current.set(res.lastPosition.x, 1.0, res.lastPosition.z);
        }
        showToast('Anda tiba di tujuan bersama CikOjek!');
      } catch (err) {
        ojekAutoCompletingRef.current[rideId] = false;
        showToast((err as Error)?.message || 'Gagal menyelesaikan perjalanan ojek.');
      }
    },
    [showToast]
  );

  const handleCancelOjek = useCallback(
    async (rideId: string) => {
      if (!rideId || actionBusy) return;
      setActionBusy(true);
      try {
        const wasRiding = character?.activeOjekRide?.status === 'riding';
        const res = await callCancelOjek();
        if (res?.lastPosition) {
          playerPosRef.current.set(res.lastPosition.x, 1.0, res.lastPosition.z);
        }
        showToast(
          wasRiding ? 'Anda turun dari ojek di pinggir jalan.' : 'Pesanan CikOjek dibatalkan.'
        );
      } catch (err) {
        showToast((err as Error)?.message || 'Gagal membatalkan perjalanan ojek.');
      } finally {
        setActionBusy(false);
      }
    },
    [actionBusy, character?.activeOjekRide?.status, showToast]
  );

  const handleBoardOjek = useCallback(
    async (rideId: string) => {
      if (!rideId || actionBusy) return;
      setActionBusy(true);
      try {
        await callBoardOjek(rideId);
        showToast('Naik ke boncengan CikOjek! Tekan C untuk ubah kamera.');
      } catch (err) {
        showToast((err as Error)?.message || 'Belum bisa naik ojek saat ini.');
      } finally {
        setActionBusy(false);
      }
    },
    [actionBusy, showToast]
  );

  const workSceneState = useMemo<WorkSceneBridgeProps | null>(() => {
    if (!character) return null;
    const playerJobWorkMode = activePlayerJobDef?.workMode ?? 'legacy';
    const playerJobWorkplaceId = activePlayerJobDef?.workplaceId ?? null;
    const playerJobRuntimeFamily: WorkRuntimeFamily =
      (activePlayerJobDef?.runtimeFamily as WorkRuntimeFamily | undefined) ??
      activeWorkSession?.runtimeFamily ??
      'kasir_toko';

    const carriedHeldProp = getCarriedHeldProp(carriedWorkObject);

    let interiorWorkSensors: InteractionSensor[] | null = null;
    let interiorQueueSnapshot: WorkQueueVisualSnapshot | null = null;
    let showInteriorWorkProps = false;

    if (buildingInteriorSession) {
      const wpId = parseBaseBuildingId(buildingInteriorSession.roomId);
      const wp =
        activeWorkplace && activeWorkplace.workplaceId === wpId ? activeWorkplace : null;
      const sensors = buildWorkstationSensors({
        workplaceId: wpId,
        locationScope: 'interior',
        playerJobId: character.currentJob?.jobId ?? null,
        playerJobWorkplaceId,
        playerJobWorkMode,
        activeSession: activeWorkSession,
        carriedObject: carriedWorkObject,
        workplace: wp,
        rankIndex: character.currentJob?.rankIndex ?? 0,
      });
      if (sensors.length > 0) {
        interiorWorkSensors = sensors;
        showInteriorWorkProps = true;
        const snapFamily: WorkRuntimeFamily =
          activeWorkSession?.workplaceId === wpId
            ? activeWorkSession.runtimeFamily
            : playerJobWorkplaceId === wpId
              ? playerJobRuntimeFamily
              : 'kasir_toko';
        interiorQueueSnapshot = buildWorkQueueVisualSnapshot({
          workplaceId: wpId,
          runtimeFamily: snapFamily,
          workplace: wp,
          session: activeWorkSession?.workplaceId === wpId ? activeWorkSession : null,
          localUid: character.uid,
          rankIndex: character.currentJob?.rankIndex ?? 0,
          nowMs: serverNow,
          dayDurationMs: gameConfig.dayDurationMs,
          epochMs: gameConfig.epochMs,
        });
      }
    }

    let exteriorWorkplaceId: string | null = null;
    let exteriorWorkSensors: InteractionSensor[] | null = null;
    let exteriorQueueSnapshot: WorkQueueVisualSnapshot | null = null;
    let showExteriorWorkProps = false;
    let showExteriorCourierProps = false;
    if (!buildingInteriorSession && (character.currentZone || 'cicalengka') === 'cicalengka') {
      const candidateExtWp =
        activeWorkSession && isRuteArmadaWorkplace(activeWorkSession.workplaceId)
          ? activeWorkSession.workplaceId
          : playerJobWorkMode === 'embodied' &&
              playerJobWorkplaceId &&
              isRuteArmadaWorkplace(playerJobWorkplaceId)
            ? playerJobWorkplaceId
            : null;
      if (candidateExtWp) {
        const matchedWp =
          activeWorkplace?.workplaceId === candidateExtWp ? activeWorkplace : null;
        const ruteSensors = buildWorkstationSensors({
          workplaceId: candidateExtWp,
          locationScope: 'exterior',
          playerJobId: character.currentJob?.jobId ?? null,
          playerJobWorkplaceId,
          playerJobWorkMode,
          activeSession: activeWorkSession,
          carriedObject: carriedWorkObject,
          workplace: matchedWp,
          rankIndex: character.currentJob?.rankIndex ?? 0,
        });
        if (ruteSensors.length > 0) {
          exteriorWorkplaceId = candidateExtWp;
          exteriorWorkSensors = ruteSensors;
          showExteriorWorkProps = true;
          showExteriorCourierProps = true;
          exteriorQueueSnapshot = buildWorkQueueVisualSnapshot({
            workplaceId: candidateExtWp,
            runtimeFamily: 'rute_armada',
            workplace: matchedWp,
            session: activeWorkSession?.workplaceId === candidateExtWp ? activeWorkSession : null,
            localUid: character.uid,
            rankIndex: character.currentJob?.rankIndex ?? 0,
            nowMs: serverNow,
            dayDurationMs: gameConfig.dayDurationMs,
            epochMs: gameConfig.epochMs,
          });
        }
      } else if (
        activeWorkSession &&
        activeWorkSession.status === 'working' &&
        (activeWorkSession.workplaceId === 'polsek' ||
          activeWorkSession.workplaceId === 'kantor_agen')
      ) {
        const matchedWp =
          activeWorkplace?.workplaceId === activeWorkSession.workplaceId ? activeWorkplace : null;
        const fieldSensors = buildWorkstationSensors({
          workplaceId: activeWorkSession.workplaceId,
          locationScope: 'exterior',
          playerJobId: character.currentJob?.jobId ?? null,
          playerJobWorkplaceId,
          playerJobWorkMode,
          activeSession: activeWorkSession,
          carriedObject: carriedWorkObject,
          workplace: matchedWp,
          rankIndex: character.currentJob?.rankIndex ?? 0,
        });
        if (fieldSensors.length > 0) {
          exteriorWorkplaceId = activeWorkSession.workplaceId;
          exteriorWorkSensors = fieldSensors;
        }
      }
    }

    return {
      carriedHeldProp,
      activeWorkSession,
      activeWorkplace,
      exteriorWorkplaceId,
      exteriorQueueSnapshot,
      exteriorWorkSensors,
      interiorWorkSensors,
      interiorQueueSnapshot,
      showInteriorWorkProps,
      showExteriorWorkProps,
      showExteriorCourierProps,
      hintsEnabled: workHintsEnabled,
    };
  }, [
    activePlayerJobDef,
    activeWorkSession,
    activeWorkplace,
    buildingInteriorSession,
    carriedWorkObject,
    character,
    gameConfig.dayDurationMs,
    gameConfig.epochMs,
    serverNow,
    workHintsEnabled,
  ]);

  const handleWorkClockIn = useCallback(async (isTraining = false) => {
    if (!character || workBusy) return;
    setWorkBusy(true);
    try {
      const drivingVeh = vehicles.find(
        (v) => v.status === 'driving' && v.driverId === character.uid
      );
      const res = await callClockIn(drivingVeh?.id, isTraining);
      if (res.fired) {
        showToast('Kamu diberhentikan karena terlalu sering bolos! Lamar pekerjaan baru.');
        openJobsGated(character.currentJob?.jobId ?? null);
        return;
      }
      if (!simState.active) {
        if (res.session) setFsWorkSession(res.session);
        if (res.workplace) setFsWorkplace(res.workplace);
      }
      setWorkPayslipClaimResult(null);
      setCarriedWorkObject(null);
      showToast(
        isTraining
          ? 'Latihan Hari Pertama dimulai (Rp 0)! Ikuti arahan mentor di layar.'
          : 'Absen masuk berhasil! Layani antrean & selesaikan pekerjaan nyata.'
      );
    } catch (err) {
      showToast((err as Error)?.message || 'Gagal absen masuk shift kerja.');
    } finally {
      setWorkBusy(false);
    }
  }, [character, openJobsGated, showToast, simState.active, vehicles, workBusy]);

  const handleWorkToggleBreak = useCallback(async () => {
    if (!activeWorkSession || activeWorkSession.status !== 'working' || workBusy) return;
    setWorkBusy(true);
    try {
      if (activeWorkSession.mode === 'break') {
        const res = await callEndBreak();
        if (!simState.active && res.session) setFsWorkSession(res.session);
        showToast('Istirahat selesai — kembali bekerja.');
      } else {
        const res = await callStartBreak();
        if (!simState.active && res.session) setFsWorkSession(res.session);
        showToast('Istirahat dimulai sebentar.');
      }
    } catch (err) {
      showToast((err as Error)?.message || 'Gagal mengubah status istirahat.');
    } finally {
      setWorkBusy(false);
    }
  }, [activeWorkSession, showToast, simState.active, workBusy]);

  const handleWorkClockOut = useCallback(async () => {
    if (!activeWorkSession || workBusy) return;
    if (activeWorkSession.status === 'awaiting_claim') {
      setWorkPayslipClaimResult(null);
      setWorkPayslipOpen(true);
      return;
    }
    setWorkBusy(true);
    try {
      const res = await callClockOut({
        sessionId: activeWorkSession.sessionId,
        autoClaim: false,
      });
      if (!simState.active && res.session) {
        setFsWorkSession(res.session);
      }
      setCarriedWorkObject(null);
      setWorkPayslipClaimResult(null);
      setWorkPayslipOpen(true);
      showToast('Absen pulang dicatat! Periksa slip & klaim gajimu.');
    } catch (err) {
      showToast((err as Error)?.message || 'Gagal absen pulang shift.');
    } finally {
      setWorkBusy(false);
    }
  }, [activeWorkSession, showToast, simState.active, workBusy]);

  const handleWorkClaimWage = useCallback(async () => {
    const targetSession = rawWorkSession;
    if (!targetSession || workBusy) return;
    setWorkBusy(true);
    try {
      const res = await callClaimWage({ sessionId: targetSession.sessionId });
      if (!simState.active && res.session) {
        setFsWorkSession(res.session);
      }
      setCarriedWorkObject(null);
      setWorkPayslipClaimResult({
        payEarned: res.payEarned ?? 0,
        incomeTax: res.incomeTax ?? 0,
        score: res.score ?? targetSession.wagePreview.qualityScore,
        rankTitle: res.rankTitle ?? character?.currentJob?.rankTitle ?? 'Pekerja',
        skillGains: res.skillGains,
        skillBonusApplied: res.skillBonusApplied,
        reputationDelta: res.reputationDelta,
        firedPoorPerformance: res.firedPoorPerformance,
        unpaidShortfall: res.unpaidShortfall,
      });
      showToast(
        (res.payEarned ?? 0) > 0
          ? `Gaji Rp${(res.payEarned ?? 0).toLocaleString('id-ID')} masuk ke dompet!`
          : 'Shift diselesaikan (Rp 0 — tanpa satuan hasil).'
      );
    } catch (err) {
      showToast((err as Error)?.message || 'Gagal mencairkan slip gaji.');
    } finally {
      setWorkBusy(false);
    }
  }, [character?.currentJob?.rankTitle, rawWorkSession, showToast, simState.active, workBusy]);

  useEffect(() => {
    if (
      minimarketPosState?.open &&
      (!activeWorkSession ||
        activeWorkSession.status !== 'working' ||
        activeWorkSession.mode !== 'active' ||
        activeWorkSession.runtimeFamily !== 'kasir_toko')
    ) {
      setMinimarketPosState(null);
    }
  }, [activeWorkSession, minimarketPosState?.open]);

  useEffect(() => {
    if (
      lapakScaleState?.open &&
      (!activeWorkSession ||
        activeWorkSession.status !== 'working' ||
        activeWorkSession.mode !== 'active' ||
        activeWorkSession.runtimeFamily !== 'lapak_niaga')
    ) {
      setLapakScaleState(null);
    }
  }, [activeWorkSession, lapakScaleState?.open]);

  useEffect(() => {
    if (
      produksiPanelState?.open &&
      (!activeWorkSession ||
        activeWorkSession.status !== 'working' ||
        activeWorkSession.mode !== 'active' ||
        activeWorkSession.runtimeFamily !== 'produksi_teknis')
    ) {
      setProduksiPanelState(null);
    }
  }, [activeWorkSession, produksiPanelState?.open]);

  useEffect(() => {
    if (
      guruPanelState?.open &&
      (!activeWorkSession ||
        activeWorkSession.status !== 'working' ||
        activeWorkSession.mode !== 'active' ||
        activeWorkSession.runtimeFamily !== 'guru_kelas')
    ) {
      setGuruPanelState(null);
    }
  }, [activeWorkSession, guruPanelState?.open]);

  useEffect(() => {
    if (
      rutePanelState?.open &&
      (!activeWorkSession ||
        activeWorkSession.status !== 'working' ||
        activeWorkSession.mode !== 'active' ||
        activeWorkSession.runtimeFamily !== 'rute_armada')
    ) {
      setRutePanelState(null);
    }
  }, [activeWorkSession, rutePanelState?.open]);

  useEffect(() => {
    if (!activeWorkSession || activeWorkSession.runtimeFamily !== 'rute_armada') {
      setRuteProximity({ arrivedStop: null, nearDepotStationId: null, vehicleValid: true });
    }
  }, [activeWorkSession]);

  useEffect(() => {
    if (
      polisiPanelState?.open &&
      (!activeWorkSession ||
        activeWorkSession.status !== 'working' ||
        activeWorkSession.mode !== 'active' ||
        activeWorkSession.runtimeFamily !== 'polisi_patroli')
    ) {
      setPolisiPanelState(null);
    }
  }, [activeWorkSession, polisiPanelState?.open]);

  useEffect(() => {
    if (
      propertiPanelState?.open &&
      (!activeWorkSession ||
        activeWorkSession.status !== 'working' ||
        activeWorkSession.mode !== 'active' ||
        activeWorkSession.runtimeFamily !== 'administrasi_properti')
    ) {
      setPropertiPanelState(null);
    }
  }, [activeWorkSession, propertiPanelState?.open]);

  useEffect(() => {
    if (
      !activeWorkSession ||
      (activeWorkSession.runtimeFamily !== 'polisi_patroli' &&
        activeWorkSession.runtimeFamily !== 'administrasi_properti')
    ) {
      setFieldProximity({ kind: null, label: '', x: 0, z: 0 });
    }
  }, [activeWorkSession]);

  const handleSubmitMinimarketReceipt = useCallback(
    async (receipt: KasirReceiptSubmission) => {
      if (!activeWorkSession || !minimarketPosState?.unitKey || workBusy) return;
      const nowMs = Date.now();
      setWorkBusy(true);
      try {
        const res = await callSubmitWorkEvents({
          sessionId: activeWorkSession.sessionId,
          events: [
            {
              eventId: `ws_pos_${minimarketPosState.unitKey}_${nowMs}`,
              type: 'serve_customer',
              unitKey: minimarketPosState.unitKey,
              occurredAtMs: nowMs,
              stationId: 'pos_kasir',
              coords: {
                x: playerPosRef.current.x,
                z: playerPosRef.current.z,
                interiorId: buildingInteriorSession?.building.id ?? businessSession?.id ?? null,
              },
              payload: { kasirReceipt: receipt },
            },
          ],
          playerPos: {
            x: playerPosRef.current.x,
            z: playerPosRef.current.z,
            interiorId: buildingInteriorSession?.building.id ?? businessSession?.id ?? null,
          },
        });
        if (!simState.active) {
          if (res.session) setFsWorkSession(res.session);
          if (res.workplace) setFsWorkplace(res.workplace);
        }
        if (res.acceptedEventIds.length > 0) {
          setMinimarketPosState(null);
          showToast(
            `Transaksi selesai! (${res.session.counters.unitsDone} unit · Mutu ${res.session.wagePreview.qualityScore}%)`
          );
        } else if (res.rejectedEvents.length > 0) {
          showToast(res.rejectedEvents[0].reason || 'Struk kasir belum dapat diproses.');
        }
      } catch (err) {
        showToast((err as Error)?.message || 'Gagal mencatat transaksi kasir.');
      } finally {
        setWorkBusy(false);
      }
    },
    [
      activeWorkSession,
      buildingInteriorSession?.building.id,
      businessSession?.id,
      minimarketPosState?.unitKey,
      showToast,
      simState.active,
      workBusy,
    ]
  );

  const handleSettleMinimarketDrawer = useCallback(async () => {
    if (!activeWorkSession || workBusy) return;
    const nowMs = Date.now();
    setWorkBusy(true);
    try {
      const res = await callSubmitWorkEvents({
        sessionId: activeWorkSession.sessionId,
        events: [
          {
            eventId: `ws_drawer_${nowMs}`,
            type: 'settle_drawer',
            occurredAtMs: nowMs,
            stationId: 'pos_kasir',
            coords: {
              x: playerPosRef.current.x,
              z: playerPosRef.current.z,
              interiorId: buildingInteriorSession?.building.id ?? businessSession?.id ?? null,
            },
          },
        ],
        playerPos: {
          x: playerPosRef.current.x,
          z: playerPosRef.current.z,
          interiorId: buildingInteriorSession?.building.id ?? businessSession?.id ?? null,
        },
      });
      if (!simState.active) {
        if (res.session) setFsWorkSession(res.session);
        if (res.workplace) setFsWorkplace(res.workplace);
      }
      if (res.acceptedEventIds.length > 0) {
        setMinimarketPosState(null);
        showToast('Setoran & pencocokan laci kasir tercatat!');
      } else if (res.rejectedEvents.length > 0) {
        showToast(res.rejectedEvents[0].reason || 'Setoran laci belum dapat dicatat.');
      }
    } catch (err) {
      showToast((err as Error)?.message || 'Gagal mencatat setoran laci kasir.');
    } finally {
      setWorkBusy(false);
    }
  }, [
    activeWorkSession,
    buildingInteriorSession?.building.id,
    businessSession?.id,
    showToast,
    simState.active,
    workBusy,
  ]);

  const handleSubmitLapakSale = useCallback(
    async (submission: LapakServeSubmission) => {
      if (!activeWorkSession || !lapakScaleState?.unitKey || workBusy) return;
      const nowMs = Date.now();
      setWorkBusy(true);
      try {
        const res = await callSubmitWorkEvents({
          sessionId: activeWorkSession.sessionId,
          events: [
            {
              eventId: `ws_lapak_${lapakScaleState.unitKey}_${nowMs}`,
              type: 'serve_buyer',
              unitKey: lapakScaleState.unitKey,
              occurredAtMs: nowMs,
              stationId: 'timbangan_lapak',
              coords: {
                x: playerPosRef.current.x,
                z: playerPosRef.current.z,
                interiorId: buildingInteriorSession?.building.id ?? businessSession?.id ?? null,
              },
              payload: { lapakSubmission: submission },
            },
          ],
          playerPos: {
            x: playerPosRef.current.x,
            z: playerPosRef.current.z,
            interiorId: buildingInteriorSession?.building.id ?? businessSession?.id ?? null,
          },
        });
        if (!simState.active) {
          if (res.session) setFsWorkSession(res.session);
          if (res.workplace) setFsWorkplace(res.workplace);
        }
        if (res.acceptedEventIds.length > 0) {
          setLapakScaleState(null);
          showToast(
            `Transaksi lapak dicatat! (${res.session.counters.unitsDone} unit · Mutu ${res.session.wagePreview.qualityScore}%)`
          );
        } else if (res.rejectedEvents.length > 0) {
          showToast(res.rejectedEvents[0].reason || 'Timbangan lapak belum dapat diproses.');
        }
      } catch (err) {
        showToast((err as Error)?.message || 'Gagal mencatat transaksi lapak.');
      } finally {
        setWorkBusy(false);
      }
    },
    [
      activeWorkSession,
      buildingInteriorSession?.building.id,
      businessSession?.id,
      lapakScaleState?.unitKey,
      showToast,
      simState.active,
      workBusy,
    ]
  );

  const handleFixProduksiMaintenance = useCallback(
    async (machineId: ProduksiMachineId, actionKind: 'cool_steam' | 'clear_jam') => {
      if (!activeWorkSession || workBusy) return;
      const nowMs = Date.now();
      setWorkBusy(true);
      try {
        const res = await callSubmitWorkEvents({
          sessionId: activeWorkSession.sessionId,
          events: [
            {
              eventId: `ws_maint_${machineId}_${nowMs}`,
              type: 'maintenance_fix',
              occurredAtMs: nowMs,
              stationId: machineId,
              coords: {
                x: playerPosRef.current.x,
                z: playerPosRef.current.z,
                interiorId: buildingInteriorSession?.building.id ?? null,
              },
              payload: { machineId, actionKind },
            },
          ],
          playerPos: {
            x: playerPosRef.current.x,
            z: playerPosRef.current.z,
            interiorId: buildingInteriorSession?.building.id ?? null,
          },
        });
        if (!simState.active) {
          if (res.session) setFsWorkSession(res.session);
          if (res.workplace) setFsWorkplace(res.workplace);
        }
        if (res.acceptedEventIds.length > 0) {
          showToast(
            actionKind === 'cool_steam'
              ? 'Mesin/bay berhasil didinginkan! Bawa hasil ke Meja Inspeksi/Uji.'
              : 'Sumbatan mesin berhasil diurai! Silakan ke Meja Inspeksi/Uji.'
          );
        } else if (res.rejectedEvents.length > 0) {
          showToast(res.rejectedEvents[0].reason || 'Perawatan mesin belum dapat diproses.');
        }
      } catch (err) {
        showToast((err as Error)?.message || 'Gagal mencatat perawatan mesin.');
      } finally {
        setWorkBusy(false);
      }
    },
    [
      activeWorkSession,
      buildingInteriorSession?.building.id,
      showToast,
      simState.active,
      workBusy,
    ]
  );

  const handleSubmitProduksiQc = useCallback(
    async (submission: ProduksiUnitSubmission) => {
      if (!activeWorkSession || workBusy) return;
      const nowMs = Date.now();
      const isBengkel = activeWorkSession.workplaceId === 'bengkel_nagreg';
      const isGudang = activeWorkSession.workplaceId === 'gudang_ekspedisi_rancaekek';
      const evtType = isBengkel
        ? 'service_vehicle'
        : isGudang
          ? 'dispatch_pallet'
          : 'produce_textile_unit';
      const stationId = isBengkel ? 'meja_montir' : 'konveyor_qc';

      setWorkBusy(true);
      try {
        const res = await callSubmitWorkEvents({
          sessionId: activeWorkSession.sessionId,
          events: [
            {
              eventId: `ws_qc_${submission.machineId}_${nowMs}`,
              type: evtType,
              occurredAtMs: nowMs,
              stationId,
              coords: {
                x: playerPosRef.current.x,
                z: playerPosRef.current.z,
                interiorId: buildingInteriorSession?.building.id ?? null,
              },
              payload: { produksiSubmission: submission },
            },
          ],
          playerPos: {
            x: playerPosRef.current.x,
            z: playerPosRef.current.z,
            interiorId: buildingInteriorSession?.building.id ?? null,
          },
        });
        if (!simState.active) {
          if (res.session) setFsWorkSession(res.session);
          if (res.workplace) setFsWorkplace(res.workplace);
        }
        if (res.acceptedEventIds.length > 0) {
          setProduksiPanelState(null);
          showToast(
            `${res.session.state?.lastOrderSummary || 'Unit produksi selesai!'} (${res.session.counters.unitsDone} unit · Mutu ${res.session.wagePreview.qualityScore}%)`
          );
        } else if (res.rejectedEvents.length > 0) {
          showToast(res.rejectedEvents[0].reason || 'Inspeksi QC belum dapat diselesaikan.');
        }
      } catch (err) {
        showToast((err as Error)?.message || 'Gagal mencatat hasil inspeksi QC.');
      } finally {
        setWorkBusy(false);
      }
    },
    [
      activeWorkSession,
      buildingInteriorSession?.building.id,
      showToast,
      simState.active,
      workBusy,
    ]
  );

  const handleSubmitGuruBoard = useCallback(
    async (submission: GuruBoardSubmission) => {
      if (!activeWorkSession || workBusy) return;
      const nowMs = Date.now();
      setWorkBusy(true);
      try {
        const res = await callSubmitWorkEvents({
          sessionId: activeWorkSession.sessionId,
          events: [
            {
              eventId: `ws_board_${nowMs}`,
              type: 'teach_board_lesson',
              occurredAtMs: nowMs,
              stationId: 'papan_tulis',
              coords: {
                x: playerPosRef.current.x,
                z: playerPosRef.current.z,
                interiorId: buildingInteriorSession?.building.id ?? null,
              },
              payload: {
                guruBoard: submission,
                carryDurationMs: carriedWorkObject
                  ? Math.max(0, nowMs - carriedWorkObject.pickedAtMs)
                  : 2500,
              },
            },
          ],
          playerPos: {
            x: playerPosRef.current.x,
            z: playerPosRef.current.z,
            interiorId: buildingInteriorSession?.building.id ?? null,
          },
        });
        if (!simState.active) {
          if (res.session) setFsWorkSession(res.session);
          if (res.workplace) setFsWorkplace(res.workplace);
        }
        if (res.acceptedEventIds.length > 0) {
          if (carriedWorkObject) setCarriedWorkObject(null);
          setGuruPanelState(null);
          showToast('Materi tertulis di papan! Keliling bangku murid untuk membimbing kelas.');
        } else if (res.rejectedEvents.length > 0) {
          showToast(res.rejectedEvents[0].reason || 'Materi papan tulis belum dapat disimpan.');
        }
      } catch (err) {
        showToast((err as Error)?.message || 'Gagal mencatat materi papan tulis.');
      } finally {
        setWorkBusy(false);
      }
    },
    [
      activeWorkSession,
      buildingInteriorSession?.building.id,
      carriedWorkObject,
      showToast,
      simState.active,
      workBusy,
    ]
  );

  const handleSubmitGuruDesk = useCallback(
    async (submission: GuruAssistDeskSubmission) => {
      if (!activeWorkSession || workBusy) return;
      const nowMs = Date.now();
      setWorkBusy(true);
      try {
        const res = await callSubmitWorkEvents({
          sessionId: activeWorkSession.sessionId,
          events: [
            {
              eventId: `ws_desk_${submission.deskId}_${nowMs}`,
              type: 'assist_student_desk',
              occurredAtMs: nowMs,
              stationId: submission.deskId,
              coords: {
                x: playerPosRef.current.x,
                z: playerPosRef.current.z,
                interiorId: buildingInteriorSession?.building.id ?? null,
              },
              payload: { guruDesk: submission },
            },
          ],
          playerPos: {
            x: playerPosRef.current.x,
            z: playerPosRef.current.z,
            interiorId: buildingInteriorSession?.building.id ?? null,
          },
        });
        if (!simState.active) {
          if (res.session) setFsWorkSession(res.session);
          if (res.workplace) setFsWorkplace(res.workplace);
        }
        if (res.acceptedEventIds.length > 0) {
          setGuruPanelState(null);
          showToast(
            String(
              res.session.state?.lastOrderSummary ||
                'Bimbingan murid tercatat! Lanjutkan ke bangku lain atau Meja Guru.'
            )
          );
        } else if (res.rejectedEvents.length > 0) {
          showToast(res.rejectedEvents[0].reason || 'Bimbingan bangku murid belum dapat dicatat.');
        }
      } catch (err) {
        showToast((err as Error)?.message || 'Gagal mencatat bimbingan murid.');
      } finally {
        setWorkBusy(false);
      }
    },
    [
      activeWorkSession,
      buildingInteriorSession?.building.id,
      showToast,
      simState.active,
      workBusy,
    ]
  );

  const handleSubmitGuruGrading = useCallback(
    async (submission: GuruGradeBooksSubmission) => {
      if (!activeWorkSession || workBusy) return;
      const nowMs = Date.now();
      setWorkBusy(true);
      try {
        const res = await callSubmitWorkEvents({
          sessionId: activeWorkSession.sessionId,
          events: [
            {
              eventId: `ws_grade_${nowMs}`,
              type: 'grade_student_books',
              occurredAtMs: nowMs,
              stationId: 'meja_guru',
              coords: {
                x: playerPosRef.current.x,
                z: playerPosRef.current.z,
                interiorId: buildingInteriorSession?.building.id ?? null,
              },
              payload: { guruGrading: submission },
            },
          ],
          playerPos: {
            x: playerPosRef.current.x,
            z: playerPosRef.current.z,
            interiorId: buildingInteriorSession?.building.id ?? null,
          },
        });
        if (!simState.active) {
          if (res.session) setFsWorkSession(res.session);
          if (res.workplace) setFsWorkplace(res.workplace);
        }
        if (res.acceptedEventIds.length > 0) {
          setGuruPanelState(null);
          showToast(
            `${res.session.state?.lastOrderSummary || 'Sesi pelajaran selesai dikoreksi!'} (Mutu ${res.session.wagePreview.qualityScore}%)`
          );
        } else if (res.rejectedEvents.length > 0) {
          showToast(res.rejectedEvents[0].reason || 'Koreksi LKS belum dapat diselesaikan.');
        }
      } catch (err) {
        showToast((err as Error)?.message || 'Gagal menyimpan nilai LKS.');
      } finally {
        setWorkBusy(false);
      }
    },
    [
      activeWorkSession,
      buildingInteriorSession?.building.id,
      showToast,
      simState.active,
      workBusy,
    ]
  );

  const activeDriveVehicleRef = useRef<ActiveDriveVehicle | null>(null);

  const handleSubmitRutePickup = useCallback(
    async (submission: RutePickupSubmission) => {
      if (!activeWorkSession || workBusy) return;
      const nowMs = Date.now();
      setWorkBusy(true);
      try {
        const res = await callSubmitWorkEvents({
          sessionId: activeWorkSession.sessionId,
          events: [
            {
              eventId: `ws_rute_pickup_${nowMs}`,
              type: 'pickup_parcel_batch',
              occurredAtMs: nowMs,
              stationId: 'loading_bay',
              coords: {
                x: playerPosRef.current.x,
                z: playerPosRef.current.z,
                interiorId: null,
              },
              payload: { rutePickup: submission },
            },
          ],
          playerPos: {
            x: playerPosRef.current.x,
            z: playerPosRef.current.z,
            interiorId: null,
          },
        });
        if (!simState.active) {
          if (res.session) setFsWorkSession(res.session);
          if (res.workplace) setFsWorkplace(res.workplace);
        }
        if (res.acceptedEventIds.length > 0) {
          if (!activeDriveVehicleRef.current) {
            if (activeWorkSession.workplaceId === 'pos_kurir') {
              setCarriedWorkObject(
                createCarriedWorkObject({ kind: 'parcel_box', nowMs })
              );
            } else if (activeWorkSession.workplaceId === 'pasar_grosir') {
              setCarriedWorkObject(
                createCarriedWorkObject({ kind: 'produce_crate', nowMs })
              );
            }
          }
          setRutePanelState(null);
          showToast(
            String(
              res.session.state?.lastOrderSummary ||
                'Batch rute dimuat! Ikuti penanda arah 3D menuju titik tujuan.'
            )
          );
        } else if (res.rejectedEvents.length > 0) {
          showToast(res.rejectedEvents[0].reason || 'Batch tugas belum dapat dimuat.');
        }
      } catch (err) {
        showToast((err as Error)?.message || 'Gagal memuat batch tugas rute.');
      } finally {
        setWorkBusy(false);
      }
    },
    [activeWorkSession, showToast, simState.active, workBusy]
  );

  const handleSubmitRuteStop = useCallback(
    async (submission: RuteStopSubmission) => {
      if (!activeWorkSession || workBusy) return;
      const nowMs = Date.now();
      const evtType =
        activeWorkSession.workplaceId === 'pos_kurir' ? 'deliver_parcel' : 'complete_route_stop';
      const activeBatch = normalizeRuteBatch(activeWorkSession.state?.ruteBatch);
      const requiresVehicle = Boolean(activeBatch?.requiresVehicle);
      const hasValidVehicle = requiresVehicle
        ? Boolean(activeDriveVehicleRef.current && activeDriveVehicleRef.current.mode !== 'test_drive')
        : true;
      setWorkBusy(true);
      try {
        const res = await callSubmitWorkEvents({
          sessionId: activeWorkSession.sessionId,
          events: [
            {
              eventId: `ws_rute_stop_${submission.stopId}_${nowMs}`,
              type: evtType,
              occurredAtMs: nowMs,
              stationId: submission.stopId,
              coords: {
                x: playerPosRef.current.x,
                z: playerPosRef.current.z,
                interiorId: null,
              },
              payload: {
                ruteStop: submission,
                hasValidVehicle,
              },
            },
          ],
          playerPos: {
            x: playerPosRef.current.x,
            z: playerPosRef.current.z,
            interiorId: null,
          },
        });
        if (!simState.active) {
          if (res.session) setFsWorkSession(res.session);
          if (res.workplace) setFsWorkplace(res.workplace);
        }
        if (res.acceptedEventIds.length > 0) {
          const nextBatch = normalizeRuteBatch(res.session.state?.ruteBatch);
          const anyPendingOrReturn = Boolean(
            nextBatch?.stops.some((s) => s.status === 'pending' || s.status === 'needs_return')
          );
          if (!anyPendingOrReturn) {
            setCarriedWorkObject(null);
          }
          setRutePanelState(null);
          showToast(
            `${res.session.state?.lastOrderSummary || 'Titik rute selesai!'} (${res.session.counters.unitsDone} titik · Mutu ${res.session.wagePreview.qualityScore}%)`
          );
        } else if (res.rejectedEvents.length > 0) {
          showToast(res.rejectedEvents[0].reason || 'Titik rute belum dapat diselesaikan.');
        }
      } catch (err) {
        showToast((err as Error)?.message || 'Gagal menyelesaikan titik rute.');
      } finally {
        setWorkBusy(false);
      }
    },
    [activeWorkSession, showToast, simState.active, workBusy]
  );

  const handleSettleRuteCod = useCallback(
    async (amountRp: number) => {
      if (!activeWorkSession || workBusy) return;
      const nowMs = Date.now();
      setWorkBusy(true);
      try {
        const res = await callSubmitWorkEvents({
          sessionId: activeWorkSession.sessionId,
          events: [
            {
              eventId: `ws_rute_cod_${nowMs}`,
              type: 'settle_cod',
              occurredAtMs: nowMs,
              stationId: 'clock_board',
              codDeposited: amountRp,
              coords: {
                x: playerPosRef.current.x,
                z: playerPosRef.current.z,
                interiorId: null,
              },
            },
          ],
          playerPos: {
            x: playerPosRef.current.x,
            z: playerPosRef.current.z,
            interiorId: null,
          },
        });
        if (!simState.active) {
          if (res.session) setFsWorkSession(res.session);
          if (res.workplace) setFsWorkplace(res.workplace);
        }
        if (res.acceptedEventIds.length > 0) {
          setRutePanelState(null);
          showToast(
            String(
              res.session.state?.lastOrderSummary ||
                `Setoran tunai/COD Rp ${amountRp.toLocaleString('id-ID')} dicatat!`
            )
          );
        } else if (res.rejectedEvents.length > 0) {
          showToast(res.rejectedEvents[0].reason || 'Setoran COD belum dapat diproses.');
        }
      } catch (err) {
        showToast((err as Error)?.message || 'Gagal menyetor uang COD/trayek.');
      } finally {
        setWorkBusy(false);
      }
    },
    [activeWorkSession, showToast, simState.active, workBusy]
  );

  const handleEquipPolisiGear = useCallback(async () => {
    if (!activeWorkSession || workBusy) return;
    const nowMs = Date.now();
    setWorkBusy(true);
    try {
      const res = await callSubmitWorkEvents({
        sessionId: activeWorkSession.sessionId,
        events: [
          {
            eventId: `ws_polisi_gear_${nowMs}`,
            type: 'equip_patrol_gear',
            occurredAtMs: nowMs,
            stationId: 'lemari_berkas',
            coords: {
              x: playerPosRef.current.x,
              z: playerPosRef.current.z,
              interiorId: buildingInteriorSession?.building.id ?? null,
            },
            payload: { carryDurationMs: 600 },
          },
        ],
        playerPos: {
          x: playerPosRef.current.x,
          z: playerPosRef.current.z,
          interiorId: buildingInteriorSession?.building.id ?? null,
        },
      });
      if (!simState.active) {
        if (res.session) setFsWorkSession(res.session);
        if (res.workplace) setFsWorkplace(res.workplace);
      }
      if (res.acceptedEventIds.length > 0) {
        setCarriedWorkObject(createCarriedWorkObject({ kind: 'evidence_kit', nowMs }));
        showToast(
          String(
            res.session.state?.lastOrderSummary ||
              'Perlengkapan patroli, HT & Radar siap digunakan!'
          )
        );
      } else if (res.rejectedEvents.length > 0) {
        showToast(res.rejectedEvents[0].reason || 'Gagal mengambil perlengkapan Polsek.');
      }
    } catch (err) {
      showToast((err as Error)?.message || 'Gagal mengambil perlengkapan dinas.');
    } finally {
      setWorkBusy(false);
    }
  }, [activeWorkSession, buildingInteriorSession?.building.id, showToast, simState.active, workBusy]);

  const handleCheckPolisiCell = useCallback(async () => {
    if (!activeWorkSession || workBusy) return;
    const nowMs = Date.now();
    setWorkBusy(true);
    try {
      const res = await callSubmitWorkEvents({
        sessionId: activeWorkSession.sessionId,
        events: [
          {
            eventId: `ws_polisi_cell_${nowMs}`,
            type: 'check_cell_zone',
            occurredAtMs: nowMs,
            stationId: 'sel_tahanan',
            coords: {
              x: playerPosRef.current.x,
              z: playerPosRef.current.z,
              interiorId: buildingInteriorSession?.building.id ?? null,
            },
          },
        ],
        playerPos: {
          x: playerPosRef.current.x,
          z: playerPosRef.current.z,
          interiorId: buildingInteriorSession?.building.id ?? null,
        },
      });
      if (!simState.active) {
        if (res.session) setFsWorkSession(res.session);
        if (res.workplace) setFsWorkplace(res.workplace);
      }
      if (res.acceptedEventIds.length > 0) {
        showToast(
          String(res.session.state?.lastOrderSummary || 'Pemeriksaan ruang sel tahanan selesai!')
        );
      } else if (res.rejectedEvents.length > 0) {
        showToast(res.rejectedEvents[0].reason || 'Kondisi ruang sel sudah aman.');
      }
    } catch (err) {
      showToast((err as Error)?.message || 'Gagal memeriksa sel tahanan.');
    } finally {
      setWorkBusy(false);
    }
  }, [activeWorkSession, buildingInteriorSession?.building.id, showToast, simState.active, workBusy]);

  const handleSubmitPolisiSpkt = useCallback(
    async (submission: PolisiSpktSubmission) => {
      if (!activeWorkSession || workBusy) return;
      const nowMs = Date.now();
      const spktUnitKey =
        (activeWorkSession.state?.spktCase as { unitKey?: string } | undefined)?.unitKey ?? null;
      setWorkBusy(true);
      try {
        const res = await callSubmitWorkEvents({
          sessionId: activeWorkSession.sessionId,
          events: [
            {
              eventId: `ws_polisi_spkt_${nowMs}`,
              type: 'process_polsek_service',
              unitKey: spktUnitKey,
              occurredAtMs: nowMs,
              stationId: 'meja_penyidik',
              coords: {
                x: playerPosRef.current.x,
                z: playerPosRef.current.z,
                interiorId: buildingInteriorSession?.building.id ?? null,
              },
              payload: { polisiSpkt: submission },
            },
          ],
          playerPos: {
            x: playerPosRef.current.x,
            z: playerPosRef.current.z,
            interiorId: buildingInteriorSession?.building.id ?? null,
          },
        });
        if (!simState.active) {
          if (res.session) setFsWorkSession(res.session);
          if (res.workplace) setFsWorkplace(res.workplace);
        }
        if (res.acceptedEventIds.length > 0) {
          setPolisiPanelState(null);
          showToast(
            `${res.session.state?.lastOrderSummary || 'Berkas SPKT diproses!'} (${res.session.counters.unitsDone} tugas)`
          );
        } else if (res.rejectedEvents.length > 0) {
          showToast(res.rejectedEvents[0].reason || 'Berkas SPKT belum dapat diproses.');
        }
      } catch (err) {
        showToast((err as Error)?.message || 'Gagal memproses layanan SPKT.');
      } finally {
        setWorkBusy(false);
      }
    },
    [activeWorkSession, buildingInteriorSession?.building.id, showToast, simState.active, workBusy]
  );

  const handleSubmitPolisiTraffic = useCallback(
    async (submission: PolisiTrafficSubmission) => {
      if (!activeWorkSession || workBusy) return;
      const nowMs = Date.now();
      const trafficTask = normalizePolisiTrafficTask(activeWorkSession.state?.trafficTask);
      setWorkBusy(true);
      try {
        const res = await callSubmitWorkEvents({
          sessionId: activeWorkSession.sessionId,
          events: [
            {
              eventId: `ws_polisi_traffic_${nowMs}`,
              type: 'resolve_traffic_stop',
              unitKey: trafficTask?.unitKey ?? null,
              occurredAtMs: nowMs,
              stationId: trafficTask?.spotId ? `patrol_spot_${trafficTask.spotId}` : 'patrol_spot',
              coords: {
                x: playerPosRef.current.x,
                z: playerPosRef.current.z,
                interiorId: null,
              },
              payload: { polisiTraffic: submission },
            },
          ],
          playerPos: {
            x: playerPosRef.current.x,
            z: playerPosRef.current.z,
            interiorId: null,
          },
        });
        if (!simState.active) {
          if (res.session) setFsWorkSession(res.session);
          if (res.workplace) setFsWorkplace(res.workplace);
        }
        if (res.acceptedEventIds.length > 0) {
          setPolisiPanelState(null);
          showToast(
            `${res.session.state?.lastOrderSummary || 'Pemeriksaan patroli selesai!'} (Integritas ${Math.round(Number(res.session.state?.integrityScore ?? 100))}%)`
          );
        } else if (res.rejectedEvents.length > 0) {
          showToast(res.rejectedEvents[0].reason || 'Pemeriksaan patroli belum dapat diproses.');
        }
      } catch (err) {
        showToast((err as Error)?.message || 'Gagal menyelesaikan patroli lalu lintas.');
      } finally {
        setWorkBusy(false);
      }
    },
    [activeWorkSession, showToast, simState.active, workBusy]
  );

  const handleSubmitPolisiTkp = useCallback(
    async (submission: PolisiTkpSubmission) => {
      if (!activeWorkSession || workBusy) return;
      const nowMs = Date.now();
      const tkpTask = normalizePolisiTkpTask(activeWorkSession.state?.tkpTask);
      setWorkBusy(true);
      try {
        const res = await callSubmitWorkEvents({
          sessionId: activeWorkSession.sessionId,
          events: [
            {
              eventId: `ws_polisi_tkp_${nowMs}`,
              type: 'resolve_field_incident',
              unitKey: tkpTask?.unitKey ?? null,
              occurredAtMs: nowMs,
              stationId: tkpTask?.tkpId ? `tkp_${tkpTask.tkpId}` : 'tkp_spot',
              coords: {
                x: playerPosRef.current.x,
                z: playerPosRef.current.z,
                interiorId: null,
              },
              payload: { polisiTkp: submission },
            },
          ],
          playerPos: {
            x: playerPosRef.current.x,
            z: playerPosRef.current.z,
            interiorId: null,
          },
        });
        if (!simState.active) {
          if (res.session) setFsWorkSession(res.session);
          if (res.workplace) setFsWorkplace(res.workplace);
        }
        if (res.acceptedEventIds.length > 0) {
          setPolisiPanelState(null);
          showToast(
            `${res.session.state?.lastOrderSummary || 'Penanganan TKP selesai!'} (${res.session.counters.unitsDone} tugas)`
          );
        } else if (res.rejectedEvents.length > 0) {
          showToast(res.rejectedEvents[0].reason || 'TKP belum dapat diselesaikan.');
        }
      } catch (err) {
        showToast((err as Error)?.message || 'Gagal melaporkan penanganan TKP.');
      } finally {
        setWorkBusy(false);
      }
    },
    [activeWorkSession, showToast, simState.active, workBusy]
  );

  const handleSubmitPropertiPick = useCallback(
    async (submission: PropertiBriefPickSubmission) => {
      if (!activeWorkSession || workBusy) return;
      const nowMs = Date.now();
      setWorkBusy(true);
      try {
        const res = await callSubmitWorkEvents({
          sessionId: activeWorkSession.sessionId,
          events: [
            {
              eventId: `ws_prop_pick_${nowMs}`,
              type: 'brief_client_and_pick_file',
              occurredAtMs: nowMs,
              stationId: 'rak_arsip_1',
              coords: {
                x: playerPosRef.current.x,
                z: playerPosRef.current.z,
                interiorId: buildingInteriorSession?.building.id ?? null,
              },
              payload: { propertiPick: submission },
            },
          ],
          playerPos: {
            x: playerPosRef.current.x,
            z: playerPosRef.current.z,
            interiorId: buildingInteriorSession?.building.id ?? null,
          },
        });
        if (!simState.active) {
          if (res.session) setFsWorkSession(res.session);
          if (res.workplace) setFsWorkplace(res.workplace);
        }
        if (res.acceptedEventIds.length > 0) {
          setCarriedWorkObject(createCarriedWorkObject({ kind: 'property_dossier', nowMs }));
          setPropertiPanelState(null);
          showToast(
            String(res.session.state?.lastOrderSummary || 'Map berkas properti diambil!')
          );
        } else if (res.rejectedEvents.length > 0) {
          showToast(res.rejectedEvents[0].reason || 'Gagal mengambil map berkas di rak arsip.');
        }
      } catch (err) {
        showToast((err as Error)?.message || 'Gagal mengambil berkas properti.');
      } finally {
        setWorkBusy(false);
      }
    },
    [activeWorkSession, buildingInteriorSession?.building.id, showToast, simState.active, workBusy]
  );

  const handleSubmitPropertiInspect = useCallback(
    async (submission: PropertiInspectPointSubmission) => {
      if (!activeWorkSession || workBusy) return;
      const nowMs = Date.now();
      const tour = normalizePropertiTour(activeWorkSession.state?.propertiTour);
      setWorkBusy(true);
      try {
        const res = await callSubmitWorkEvents({
          sessionId: activeWorkSession.sessionId,
          events: [
            {
              eventId: `ws_prop_insp_${submission.checkpointId}_${nowMs}`,
              type: 'inspect_property_point',
              unitKey: tour?.unitKey ?? null,
              occurredAtMs: nowMs,
              stationId: tour ? `tour_${tour.pickedPropertyId}` : 'tour_point',
              coords: {
                x: playerPosRef.current.x,
                z: playerPosRef.current.z,
                interiorId: null,
              },
              payload: { propertiInspect: submission },
            },
          ],
          playerPos: {
            x: playerPosRef.current.x,
            z: playerPosRef.current.z,
            interiorId: null,
          },
        });
        if (!simState.active) {
          if (res.session) setFsWorkSession(res.session);
          if (res.workplace) setFsWorkplace(res.workplace);
        }
        if (res.acceptedEventIds.length > 0) {
          showToast(String(res.session.state?.lastOrderSummary || 'Titik survei dicatat!'));
        } else if (res.rejectedEvents.length > 0) {
          showToast(res.rejectedEvents[0].reason || 'Gagal mencatat titik pemeriksaan.');
        }
      } catch (err) {
        showToast((err as Error)?.message || 'Gagal melakukan survei fisik properti.');
      } finally {
        setWorkBusy(false);
      }
    },
    [activeWorkSession, showToast, simState.active, workBusy]
  );

  const handleSubmitPropertiClose = useCallback(
    async (submission: PropertiValuationSubmission) => {
      if (!activeWorkSession || workBusy) return;
      const nowMs = Date.now();
      const tour = normalizePropertiTour(activeWorkSession.state?.propertiTour);
      setWorkBusy(true);
      try {
        const res = await callSubmitWorkEvents({
          sessionId: activeWorkSession.sessionId,
          events: [
            {
              eventId: `ws_prop_close_${nowMs}`,
              type: 'propose_valuation_and_close',
              unitKey: tour?.unitKey ?? null,
              occurredAtMs: nowMs,
              stationId: 'meja_konsultasi',
              coords: {
                x: playerPosRef.current.x,
                z: playerPosRef.current.z,
                interiorId: buildingInteriorSession?.building.id ?? null,
              },
              payload: { propertiClose: submission },
            },
          ],
          playerPos: {
            x: playerPosRef.current.x,
            z: playerPosRef.current.z,
            interiorId: buildingInteriorSession?.building.id ?? null,
          },
        });
        if (!simState.active) {
          if (res.session) setFsWorkSession(res.session);
          if (res.workplace) setFsWorkplace(res.workplace);
        }
        if (res.acceptedEventIds.length > 0) {
          setCarriedWorkObject(null);
          setPropertiPanelState(null);
          showToast(
            `${res.session.state?.lastOrderSummary || 'Transaksi closing selesai!'} (${res.session.counters.unitsDone} unit)`
          );
        } else if (res.rejectedEvents.length > 0) {
          showToast(res.rejectedEvents[0].reason || 'Closing properti belum dapat diproses.');
        }
      } catch (err) {
        showToast((err as Error)?.message || 'Gagal memproses akad & closing AJB.');
      } finally {
        setWorkBusy(false);
      }
    },
    [activeWorkSession, buildingInteriorSession?.building.id, showToast, simState.active, workBusy]
  );

  const handleSubmitGedungSateArchive = useCallback(
    async (submission: GedungSateArchiveSubmission) => {
      if (!activeWorkSession || workBusy) return;
      const nowMs = Date.now();
      const archive = normalizeGedungSateArchive(activeWorkSession.state?.gedungSateArchive);
      setWorkBusy(true);
      try {
        const res = await callSubmitWorkEvents({
          sessionId: activeWorkSession.sessionId,
          events: [
            {
              eventId: `ws_gs_arch_${nowMs}`,
              type: 'process_archive_request',
              unitKey: archive?.unitKey ?? null,
              occurredAtMs: nowMs,
              stationId: 'meja_konsultasi',
              coords: {
                x: playerPosRef.current.x,
                z: playerPosRef.current.z,
                interiorId: buildingInteriorSession?.building.id ?? null,
              },
              payload: { gedungSateArchive: submission },
            },
          ],
          playerPos: {
            x: playerPosRef.current.x,
            z: playerPosRef.current.z,
            interiorId: buildingInteriorSession?.building.id ?? null,
          },
        });
        if (!simState.active) {
          if (res.session) setFsWorkSession(res.session);
          if (res.workplace) setFsWorkplace(res.workplace);
        }
        if (res.acceptedEventIds.length > 0) {
          setCarriedWorkObject(null);
          setPropertiPanelState(null);
          showToast(
            `${res.session.state?.lastOrderSummary || 'Verifikasi berkas Gedung Sate selesai!'} (${res.session.counters.unitsDone} berkas)`
          );
        } else if (res.rejectedEvents.length > 0) {
          showToast(res.rejectedEvents[0].reason || 'Berkas administrasi belum dapat disahkan.');
        }
      } catch (err) {
        showToast((err as Error)?.message || 'Gagal memproses berkas Gedung Sate.');
      } finally {
        setWorkBusy(false);
      }
    },
    [activeWorkSession, buildingInteriorSession?.building.id, showToast, simState.active, workBusy]
  );

  const handleWorkStationInteract = useCallback(
    async (target: Extract<NearbyInteractTarget, { type: 'work_station' }>) => {
      if (!character || workBusy) return;
      if (target.actionKind === 'clock_toggle') {
        if (!activeWorkSession) {
          await handleWorkClockIn();
        } else if (activeWorkSession.status === 'awaiting_claim') {
          setWorkPayslipClaimResult(null);
          setWorkPayslipOpen(true);
        } else {
          await handleWorkClockOut();
        }
        return;
      }

      if (target.actionKind === 'break_toggle') {
        await handleWorkToggleBreak();
        return;
      }

      if (!activeWorkSession || activeWorkSession.status !== 'working') {
        showToast('Absen masuk terlebih dahulu di papan absen.');
        return;
      }
      if (activeWorkSession.mode !== 'active') {
        showToast('Akhiri waktu istirahat sebelum mengerjakan tugas.');
        return;
      }

      const fam = activeWorkSession.runtimeFamily;
      if (fam === 'polisi_patroli') {
        if (target.stationId === 'lemari_berkas') {
          await handleEquipPolisiGear();
          return;
        }
        if (target.stationId === 'sel_tahanan') {
          await handleCheckPolisiCell();
          return;
        }
        if (target.stationId === 'meja_penyidik') {
          setPolisiPanelState({ open: true, mode: 'spkt', openedAtMs: Date.now() });
          return;
        }
        if (target.stationId.startsWith('patrol_spot_')) {
          setPolisiPanelState({ open: true, mode: 'traffic', openedAtMs: Date.now() });
          return;
        }
        if (target.stationId.startsWith('tkp_')) {
          setPolisiPanelState({ open: true, mode: 'tkp', openedAtMs: Date.now() });
          return;
        }
      }

      if (fam === 'administrasi_properti') {
        if (target.stationId === 'rak_arsip_1') {
          if (target.workplaceId === 'gedung_sate') {
            await handleSubmitPropertiPick({ durationMs: 1200 });
          } else {
            setPropertiPanelState({ open: true, mode: 'brief', openedAtMs: Date.now() });
          }
          return;
        }
        if (target.stationId.startsWith('tour_')) {
          setPropertiPanelState({ open: true, mode: 'inspect', openedAtMs: Date.now() });
          return;
        }
        if (target.stationId === 'meja_konsultasi') {
          setPropertiPanelState({
            open: true,
            mode: target.workplaceId === 'gedung_sate' ? 'archive' : 'close',
            openedAtMs: Date.now(),
          });
          return;
        }
      }

      const scope = buildingInteriorSession ? 'interior' : 'exterior';
      const station = getWorkstationsForWorkplace(target.workplaceId, scope).find(
        (s) => s.id === target.stationId
      );

      if (target.actionKind === 'pick_item') {
        if (carriedWorkObject) {
          showToast(`Tangan penuh (${carriedWorkObject.label}). Taruh atau serahkan dulu.`);
          return;
        }
        const pickKind = station?.givesCarryKind ?? 'stock_box';
        const picked = createCarriedWorkObject({
          kind: pickKind,
          nowMs: Date.now(),
        });
        setCarriedWorkObject(picked);
        showToast(`Mengambil ${picked.label}.`);
        return;
      }

      if (target.actionKind === 'settle_drawer' && fam === 'kasir_toko') {
        setMinimarketPosState({
          open: true,
          mode: 'drawer',
          unitKey: null,
          unitIndex: 0,
          openedAtMs: Date.now(),
        });
        return;
      }

      if (fam === 'kasir_toko' && target.actionKind === 'serve_unit') {
        const snap = buildWorkQueueVisualSnapshot({
          workplaceId: target.workplaceId,
          runtimeFamily: fam,
          workplace: activeWorkplace,
          session: activeWorkSession,
          localUid: character.uid,
          rankIndex: character.currentJob?.rankIndex ?? 0,
          nowMs: serverNow,
          dayDurationMs: gameConfig.dayDurationMs,
          epochMs: gameConfig.epochMs,
        });
        const targetNpc = snap.queueNpcs.find((n) => !n.isClaimedByOther);
        if (!targetNpc) {
          showToast('Belum ada pelanggan tersedia di antrean kasir.');
          return;
        }
        if (activeWorkplace?.claimedUnits?.[targetNpc.unitKey]?.uid !== character.uid) {
          setWorkBusy(true);
          try {
            const claimNow = Date.now();
            const claimRes = await callSubmitWorkEvents({
              sessionId: activeWorkSession.sessionId,
              events: [
                {
                  eventId: `ws_claim_${targetNpc.unitKey}_${claimNow}`,
                  type: 'claim_customer',
                  unitKey: targetNpc.unitKey,
                  occurredAtMs: claimNow,
                  stationId: 'pos_kasir',
                  coords: {
                    x: playerPosRef.current.x,
                    z: playerPosRef.current.z,
                    interiorId: buildingInteriorSession?.building.id ?? null,
                  },
                },
              ],
              playerPos: {
                x: playerPosRef.current.x,
                z: playerPosRef.current.z,
                interiorId: buildingInteriorSession?.building.id ?? null,
              },
            });
            if (!simState.active) {
              if (claimRes.session) setFsWorkSession(claimRes.session);
              if (claimRes.workplace) setFsWorkplace(claimRes.workplace);
            }
            if (claimRes.rejectedEvents.length > 0 && claimRes.acceptedEventIds.length === 0) {
              showToast(claimRes.rejectedEvents[0].reason || 'Pelanggan sudah dilayani kasir lain.');
              return;
            }
          } catch (err) {
            showToast((err as Error)?.message || 'Gagal memanggil pelanggan ke kasir.');
            return;
          } finally {
            setWorkBusy(false);
          }
        }
        setMinimarketPosState({
          open: true,
          mode: 'pos',
          unitKey: targetNpc.unitKey,
          unitIndex: targetNpc.queueIndex,
          openedAtMs: Date.now(),
        });
        return;
      }

      if (fam === 'lapak_niaga' && target.actionKind === 'serve_unit') {
        const snap = buildWorkQueueVisualSnapshot({
          workplaceId: target.workplaceId,
          runtimeFamily: fam,
          workplace: activeWorkplace,
          session: activeWorkSession,
          localUid: character.uid,
          rankIndex: character.currentJob?.rankIndex ?? 0,
          nowMs: serverNow,
          dayDurationMs: gameConfig.dayDurationMs,
          epochMs: gameConfig.epochMs,
        });
        const targetNpc = snap.queueNpcs.find((n) => !n.isClaimedByOther);
        if (!targetNpc) {
          showToast('Belum ada pembeli mengantre di depan lapak.');
          return;
        }
        if (activeWorkplace?.claimedUnits?.[targetNpc.unitKey]?.uid !== character.uid) {
          setWorkBusy(true);
          try {
            const claimNow = Date.now();
            const claimRes = await callSubmitWorkEvents({
              sessionId: activeWorkSession.sessionId,
              events: [
                {
                  eventId: `ws_claim_buyer_${targetNpc.unitKey}_${claimNow}`,
                  type: 'claim_buyer',
                  unitKey: targetNpc.unitKey,
                  occurredAtMs: claimNow,
                  stationId: 'timbangan_lapak',
                  coords: {
                    x: playerPosRef.current.x,
                    z: playerPosRef.current.z,
                    interiorId: buildingInteriorSession?.building.id ?? null,
                  },
                },
              ],
              playerPos: {
                x: playerPosRef.current.x,
                z: playerPosRef.current.z,
                interiorId: buildingInteriorSession?.building.id ?? null,
              },
            });
            if (!simState.active) {
              if (claimRes.session) setFsWorkSession(claimRes.session);
              if (claimRes.workplace) setFsWorkplace(claimRes.workplace);
            }
            if (claimRes.rejectedEvents.length > 0 && claimRes.acceptedEventIds.length === 0) {
              showToast(claimRes.rejectedEvents[0].reason || 'Pembeli sudah dilayani pedagang lain.');
              return;
            }
          } catch (err) {
            showToast((err as Error)?.message || 'Gagal memanggil pembeli ke timbangan.');
            return;
          } finally {
            setWorkBusy(false);
          }
        }
        setLapakScaleState({
          open: true,
          unitKey: targetNpc.unitKey,
          unitIndex: targetNpc.queueIndex,
          openedAtMs: Date.now(),
        });
        return;
      }

      // Buka panel mesin / QC produksi_teknis saat mesin sedang berjalan atau di meja inspeksi
      if (fam === 'produksi_teknis') {
        const produksiState = normalizeProduksiStationStates(
          activeWorkplace?.stationStates?.[target.workplaceId],
          target.workplaceId
        );
        if (target.actionKind === 'operate_tool') {
          const mId = target.stationId as ProduksiMachineId;
          const mState = produksiState.machines[mId];
          if (mState && mState.status !== 'idle') {
            setProduksiPanelState({
              open: true,
              mode: 'operate',
              machineId: mId,
              openedAtMs: Date.now(),
            });
            return;
          }
        } else if (target.actionKind === 'inspect_unit') {
          const readyIds = (Object.entries(produksiState.machines) as Array<
            [ProduksiMachineId, (typeof produksiState.machines)[string]]
          >)
            .filter(([, m]) => m.status !== 'idle')
            .map(([id]) => id);
          const fallbackMachineId: ProduksiMachineId =
            readyIds[0] ?? (target.workplaceId === 'bengkel_nagreg' ? 'area_servis' : 'mesin_press_1');
          setProduksiPanelState({
            open: true,
            mode: 'qc',
            machineId: fallbackMachineId,
            openedAtMs: Date.now(),
          });
          return;
        }
      }

      // Buka panel papan tulis, bimbing bangku murid, atau koreksi LKS untuk guru_kelas
      if (fam === 'guru_kelas' && target.actionKind !== 'handle_incident') {
        if (target.stationId === 'papan_tulis' && target.actionKind === 'serve_unit') {
          setGuruPanelState({
            open: true,
            mode: 'board',
            deskId: null,
            openedAtMs: Date.now(),
          });
          return;
        }
        if (target.stationId.startsWith('meja_murid_') && target.actionKind === 'serve_unit') {
          setGuruPanelState({
            open: true,
            mode: 'desk',
            deskId: target.stationId as GuruDeskId,
            openedAtMs: Date.now(),
          });
          return;
        }
        if (target.stationId === 'meja_guru' && target.actionKind === 'inspect_unit') {
          setGuruPanelState({
            open: true,
            mode: 'grading',
            deskId: null,
            openedAtMs: Date.now(),
          });
          return;
        }
      }

      if (fam === 'rute_armada') {
        if (target.actionKind === 'settle_drawer') {
          setRutePanelState({
            open: true,
            mode: 'settle',
            stop: null,
            openedAtMs: Date.now(),
          });
          return;
        }
        if (target.stationId === 'loading_bay' && target.actionKind === 'operate_tool') {
          setRutePanelState({
            open: true,
            mode: 'load',
            stop: null,
            openedAtMs: Date.now(),
          });
          return;
        }
        if (target.actionKind === 'serve_unit') {
          const batch = normalizeRuteBatch(activeWorkSession.state?.ruteBatch);
          const matchedStop =
            batch?.stops.find(
              (s) => `stop_${s.stopId}` === target.stationId || s.stopId === target.stationId
            ) ?? null;
          if (!matchedStop) {
            showToast('Belum ada titik rute aktif. Muat batch tugas di pangkalan terlebih dahulu.');
            return;
          }
          setRutePanelState({
            open: true,
            mode: 'stop',
            stop: matchedStop,
            openedAtMs: Date.now(),
          });
          return;
        }
      }

      // Pemetaan event ke runtimeFamily & aksi insiden tiap workplace
      const nowMs = Date.now();
      let evtType = 'serve_customer';
      let eventPayload: Record<string, unknown> | undefined;

      if (target.actionKind === 'handle_incident') {
        if (fam === 'lapak_niaga') {
          evtType = 'resolve_incident';
          const incidentKind =
            target.stationId === 'papan_harga_cabai'
              ? 'update_price_board'
              : target.stationId === 'gudang_peti'
                ? 'clean_waste_bin'
                : 'buy_bandar_stock';
          eventPayload = { incidentKind };
        } else if (fam === 'produksi_teknis') {
          evtType = 'resolve_factory_incident';
          const incidentKind =
            target.stationId === 'konveyor_qc' || target.stationId === 'meja_montir'
              ? 'calibrate_conveyor'
              : 'discard_moldy_raw';
          eventPayload = { incidentKind };
        } else if (fam === 'guru_kelas') {
          evtType = 'resolve_class_incident';
          const incidentKind =
            target.stationId === 'papan_tulis'
              ? 'clean_board'
              : target.label.toLowerCase().includes('kapur')
                ? 'refill_chalk'
                : 'principal_inspection';
          eventPayload = { incidentKind };
        } else {
          evtType = 'handle_incident';
          const incidentKind =
            target.stationId === 'insiden_tumpahan'
              ? 'clean_spill'
              : target.stationId === 'rak_stok'
                ? 'empty_return_bin'
                : 'audit_drawer';
          eventPayload = { incidentKind };
        }
      } else if (fam === 'kasir_toko') {
        evtType = target.actionKind === 'deliver_item' ? 'restock_shelf' : 'serve_customer';
        if (evtType === 'restock_shelf') {
          eventPayload = {
            shelfId: target.stationId,
            carryDurationMs: carriedWorkObject
              ? Math.max(0, nowMs - carriedWorkObject.pickedAtMs)
              : 2500,
          };
        }
      } else if (fam === 'lapak_niaga') {
        evtType = target.actionKind === 'deliver_item' ? 'restock_stall' : 'serve_buyer';
        if (evtType === 'restock_stall') {
          eventPayload = {
            stallId: target.stationId,
            carryDurationMs: carriedWorkObject
              ? Math.max(0, nowMs - carriedWorkObject.pickedAtMs)
              : 2500,
          };
        }
      } else if (fam === 'rute_armada') {
        if (target.stationId === 'loading_bay' && target.actionKind === 'deliver_item') {
          const batch = normalizeRuteBatch(activeWorkSession.state?.ruteBatch);
          const retStop = batch?.stops.find((s) => s.status === 'needs_return') ?? null;
          evtType = 'return_parcel';
          eventPayload = { stopId: retStop?.stopId ?? null };
        } else {
          evtType =
            target.workplaceId === 'pos_kurir' ? 'deliver_parcel' : 'complete_route_stop';
        }
      } else if (fam === 'produksi_teknis') {
        evtType = 'load_machine';
        eventPayload = {
          machineId: target.stationId,
          carryDurationMs: carriedWorkObject
            ? Math.max(0, nowMs - carriedWorkObject.pickedAtMs)
            : 2500,
        };
      } else if (fam === 'guru_kelas') {
        evtType = 'teach_board_lesson';
      } else if (fam === 'polisi_patroli') {
        evtType = 'process_polsek_service';
      } else {
        evtType =
          target.workplaceId === 'gedung_sate'
            ? 'process_archive_request'
            : 'propose_valuation_and_close';
      }

      const firstUnclaimed = buildWorkQueueVisualSnapshot({
        workplaceId: target.workplaceId,
        runtimeFamily: fam,
        workplace: activeWorkplace,
        session: activeWorkSession,
        localUid: character.uid,
        rankIndex: character.currentJob?.rankIndex ?? 0,
        nowMs: serverNow,
        dayDurationMs: gameConfig.dayDurationMs,
        epochMs: gameConfig.epochMs,
      }).queueNpcs.find((n) => !n.isClaimedByOther);

      setWorkBusy(true);
      try {
        const res = await callSubmitWorkEvents({
          sessionId: activeWorkSession.sessionId,
          events: [
            {
              eventId: `ws_${target.stationId}_${nowMs}`,
              type: evtType,
              unitKey: firstUnclaimed?.unitKey ?? null,
              occurredAtMs: nowMs,
              quality: 90,
              stationId: target.stationId,
              coords: {
                x: playerPosRef.current.x,
                z: playerPosRef.current.z,
                interiorId: buildingInteriorSession?.building.id ?? null,
              },
              ...(eventPayload ? { payload: eventPayload } : {}),
            },
          ],
          playerPos: {
            x: playerPosRef.current.x,
            z: playerPosRef.current.z,
            interiorId: buildingInteriorSession?.building.id ?? null,
          },
        });
        if (!simState.active) {
          if (res.session) setFsWorkSession(res.session);
          if (res.workplace) setFsWorkplace(res.workplace);
        }
        if (res.acceptedEventIds.length > 0) {
          if (carriedWorkObject && target.actionKind !== 'handle_incident') {
            setCarriedWorkObject(null);
          }
          if (
            evtType === 'handle_incident' ||
            evtType === 'resolve_incident' ||
            evtType === 'resolve_factory_incident' ||
            evtType === 'resolve_class_incident'
          ) {
            showToast(
              String(
                res.session.state?.lastOrderSummary ||
                  `Berhasil menyelesaikan ${station?.objectName || target.label}!`
              )
            );
          } else if (evtType === 'restock_shelf' || evtType === 'restock_stall') {
            showToast(`Stok ${station?.objectName || target.stationId} berhasil diisi ulang penuh!`);
          } else if (evtType === 'load_machine') {
            showToast(
              String(
                res.session.state?.lastOrderSummary ||
                  `Bahan berhasil dimuat ke ${station?.objectName || target.stationId}!`
              )
            );
          } else {
            showToast(
              `Tugas di ${station?.objectName || target.label} tercatat! (${res.session.counters.unitsDone} unit)`
            );
          }
        } else if (res.rejectedEvents.length > 0) {
          showToast(res.rejectedEvents[0].reason || 'Tugas belum dapat diproses.');
        }
      } catch (err) {
        showToast((err as Error)?.message || 'Gagal mencatat aksi kerja.');
      } finally {
        setWorkBusy(false);
      }
    },
    [
      activeWorkSession,
      activeWorkplace,
      buildingInteriorSession,
      carriedWorkObject,
      character,
      gameConfig.dayDurationMs,
      gameConfig.epochMs,
      handleWorkClockIn,
      handleWorkClockOut,
      handleWorkToggleBreak,
      serverNow,
      showToast,
      simState.active,
      workBusy,
    ]
  );

  const handleActionTrigger = async (selectedAction?: NearbyInteractAction) => {
    const resolvedAction = selectedAction ?? nearbyActions[0] ?? null;
    const activeTarget: NearbyInteractTarget = resolvedAction?.target ?? nearbyTarget;
    if (!activeTarget || actionBusy || !character || character.activeSleep || sleepSummaryModal) return;

    const nowMs = Date.now();
    if (nowMs - lastActionTriggerAtRef.current < INTERACTION_BALANCE_CONFIG.clientDebounceMs) {
      return;
    }
    lastActionTriggerAtRef.current = nowMs;

    if (resolvedAction?.locked) {
      showToast(resolvedAction.lockReason || 'Aksi ini belum tersedia saat ini.');
      return;
    }

    const uiOverride = resolvedAction?.uiOverride;
    if (uiOverride) {
      switch (uiOverride.intent) {
        case 'open_rest':
          setWellnessGameMode('rest');
          return;
        case 'open_property_detail':
          setDetailPropertyId(uiOverride.propertyId);
          return;
        case 'enter_property_direct':
          await handleEnterPropertyDirect(uiOverride.propertyId);
          return;
        case 'open_npc_options':
          openNpcGated(uiOverride.npcId);
          return;
        case 'open_vehicle_garage':
          setGarageOpen(true);
          return;
        case 'open_house_search':
          setHouseSearchOpen(true);
          return;
        case 'zone_npc_greet':
          triggerLocalBubble(uiOverride.message);
          showToast(uiOverride.message);
          return;
      }
    }

    switch (activeTarget.type) {
      case 'vehicle_board':
        setActionBusy(true);
        try {
          const asPassenger = Boolean(activeTarget.asPassenger);
          await callMountVehicle(activeTarget.vehicleId, asPassenger, tabSessionId);
          showToast(
            asPassenger
              ? activeTarget.label.startsWith('Bonceng Motor ')
                ? `Membonceng ${activeTarget.label.replace(/^Bonceng Motor /, '')}`
                : `Menumpang ${activeTarget.label.replace(/^Numpang /, '')}`
              : `Mengendarai ${activeTarget.label.replace(/^Naik /, '')}`
          );
        } catch (err) {
          showToast((err as Error)?.message || 'Gagal menaiki kendaraan.');
        } finally {
          setActionBusy(false);
        }
        return;
      case 'ojek_pangkalan':
        setPhoneOjekPangkalanId(activeTarget.pangkalanId);
        setPhoneInitialApp('ojek');
        setPhoneOpen(true);
        return;
      case 'ojek_board':
        await handleBoardOjek(activeTarget.rideId);
        return;
      case 'warung':
        openGatedMenu('warung', {
          onOpen: ({ destination }) => {
            setWarungOpen(true);
            registerOpenGatedModal('warung', destination, () => setWarungOpen(false));
          },
        });
        return;
      case 'kontrakan':
        setWellnessGameMode('rest');
        return;
      case 'bath':
        handleBathAction();
        return;
      case 'clinic':
        openClinicGated(activeTarget.clinicId);
        return;
      case 'school':
        openCoursesGated();
        return;
      case 'station':
        openTrainGated(null);
        return;
      case 'property':
        setDetailPropertyId(activeTarget.propertyId);
        return;
      case 'toko_mebel':
        openTokoMebelGated('shop');
        return;
      case 'penampungan':
        openGatedMenu('penampungan', {
          onOpen: ({ destination }) => {
            setHomelessSleepTarget({
              mode: 'shelter',
              label: destination?.label || PENAMPUNGAN_POS.label,
            });
            registerOpenGatedModal('homeless_sleep', destination, () =>
              setHomelessSleepTarget(null)
            );
          },
        });
        return;
      case 'emperan':
        openGatedMenu('emperan', {
          targetSpotId: activeTarget.spotId,
          onOpen: ({ destination }) => {
            setHomelessSleepTarget({
              mode: 'emperan',
              spotId: activeTarget.spotId,
              label: activeTarget.label,
            });
            registerOpenGatedModal('homeless_sleep', destination, () =>
              setHomelessSleepTarget(null)
            );
          },
        });
        return;
      case 'interior_exit':
        if (businessSession) {
          handleExitBusiness();
          return;
        }
        await handleExitInterior();
        return;
      case 'interior_bath':
        if (interiorState?.mode === 'preview') {
          showToast('Mode Survei hanya pratinjau. Sewa atau beli untuk menggunakan kamar mandi.');
          return;
        }
        setActionBusy(true);
        try {
          await callBatheAtHome(interiorState?.property.id);
          showToast('Mandi nyaman di rumah! Kebersihan +70% & Mood +18%.');
        } catch (err) {
          showToast((err as Error)?.message || 'Gagal mandi di rumah.');
        } finally {
          setActionBusy(false);
        }
        return;
      case 'interior_sleep':
        if (interiorState?.mode === 'preview') {
          showToast('Mode Survei hanya pratinjau. Sewa atau beli untuk tidur di sini.');
          return;
        }
        setActionBusy(true);
        try {
          await callSleepAtHome('start', 'home', interiorState?.property.id);
          showToast(`Mulai tidur di ${interiorState?.property.name}...`);
        } catch (err) {
          showToast((err as Error)?.message || 'Gagal mulai tidur di rumah.');
        } finally {
          setActionBusy(false);
        }
        return;
      case 'interior_eat':
        setFurnitureModal({ open: true, tab: 'inventory' });
        return;
      case 'job_site': {
        if (
          activeWorkSession?.status === 'awaiting_claim' &&
          activeWorkSession.jobId === activeTarget.jobId
        ) {
          setWorkPayslipClaimResult(null);
          setWorkPayslipOpen(true);
        } else if (
          activeWorkSession?.status === 'working' &&
          activeWorkSession.jobId === activeTarget.jobId
        ) {
          showToast(
            'Shift aktif! Gunakan stasiun kerja di ruangan untuk bekerja atau papan absen untuk pulang.'
          );
        } else if (character.currentJob?.jobId === activeTarget.jobId) {
          if (activeTarget.jobId === 'kurir' || activeTarget.jobId === 'ojek_online' || activeTarget.jobId === 'sopir_angkot' || activeTarget.jobId === 'sopir_logistik') {
            await handleWorkClockIn(false);
          } else {
            showToast('Masuk & gunakan papan atau meja absen kerja di dalam tempat kerja untuk memulai shift.');
          }
        } else {
          openJobsGated(activeTarget.jobId);
        }
        return;
      }
      case 'bank':
        openBankGated(true);
        return;
      case 'atm':
        openBankGated(false);
        return;
      case 'kantor_desa':
        openBusinessGated({ view: 'create', businessId: null, forceKantorDesa: true });
        return;
      case 'pasar_grosir':
        openWholesaleGated(
          businesses.find((b) => b.ownerId === character.uid && b.status === 'active')?.id ?? null
        );
        return;
      case 'balai_lelang':
        openAuctionGated();
        return;
      case 'business':
        openGatedMenu('business_shop', {
          targetBusinessId: activeTarget.businessId,
          onOpen: ({ destination }) => {
            setShopBusinessId(activeTarget.businessId);
            registerOpenGatedModal('business_shop', destination, () => setShopBusinessId(null));
          },
        });
        return;
      case 'biz_cashier':
        setShopBusinessId(activeTarget.businessId);
        return;
      case 'biz_craft':
        openBusinessGated({ view: 'craft', businessId: activeTarget.businessId });
        return;
      case 'biz_manage':
        openBusinessGated({ view: 'manage', businessId: activeTarget.businessId });
        return;
      case 'biz_work': {
        const bizJobId = `biz_${activeTarget.businessId}`;
        if (
          activeWorkSession?.status === 'awaiting_claim' &&
          activeWorkSession.jobId === bizJobId
        ) {
          setWorkPayslipClaimResult(null);
          setWorkPayslipOpen(true);
          return;
        }
        if (
          activeWorkSession?.status === 'working' &&
          activeWorkSession.jobId === bizJobId
        ) {
          if (activeWorkSession.mode !== 'active') {
            await handleWorkToggleBreak();
            return;
          }
          const fam = activeWorkSession.runtimeFamily;
          const snap = buildWorkQueueVisualSnapshot({
            workplaceId: activeWorkSession.workplaceId,
            runtimeFamily: fam,
            workplace: activeWorkplace,
            session: activeWorkSession,
            localUid: character.uid,
            rankIndex: character.currentJob?.rankIndex ?? 0,
            nowMs: serverNow,
            dayDurationMs: gameConfig.dayDurationMs,
            epochMs: gameConfig.epochMs,
          });
          const targetNpc = snap.queueNpcs.find((n) => !n.isClaimedByOther);
          if (!targetNpc) {
            showToast('Belum ada pelanggan tersedia di antrean usaha.');
            return;
          }
          const claimEvtType = fam === 'lapak_niaga' ? 'claim_buyer' : 'claim_customer';
          const claimStationId = fam === 'lapak_niaga' ? 'timbangan_lapak' : 'pos_kasir';
          const curInteriorId = buildingInteriorSession?.building.id ?? businessSession?.id ?? null;
          if (activeWorkplace?.claimedUnits?.[targetNpc.unitKey]?.uid !== character.uid) {
            setWorkBusy(true);
            try {
              const claimNow = Date.now();
              const claimRes = await callSubmitWorkEvents({
                sessionId: activeWorkSession.sessionId,
                events: [
                  {
                    eventId: `ws_biz_claim_${targetNpc.unitKey}_${claimNow}`,
                    type: claimEvtType,
                    unitKey: targetNpc.unitKey,
                    occurredAtMs: claimNow,
                    stationId: claimStationId,
                    coords: {
                      x: playerPosRef.current.x,
                      z: playerPosRef.current.z,
                      interiorId: curInteriorId,
                    },
                  },
                ],
                playerPos: {
                  x: playerPosRef.current.x,
                  z: playerPosRef.current.z,
                  interiorId: curInteriorId,
                },
              });
              if (!simState.active) {
                if (claimRes.session) setFsWorkSession(claimRes.session);
                if (claimRes.workplace) setFsWorkplace(claimRes.workplace);
              }
              if (claimRes.rejectedEvents.length > 0 && claimRes.acceptedEventIds.length === 0) {
                showToast(claimRes.rejectedEvents[0].reason || 'Pelanggan sudah dilayani rekan kerja.');
                return;
              }
            } catch (err) {
              showToast((err as Error)?.message || 'Gagal memanggil pelanggan usaha.');
              return;
            } finally {
              setWorkBusy(false);
            }
          }
          if (fam === 'lapak_niaga') {
            setLapakScaleState({
              open: true,
              unitKey: targetNpc.unitKey,
              unitIndex: targetNpc.queueIndex,
              openedAtMs: Date.now(),
            });
          } else {
            setMinimarketPosState({
              open: true,
              mode: 'pos',
              unitKey: targetNpc.unitKey,
              unitIndex: targetNpc.queueIndex,
              openedAtMs: Date.now(),
            });
          }
          return;
        }
        if (character.currentJob?.jobId === bizJobId) {
          await handleWorkClockIn(false);
        } else {
          openJobsGated(bizJobId);
        }
        return;
      }
      case 'polsek':
        if (character.currentJob?.jobId === 'polisi' && !isJailed) {
          setPoliceOpen(true);
        } else {
          openLawGated();
        }
        return;
      case 'agent_office':
        openAgentGated('agent');
        return;
      case 'land_plot':
        setLandConstructionModal({
          open: true,
          tab: 'land',
          plotId: activeTarget.plotId,
        });
        return;
      case 'construction':
        setLandConstructionModal({
          open: true,
          tab: 'active',
          plotId: activeTarget.plotId,
        });
        return;
      case 'npc':
        openNpcGated(activeTarget.npcId);
        return;
      case 'dealer':
        openDealerGated(activeTarget.dealerId);
        return;
      case 'spbu':
        openSpbuGated();
        return;
      case 'workshop':
        openWorkshopGated(null);
        return;
      case 'samsat_sim':
        openSamsatSimGated();
        return;
      case 'building_enter':
        await handleEnterBuilding(activeTarget.buildingId);
        return;
      case 'highway_gate': {
        const curZ = (character.currentZone || 'cicalengka') as ZoneId;
        const gate = getIntercityGatesForZone(curZ).find((g) => g.id === activeTarget.gateId);
        if (gate) {
          await handleCrossHighwayGate(gate);
        }
        return;
      }
      case 'work_station':
        await handleWorkStationInteract(activeTarget);
        return;
      case 'minigame_arena':
        openMinigameLobby(activeTarget.venueId);
        return;
      case 'building_exit':
        await handleExitBuilding();
        return;
      case 'building_counter': {
        const curBldgId = buildingInteriorSession?.building.id ?? activeTarget.buildingId;
        switch (activeTarget.action) {
          case 'train':
            openTrainGated(null);
            return;
          case 'clinic': {
            const clinicTarget =
              curBldgId === 'klinik_swasta' ||
              curBldgId === 'klinik_bandung' ||
              curBldgId === 'klinik_rancaekek' ||
              curBldgId === 'puskesmas_nagreg'
                ? curBldgId
                : 'puskesmas';
            openClinicGated(clinicTarget);
            return;
          }
          case 'bank':
            openBankGated(true);
            return;
          case 'atm':
            openBankGated(false);
            return;
          case 'apply_mortgage':
            openMortgageDeskGated();
            return;
          case 'gov_main':
            if (curBldgId === 'kantor_agen') {
              openAgentGated('agent');
            } else if (curBldgId === 'gedung_sate') {
              const targetGovJob = 'staf_gedung_sate';
              if (
                activeWorkSession?.status === 'awaiting_claim' &&
                activeWorkSession.jobId === targetGovJob
              ) {
                setWorkPayslipClaimResult(null);
                setWorkPayslipOpen(true);
              } else if (
                activeWorkSession?.status === 'working' &&
                activeWorkSession.jobId === targetGovJob
              ) {
                showToast('Shift arsip aktif! Gunakan Meja Layanan & Rak Arsip Gedung Sate.');
              } else if (character.currentJob?.jobId === targetGovJob) {
                showToast('Gunakan Meja Absen di dalam ruangan untuk memulai shift kerja 3D.');
              } else {
                openJobsGated(targetGovJob);
              }
            } else {
              openBusinessGated({ view: 'create', businessId: null, forceKantorDesa: true });
            }
            return;
          case 'gov_secondary':
            if (curBldgId === 'kantor_agen' || curBldgId === 'gedung_sate') {
              openMortgageDeskGated();
            } else if (curBldgId === 'soekarno_hatta' || curBldgId === 'perumahan_kencana') {
              setHouseSearchOpen(true);
            } else if (curBldgId === 'gardu_pandang_nagreg') {
              openJobsGated('pemandu_wisata_nagreg');
            } else {
              setLandConstructionModal({ open: true, tab: 'land', plotId: null });
            }
            return;
          case 'polsek':
          case 'law_jail':
            if (character.currentJob?.jobId === 'polisi' && !isJailed) {
              setPoliceOpen(true);
            } else {
              openLawGated();
            }
            return;
          case 'school':
            if (curBldgId === 'school_bandung') {
              if (
                activeWorkSession?.status === 'working' &&
                activeWorkSession.jobId === 'guru_honorer'
              ) {
                showToast(
                  'Shift mengajar aktif! Ambil buku di Rak Kelas, tulis materi di Papan Tulis, bimbing murid, lalu koreksi LKS di Meja Guru.'
                );
              } else if (
                activeWorkSession?.status === 'awaiting_claim' &&
                activeWorkSession.jobId === 'guru_honorer'
              ) {
                setWorkPayslipClaimResult(null);
                setWorkPayslipOpen(true);
              } else if (character.currentJob?.jobId === 'guru_honorer') {
                showToast('Gunakan Meja Piket & Agenda Guru di dalam kelas untuk absen masuk.');
              } else {
                openJobsGated('guru_honorer');
              }
            } else {
              openCoursesGated();
            }
            return;
          case 'penampungan':
            openGatedMenu('penampungan', {
              onOpen: ({ destination }) => {
                setHomelessSleepTarget({
                  mode: 'shelter',
                  label: destination?.label || PENAMPUNGAN_POS.label,
                });
                registerOpenGatedModal('homeless_sleep', destination, () =>
                  setHomelessSleepTarget(null)
                );
              },
            });
            return;
          case 'bath':
          case 'kontrakan_bath':
            handleBathAction();
            return;
          case 'kontrakan_rest':
            setWellnessGameMode('rest');
            return;
          case 'shop_primary':
            if (curBldgId === 'toko_mebel') {
              openTokoMebelGated('shop');
            } else if (
              curBldgId === 'koridor_braga' &&
              (character.currentJob?.jobId === 'barista_braga' ||
                activeWorkSession?.jobId === 'barista_braga')
            ) {
              if (
                activeWorkSession?.status === 'working' &&
                activeWorkSession.jobId === 'barista_braga'
              ) {
                await handleWorkStationInteract({
                  type: 'work_station',
                  workplaceId: 'koridor_braga',
                  stationId: 'pos_kasir',
                  role: 'counter_pos',
                  actionKind: 'serve_unit',
                  label: 'Racik & Tagih Pelanggan Kafe',
                });
              } else if (
                activeWorkSession?.status === 'awaiting_claim' &&
                activeWorkSession.jobId === 'barista_braga'
              ) {
                setWorkPayslipClaimResult(null);
                setWorkPayslipOpen(true);
              } else {
                showToast('Gunakan Papan Jadwal Barista Braga untuk absen masuk shift.');
              }
            } else {
              openGatedMenu('warung', {
                onOpen: ({ destination }) => {
                  setWarungOpen(true);
                  registerOpenGatedModal('warung', destination, () => setWarungOpen(false));
                },
              });
            }
            return;
          case 'job_kasir':
          case 'job_pabrik': {
            const targetJob =
              activeTarget.action === 'job_kasir'
                ? curBldgId === 'ruko_dangdeur' || curBldgId === 'minimarket_rancaekek'
                  ? 'kasir_dangdeur'
                  : curBldgId === 'kios_oleh_oleh_nagreg' || curBldgId === 'minimarket_nagreg'
                    ? 'pemandu_wisata_nagreg'
                    : curBldgId === 'koridor_braga' ||
                        curBldgId === 'plaza_cibiru' ||
                        curBldgId === 'antapani_square' ||
                        curBldgId === 'pasteur_mart' ||
                        curBldgId === 'pvj_mall_bandung'
                      ? 'barista_braga'
                      : 'kasir_minimarket'
                : curBldgId === 'gudang_ekspedisi_rancaekek'
                  ? 'operator_gudang_rancaekek'
                  : 'buruh_pabrik';
            const embodiedRetailOrLapakMap: Record<
              string,
              {
                workplaceId: string;
                stationId: string;
                role: 'counter_pos' | 'scale';
                label: string;
                boardMsg: string;
              }
            > = {
              kasir_minimarket: {
                workplaceId: 'minimarket',
                stationId: 'pos_kasir',
                role: 'counter_pos',
                label: 'Layani Pelanggan di Kasir',
                boardMsg: 'Gunakan Papan Absen di pojok kasir untuk absen masuk shift.',
              },
              kasir_dangdeur: {
                workplaceId: 'ruko_dangdeur',
                stationId: 'pos_kasir',
                role: 'counter_pos',
                label: 'Layani Pelanggan di Kasir',
                boardMsg: 'Gunakan Papan Absen di pojok ruko untuk absen masuk shift.',
              },
              barista_braga: {
                workplaceId: 'koridor_braga',
                stationId: 'pos_kasir',
                role: 'counter_pos',
                label: 'Racik & Tagih Pelanggan Kafe',
                boardMsg: 'Gunakan Papan Jadwal Barista Braga untuk absen masuk shift.',
              },
              pemandu_wisata_nagreg: {
                workplaceId: 'kios_oleh_oleh_nagreg',
                stationId: 'timbangan_lapak',
                role: 'scale',
                label: 'Timbang & Layani Wisatawan',
                boardMsg: 'Gunakan Papan Absen Kios Nagreg untuk absen masuk shift.',
              },
            };
            const embodiedCfg = embodiedRetailOrLapakMap[targetJob];
            if (embodiedCfg) {
              if (
                activeWorkSession?.status === 'working' &&
                activeWorkSession.jobId === targetJob
              ) {
                await handleWorkStationInteract({
                  type: 'work_station',
                  workplaceId: embodiedCfg.workplaceId,
                  stationId: embodiedCfg.stationId,
                  role: embodiedCfg.role,
                  actionKind: 'serve_unit',
                  label: embodiedCfg.label,
                });
              } else if (
                activeWorkSession?.status === 'awaiting_claim' &&
                activeWorkSession.jobId === targetJob
              ) {
                setWorkPayslipClaimResult(null);
                setWorkPayslipOpen(true);
              } else if (character.currentJob?.jobId === targetJob) {
                showToast(embodiedCfg.boardMsg);
              } else {
                openJobsGated(targetJob);
              }
              return;
            }
            if (targetJob === 'buruh_pabrik' || targetJob === 'operator_gudang_rancaekek') {
              if (
                activeWorkSession?.status === 'working' &&
                activeWorkSession.jobId === targetJob
              ) {
                showToast(
                  targetJob === 'operator_gudang_rancaekek'
                    ? 'Shift sortir aktif! Angkat peti kargo di Area Bongkar lalu muat ke Jalur Sortir.'
                    : 'Shift pabrik aktif! Ambil bahan baku lalu muat ke Mesin Tenun & bawa ke Meja QC.'
                );
              } else if (
                activeWorkSession?.status === 'awaiting_claim' &&
                activeWorkSession.jobId === targetJob
              ) {
                setWorkPayslipClaimResult(null);
                setWorkPayslipOpen(true);
              } else if (character.currentJob?.jobId === targetJob) {
                showToast(
                  targetJob === 'operator_gudang_rancaekek'
                    ? 'Gunakan Meja Absen Kepala Gudang untuk absen masuk shift.'
                    : 'Gunakan Meja Absen Mandor Pabrik untuk absen masuk shift.'
                );
              } else {
                openJobsGated(targetJob);
              }
              return;
            }
            openJobsGated(targetJob);
            return;
          }
          case 'market_primary':
            if (
              curBldgId === 'pasar_grosir' ||
              curBldgId === 'pasar_wisata_nagreg' ||
              curBldgId === 'pasar_kosambi_bandung'
            ) {
              openWholesaleGated(
                businesses.find((b) => b.ownerId === character.uid && b.status === 'active')?.id ?? null
              );
            } else if (curBldgId === 'balai_lelang') {
              openAuctionGated();
            } else if (
              activeWorkSession?.status === 'working' &&
              activeWorkSession.jobId === 'pedagang_pasar'
            ) {
              await handleWorkStationInteract({
                type: 'work_station',
                workplaceId: 'pasar',
                stationId: 'timbangan_lapak',
                role: 'scale',
                actionKind: 'serve_unit',
                label: 'Timbang & Layani Pembeli',
              });
            } else if (
              activeWorkSession?.status === 'awaiting_claim' &&
              activeWorkSession.jobId === 'pedagang_pasar'
            ) {
              setWorkPayslipClaimResult(null);
              setWorkPayslipOpen(true);
            } else if (character.currentJob?.jobId === 'pedagang_pasar') {
              showToast('Gunakan Pos Retribusi Kepala Pasar untuk absen masuk lapak.');
            } else {
              openJobsGated('pedagang_pasar');
            }
            return;
          case 'dealer':
            openDealerGated(curBldgId);
            return;
          case 'workshop':
            openWorkshopGated(null);
            return;
          case 'masjid_pray':
            setWellnessGameMode('masjid');
            return;
        }
        return;
      }
    }
  };

  const handleOpenDecorationMode = useCallback(() => {
    if (!interiorState || interiorState.mode !== 'resident') return;
    setDraftFurniture([...(interiorState.property.furniture || [])]);
    setSelectedFurnitureId(null);
    setPendingFurnitureId(null);
    setPendingRotation(0);
    setHoverCell(null);
    setDecorationMode(true);
  }, [interiorState]);

  const handleRotateDeco = useCallback(() => {
    const nextRot = (r: 0 | 90 | 180 | 270): 0 | 90 | 180 | 270 =>
      ((r + 90) % 360) as 0 | 90 | 180 | 270;

    if (pendingFurnitureId) {
      setPendingRotation((prev) => nextRot(prev));
      return;
    }
    if (!selectedFurnitureId || !interiorState) return;
    const cols = interiorState.property.layout?.gridCols ?? 6;
    const rows = interiorState.property.layout?.gridRows ?? 6;
    const current = draftFurniture.find((f) => f.instanceId === selectedFurnitureId);
    if (!current) return;
    const candidateRot = nextRot(current.rot);
    if (
      canPlaceFurnitureAt(
        current.furnitureId,
        current.gx,
        current.gz,
        candidateRot,
        cols,
        rows,
        draftFurniture,
        current.instanceId
      )
    ) {
      setDraftFurniture((prev) =>
        prev.map((f) => (f.instanceId === current.instanceId ? { ...f, rot: candidateRot } : f))
      );
    } else {
      showToast('Tidak cukup ruang untuk memutar furnitur di posisi ini.');
    }
  }, [pendingFurnitureId, selectedFurnitureId, interiorState, draftFurniture, showToast]);

  const handleNudgeSelected = useCallback(
    (dx: number, dz: number) => {
      if (!selectedFurnitureId || !interiorState) return;
      const cols = interiorState.property.layout?.gridCols ?? 6;
      const rows = interiorState.property.layout?.gridRows ?? 6;
      const current = draftFurniture.find((f) => f.instanceId === selectedFurnitureId);
      if (!current) return;
      const ngx = current.gx + dx;
      const ngz = current.gz + dz;
      if (
        canPlaceFurnitureAt(
          current.furnitureId,
          ngx,
          ngz,
          current.rot,
          cols,
          rows,
          draftFurniture,
          current.instanceId
        )
      ) {
        setDraftFurniture((prev) =>
          prev.map((f) => (f.instanceId === current.instanceId ? { ...f, gx: ngx, gz: ngz } : f))
        );
      }
    },
    [selectedFurnitureId, interiorState, draftFurniture]
  );

  const handleRemoveSelected = useCallback(() => {
    if (!selectedFurnitureId) return;
    setDraftFurniture((prev) => prev.filter((f) => f.instanceId !== selectedFurnitureId));
    setSelectedFurnitureId(null);
  }, [selectedFurnitureId]);

  const handleTapGridCell = useCallback(
    (gx: number, gz: number) => {
      if (!interiorState || !character) return;
      const cols = interiorState.property.layout?.gridCols ?? 6;
      const rows = interiorState.property.layout?.gridRows ?? 6;

      if (pendingFurnitureId) {
        const isOwner = interiorState.property.ownerId === character.uid;
        const isMine = (f: FurniturePlacement) =>
          f.ownerUid === character.uid || (!f.ownerUid && isOwner);
        // Hitung stok total yang dimiliki (gudang + yang sudah terpasang milik saya)
        const placedBefore = (interiorState.property.furniture || []).filter(
          (f) => f.furnitureId === pendingFurnitureId && isMine(f)
        ).length;
        const warehouseQty =
          inventory.find((i) => i.category === 'furniture' && i.itemId === pendingFurnitureId)
            ?.quantity ?? 0;
        const usedInDraft = draftFurniture.filter(
          (f) => f.furnitureId === pendingFurnitureId && isMine(f)
        ).length;
        if (usedInDraft >= warehouseQty + placedBefore) {
          showToast('Stok furnitur ini di gudang sudah habis terpasang.');
          return;
        }
        if (
          !canPlaceFurnitureAt(
            pendingFurnitureId,
            gx,
            gz,
            pendingRotation,
            cols,
            rows,
            draftFurniture
          )
        ) {
          showToast('Posisi bertabrakan atau melewati batas lantai.');
          return;
        }
        const meta = FURNITURE_CATALOG.find((c) => c.id === pendingFurnitureId);
        const newId = `furn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        setDraftFurniture((prev) => [
          ...prev,
          {
            instanceId: newId,
            furnitureId: pendingFurnitureId,
            gx,
            gz,
            rot: pendingRotation,
            ownerUid: character.uid,
          },
        ]);
        setSelectedFurnitureId(newId);
        setPendingFurnitureId(null);
        showToast(`${meta?.name || 'Furnitur'} diletakkan.`);
        return;
      }

      if (selectedFurnitureId) {
        const current = draftFurniture.find((f) => f.instanceId === selectedFurnitureId);
        if (!current) return;
        if (
          canPlaceFurnitureAt(
            current.furnitureId,
            gx,
            gz,
            current.rot,
            cols,
            rows,
            draftFurniture,
            current.instanceId
          )
        ) {
          setDraftFurniture((prev) =>
            prev.map((f) => (f.instanceId === current.instanceId ? { ...f, gx, gz } : f))
          );
        } else {
          showToast('Tidak bisa memindah ke ubin tersebut.');
        }
      }
    },
    [
      interiorState,
      character,
      pendingFurnitureId,
      pendingRotation,
      selectedFurnitureId,
      draftFurniture,
      inventory,
      showToast,
    ]
  );

  const handleSaveDecoration = async () => {
    if (!interiorState || !character) return;
    setSavingDecoration(true);
    try {
      const isOwner = interiorState.property.ownerId === character.uid;
      const mineToSave = draftFurniture.filter(
        (f) => f.ownerUid === character.uid || (!f.ownerUid && isOwner)
      );
      const res = await callPlaceFurniture(interiorState.property.id, mineToSave);
      setInteriorState((prev) =>
        prev ? { ...prev, property: { ...prev.property, furniture: res.furniture } } : null
      );
      setDecorationMode(false);
      showToast('Tata letak dekorasi berhasil disimpan ke server!');
    } catch (err) {
      showToast((err as Error)?.message || 'Gagal menyimpan dekorasi.');
    } finally {
      setSavingDecoration(false);
    }
  };

  // Pintasan keyboard Mode Dekorasi (R putar, Delete hapus, Escape batal)
  useEffect(() => {
    if (!decorationMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTextInputElement(e.target)) return;
      if (e.code === 'KeyR') handleRotateDeco();
      else if (e.code === 'Delete' || e.code === 'Backspace') handleRemoveSelected();
      else if (e.code === 'Escape') setDecorationMode(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [decorationMode, handleRotateDeco, handleRemoveSelected]);

  const handleZoomStep = useCallback(
    (delta: number) => {
      if (droneMode) {
        const d = droneControlRef.current;
        const nextAlt = THREE.MathUtils.clamp((d.goalAltitude ?? d.altitude) + delta * 5, 10, 95);
        d.goalAltitude = nextAlt;
        setDroneTelemetry((prev) => ({ ...prev, altitude: Math.round(nextAlt) }));
        return;
      }
      cameraOrbitRef.current.distance = THREE.MathUtils.clamp(
        cameraOrbitRef.current.distance + delta,
        4.2,
        16
      );
    },
    [droneMode]
  );

  const handleToggleDroneMode = useCallback(() => {
    setDroneMode((prev) => {
      if (prev) return false;
      const px = playerPosRef.current.x;
      const pz = playerPosRef.current.z;
      const zone = character?.currentZone || 'cicalengka';
      const overviewZ = zone === 'cicalengka' ? 0 : -16;
      const overviewAlt = zone === 'cicalengka' ? 68 : 44;
      droneControlRef.current = {
        targetX: px,
        targetZ: pz,
        altitude: 22,
        yaw: cameraOrbitRef.current.yaw,
        pitch: 0.58,
        autoOrbit: droneAutoOrbit,
        goalX: 0,
        goalZ: overviewZ,
        goalAltitude: overviewAlt,
        goalPitch: zone === 'cicalengka' ? 0.85 : 0.74,
        goalYaw: 0.42,
      };
      setDronePresetId('overview');
      setDroneTelemetry({
        altitude: overviewAlt,
        x: Math.round(px),
        z: Math.round(pz),
        pitchDeg: zone === 'cicalengka' ? 49 : 42,
      });
      return true;
    });
  }, [character?.currentZone, droneAutoOrbit]);

  const handleSelectDronePreset = useCallback((preset: DronePreset) => {
    const d = droneControlRef.current;
    d.goalX = preset.x;
    d.goalZ = preset.z;
    d.goalAltitude = preset.altitude;
    d.goalPitch = preset.pitch;
    if (typeof preset.yaw === 'number') {
      d.goalYaw = preset.yaw;
    }
    setDronePresetId(preset.id);
    setDroneTelemetry((prev) => ({
      ...prev,
      altitude: Math.round(preset.altitude),
      pitchDeg: Math.round(THREE.MathUtils.radToDeg(preset.pitch)),
    }));
  }, []);

  const handleChangeDroneAltitude = useCallback((alt: number) => {
    const clamped = THREE.MathUtils.clamp(alt, 10, 95);
    droneControlRef.current.goalAltitude = clamped;
    setDroneTelemetry((prev) => ({ ...prev, altitude: Math.round(clamped) }));
  }, []);

  const handleSetDronePitch = useCallback((pitch: number) => {
    const clamped = THREE.MathUtils.clamp(pitch, 0.2, 1.46);
    droneControlRef.current.goalPitch = clamped;
    setDroneTelemetry((prev) => ({
      ...prev,
      pitchDeg: Math.round(THREE.MathUtils.radToDeg(clamped)),
    }));
  }, []);

  const handleToggleDroneAutoOrbit = useCallback(() => {
    setDroneAutoOrbit((prev) => {
      const next = !prev;
      droneControlRef.current.autoOrbit = next;
      return next;
    });
  }, []);

  const handleWorldReady = useCallback(() => {
    setWorldReady(true);
  }, []);

  const anyModalOpen =
    decorationMode ||
    warungOpen ||
    jobsOpen ||
    profileOpen ||
    livingNeedsOpen ||
    clinicOpen ||
    courseOpen ||
    trainOpen ||
    houseSearchOpen ||
    myPropertyOpen ||
    offersOpen ||
    furnitureModal.open ||
    Boolean(detailPropertyId) ||
    Boolean(homelessSleepTarget) ||
    bankModal.open ||
    businessModal.open ||
    Boolean(shopBusinessId) ||
    wholesaleModal.open ||
    marketplaceOpen ||
    auctionOpen ||
    economyOpen ||
    lawOpen ||
    policeOpen ||
    Boolean(npcDialogId) ||
    questsOpen ||
    mortgageSecurityModal.open ||
    landConstructionModal.open ||
    agentDeveloperModal.open ||
    dealerModal.open ||
    spbuOpen ||
    workshopModal.open ||
    samsatSimOpen ||
    garageOpen ||
    minigameLobby.open ||
    phoneOpen ||
    worldMapOpen ||
    settingsOpen ||
    Boolean(wellnessGameMode) ||
    workPayslipOpen ||
    Boolean(character?.activeSleep) ||
    Boolean(sleepSummaryModal) ||
    Boolean(hospitalRescueModal);

  const isCutsceneMode = replayCutsceneActive || arrivalCutsceneActive;

  const canUseDrone =
    Boolean(character) &&
    !isCutsceneMode &&
    !interiorState &&
    !businessSession &&
    !buildingInteriorSession &&
    !character?.activeTrip &&
    !character?.activeSleep;

  useEffect(() => {
    if (droneMode && !canUseDrone) {
      setDroneMode(false);
    }
  }, [droneMode, canUseDrone]);

  useEffect(() => {
    if (!character || anyModalOpen || !canUseDrone || isCutsceneMode) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyV') {
        handleToggleDroneMode();
      } else if (e.code === 'Escape' && droneMode) {
        setDroneMode(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [character, anyModalOpen, canUseDrone, droneMode, handleToggleDroneMode, isCutsceneMode]);

  useEffect(() => {
    if (!character || isCutsceneMode) return;
    const onPhoneKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (e.code === 'Escape' && worldMapOpen) {
        setWorldMapOpen(false);
      } else if (e.code === 'Escape' && phoneOpen) {
        setPhoneOpen(false);
      } else if (e.code === 'KeyG' && (!anyModalOpen || worldMapOpen)) {
        setWorldMapOpen((prev) => !prev);
      } else if (e.code === 'KeyP' && (!anyModalOpen || phoneOpen)) {
        if (!phoneOpen) setPhoneInitialApp('home');
        setPhoneOpen((prev) => !prev);
      } else if (e.code === 'KeyM' && (!anyModalOpen || phoneOpen)) {
        if (phoneOpen && phoneInitialApp === 'city_menu') {
          setPhoneOpen(false);
        } else {
          setPhoneInitialApp('city_menu');
          setPhoneOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onPhoneKey);
    return () => window.removeEventListener('keydown', onPhoneKey);
  }, [character, anyModalOpen, phoneOpen, phoneInitialApp, worldMapOpen, isCutsceneMode]);

  const handleSelectCameraMode = useCallback((mode: CameraModeId) => {
    saveCameraMode(mode);
    setCameraMode(mode);
  }, []);

  const handleCycleCameraMode = useCallback(() => {
    setCameraMode((prev) => {
      const next = cycleCameraMode(prev);
      showToast(`Kamera: ${CAMERA_MODE_LABELS[next]}`);
      return next;
    });
  }, [showToast]);

  useEffect(() => {
    if (!character) return;
    const onCameraKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTextInputElement(e.target)) return;
      if (e.code === 'KeyC' && !anyModalOpen && !droneMode) {
        handleCycleCameraMode();
      } else if (e.code === 'KeyT' && !anyModalOpen && !droneMode) {
        e.preventDefault();
        setChatOpen((prev) => {
          if (!prev) {
            setChatFocusNonce((n) => n + 1);
          }
          return !prev;
        });
      } else if (e.code === 'Escape' && observeTarget && !anyModalOpen && !droneMode) {
        setObserveTarget(null);
      }
    };
    window.addEventListener('keydown', onCameraKey);
    return () => window.removeEventListener('keydown', onCameraKey);
  }, [character, anyModalOpen, droneMode, observeTarget, handleCycleCameraMode]);

  useEffect(() => {
    if (!observeDrawerOpen) return;
    const timer = window.setInterval(() => {
      setObserveSnapshotTick((t) => t + 1);
    }, 900);
    return () => window.clearInterval(timer);
  }, [observeDrawerOpen]);

  useEffect(() => {
    const ride = character?.activeOjekRide;
    if (!ride || ride.status !== 'riding') return;
    const arrivesAt = Number(ride.arrivesAtMs || 0);
    if (arrivesAt > 0 && serverNow >= arrivesAt) {
      void handleCompleteOjek(ride.rideId);
    }
  }, [character?.activeOjekRide, serverNow, handleCompleteOjek]);

  const currentPlayerPos = {
    x: playerPosRef.current.x,
    z: playerPosRef.current.z,
  };
  const effectiveWorldPos = useMemo(
    () =>
      buildingInteriorSession
        ? {
            x: buildingInteriorSession.building.entrance.x,
            z: buildingInteriorSession.building.entrance.z,
          }
        : { x: currentPlayerPos.x, z: currentPlayerPos.z },
    [buildingInteriorSession, currentPlayerPos.x, currentPlayerPos.z]
  );
  const currentZoneId = (character?.currentZone || 'cicalengka') as ZoneId;
  const activeDriveVehicle = useMemo<ActiveDriveVehicle | null>(() => {
    if (
      !character ||
      interiorState ||
      businessSession ||
      buildingInteriorSession ||
      character.activeTrip ||
      character.activeSleep
    ) {
      return null;
    }
    const vehCfg = getDefaultVehicleConfig();
    if (
      vehicleTestDrive &&
      vehicleTestDrive.status === 'active' &&
      serverNow < vehicleTestDrive.expiresAtMs &&
      (vehicleTestDrive.zone || 'cicalengka') === currentZoneId
    ) {
      const model = getVehicleModelById(vehicleTestDrive.modelId, vehCfg.vehicles);
      const dealerDef = vehCfg.dealer.dealers.find((d) => d.id === vehicleTestDrive.dealerId);
      const dealerLotId = dealerDef?.lotId || 'dealer_motor_baru';
      const parkingSpots = intercityZonesJson.parkingSpots as Record<
        string,
        { x: number; y: number; z: number; rotY?: number }
      >;
      const spot = (dealerDef?.id ? parkingSpots[dealerDef.id] : undefined) ?? parkingSpots[dealerLotId];
      const doorFallback = findLotPlacement(dealerLotId)?.door ?? { x: -32, z: -34.5 };
      const anchorX = spot?.x ?? doorFallback.x;
      const anchorY = spot?.y ?? 0.05;
      const anchorZ = spot?.z ?? doorFallback.z;
      const anchorRotY = spot?.rotY ?? 0;
      if (model) {
        return {
          mode: 'test_drive',
          vehicleId: `td_${character.uid}`,
          modelId: model.id,
          name: `${model.name} (Uji Coba)`,
          plateNumber: 'D TEST XX',
          category: model.category,
          color: vehicleTestDrive.color || model.colors[0] || '#1E293B',
          isElectric: Boolean(model.isElectric),
          fuel: model.tankCapacity,
          fuelCapacity: model.tankCapacity,
          condition: 100,
          odometerKm: 0,
          accessories: [],
          spawnPos: { x: anchorX, y: anchorY, z: anchorZ, rotY: anchorRotY },
          testDriveAnchor: {
            x: anchorX,
            z: anchorZ,
            expiresAtMs: vehicleTestDrive.expiresAtMs,
            maxRadiusMeters: vehCfg.dealer.testDrive.maxRadiusMeters,
          },
        };
      }
    }

    const activeRaceRoom =
      activeMinigameRoom &&
      activeMinigameRoom.kind === 'balap_motor' &&
      (activeMinigameRoom.status === 'countdown' || activeMinigameRoom.status === 'playing') &&
      activeMinigameRoom.zone === currentZoneId
        ? activeMinigameRoom
        : null;
    const raceVenue = activeRaceRoom ? getMinigameVenueById(activeRaceRoom.venueId) : null;
    const raceSlotIdx = activeRaceRoom
      ? Math.max(0, activeRaceRoom.participantUids.indexOf(character.uid))
      : 0;
    const raceGridPos =
      raceVenue?.startGrid?.[raceSlotIdx % Math.max(1, raceVenue.startGrid.length)] ??
      (raceVenue ? { x: raceVenue.center.x - 6, z: raceVenue.center.z, rotY: Math.PI / 2 } : null);

    const ownedDriving = vehicles.find(
      (v) =>
        v.status === 'driving' &&
        v.driverId === character.uid &&
        (v.id === character.drivingVehicleId ||
          (v.parkedPos?.zone || 'cicalengka') === currentZoneId)
    );
    if (!ownedDriving) {
      crossZoneDriveCarryRef.current = null;
      if (activeRaceRoom && raceGridPos) {
        const loanerModel =
          vehCfg.vehicles.models.find((m) => m.category === 'motor') ?? vehCfg.vehicles.models[0];
        if (loanerModel) {
          return {
            mode: 'race_loaner',
            vehicleId: `race_${character.uid}`,
            modelId: loanerModel.id,
            name: `${loanerModel.name} (Sirkuit)`,
            plateNumber: `GP ${String(raceSlotIdx + 1).padStart(2, '0')}`,
            category: 'motor',
            color: ['#EF4444', '#3B82F6', '#10B981', '#F59E0B', '#A855F7'][raceSlotIdx % 5],
            isElectric: Boolean(loanerModel.isElectric),
            fuel: loanerModel.tankCapacity,
            fuelCapacity: loanerModel.tankCapacity,
            condition: 100,
            odometerKm: 0,
            accessories: [],
            raceRoomId: activeRaceRoom.id,
            spawnPos: { x: raceGridPos.x, y: 0.1, z: raceGridPos.z, rotY: raceGridPos.rotY },
          };
        }
      }
      return null;
    }

    // Anti-duplikasi single-client: jangan kendalikan jika tab/sesi lain sedang aktif mengemudikannya di RTDB
    const liveRtdb = rtdbVehiclesMap[ownedDriving.id];
    if (
      liveRtdb &&
      liveRtdb.driverId === character.uid &&
      liveRtdb.sessionId &&
      liveRtdb.sessionId !== tabSessionId &&
      serverNow - (liveRtdb.updatedAt || 0) < 15_000
    ) {
      return null;
    }

    const model = getVehicleModelById(ownedDriving.modelId, vehCfg.vehicles);
    const vehPosMatchesZone = (ownedDriving.parkedPos?.zone || 'cicalengka') === currentZoneId;
    const resolvedSpawn = vehPosMatchesZone
      ? ownedDriving.parkedPos
      : character.lastPosition;
    const carry =
      crossZoneDriveCarryRef.current?.vehicleId === ownedDriving.id
        ? crossZoneDriveCarryRef.current
        : null;
    return {
      mode: 'owned',
      vehicleId: ownedDriving.id,
      modelId: ownedDriving.modelId,
      name: ownedDriving.name,
      plateNumber: ownedDriving.plateNumber,
      category: ownedDriving.category,
      color: ownedDriving.color,
      isElectric: Boolean(ownedDriving.isElectric ?? model?.isElectric),
      fuel: carry ? carry.fuelRemaining : ownedDriving.fuel,
      fuelCapacity: ownedDriving.fuelCapacity,
      condition: carry ? carry.condition : ownedDriving.condition,
      odometerKm: ownedDriving.odometerKm,
      initialDistanceKm: carry?.distanceKm ?? 0,
      initialOffroadKm: carry?.offroadKm ?? 0,
      initialCrashDamage: carry?.crashDamage ?? 0,
      accessories: ownedDriving.accessories ?? [],
      raceRoomId: activeRaceRoom?.id,
      spawnPos: activeRaceRoom && raceGridPos
        ? { x: raceGridPos.x, y: 0.1, z: raceGridPos.z, rotY: raceGridPos.rotY }
        : {
            x: resolvedSpawn?.x ?? currentPlayerPos.x,
            y: Math.max(0.1, resolvedSpawn?.y ?? 0.1),
            z: resolvedSpawn?.z ?? currentPlayerPos.z,
            rotY: resolvedSpawn?.rotY ?? 0,
          },
    };
  }, [
    activeMinigameRoom,
    buildingInteriorSession,
    businessSession,
    character,
    currentPlayerPos.x,
    currentPlayerPos.z,
    currentZoneId,
    interiorState,
    rtdbVehiclesMap,
    serverNow,
    tabSessionId,
    vehicleTestDrive,
    vehicles,
  ]);
  activeDriveVehicleRef.current = activeDriveVehicle;

  const activeDriveHumanPassengersCount = useMemo(() => {
    if (!activeDriveVehicle || !character) return 0;
    const rv = rtdbVehiclesMap[activeDriveVehicle.vehicleId];
    if (!rv?.passengers) return 0;
    return Object.values(rv.passengers).filter((p) => p && p.uid !== character.uid).length;
  }, [activeDriveVehicle, character, rtdbVehiclesMap]);

  useEffect(() => {
    if (
      !activeDriveVehicle ||
      activeDriveVehicle.category !== 'motor' ||
      activeDriveVehicle.modelId === 'npc_becak' ||
      activeDriveVehicle.mode === 'race_loaner'
    ) {
      if (motorCompanion) {
        setMotorCompanion(null);
        setMotorCompanionBubble(null);
      }
      return;
    }
    if (activeDriveHumanPassengersCount > 0 && motorCompanion) {
      const prevName = motorCompanion.name;
      setMotorCompanion(null);
      setMotorCompanionBubble(null);
      showToast(`${prevName} turun memberi kursi boncengan untuk pemain lain.`);
    }
  }, [activeDriveHumanPassengersCount, activeDriveVehicle, motorCompanion, showToast]);

  const handleToggleMotorCompanion = useCallback(() => {
    const drv = activeDriveVehicleRef.current;
    if (
      !drv ||
      drv.category !== 'motor' ||
      drv.modelId === 'npc_becak' ||
      drv.mode === 'race_loaner'
    ) {
      return;
    }
    if (activeDriveHumanPassengersCount > 0) {
      showToast('Kursi boncengan sudah dipakai penumpang lain.');
      return;
    }
    if (motorCompanion) {
      const bye = getCompanionAlightPhrase(motorCompanion.id);
      const prevName = motorCompanion.name;
      setMotorCompanion(null);
      setMotorCompanionBubble(null);
      showToast(`${prevName} turun: "${bye}"`);
      return;
    }
    const partner = pickMotorCompanionPartner({
      zone: currentZoneId,
      playerX: playerPosRef.current.x,
      playerZ: playerPosRef.current.z,
      npcWorldPosMap: npcWorldPosMapRef.current,
    });
    const greeting = getCompanionBoardPhrase(partner.id);
    setMotorCompanion(partner);
    setMotorCompanionBubble(greeting);
    showToast(
      partner.fromNearbyNpc
        ? `${partner.name} naik ke boncengan! "${greeting}"`
        : `Boncengan berdua bersama ${partner.name}! Tekan B untuk turunkan.`
    );
  }, [activeDriveHumanPassengersCount, currentZoneId, motorCompanion, showToast]);

  useEffect(() => {
    if (
      !activeDriveVehicle ||
      activeDriveVehicle.category !== 'motor' ||
      activeDriveVehicle.modelId === 'npc_becak' ||
      activeDriveVehicle.mode === 'race_loaner' ||
      anyModalOpen ||
      droneMode
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.code !== 'KeyB') return;
      if (isTextInputElement(e.target)) return;
      e.preventDefault();
      handleToggleMotorCompanion();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDriveVehicle, anyModalOpen, droneMode, handleToggleMotorCompanion]);

  const resolvedMusicTrack = resolveWorldMusicTrack(
    musicTheme,
    ((character?.currentZone || 'cicalengka') as ZoneId),
    Boolean(activeDriveVehicle || character?.activeTrip),
    Boolean(interiorState || businessSession || buildingInteriorSession)
  );
  const resolvedMusicTrackLabel = WORLD_MUSIC_TRACK_NAMES[resolvedMusicTrack];

  useEffect(() => {
    const ctrl = new WorldMusicController();
    worldMusicRef.current = ctrl;
    return () => {
      ctrl.dispose();
      if (worldMusicRef.current === ctrl) {
        worldMusicRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const ctrl = worldMusicRef.current;
    if (!ctrl) return;
    ctrl.setState({
      enabled: musicEnabled,
      volume: musicVolume,
      track: resolvedMusicTrack,
      paused: !worldReady || !character || isCutsceneMode,
      ducked: Boolean(
        activeDriveVehicle || activeMinigameRoom || character?.activeSleep || wellnessGameMode
      ),
    });
  }, [
    musicEnabled,
    musicVolume,
    resolvedMusicTrack,
    worldReady,
    character,
    isCutsceneMode,
    activeDriveVehicle,
    activeMinigameRoom,
    wellnessGameMode,
  ]);

  const activePassengerVehicle = useMemo<RTDBVehicle | null>(() => {
    if (
      !character ||
      activeDriveVehicle ||
      interiorState ||
      businessSession ||
      buildingInteriorSession ||
      character.activeTrip ||
      character.activeSleep
    ) {
      return null;
    }
    const targetId = character.passengerVehicleId;
    if (!targetId) return null;
    const rv = rtdbVehiclesMap[targetId];
    if (!rv || !rv.passengers || !rv.passengers[character.uid]) {
      return null;
    }
    return rv;
  }, [activeDriveVehicle, buildingInteriorSession, businessSession, character, interiorState, rtdbVehiclesMap]);

  const currentPlayerYaw = activeDriveVehicle ? vehicleHeadingRef.current : playerYawRef.current;
  const mapRemotePlayers = useMemo<MapRemotePlayerPin[]>(
    () =>
      remotePlayers.map((rp) => ({
        uid: rp.uid,
        name: rp.name,
        x: rp.x,
        z: rp.z,
        zone: (rp.currentZone || rp.zone || currentZoneId) as ZoneId,
      })),
    [remotePlayers, currentZoneId]
  );

  const vehicleNotifications = useMemo(() => {
    if (!character) return [];
    const liveVehicles =
      activeDriveVehicle && drivingTelemetry && activeDriveVehicle.mode === 'owned'
        ? vehicles.map((v) =>
            v.id === activeDriveVehicle.vehicleId
              ? { ...v, fuel: drivingTelemetry.fuel, condition: drivingTelemetry.condition }
              : v
          )
        : vehicles;
    return computeVehicleNotifications({
      vehicles: liveVehicles,
      vehicleLeases,
      bills,
      nowMs: serverNow,
      cfg: getDefaultVehicleConfig().vehicles,
    });
  }, [activeDriveVehicle, bills, character, drivingTelemetry, serverNow, vehicleLeases, vehicles]);

  const seenVehicleNotifIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!character) {
      seenVehicleNotifIdsRef.current.clear();
      return;
    }
    const activeIds = new Set(vehicleNotifications.map((n) => n.id));
    for (const prevId of Array.from(seenVehicleNotifIdsRef.current)) {
      if (!activeIds.has(prevId)) {
        seenVehicleNotifIdsRef.current.delete(prevId);
      }
    }
    for (const notif of vehicleNotifications) {
      if (!seenVehicleNotifIdsRef.current.has(notif.id)) {
        seenVehicleNotifIdsRef.current.add(notif.id);
        showToast(`${notif.title} — ${notif.detail}`);
        break;
      }
    }
  }, [character, showToast, vehicleNotifications]);

  const activeBusinessSessionDoc = useMemo(() => {
    if (!businessSession) return null;
    return businesses.find((b) => b.id === businessSession.id) ?? businessSession;
  }, [businessSession, businesses]);

  const businessSessionProp = useMemo(() => {
    if (!activeBusinessSessionDoc) return null;
    return {
      business: activeBusinessSessionDoc,
      stock: stockByBiz[activeBusinessSessionDoc.id] || [],
    };
  }, [activeBusinessSessionDoc, stockByBiz]);

  const handleSelectPlacedFurniture = useCallback(
    (id: string) => {
      if (interiorState && character) {
        const target = draftFurniture.find((f) => f.instanceId === id);
        const isOwner = interiorState.property.ownerId === character.uid;
        if (target && target.ownerUid && target.ownerUid !== character.uid && !(isOwner && !target.ownerUid)) {
          showToast('Furnitur milik teman serumah tidak bisa dipindahkan.');
          return;
        }
      }
      setPendingFurnitureId(null);
      setSelectedFurnitureId(id);
    },
    [character, draftFurniture, interiorState, showToast]
  );

  const interiorSessionProp = useMemo(() => {
    if (!interiorState) return null;
    return {
      property: interiorState.property,
      mode: interiorState.mode,
      decorationMode,
      draftFurniture,
      selectedInstanceId: selectedFurnitureId,
      pendingFurnitureId,
      pendingRotation,
      hoverCell,
      onHoverCell: setHoverCell,
      onSelectPlaced: handleSelectPlacedFurniture,
      onTapGridCell: handleTapGridCell,
    };
  }, [
    decorationMode,
    draftFurniture,
    handleSelectPlacedFurniture,
    handleTapGridCell,
    hoverCell,
    interiorState,
    pendingFurnitureId,
    pendingRotation,
    selectedFurnitureId,
  ]);

  const handlePedestrianCollisionCb = useCallback(
    (info: PedestrianCollisionInfo) => {
      void handlePedestrianCollision(info);
    },
    [handlePedestrianCollision]
  );

  const handleHitByTrafficVehicleCb = useCallback(
    (hit: TrafficVehicleHitEvent) => {
      void handleHitByTrafficVehicle(hit);
    },
    [handleHitByTrafficVehicle]
  );

  const handleDismountPassengerCb = useCallback(() => {
    void handleDismountPassenger();
  }, [handleDismountPassenger]);

  const onlineUidSet = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const uidKey of Object.keys(playerAppearances)) map[uidKey] = true;
    for (const rp of remotePlayers) map[rp.uid] = true;
    return map;
  }, [playerAppearances, remotePlayers]);

  const onlinePresenceByUid = useMemo(() => {
    const map: Record<string, { currentZone?: ZoneId | string; activity?: string }> = {};
    for (const [uidKey, app] of Object.entries(playerAppearances)) {
      map[uidKey] = {
        currentZone: app.currentZone,
        activity: app.activity,
      };
    }
    return map;
  }, [playerAppearances]);

  const onlinePlayersForPhone = useMemo(() => {
    const map = new Map<string, { uid: string; name: string; currentZone?: string }>();
    for (const rp of remotePlayers) {
      map.set(rp.uid, { uid: rp.uid, name: rp.name, currentZone: rp.currentZone || rp.zone });
    }
    for (const [uidKey, app] of Object.entries(playerAppearances)) {
      if (!map.has(uidKey)) {
        map.set(uidKey, { uid: uidKey, name: app.name, currentZone: app.currentZone });
      }
    }
    return Array.from(map.values());
  }, [remotePlayers, playerAppearances]);

  const handleNotificationPrefsChange = useCallback(() => {
    setPhoneNotifPrefVersion((v) => v + 1);
  }, []);

  const phoneBadgeCount = useMemo(() => {
    if (!character || phoneNotifPrefVersion < 0) return 0;
    const wantedNow = computeLazyWantedClient(
      character.wantedLevel,
      character.wantedUpdatedAtMs,
      serverNow,
      phase6Config.law,
      gameConfig.dayDurationMs
    );
    const items = buildPhoneNotifications({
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
      wantedLevel: wantedNow,
      nowMs: serverNow,
    });
    const muted = loadMutedNotificationCategories(character.uid);
    const seen = loadSeenNotificationIds(character.uid);
    return countUnmutedUnreadNotifications(items, muted, seen);
  }, [
    character,
    phoneNotifPrefVersion,
    serverNow,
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
  ]);

  const handleConsumePhoneTarget = useCallback(() => {
    setPhoneTargetChat(null);
  }, []);

  const handleConsumePhoneP2pTarget = useCallback(() => {
    setPhoneP2pTarget(null);
  }, []);

  const mergedBubbles = useMemo(() => {
    if (!character || !localBubble) return localBubbles;
    return { ...localBubbles, [character.uid]: localBubble };
  }, [character, localBubble, localBubbles]);

  const sameVehicleUids = useMemo(() => {
    const uids = new Set<string>();
    if (!character) return uids;
    if (activeDriveVehicle) {
      const rv = rtdbVehiclesMap[activeDriveVehicle.vehicleId];
      if (rv?.passengers) {
        for (const p of Object.values(rv.passengers)) {
          if (p?.uid && p.uid !== character.uid) uids.add(p.uid);
        }
      }
    }
    if (activePassengerVehicle) {
      if (activePassengerVehicle.driverId && activePassengerVehicle.driverId !== character.uid) {
        uids.add(activePassengerVehicle.driverId);
      }
      if (activePassengerVehicle.passengers) {
        for (const p of Object.values(activePassengerVehicle.passengers)) {
          if (p?.uid && p.uid !== character.uid) uids.add(p.uid);
        }
      }
    }
    return uids;
  }, [activeDriveVehicle, activePassengerVehicle, character, rtdbVehiclesMap]);

  const blockedUidsSet = useMemo(
    () => new Set(blockedPlayers.map((b) => b.targetUid)),
    [blockedPlayers]
  );

  useEffect(() => {
    if (!character) {
      if (nearbyPlayersSigRef.current !== '') {
        nearbyPlayersSigRef.current = '';
        nearbyPlayersRef.current = [];
        setNearbyPlayers([]);
      }
      return;
    }

    const evaluateNearby = () => {
      if (interiorState || businessSession || character.activeTrip || character.activeSleep) {
        if (nearbyPlayersSigRef.current !== '') {
          nearbyPlayersSigRef.current = '';
          nearbyPlayersRef.current = [];
          setNearbyPlayers([]);
        }
        return;
      }

      const pos = playerPosRef.current;
      const next = computeNearbyPlayers({
        myUid: character.uid,
        myX: pos.x,
        myZ: pos.z,
        remotePlayers,
        interiorRoomId: buildingInteriorSession?.roomId ?? null,
        blockedUids: blockedUidsSet,
        sameVehicleUids,
        previousNearbyUids: nearbyPlayersRef.current.map((p) => p.uid),
        localBubbles,
      });
      const sig = buildNearbyPlayersSignature(next);
      if (sig !== nearbyPlayersSigRef.current) {
        nearbyPlayersSigRef.current = sig;
        nearbyPlayersRef.current = next;
        setNearbyPlayers(next);
      }
    };

    evaluateNearby();
    const timer = window.setInterval(evaluateNearby, 450);
    return () => window.clearInterval(timer);
  }, [
    blockedUidsSet,
    buildingInteriorSession?.roomId,
    businessSession,
    character,
    interiorState,
    localBubbles,
    playerPosRef,
    remotePlayers,
    sameVehicleUids,
  ]);

  const handleOpenDmWithPlayer = useCallback((target: { uid: string; name: string }) => {
    setPhoneTargetChat({
      kind: 'dm',
      targetId: target.uid,
      peerName: target.name,
    });
    setPhoneInitialApp('messages');
    setPhoneOpen(true);
  }, []);

  const handleQuickGreetPlayer = useCallback(
    (_target: NearbyPlayerInfo, greetingText: string) => {
      setPendingQuickLocalMessage((prev) => ({
        text: greetingText,
        seq: (prev?.seq ?? 0) + 1,
      }));
    },
    []
  );

  const handleOpenLocalChatWithPlayer = useCallback((target: NearbyPlayerInfo) => {
    setPreferredNearbyUid(target.uid);
    setChatOpen(true);
    setChatFocusNonce((n) => n + 1);
  }, []);

  const activeNpcBubbles = useMemo(() => {
    const out: Record<string, string> = {};
    const now = Date.now();
    for (const [npcId, entry] of Object.entries(npcBubbleMap)) {
      if (entry.expiresAtMs > now) {
        out[npcId] = entry.text;
      }
    }
    return out;
  }, [npcBubbleMap]);

  const serverNowQuantizedMs = quantizeServerNowMs(serverNow);

  const isOjekRiding = Boolean(
    character?.activeOjekRide?.status === 'riding' && currentZoneId === 'cicalengka'
  );
  const canObserveNpc =
    Boolean(character) &&
    !interiorState &&
    !businessSession &&
    !buildingInteriorSession &&
    !droneMode &&
    !activeDriveVehicle &&
    !activePassengerVehicle &&
    !isOjekRiding &&
    !character?.activeTrip &&
    !character?.activeSleep;

  useEffect(() => {
    if (observeTarget && !canObserveNpc) {
      setObserveTarget(null);
    }
  }, [observeTarget, canObserveNpc]);

  const availableObserveTargets = useMemo<ObserveTargetChoice[]>(() => {
    if ((!observeDrawerOpen && !phoneOpen) || !canObserveNpc) return [];
    void observeSnapshotTick;
    const maxRadius = getTrafficConfig().camera?.observeMaxRadiusMeters ?? 95;
    const px = playerPosRef.current.x;
    const pz = playerPosRef.current.z;
    const items: ObserveTargetChoice[] = [];

    for (const entry of Object.values(npcTrafficPosMapRef.current)) {
      const dist = Math.hypot(entry.x - px, entry.z - pz);
      if (dist <= maxRadius) {
        items.push({
          kind: 'traffic',
          id: entry.slotKey || entry.slotId || entry.plateNumber,
          label: entry.riderName || entry.plateNumber,
          sublabel: `${entry.isMotorcycle ? 'Motor' : 'Kendaraan'} · ${entry.plateNumber}`,
          distanceMeters: dist,
        });
      }
    }
    for (const npc of Object.values(npcWorldPosMapRef.current)) {
      const dist = Math.hypot(npc.x - px, npc.z - pz);
      if (dist <= maxRadius) {
        items.push({
          kind: 'npc',
          id: npc.npcId,
          label: npc.name,
          sublabel: 'Warga Pejalan Kaki',
          distanceMeters: dist,
        });
      }
    }
    items.sort((a, b) => a.distanceMeters - b.distanceMeters);
    return items.slice(0, 16);
  }, [observeDrawerOpen, phoneOpen, canObserveNpc, observeSnapshotTick]);

  const currentLocale: CutsceneLocale = loadSavedLocale();

  const handleCutsceneLowFps = useCallback(() => {
    setQuality((prev) => (prev === 'low' ? prev : 'low'));
  }, []);

  if (!authReady || !redirectChecked) {
    return <LoadingScreen progress={30} label="Memverifikasi sesi Google..." />;
  }

  if (!user) {
    return (
      <AuthScreen
        initialError={redirectAuthError}
        onClearInitialError={() => setRedirectAuthError(null)}
      />
    );
  }

  if (charLoading || !accountFlagsLoaded || !welcomeMinDone) {
    return (
      <LoadingScreen
        progress={charLoading ? 58 : 74}
        label="Memuat data akun & Cicalengka..."
        welcomeUser={{ displayName: user.displayName, photoURL: user.photoURL }}
      />
    );
  }

  if (!character) {
    return <CharacterCreator />;
  }

  const unpaidBillsCount = bills.filter((b) => b.status !== 'paid').length;
  const housingNotifCount =
    offers.filter(
      (o) =>
        serverNow <= o.expiresAtMs &&
        ((o.ownerId === character.uid && o.status === 'pending') ||
          (o.buyerId === character.uid && o.status === 'countered'))
    ).length +
    leases.filter(
      (l) =>
        l.status === 'active' &&
        (l.pendingInviteUids?.includes(character.uid) ||
          l.pendingInvites?.some((p) => p.uid === character.uid))
    ).length;

  const homeProperty = character.currentHomeId
    ? properties.find((p) => p.id === character.currentHomeId) ?? null
    : null;
  const activeLease = character.activeLeaseId
    ? leases.find((l) => l.id === character.activeLeaseId && l.status === 'active') ?? null
    : null;
  const detailProperty = detailPropertyId
    ? properties.find((p) => p.id === detailPropertyId) ?? null
    : null;
  const detailListing = detailProperty
    ? listings.find((l) => l.propertyId === detailProperty.id && l.status === 'active') ?? null
    : null;
  const detailAcceptedOffer = detailProperty
    ? offers.find(
        (o) =>
          o.propertyId === detailProperty.id &&
          o.buyerId === character.uid &&
          o.status === 'accepted' &&
          serverNow <= o.expiresAtMs
      ) ?? null
    : null;

  const activeShopBusiness = shopBusinessId
    ? businesses.find((b) => b.id === shopBusinessId) ?? null
    : null;

  const businessNotifCount = myBusinesses.reduce((acc, b) => {
    const lowStock = (stockByBiz[b.id] || []).some((s) => s.qty > 0 && s.qty <= 3);
    const unpaidEmp = (employeesByBiz[b.id] || []).some((e) => e.unpaidWage > 0);
    return acc + (lowStock ? 1 : 0) + (unpaidEmp ? 1 : 0);
  }, 0);

  const auctionNotifCount = auctions.filter(
    (a) =>
      a.status === 'active' &&
      (a.currentBidderId === character.uid || a.sellerId === character.uid || serverNow >= a.endsAtMs)
  ).length;

  const wantedLevel = computeLazyWantedClient(
    character.wantedLevel,
    character.wantedUpdatedAtMs,
    serverNow,
    phase6Config.law,
    gameConfig.dayDurationMs
  );
  const sentenceRemainingSec = Math.max(0, Math.ceil((activeSentenceEndsMs - serverNow) / 1000));
  const activeQuestsCount = questLogs.filter((q) => q.status === 'active').length;

  const movementLocked =
    sceneLoading.active ||
    isCutsceneMode ||
    droneMode ||
    Boolean(observeTarget) ||
    isOjekRiding ||
    Boolean(character.activeTrip) ||
    Boolean(character.activeSleep) ||
    Boolean(minimarketPosState?.open) ||
    Boolean(lapakScaleState?.open) ||
    Boolean(produksiPanelState?.open) ||
    Boolean(guruPanelState?.open) ||
    Boolean(rutePanelState?.open) ||
    Boolean(polisiPanelState?.open) ||
    Boolean(propertiPanelState?.open) ||
    anyModalOpen;

  const BANK_BUILDING_IDS = new Set(['bank', 'bank_bandung', 'bank_rancaekek', 'bank_nagreg']);
  const nearBank =
    (buildingInteriorSession ? BANK_BUILDING_IDS.has(buildingInteriorSession.building.id) : false) ||
    nearbyTarget?.type === 'bank' ||
    getNearestValidDestination('bank', effectiveWorldPos, {
      character,
      hasBankAccount: false,
      requiresBankBranch: true,
    }).inRange;
  const nearAtm =
    nearBank ||
    nearbyTarget?.type === 'atm' ||
    ATM_LOCATIONS.some(
      (a) => distance2D(effectiveWorldPos.x, effectiveWorldPos.z, a.x, a.z) <= INTERACT_RADIUS_METERS
    ) ||
    getNearestValidDestination('bank', effectiveWorldPos, {
      character,
      hasBankAccount: true,
      requiresBankBranch: false,
    }).inRange;
  const nearKantorDesa =
    buildingInteriorSession?.building.id === 'kantor_desa' ||
    buildingInteriorSession?.building.id === 'kecamatan_rancaekek' ||
    buildingInteriorSession?.building.id === 'balai_kota_bandung' ||
    buildingInteriorSession?.building.id === 'pos_terpadu_nagreg' ||
    buildingInteriorSession?.building.id === 'gardu_pandang_nagreg' ||
    buildingInteriorSession?.building.id === 'soekarno_hatta' ||
    buildingInteriorSession?.building.id === 'perumahan_kencana' ||
    nearbyTarget?.type === 'kantor_desa' ||
    distance2D(effectiveWorldPos.x, effectiveWorldPos.z, KANTOR_DESA_POS.x, KANTOR_DESA_POS.z) <=
      INTERACT_RADIUS_METERS ||
    getNearestValidDestination('business_create', effectiveWorldPos, { character }).inRange;
  const nearMortgageDesk = getNearestValidDestination('apply_mortgage', effectiveWorldPos, {
    character,
  }).inRange;

  const actionButtonsHidden = shouldHideActionButtons({
    droneMode,
    activeDriveVehicle: Boolean(activeDriveVehicle),
    activePassengerVehicle: Boolean(activePassengerVehicle),
    activeOjekRiding: isOjekRiding,
    activeTrip: Boolean(character.activeTrip),
    activeSleep: Boolean(character.activeSleep),
    decorationMode,
    anyModalOpen,
    pendingLocationPrompt: Boolean(pendingPrompt),
    activeNonRouteShift: false,
  });

  const resolvedNearbyActions = actionButtonsHidden
    ? []
    : resolveActionList(nearbyActions, nearbyTarget);
  const { visibleActions: visibleNearbyActions, overflowActions: overflowNearbyActions } =
    partitionVisibleActions(
      resolvedNearbyActions,
      INTERACTION_BALANCE_CONFIG.maxVisibleButtons
    );
  const nearbyObjectSummary = summarizeNearbyObjects(resolvedNearbyActions);

  let cameraObserveBottomOffsetPx = isMobileLandscape ? 12 : 16;
  if (showTouchControls && Boolean(activeDriveVehicle) && !droneMode && !anyModalOpen) {
    cameraObserveBottomOffsetPx = isMobileLandscape ? 132 : 254;
  } else if (visibleNearbyActions.length > 0) {
    const baseBottom = isMobileLandscape ? 12 : isCompactHud ? 16 : 24;
    const stackGap = isMobileLandscape ? 4 : isCompactHud ? 6 : 8;
    const primaryH = isMobileLandscape ? 50 : 58;
    const secondaryCount = Math.max(0, visibleNearbyActions.length - 1);
    const secondaryH = secondaryCount * 50;
    const overflowH = overflowNearbyActions.length > 0 ? 46 : 0;
    const summaryH =
      nearbyObjectSummary.hasMultipleObjects && nearbyObjectSummary.summaryText ? 26 : 0;
    const extraBathH =
      nearbyActions.length === 0 && visibleNearbyActions[0]?.target.type === 'kontrakan'
        ? 46 + stackGap
        : 0;
    const gapCount =
      secondaryCount +
      (overflowNearbyActions.length > 0 ? 1 : 0) +
      (summaryH > 0 ? 1 : 0);
    cameraObserveBottomOffsetPx =
      baseBottom +
      primaryH +
      secondaryH +
      overflowH +
      summaryH +
      extraBathH +
      gapCount * stackGap +
      10;
  }

  return (
    <div
      className={`relative h-full w-full overflow-hidden touch-none select-none bg-slate-950 ${
        textSizeMode === 'large' ? 'a11y-large-text' : ''
      } ${highContrastMode ? 'a11y-high-contrast' : ''}`}
    >
      {!worldReady && <LoadingScreen progress={90} label="Membangun Kecamatan Cicalengka 3D..." />}

      <Suspense fallback={<LoadingScreen progress={85} label="Memuat mesin 3D Cicalengka..." />}>
        <GameCanvas
          character={character}
          gameConfig={gameConfig}
          trainSchedule={phase2Config.trainSchedule}
          properties={properties}
          listings={listings}
          businesses={businesses}
          landPlots={landPlots}
          constructions={constructions}
          securityInstalls={securityInstalls}
          businessSession={businessSessionProp}
          buildingInteriorSession={buildingInteriorSession}
          interiorSession={interiorSessionProp}
          serverNowMs={character.activeTrip ? serverNow : serverNowQuantizedMs}
          serverOffsetMs={serverOffsetMs}
          worldClockOffsetMs={personalWorldOffsetMs}
          sleepGameHours={phase2Config.housing.livingAndSleep.sleepRules?.sleepGameHours ?? 8}
          isNight={false}
          gameHour={clock.hour}
          visualHour={realClock.hour}
          weather={effectiveWeather}
          isCriticalStats={computedStats.isCritical}
          movementSpeedMultiplier={
            (computedStats.movementSpeedMultiplier ?? 1) *
            getCarriedMovementMultiplier(carriedWorkObject)
          }
          movementLocked={movementLocked}
          quality={quality}
          remotePlayers={remotePlayers}
          remoteVehicles={remoteVehicles}
          rtdbVehiclesMap={rtdbVehiclesMap}
          playerAppearances={playerAppearances}
          localBubbles={mergedBubbles}
          npcBubbles={activeNpcBubbles}
          activeDialogNpcId={npcDialogId}
          inputRef={inputRef}
          cameraOrbitRef={cameraOrbitRef}
          playerPosRef={playerPosRef}
          droneMode={droneMode}
          droneControlRef={droneControlRef}
          onDroneTelemetry={setDroneTelemetry}
          onRuteProximityChange={setRuteProximity}
          onFieldProximityChange={setFieldProximity}
          onNearbyActionsChange={setNearbyActions}
          onNearbyNpcChange={setNearbyNpc}
          onSyncTransform={handleWorldSyncTransform}
          onSyncVehicleTransform={syncVehicleTransform}
          onWorldReady={handleWorldReady}
          activeNav={activeNav}
          onAutoWalkCancel={stopAutoWalk}
          onScreenIndicatorUpdate={setOffscreenIndicator}
          vehicles={vehicles}
          activeDriveVehicle={activeDriveVehicle}
          motorCompanion={motorCompanion}
          motorCompanionBubble={motorCompanionBubble}
          activePassengerVehicle={activePassengerVehicle}
          vehicleHeadingRef={vehicleHeadingRef}
          vehicleSpeedRef={vehicleSpeedRef}
          vehicleHornNonce={vehicleHornNonce}
          vehicleDismountNonce={vehicleDismountNonce}
          vehicleHeadlightsManual={vehicleHeadlightsManual}
          vehicleTurnSignal={vehicleTurnSignal}
          onToggleTurnSignal={handleToggleTurnSignal}
          onPedestrianCollision={handlePedestrianCollisionCb}
          onHitByTrafficVehicle={handleHitByTrafficVehicleCb}
          onDismountPassenger={handleDismountPassengerCb}
          onDrivingTelemetry={setDrivingTelemetry}
          onCrossHighwayGate={handleCrossHighwayGate}
          driveInitialSpeedMps={driveInitialSpeedMps}
          onExitVehicle={handleExitVehicle}
          onNotify={showToast}
          cameraMode={cameraMode}
          isObserving={Boolean(observeTarget)}
          observeTarget={observeTarget ? { kind: observeTarget.kind, id: observeTarget.id } : null}
          onAutoCompleteOjek={(rideId) => void handleCompleteOjek(rideId)}
          npcWorldPosMapRefExternal={npcWorldPosMapRef}
          npcTrafficPosMapRefExternal={npcTrafficPosMapRef}
          activeCutscene={
            isCutsceneMode
              ? {
                  id: replayCutsceneActive ? 'opening_cicalengka_v1' : 'arrival_platform_v1',
                  locale: currentLocale,
                  elapsedSecRef: cutsceneElapsedRef,
                  reducedMotion: cutsceneReducedMotion,
                }
              : null
          }
          onCutsceneLowFps={handleCutsceneLowFps}
          activeMinigameRoom={activeMinigameRoom}
          minigamePrimaryNonce={minigamePrimaryNonce}
          minigameSecondaryNonce={minigameSecondaryNonce}
          onSyncMinigameRoom={(roomId, patch, immediate) => void patchMinigameRoom(roomId, patch, immediate)}
          onMinigameControlsState={setMinigameControlsState}
          workSceneState={workSceneState}
        />
      </Suspense>

      {isCutsceneMode && (
        <CutscenePlayer
          cutsceneId={replayCutsceneActive ? 'opening_cicalengka_v1' : 'arrival_platform_v1'}
          locale={currentLocale}
          ready={worldReady}
          elapsedSecRef={cutsceneElapsedRef}
          reducedMotion={cutsceneReducedMotion}
          onComplete={({ cutsceneId }) => {
            if (cutsceneId === 'opening_cicalengka_v1') {
              setReplayCutsceneActive(false);
            } else {
              setArrivalCutsceneActive(false);
              showToast('Selamat datang di Cicalengka! Gunakan WASD atau joystick kiri untuk menjelajah.');
            }
          }}
        />
      )}

      {!isCutsceneMode && droneMode ? (
        <DroneHUD
          zone={character.currentZone || 'cicalengka'}
          clock={clock}
          realClock={realClock}
          telemetry={droneTelemetry}
          autoOrbit={droneAutoOrbit}
          activePresetId={dronePresetId}
          playerPos={currentPlayerPos}
          onSelectPreset={handleSelectDronePreset}
          onChangeAltitude={handleChangeDroneAltitude}
          onSetPitch={handleSetDronePitch}
          onToggleAutoOrbit={handleToggleDroneAutoOrbit}
          onExit={() => setDroneMode(false)}
        />
      ) : !isCutsceneMode ? (
        <GameHUD
          character={character}
          stats={computedStats}
          clock={clock}
          realClock={realClock}
          serverNowMs={serverNow}
          onlineCount={onlineCount}
          unpaidBillsCount={unpaidBillsCount}
          housingNotifCount={housingNotifCount}
          businessNotifCount={businessNotifCount}
          auctionNotifCount={auctionNotifCount}
          vehicleNotifCount={vehicleNotifications.length}
          wantedLevel={wantedLevel}
          isJailed={isJailed}
          sentenceRemainingSec={sentenceRemainingSec}
          canUseDrone={canUseDrone}
          anyModalOpen={anyModalOpen}
          onToggleDrone={handleToggleDroneMode}
          onOpenCourses={openCoursesGated}
          onOpenClinic={() => openClinicGated(null)}
          onOpenLaw={openLawGated}
          balance={phase2Config.balance}
          onOpenLivingNeeds={() => {
            setPhoneInitialApp('stats');
            setPhoneOpen(true);
          }}
          onWakeSleep={() =>
            void handleWakeSleep(
              Boolean(character.activeSleep && serverNow < character.activeSleep.completesAtMs)
            )
          }
          onOpenPhone={() => {
            setPhoneInitialApp('home');
            setPhoneOpen(true);
          }}
          onOpenCityMenu={() => {
            setPhoneInitialApp('city_menu');
            setPhoneOpen(true);
          }}
          phoneBadgeCount={phoneBadgeCount}
          chatOpen={chatOpen}
          chatUnreadCount={chatUnreadCount}
          onToggleChat={() => setChatOpen((prev) => !prev)}
          minimapVisible={minimapVisible}
          onToggleMinimap={() => setMinimapVisible((prev) => !prev)}
          onOpenWorldMap={() => setWorldMapOpen(true)}
          onZoomStep={handleZoomStep}
          onCycleCameraMode={handleCycleCameraMode}
          musicEnabled={musicEnabled}
          musicTrackLabel={resolvedMusicTrackLabel}
          onToggleMusic={handleToggleMusic}
        />
      ) : null}

      {!isCutsceneMode &&
        !droneMode &&
        !interiorState &&
        !businessSession &&
        !buildingInteriorSession &&
        !character.activeTrip &&
        !character.activeSleep &&
        !decorationMode && (
          <>
            <NavigationMinimap
              currentZone={(character.currentZone || 'cicalengka') as ZoneId}
              playerPos={currentPlayerPos}
              playerYaw={currentPlayerYaw}
              activeNav={activeNav}
              offscreenIndicator={offscreenIndicator}
              drivingMode={Boolean(activeDriveVehicle)}
              vehicles={vehicles}
              remotePlayers={mapRemotePlayers}
              activeOjek={character.activeOjekRide}
              homeProperty={homeProperty}
              visible={minimapVisible}
              onClose={() => setMinimapVisible(false)}
              onExpandMap={() => setWorldMapOpen(true)}
            />
            {!anyModalOpen && (
              <DestinationGuideCard
                pendingPrompt={pendingPrompt}
                activeNav={activeNav}
                activeDistanceMeters={activeNavDistanceMeters}
                activeEtaSeconds={activeNavEtaSeconds}
                onSelectDestination={selectPromptDestination}
                onShowDirection={() => startGuidance(false)}
                onStartAutoWalk={() => startGuidance(true)}
                onToggleAutoWalk={toggleAutoWalk}
                onCancelPrompt={cancelPrompt}
                onCancelNav={cancelNavigation}
              />
            )}
          </>
        )}

      {/* Banner Interior Saat di Dalam Rumah / Survei */}
      {interiorState && !decorationMode && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-slate-700 bg-slate-900/95 px-3 py-1.5 text-xs text-slate-100 shadow-xl ${
            isMobileLandscape
              ? 'top-[56px] max-w-[calc(100vw-13rem)]'
              : isCompactHud
                ? 'top-[68px] max-w-[calc(100vw-7.5rem)]'
                : 'top-[102px] xl:top-3 gap-2 max-w-[calc(100vw-2rem)]'
          }`}
        >
          <span className="font-bold text-emerald-300">
            {interiorState.mode === 'preview' ? 'Mode Survei:' : 'Di Dalam:'}
          </span>
          <span className={`font-semibold truncate ${isCompactHud ? 'max-w-[140px]' : ''}`}>
            {interiorState.property.name}
          </span>
          {interiorState.mode === 'resident' && (
            <button
              type="button"
              onClick={handleOpenDecorationMode}
              className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
            >
              Dekorasi
            </button>
          )}
          <button
            type="button"
            disabled={actionBusy || isEntering}
            onClick={() => void handleExitInterior()}
            className="rounded-lg bg-slate-800 border border-slate-600 px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-700 disabled:opacity-50"
          >
            Keluar
          </button>
        </div>
      )}

      {/* Banner Saat di Dalam Interior Bisnis 3D */}
      {activeBusinessSessionDoc && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-amber-500/50 bg-slate-900/95 px-3 py-1.5 text-xs text-slate-100 shadow-xl ${
            isMobileLandscape
              ? 'top-[56px] max-w-[calc(100vw-13rem)]'
              : isCompactHud
                ? 'top-[68px] max-w-[calc(100vw-7.5rem)]'
                : 'top-[102px] xl:top-3 gap-2 max-w-[calc(100vw-2rem)]'
          }`}
        >
          <span className="font-bold text-amber-300">Toko:</span>
          <span className="font-semibold truncate max-w-[140px]">{activeBusinessSessionDoc.name}</span>
          <button
            type="button"
            onClick={() => setShopBusinessId(activeBusinessSessionDoc.id)}
            className="rounded-lg bg-sky-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-sky-400"
          >
            Kasir
          </button>
          {activeBusinessSessionDoc.ownerId === character.uid && (
            <button
              type="button"
              onClick={() =>
                setBusinessModal({
                  open: true,
                  view: 'manage',
                  businessId: activeBusinessSessionDoc.id,
                })
              }
              className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
            >
              Kelola
            </button>
          )}
          <button
            type="button"
            disabled={actionBusy || isEntering}
            onClick={handleExitBusiness}
            className="rounded-lg bg-slate-800 border border-slate-600 px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-700 disabled:opacity-50"
          >
            Keluar
          </button>
        </div>
      )}

      {/* Banner Saat di Dalam Interior Bangunan Publik 3D */}
      {buildingInteriorSession && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-sky-400/50 bg-slate-900/95 px-3 py-1.5 text-xs text-slate-100 shadow-xl ${
            isMobileLandscape
              ? 'top-[56px] max-w-[calc(100vw-13rem)]'
              : isCompactHud
                ? 'top-[68px] max-w-[calc(100vw-7.5rem)]'
                : 'top-[102px] xl:top-3 gap-2 max-w-[calc(100vw-2rem)]'
          }`}
        >
          <span className="font-bold text-sky-300">Di Dalam:</span>
          <span className={`font-semibold truncate ${isCompactHud ? 'max-w-[160px]' : ''}`}>
            {buildingInteriorSession.building.name}
          </span>
          {!(isJailed && parseBaseBuildingId(buildingInteriorSession.roomId) === 'polsek') && (
            <button
              type="button"
              disabled={actionBusy || isEntering}
              onClick={() => void handleExitBuilding()}
              className="rounded-lg bg-slate-800 border border-slate-600 px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-700 disabled:opacity-50"
            >
              Keluar
            </button>
          )}
        </div>
      )}

      {interiorState && decorationMode && (
        <DecorationDockHUD
          propertyName={interiorState.property.name}
          savedFurniture={interiorState.property.furniture || []}
          draftFurniture={draftFurniture}
          inventory={inventory}
          currentUid={character?.uid}
          isOwner={Boolean(character && interiorState.property.ownerId === character.uid)}
          selectedInstanceId={selectedFurnitureId}
          pendingFurnitureId={pendingFurnitureId}
          pendingRotation={pendingRotation}
          saving={savingDecoration}
          onSelectPendingFurniture={(fid) => {
            setSelectedFurnitureId(null);
            setPendingFurnitureId(fid);
          }}
          onRotate={handleRotateDeco}
          onNudgeSelected={handleNudgeSelected}
          onRemoveSelected={handleRemoveSelected}
          onCancel={() => {
            setDecorationMode(false);
            setSelectedFurnitureId(null);
            setPendingFurnitureId(null);
          }}
          onSave={() => void handleSaveDecoration()}
        />
      )}

      {!isCutsceneMode && !character.activeTrip && !character.activeSleep && !decorationMode && (
        <>
          <MobileControls
            inputRef={inputRef}
            onZoomStep={handleZoomStep}
            hideZoom
            drivingMode={Boolean(activeDriveVehicle) && !droneMode && !anyModalOpen}
            movementLocked={movementLocked}
            resetKey={`${currentZoneId}:${interiorState?.property.id ?? ''}:${businessSession?.id ?? ''}:${buildingInteriorSession?.roomId ?? ''}:${Boolean(activeDriveVehicle)}`}
            largeTouchControls={largeTouchControls}
            isHeadlightsOn={
              vehicleHeadlightsManual !== null ? vehicleHeadlightsManual : false
            }
            turnSignal={vehicleTurnSignal}
            onToggleTurnSignal={handleToggleTurnSignal}
            onHorn={() => setVehicleHornNonce((n) => n + 1)}
            onToggleHeadlights={() =>
              setVehicleHeadlightsManual((prev) => !(prev !== null ? prev : false))
            }
            onDismount={() => {
              if (!activeDriveVehicle) return;
              setVehicleDismountNonce((n) => n + 1);
            }}
          />
          {debugInteraction && <InteractionDebugOverlay />}
          {debugPhysics && <PhysicsDebugOverlay />}
          {!actionButtonsHidden &&
            !minimarketPosState?.open &&
            !lapakScaleState?.open &&
            !produksiPanelState?.open &&
            !guruPanelState?.open &&
            !rutePanelState?.open &&
            !polisiPanelState?.open &&
            !propertiPanelState?.open &&
            !(
              activeMinigameRoom &&
              activeMinigameRoom.status === 'playing' &&
              activeMinigameRoom.kind !== 'balap_motor' &&
              activeMinigameRoom.zone === currentZoneId
            ) && (
            <ActionButton
              actions={nearbyActions}
              target={nearbyTarget}
              busy={actionBusy || isEntering}
              keyboardDisabled={
                anyModalOpen ||
                Boolean(minimarketPosState?.open) ||
                Boolean(lapakScaleState?.open) ||
                Boolean(produksiPanelState?.open) ||
                Boolean(guruPanelState?.open) ||
                Boolean(rutePanelState?.open) ||
                Boolean(polisiPanelState?.open) ||
                Boolean(propertiPanelState?.open)
              }
              largeTouchControls={largeTouchControls}
              highContrastMode={highContrastMode}
              largeTextMode={textSizeMode === 'large'}
              onTrigger={(act) => void handleActionTrigger(act)}
              onBathAtKontrakan={() => void handleBathAction()}
            />
          )}
          {!droneMode &&
            !anyModalOpen &&
            !polisiPanelState?.open &&
            !propertiPanelState?.open &&
            Boolean(activeDriveVehicle) &&
            (activeWorkSession?.runtimeFamily === 'polisi_patroli' ||
              activeWorkSession?.runtimeFamily === 'administrasi_properti') &&
            activeWorkSession.status === 'working' &&
            activeWorkSession.mode === 'active' &&
            fieldProximity.kind && (
              <div
                className={`fixed z-25 pointer-events-auto ${
                  isMobileLandscape
                    ? 'bottom-20 right-3'
                    : isCompactHud
                      ? 'bottom-[198px] left-1/2 -translate-x-1/2'
                      : 'bottom-24 right-4'
                }`}
              >
                <button
                  type="button"
                  disabled={workBusy}
                  onClick={() => {
                    if (fieldProximity.kind === 'traffic') {
                      setPolisiPanelState({ open: true, mode: 'traffic', openedAtMs: Date.now() });
                    } else if (fieldProximity.kind === 'tkp') {
                      setPolisiPanelState({ open: true, mode: 'tkp', openedAtMs: Date.now() });
                    } else if (fieldProximity.kind === 'property_tour') {
                      setPropertiPanelState({ open: true, mode: 'inspect', openedAtMs: Date.now() });
                    }
                  }}
                  className="min-h-[44px] flex flex-col items-start rounded-xl border border-[#F2BC2E]/70 bg-[#141C33]/95 px-4 py-2 text-left text-[#FFFDF8] shadow-2xl hover:bg-[#1E2B4D] disabled:opacity-60 cursor-pointer"
                >
                  <span className="text-xs font-extrabold text-[#F2BC2E] leading-tight">
                    {fieldProximity.label}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-300">
                    {fieldProximity.kind === 'traffic'
                      ? 'Pos Razia Radar Polisi'
                      : fieldProximity.kind === 'tkp'
                        ? 'TKP Patroli Lapangan'
                        : 'Survei Fisik Properti'}
                  </span>
                </button>
              </div>
            )}
          {!droneMode &&
            !anyModalOpen &&
            !rutePanelState?.open &&
            Boolean(activeDriveVehicle) &&
            activeWorkSession?.runtimeFamily === 'rute_armada' &&
            activeWorkSession.status === 'working' &&
            activeWorkSession.mode === 'active' &&
            (ruteProximity.arrivedStop || ruteProximity.nearDepotStationId) &&
            (() => {
              const activeBatch = normalizeRuteBatch(activeWorkSession.state?.ruteBatch);
              const hasPending = Boolean(activeBatch?.stops.some((s) => s.status === 'pending'));
              const needsRetStop =
                activeBatch?.stops.find((s) => s.status === 'needs_return') ?? null;

              let btnLabel = '';
              let btnSub = '';
              let disabled = workBusy;
              let onClickAction: (() => void) | null = null;

              if (ruteProximity.arrivedStop) {
                const st = ruteProximity.arrivedStop;
                btnLabel = ruteProximity.vehicleValid
                  ? `Layani Titik: ${st.label}`
                  : 'Pakai Kendaraan Tugas yang Sesuai';
                btnSub = st.resiCode;
                disabled = workBusy || !ruteProximity.vehicleValid;
                onClickAction = () =>
                  setRutePanelState({
                    open: true,
                    mode: 'stop',
                    stop: st,
                    openedAtMs: Date.now(),
                  });
              } else if (ruteProximity.nearDepotStationId === 'loading_bay') {
                if (needsRetStop) {
                  btnLabel = `Catat Paket Retur (${needsRetStop.resiCode})`;
                  btnSub = 'Dermaga Pos Kurir';
                  onClickAction = () =>
                    void handleWorkStationInteract({
                      type: 'work_station',
                      workplaceId: activeWorkSession.workplaceId,
                      stationId: 'loading_bay',
                      role: 'loading_bay',
                      actionKind: 'deliver_item',
                      label: btnLabel,
                    });
                } else if (!hasPending) {
                  btnLabel =
                    activeWorkSession.workplaceId === 'pos_kurir'
                      ? 'Ambil Batch Paket Baru'
                      : activeWorkSession.workplaceId === 'pangkalan_ojek'
                        ? 'Ambil Order CikOjek'
                        : activeWorkSession.workplaceId === 'terminal_angkot'
                          ? 'Ambil Kartu Trayek Baru'
                          : 'Muat Kargo Grosir Baru';
                  btnSub = 'Pangkalan / Dermaga';
                  onClickAction = () =>
                    setRutePanelState({
                      open: true,
                      mode: 'load',
                      stop: null,
                      openedAtMs: Date.now(),
                    });
                }
              } else if (ruteProximity.nearDepotStationId === 'clock_board') {
                if ((activeWorkSession.codCash || 0) > 0) {
                  btnLabel = `Setor Tunai COD (Rp ${Math.round(activeWorkSession.codCash).toLocaleString('id-ID')})`;
                  btnSub = 'Loket Pangkalan';
                  onClickAction = () =>
                    setRutePanelState({
                      open: true,
                      mode: 'settle',
                      stop: null,
                      openedAtMs: Date.now(),
                    });
                } else {
                  btnLabel = 'Absen Pulang (Selesai Shift)';
                  btnSub = 'Loket Absensi';
                  onClickAction = () => void handleWorkClockOut();
                }
              }

              if (!btnLabel || !onClickAction) return null;
              return (
                <div
                  className={`fixed z-25 pointer-events-auto ${
                    isMobileLandscape
                      ? 'bottom-20 right-3'
                      : isCompactHud
                        ? 'bottom-[198px] left-1/2 -translate-x-1/2'
                        : 'bottom-24 right-4'
                  }`}
                >
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={onClickAction}
                    className="min-h-[44px] flex flex-col items-start rounded-xl border border-[#F2BC2E]/70 bg-[#141C33]/95 px-4 py-2 text-left text-[#FFFDF8] shadow-2xl hover:bg-[#1E2B4D] disabled:opacity-60 cursor-pointer"
                  >
                    <span className="text-xs font-extrabold text-[#F2BC2E] leading-tight">
                      {btnLabel}
                    </span>
                    {btnSub && (
                      <span className="text-[10px] font-semibold text-slate-300">{btnSub}</span>
                    )}
                  </button>
                </div>
              );
            })()}
          {!droneMode && !anyModalOpen && activeMinigameRoom && (
            <MinigameHUD
              room={activeMinigameRoom}
              character={character}
              serverNowMs={serverNow}
              controls={minigameControlsState}
              claimedReward={minigameClaimedRewards[activeMinigameRoom.id]}
              busy={minigameBusy}
              onStartMatch={(roomId) => {
                if (
                  activeMinigameRoom.kind === 'balap_motor' &&
                  vehicles.some(
                    (v) => v.status === 'driving' && v.driverId === character.uid && v.category === 'mobil'
                  )
                ) {
                  showToast('Parkirkan mobilmu [F] terlebih dahulu sebelum mulai Balap Motor!');
                  return;
                }
                void startMinigameMatch(roomId);
              }}
              onLeaveRoom={(roomId) => void leaveMinigameRoom(roomId)}
              onClaimReward={(roomId) => void claimMinigameReward(roomId)}
              onTriggerPrimary={() => setMinigamePrimaryNonce((n) => n + 1)}
              onTriggerSecondary={() => setMinigameSecondaryNonce((n) => n + 1)}
              onOpenLobby={() => openMinigameLobby(activeMinigameRoom.venueId)}
              onNotify={showToast}
            />
          )}
          {!droneMode && !anyModalOpen && !isCutsceneMode && activeWorkSession && (
            <WorkShiftHUD
              session={activeWorkSession}
              rankTitle={character.currentJob?.rankTitle}
              nowMs={serverNow}
              idleTimeoutSec={Number(workSystemJson.sessionRules.idleTimeoutSec ?? 45)}
              carriedObject={carriedWorkObject}
              hintsEnabled={workHintsEnabled}
              highContrastMode={highContrastMode}
              largeTextMode={textSizeMode === 'large'}
              busy={actionBusy || workBusy}
              onToggleBreak={() => void handleWorkToggleBreak()}
              onClockOut={() => void handleWorkClockOut()}
              onOpenPayslip={() => {
                setWorkPayslipClaimResult(null);
                setWorkPayslipOpen(true);
              }}
              onDropCarried={() => {
                if (!carriedWorkObject) return;
                showToast(`Meletakkan ${carriedWorkObject.label}.`);
                setCarriedWorkObject(null);
              }}
            />
          )}
          {!droneMode && !anyModalOpen && !observeTarget && character.activeOjekRide && (
            <div
              className={`fixed z-20 left-1/2 -translate-x-1/2 flex items-center gap-3 rounded-2xl border border-emerald-400/55 bg-[#161E38]/95 px-4 py-2 text-xs text-slate-100 shadow-2xl ${
                isMobileLandscape ? 'bottom-3' : isCompactHud ? 'bottom-[184px]' : 'bottom-5'
              }`}
            >
              <div>
                <div className="font-bold text-emerald-300">
                  {character.activeOjekRide.status === 'riding'
                    ? `CikOjek → ${character.activeOjekRide.destination.label}`
                    : `CikOjek Menjemput · ${character.activeOjekRide.plateNumber}`}
                </div>
                <div className="text-[11px] text-slate-300">
                  {character.activeOjekRide.driverName} ·{' '}
                  {character.activeOjekRide.status === 'riding'
                    ? `ETA ${Math.max(0, Math.ceil((Number(character.activeOjekRide.arrivesAtMs ?? serverNow + 1000) - serverNow) / 1000))}d · Kamera [C]`
                    : serverNow >= character.activeOjekRide.driverArrivesAtMs - 500
                      ? 'Pengojek siap di titik jemput'
                      : `Tiba dalam ${Math.max(0, Math.ceil((character.activeOjekRide.driverArrivesAtMs - serverNow) / 1000))}d`}
                </div>
              </div>
              {character.activeOjekRide.status === 'approaching' &&
                serverNow >= character.activeOjekRide.driverArrivesAtMs - 500 && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleBoardOjek(character.activeOjekRide!.rideId)}
                    className="rounded-lg bg-[#16A34A] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#15803D] disabled:opacity-60 cursor-pointer"
                  >
                    Naik
                  </button>
                )}
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleCancelOjek(character.activeOjekRide!.rideId)}
                className="rounded-lg bg-[#EC7C70] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#F28C80] disabled:opacity-60 cursor-pointer"
              >
                {character.activeOjekRide.status === 'riding' ? 'Turun' : 'Batal'}
              </button>
            </div>
          )}
          {!droneMode && !anyModalOpen && (
            <CameraObserveControls
              cameraMode={cameraMode}
              onCycleCameraMode={handleCycleCameraMode}
              onSelectCameraMode={handleSelectCameraMode}
              observeTarget={observeTarget}
              drawerOpen={observeDrawerOpen}
              onToggleDrawer={() => {
                setObserveSnapshotTick((t) => t + 1);
                setObserveDrawerOpen((o) => !o);
              }}
              availableTargets={availableObserveTargets}
              onSelectObserveTarget={(item) => {
                setObserveTarget(item);
                setObserveDrawerOpen(false);
              }}
              onStopObserving={() => setObserveTarget(null)}
              canObserve={canObserveNpc}
              isCompactHud={isCompactHud}
              bottomOffsetPx={cameraObserveBottomOffsetPx}
            />
          )}
          {!droneMode && !anyModalOpen && activePassengerVehicle && (
            <div
              className={`fixed z-20 left-1/2 -translate-x-1/2 flex items-center gap-3 rounded-2xl border border-sky-400/50 bg-[#161E38]/95 px-4 py-2 text-xs text-slate-100 shadow-2xl ${
                isMobileLandscape ? 'bottom-3' : isCompactHud ? 'bottom-[184px]' : 'bottom-5'
              }`}
            >
              <div>
                <div className="font-bold text-sky-300">
                  {activePassengerVehicle.category === 'motor' ? 'Boncengan Motor' : 'Menumpang'} ·{' '}
                  {activePassengerVehicle.plateNumber}
                </div>
                <div className="text-[11px] text-slate-300">
                  {activePassengerVehicle.category === 'motor' ? 'Pengendara:' : 'Pengemudi:'}{' '}
                  {activePassengerVehicle.driverName ||
                    (activePassengerVehicle.driverId
                      ? playerAppearances[activePassengerVehicle.driverId]?.name
                      : undefined) ||
                    'Warga'}
                </div>
              </div>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleDismountPassenger()}
                className="rounded-lg bg-[#EC7C70] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#F28C80] disabled:opacity-60"
              >
                {actionBusy ? 'Proses...' : 'Turun (F)'}
              </button>
            </div>
          )}
          {!droneMode && !anyModalOpen && activeDriveVehicle && drivingTelemetry && (
            <DrivingMiniHud
              telemetry={drivingTelemetry}
              isHeadlightsOn={
                vehicleHeadlightsManual !== null ? vehicleHeadlightsManual : false
              }
              compactRaceMode={Boolean(
                activeMinigameRoom &&
                  activeMinigameRoom.kind === 'balap_motor' &&
                  (activeMinigameRoom.status === 'countdown' ||
                    activeMinigameRoom.status === 'playing') &&
                  activeMinigameRoom.zone === currentZoneId
              )}
              onHorn={() => setVehicleHornNonce((n) => n + 1)}
              onToggleHeadlights={() =>
                setVehicleHeadlightsManual((prev) => !(prev !== null ? prev : false))
              }
              onToggleTurnSignal={handleToggleTurnSignal}
              onToggleMotorCompanion={handleToggleMotorCompanion}
              onBrakeChange={(held) => {
                inputRef.current.driveBrake = held ? 1 : 0;
              }}
              onDismount={() => {
                setVehicleDismountNonce((n) => n + 1);
              }}
            />
          )}
        </>
      )}

      {!isCutsceneMode &&
        !droneMode &&
        !anyModalOpen &&
        !chatOpen &&
        !decorationMode &&
        !character.activeTrip &&
        !character.activeSleep &&
        nearbyPlayers.length > 0 && (
          <NearbyPlayerChatPrompt
            nearbyPlayers={nearbyPlayers}
            drivingMode={Boolean(activeDriveVehicle)}
            hasActiveNav={Boolean(activeNav)}
            onQuickGreet={handleQuickGreetPlayer}
            onOpenLocalChat={handleOpenLocalChatWithPlayer}
            onOpenDm={(target) =>
              handleOpenDmWithPlayer({ uid: target.uid, name: target.name })
            }
          />
        )}

      {!isCutsceneMode && !droneMode && (
        <ChatBox
          isAuthenticated={Boolean(user)}
          characterUid={character.uid}
          characterName={character.name}
          drivingMode={Boolean(activeDriveVehicle)}
          currentZone={currentZoneId}
          interiorRoomId={buildingInteriorSession?.roomId ?? null}
          inHomeId={interiorState?.property.id ?? null}
          inBusinessId={businessSession?.id ?? null}
          localChatMessages={localChatHistory}
          nearbyNpc={nearbyNpc}
          nearbyPlayers={nearbyPlayers}
          preferredNearbyUid={preferredNearbyUid}
          focusInputNonce={chatFocusNonce}
          pendingQuickLocalMessage={pendingQuickLocalMessage}
          onLocalBubble={triggerLocalBubble}
          onNpcBubble={triggerNpcBubble}
          onOpenPhoneTab={(tab) => {
            setPhoneInitialApp(tab === 'friends' ? 'contacts' : 'messages');
            setPhoneOpen(true);
          }}
          onOpenDmWithPlayer={handleOpenDmWithPlayer}
          onStartP2pAction={(target, tab) => {
            setPhoneP2pTarget({
              tab,
              peerUid: target.uid,
              peerName: target.name,
            });
            setPhoneInitialApp('p2p');
            setPhoneOpen(true);
          }}
          onNotify={showToast}
          open={chatOpen}
          onOpenChange={setChatOpen}
          hideCollapsedTrigger
          onUnreadChange={setChatUnreadCount}
        />
      )}

      <WarungModal
        open={warungOpen}
        money={character.money}
        venueName={
          buildingInteriorSession?.building.name ||
          (character.currentZone === 'bandung'
            ? 'Kuliner & Kafe Bandung'
            : character.currentZone === 'rancaekek'
              ? 'Warung & Ruko Rancaekek'
              : character.currentZone === 'nagreg'
                ? 'Rest Area & Kios Nagreg'
                : 'Warung Teh Neng')
        }
        onClose={() => {
          setWarungOpen(false);
          clearOpenGatedModal('warung');
        }}
        onNotify={showToast}
      />

      <JobsModal
        open={jobsOpen}
        character={character}
        stats={computedStats}
        gameConfig={gameConfig}
        balance={phase2Config.balance}
        jobs={phase2Config.jobs}
        vehicles={vehicles}
        serverNowMs={serverNow}
        businessJobPosts={businessJobPostsList}
        businesses={businesses}
        properties={properties}
        playerPos={effectiveWorldPos}
        highlightJobId={highlightJobId}
        onGuideToJob={(jobId) => {
          clearOpenGatedModal('jobs');
          openJobsGated(jobId);
        }}
        onStartTrainingShift={async (jobId) => {
          const lookup = getNearestValidDestination('jobs', effectiveWorldPos, {
            character,
            jobs: phase2Config.jobs,
            businessJobPosts: businessJobPostsList,
            businesses,
            properties,
            targetJobId: jobId,
          });
          if (!lookup.inRange) {
            clearOpenGatedModal('jobs');
            openJobsGated(jobId);
            showToast('Arahkan ke tempat kerja terlebih dahulu untuk Latihan Hari Pertama.');
            return;
          }
          await handleWorkClockIn(true);
        }}
        onClose={() => {
          setJobsOpen(false);
          clearOpenGatedModal('jobs');
        }}
        onNotify={showToast}
      />

      <MinimarketPosPanel
        open={Boolean(minimarketPosState?.open)}
        mode={minimarketPosState?.mode ?? 'pos'}
        unitKey={minimarketPosState?.unitKey ?? null}
        unitIndex={minimarketPosState?.unitIndex ?? 0}
        openedAtMs={minimarketPosState?.openedAtMs ?? Date.now()}
        rankIndex={character.currentJob?.rankIndex ?? 0}
        workplace={activeWorkplace}
        session={activeWorkSession}
        busy={workBusy}
        onSubmitReceipt={handleSubmitMinimarketReceipt}
        onSettleDrawer={handleSettleMinimarketDrawer}
        onClose={() => setMinimarketPosState(null)}
      />

      <LapakTimbanganPanel
        open={Boolean(lapakScaleState?.open)}
        unitKey={lapakScaleState?.unitKey ?? null}
        unitIndex={lapakScaleState?.unitIndex ?? 0}
        openedAtMs={lapakScaleState?.openedAtMs ?? Date.now()}
        rankIndex={character.currentJob?.rankIndex ?? 0}
        workplace={activeWorkplace}
        session={activeWorkSession}
        busy={workBusy}
        onSubmitSale={handleSubmitLapakSale}
        onClose={() => setLapakScaleState(null)}
      />

      <ProduksiMesinPanel
        open={Boolean(produksiPanelState?.open)}
        mode={produksiPanelState?.mode ?? 'operate'}
        machineId={produksiPanelState?.machineId ?? 'mesin_press_1'}
        openedAtMs={produksiPanelState?.openedAtMs ?? Date.now()}
        rankIndex={character.currentJob?.rankIndex ?? 0}
        workplace={activeWorkplace}
        session={activeWorkSession}
        busy={workBusy}
        onFixMaintenance={handleFixProduksiMaintenance}
        onSubmitQc={handleSubmitProduksiQc}
        onClose={() => setProduksiPanelState(null)}
      />

      <GuruKelasPanel
        open={Boolean(guruPanelState?.open)}
        mode={guruPanelState?.mode ?? 'board'}
        deskId={guruPanelState?.deskId ?? null}
        openedAtMs={guruPanelState?.openedAtMs ?? Date.now()}
        rankIndex={character.currentJob?.rankIndex ?? 0}
        workplace={activeWorkplace}
        session={activeWorkSession}
        busy={workBusy}
        onSubmitBoard={handleSubmitGuruBoard}
        onSubmitDesk={handleSubmitGuruDesk}
        onSubmitGrading={handleSubmitGuruGrading}
        onClose={() => setGuruPanelState(null)}
      />

      <RuteArmadaPanel
        open={Boolean(rutePanelState?.open)}
        mode={rutePanelState?.mode ?? 'load'}
        stop={rutePanelState?.stop ?? null}
        openedAtMs={rutePanelState?.openedAtMs ?? Date.now()}
        rankIndex={character.currentJob?.rankIndex ?? 0}
        isRaining={effectiveWeather === 'gerimis' || effectiveWeather === 'hujan_deras'}
        workplace={activeWorkplace}
        session={activeWorkSession}
        busy={workBusy}
        onSubmitPickup={handleSubmitRutePickup}
        onSubmitStop={handleSubmitRuteStop}
        onSettleCod={handleSettleRuteCod}
        onClose={() => setRutePanelState(null)}
      />

      <PolisiPatroliPanel
        open={Boolean(polisiPanelState?.open)}
        mode={polisiPanelState?.mode ?? 'spkt'}
        openedAtMs={polisiPanelState?.openedAtMs ?? Date.now()}
        session={activeWorkSession}
        busy={workBusy}
        onSubmitSpkt={handleSubmitPolisiSpkt}
        onSubmitTraffic={handleSubmitPolisiTraffic}
        onSubmitTkp={handleSubmitPolisiTkp}
        onClose={() => setPolisiPanelState(null)}
      />

      <AdministrasiPropertiPanel
        open={Boolean(propertiPanelState?.open)}
        mode={propertiPanelState?.mode ?? 'brief'}
        openedAtMs={propertiPanelState?.openedAtMs ?? Date.now()}
        session={activeWorkSession}
        busy={workBusy}
        onSubmitPick={handleSubmitPropertiPick}
        onSubmitInspect={handleSubmitPropertiInspect}
        onSubmitClose={handleSubmitPropertiClose}
        onSubmitArchive={handleSubmitGedungSateArchive}
        onClose={() => setPropertiPanelState(null)}
      />

      <WorkPayslipModal
        open={workPayslipOpen}
        session={rawWorkSession}
        rankTitle={character.currentJob?.rankTitle}
        claimResult={workPayslipClaimResult}
        highContrastMode={highContrastMode}
        largeTextMode={textSizeMode === 'large'}
        busy={workBusy}
        onClaimWage={() => void handleWorkClaimWage()}
        onClose={() => {
          setWorkPayslipOpen(false);
          if (workPayslipClaimResult) {
            setWorkPayslipClaimResult(null);
          }
        }}
      />

      <ProfileFinanceModal
        open={profileOpen}
        initialTab={profileTab}
        character={character}
        bills={bills}
        transactions={transactions}
        homeProperty={homeProperty}
        activeLease={activeLease}
        serverNowMs={serverNow}
        onBillsUpdated={(nextBills) => {
          if (!simState.active) setFsBills(nextBills);
        }}
        onClose={() => setProfileOpen(false)}
        onNotify={showToast}
      />

      <LivingNeedsModal
        open={livingNeedsOpen}
        character={character}
        stats={computedStats}
        rawStats={rawStats}
        serverNowMs={serverNow}
        gameConfig={gameConfig}
        balance={phase2Config.balance}
        economy={phase2Config.economy}
        housing={phase2Config.housing}
        onClose={() => setLivingNeedsOpen(false)}
      />

      <ClinicModal
        open={clinicOpen}
        character={character}
        clinics={phase2Config.clinics}
        initialClinicId={selectedClinicId}
        playerPos={effectiveWorldPos}
        serverNowMs={serverNow}
        onGuideToClinic={(clinicId) => {
          clearOpenGatedModal('clinic');
          openClinicGated(clinicId);
        }}
        onClose={() => {
          setClinicOpen(false);
          clearOpenGatedModal('clinic');
        }}
        onNotify={showToast}
      />

      <CourseModal
        open={courseOpen}
        character={character}
        courses={phase2Config.courses}
        serverNowMs={serverNow}
        onClose={() => {
          setCourseOpen(false);
          clearOpenGatedModal('courses');
        }}
        onNotify={showToast}
      />

      <WellnessRecoveryGame
        open={Boolean(wellnessGameMode)}
        mode={wellnessGameMode ?? 'bath'}
        busy={actionBusy}
        onComplete={(submission) => void handleCompleteWellnessGame(submission)}
        onClose={() => {
          if (!actionBusy) setWellnessGameMode(null);
        }}
      />

      <TrainModal
        open={trainOpen}
        character={character}
        schedule={phase2Config.trainSchedule}
        epochMs={gameConfig.epochMs}
        serverNowMs={serverNow}
        serverOffsetMs={serverOffsetMs}
        nearStation={
          nearbyTarget?.type === 'station' ||
          buildingInteriorSession?.building.templateId === 'stasiun_hall'
        }
        initialDestination={trainPreselectZone}
        onClose={() => {
          setTrainOpen(false);
          setTrainPreselectZone(null);
          clearOpenGatedModal('train');
        }}
        onNotify={showToast}
      />

      {/* Modals Fase 3 */}
      <HouseSearchModal
        open={houseSearchOpen}
        currentZone={(character.currentZone || 'cicalengka') as ZoneId}
        playerPos={effectiveWorldPos}
        properties={properties}
        localListings={listings}
        onSelectProperty={(prop) => {
          setHouseSearchOpen(false);
          setDetailPropertyId(prop.id);
        }}
        onClose={() => setHouseSearchOpen(false)}
        onNotify={showToast}
      />

      <PropertyDetailModal
        open={Boolean(detailProperty)}
        property={detailProperty}
        listing={detailListing}
        character={character}
        housingConfig={phase2Config.housing}
        playerPos={effectiveWorldPos}
        acceptedOffer={detailAcceptedOffer}
        entryBusy={actionBusy || isEntering}
        onEnterInterior={(prop, mode) => {
          const guard = entryGuardRef.current.canAttemptEntry({
            nowMs: Date.now(),
            targetKey: `property:${prop.id}`,
          });
          if (!guard.allowed) {
            if (guard.reason === 'cooldown') {
              showToast('Tunggu sebentar sebelum masuk kembali.');
            }
            return;
          }
          entryGuardRef.current.beginEnter(Date.now());
          cancelNavigation();
          runQuickSceneLoading(formatSceneLoadingMeta('property_enter', prop.name), 640);
          setBuildingInteriorSession(null);
          setBusinessSession(null);
          setInteriorState({ property: prop, mode });
          setDecorationMode(false);
          setNearbyActions([]);
          clearOpenGatedModal('property_detail');
          entryGuardRef.current.endEnter(`property:${prop.id}`);
        }}
        onGuideToProperty={(prop, action) => {
          clearOpenGatedModal('property_detail');
          openPropertyGate(prop, action);
        }}
        onClose={() => {
          setDetailPropertyId(null);
          clearOpenGatedModal('property_detail');
        }}
        onNotify={showToast}
      />

      <MyPropertyModal
        open={myPropertyOpen}
        character={character}
        properties={properties}
        listings={listings}
        leases={leases}
        transactions={transactions}
        housingConfig={phase2Config.housing}
        serverNowMs={serverNow}
        onInspectProperty={(prop) => setDetailPropertyId(prop.id)}
        onOpenSearch={() => setHouseSearchOpen(true)}
        onClose={() => setMyPropertyOpen(false)}
        onNotify={showToast}
      />

      <OffersModal
        open={offersOpen}
        character={character}
        offers={offers}
        leases={leases}
        properties={properties}
        serverNowMs={serverNow}
        onProceedToProperty={(prop) => setDetailPropertyId(prop.id)}
        onClose={() => setOffersOpen(false)}
        onNotify={showToast}
      />

      <FurnitureShopModal
        open={furnitureModal.open}
        initialTab={furnitureModal.tab}
        character={character}
        inventory={inventory}
        playerPos={effectiveWorldPos}
        insidePropertyId={interiorState?.property.id ?? null}
        onOpenFurnitureSets={() =>
          setAgentDeveloperModal({ open: true, tab: 'furniture_sets' })
        }
        onClose={() => {
          setFurnitureModal((prev) => ({ ...prev, open: false }));
          clearOpenGatedModal('furniture_shop');
        }}
        onNotify={showToast}
      />

      <HomelessSleepModal
        open={Boolean(homelessSleepTarget)}
        mode={homelessSleepTarget?.mode ?? 'emperan'}
        spotId={homelessSleepTarget?.spotId}
        spotLabel={homelessSleepTarget?.label ?? 'Emperan'}
        character={character}
        clock={clock}
        housingConfig={phase2Config.housing}
        onOpenSearch={() => setHouseSearchOpen(true)}
        onClose={() => {
          setHomelessSleepTarget(null);
          clearOpenGatedModal('homeless_sleep');
        }}
        onNotify={showToast}
      />

      <SleepOverlayModal
        activeSleep={character.activeSleep ?? null}
        wakeSummary={sleepSummaryModal}
        serverNowMs={serverNow}
        worldClockOffsetMs={personalWorldOffsetMs}
        serverOffsetMs={serverOffsetMs}
        gameConfig={gameConfig}
        sleepGameHours={phase2Config.housing.livingAndSleep.sleepRules?.sleepGameHours ?? 8}
        busy={actionBusy}
        onWake={() => void handleWakeSleep(false)}
        onEarlyCancel={() => void handleWakeSleep(true)}
        onDismissSummary={() => setSleepSummaryModal(null)}
      />

      {/* Modals Fase 4: Bank, Bisnis, Etalase Kasir, Pasar Grosir, Marketplace, Lelang, Ekonomi */}
      <BankModal
        open={bankModal.open}
        initialMode={bankModal.mode}
        character={character}
        bankAccount={bankAccount}
        loans={loans}
        bankConfig={phase4Config.bank}
        nearBank={nearBank}
        nearAtm={nearAtm}
        onOpenMortgage={() => {
          clearOpenGatedModal('bank');
          setMortgageSecurityModal({ open: true, tab: 'mortgage' });
        }}
        onClose={() => {
          setBankModal((prev) => ({ ...prev, open: false }));
          clearOpenGatedModal('bank');
        }}
        onNotify={showToast}
      />

      <BusinessModal
        open={businessModal.open}
        initialView={businessModal.view}
        initialBusinessId={businessModal.businessId}
        character={character}
        myBusinesses={myBusinesses}
        properties={properties}
        stockByBiz={stockByBiz}
        employeesByBiz={employeesByBiz}
        reportsByBiz={reportsByBiz}
        partnerships={businessPartnerships}
        friends={friends}
        businessConfig={phase4Config.business}
        productsConfig={phase4Config.products}
        taxConfig={phase4Config.tax}
        vehicles={vehicles}
        vehicleListings={vehicleListings}
        nearKantorDesa={nearKantorDesa}
        serverNowMs={serverNow}
        onGuideToKantorDesa={() => {
          clearOpenGatedModal('business');
          openBusinessGated({ view: 'create', forceKantorDesa: true });
        }}
        onOpenWholesale={(bizId) => {
          setBusinessModal((prev) => ({ ...prev, open: false }));
          clearOpenGatedModal('business');
          openWholesaleGated(bizId);
        }}
        onOpenWorkshop={(bizId) => {
          setBusinessModal((prev) => ({ ...prev, open: false }));
          clearOpenGatedModal('business');
          openWorkshopGated(bizId);
        }}
        onOpenDealerBursa={() => {
          setBusinessModal((prev) => ({ ...prev, open: false }));
          clearOpenGatedModal('business');
          setDealerModal({ open: true, dealerId: 'bursa_p2p' });
        }}
        entryBusy={actionBusy || isEntering}
        onEnterBusiness3D={(biz) => {
          setBusinessModal((prev) => ({ ...prev, open: false }));
          clearOpenGatedModal('business');
          handleEnterBusiness3D(biz);
        }}
        onClose={() => {
          setBusinessModal((prev) => ({ ...prev, open: false }));
          clearOpenGatedModal('business');
        }}
        onNotify={showToast}
      />

      <BusinessShopModal
        open={Boolean(activeShopBusiness)}
        business={activeShopBusiness}
        stock={activeShopBusiness ? stockByBiz[activeShopBusiness.id] || [] : []}
        character={character}
        productsConfig={phase4Config.products}
        inside3D={Boolean(activeBusinessSessionDoc && activeShopBusiness && activeBusinessSessionDoc.id === activeShopBusiness.id)}
        entryBusy={actionBusy || isEntering}
        onEnter3D={(biz) => {
          setShopBusinessId(null);
          clearOpenGatedModal('business_shop');
          handleEnterBusiness3D(biz);
        }}
        onOpenManage={(biz) => {
          setShopBusinessId(null);
          clearOpenGatedModal('business_shop');
          openBusinessGated({ view: 'manage', businessId: biz.id });
        }}
        onOpenWorkshop={(bizId) => {
          setShopBusinessId(null);
          clearOpenGatedModal('business_shop');
          setWorkshopModal({ open: true, businessId: bizId });
        }}
        onOpenDealerBursa={() => {
          setShopBusinessId(null);
          clearOpenGatedModal('business_shop');
          setDealerModal({ open: true, dealerId: 'bursa_p2p' });
        }}
        onClose={() => {
          setShopBusinessId(null);
          clearOpenGatedModal('business_shop');
        }}
        onNotify={showToast}
      />

      <WholesaleMarketModal
        open={wholesaleModal.open}
        initialBusinessId={wholesaleModal.businessId}
        character={character}
        myBusinesses={myBusinesses}
        marketStats={marketStats}
        productsConfig={phase4Config.products}
        vehicles={vehicles}
        onOpenCreateBusiness={() => {
          setWholesaleModal((prev) => ({ ...prev, open: false }));
          clearOpenGatedModal('wholesale');
          openBusinessGated({ view: 'create', forceKantorDesa: true });
        }}
        onClose={() => {
          setWholesaleModal((prev) => ({ ...prev, open: false }));
          clearOpenGatedModal('wholesale');
        }}
        onNotify={showToast}
      />

      <MarketplaceModal
        open={marketplaceOpen}
        character={character}
        inventory={inventory}
        localListings={simState.marketListings}
        marketStats={marketStats}
        taxConfig={phase4Config.tax}
        vehicles={vehicles}
        vehicleListings={vehicleListings}
        businesses={businesses}
        serverNowMs={serverNow}
        onClose={() => setMarketplaceOpen(false)}
        onNotify={showToast}
      />

      <AuctionModal
        open={auctionOpen}
        character={character}
        bankAccount={bankAccount}
        auctions={auctions}
        inventory={inventory}
        properties={properties}
        myBusinesses={myBusinesses}
        taxConfig={phase4Config.tax}
        serverNowMs={serverNow}
        onClose={() => {
          setAuctionOpen(false);
          clearOpenGatedModal('auction');
        }}
        onNotify={showToast}
      />

      <EconomyMonitorModal
        open={economyOpen}
        marketStats={marketStats}
        treasury={treasury}
        taxConfig={phase4Config.tax}
        serverNowMs={serverNow}
        onClose={() => setEconomyOpen(false)}
        onNotify={showToast}
      />

      {/* Modals Fase 6: Hukum, Polisi, Dialog NPC AI, Quest, KPR & Keamanan, Tanah & Pembangunan, Agen & Developer */}
      <LawJusticeModal
        open={lawOpen}
        character={character}
        bankAccount={bankAccount}
        crimeRecords={crimeRecords}
        sentence={sentence}
        lawConfig={phase6Config.law}
        dayDurationMs={gameConfig.dayDurationMs}
        serverNowMs={serverNow}
        playerPos={effectiveWorldPos}
        properties={properties}
        businesses={businesses}
        remotePlayers={remotePlayers}
        isNight={false}
        onOpenPoliceHub={() => setPoliceOpen(true)}
        onClose={() => {
          setLawOpen(false);
          clearOpenGatedModal('law');
        }}
        onNotify={showToast}
      />

      <PoliceModal
        open={policeOpen}
        character={character}
        lawConfig={phase6Config.law}
        remotePlayers={remotePlayers}
        crimeRecords={crimeRecords}
        activeSentences={activeSentences}
        policeActions={policeActions}
        playerPos={effectiveWorldPos}
        serverNowMs={serverNow}
        onOpenJobsModal={() => openJobsGated('polisi')}
        onClose={() => setPoliceOpen(false)}
        onNotify={showToast}
      />

      <NpcDialogModal
        open={Boolean(npcDialogId)}
        npcId={npcDialogId}
        character={character}
        npcsConfig={phase6Config.npcs}
        dialoguesConfig={phase6Config.dialogues}
        questLogs={questLogs}
        playerPos={effectiveWorldPos}
        serverNowMs={serverNow}
        onNavigateHint={(uiHint) => {
          if (uiHint === 'law_panel') openLawGated();
          else if (uiHint === 'agent_panel') openAgentGated('agent');
          else if (uiHint === 'mortgage_panel')
            setMortgageSecurityModal({ open: true, tab: 'mortgage' });
          else if (uiHint === 'land_panel')
            setLandConstructionModal({ open: true, tab: 'land', plotId: null });
          else if (uiHint === 'construction_panel')
            setLandConstructionModal({ open: true, tab: 'build', plotId: null });
        }}
          onPlayerBubble={triggerLocalBubble}
          onNpcBubble={triggerNpcBubble}
          onClose={() => {
            setNpcDialogId(null);
            clearOpenGatedModal('npc');
          }}
          onNotify={showToast}
        />

      <QuestsModal
        open={questsOpen}
        character={character}
        questsConfig={phase6Config.quests}
        questTemplates={fsQuestTemplates}
        questLogs={questLogs}
        npcsConfig={phase6Config.npcs}
        playerPos={effectiveWorldPos}
        serverNowMs={serverNow}
        onTalkToNpc={(nid) => openNpcGated(nid)}
        onClose={() => setQuestsOpen(false)}
        onNotify={showToast}
      />

      <MortgageSecurityModal
        open={mortgageSecurityModal.open}
        initialTab={mortgageSecurityModal.tab}
        character={character}
        bankAccount={bankAccount}
        mortgages={mortgages}
        mortgageConfig={phase6Config.mortgage}
        lawConfig={phase6Config.law}
        dayDurationMs={gameConfig.dayDurationMs}
        properties={properties}
        listings={listings}
        offers={offers}
        businesses={businesses}
        securityInstalls={securityInstalls}
        insurancePolicies={insurancePolicies}
        insuranceClaims={insuranceClaims}
        crimeRecords={crimeRecords}
        serverNowMs={serverNow}
        nearMortgageDesk={nearMortgageDesk}
        onGuideToMortgageDesk={openMortgageDeskGated}
        onOpenBank={() => openBankGated(true)}
        onClose={() => {
          setMortgageSecurityModal((prev) => ({ ...prev, open: false }));
          clearOpenGatedModal('apply_mortgage');
        }}
        onNotify={showToast}
      />

      <LandConstructionModal
        open={landConstructionModal.open}
        initialTab={landConstructionModal.tab}
        initialPlotId={landConstructionModal.plotId}
        character={character}
        bankAccount={bankAccount}
        landPlots={landPlots}
        constructions={constructions}
        devProjects={devProjects}
        inventory={inventory}
        landConfig={phase6Config.land}
        constructionConfig={phase6Config.construction}
        playerPos={effectiveWorldPos}
        serverNowMs={serverNow}
        nearKantorDesa={nearKantorDesa}
        onGuideToPlot={(plot) => openLandBuyGated(plot)}
        onGuideToImbDesk={(plot) => openImbGated(plot)}
        onClose={() => {
          setLandConstructionModal((prev) => ({ ...prev, open: false }));
          clearOpenGatedModal('land_buy');
          clearOpenGatedModal('apply_imb');
        }}
        onNotify={showToast}
      />

      <AgentDeveloperModal
        open={agentDeveloperModal.open}
        initialTab={agentDeveloperModal.tab}
        character={character}
        bankAccount={bankAccount}
        constructionConfig={phase6Config.construction}
        lawConfig={phase6Config.law}
        dayDurationMs={gameConfig.dayDurationMs}
        listings={listings}
        properties={properties}
        landPlots={landPlots}
        agentClients={agentClients}
        devProjects={devProjects}
        renovations={renovations}
        inventory={inventory}
        playerPos={effectiveWorldPos}
        serverNowMs={serverNow}
        onGuideToTokoMebel={() => openTokoMebelGated('shop')}
        onOpenAgentJobs={() => openJobsGated('agen_properti')}
        onClose={() => {
          setAgentDeveloperModal((prev) => ({ ...prev, open: false }));
          clearOpenGatedModal('agent');
        }}
        onNotify={showToast}
      />

      {/* Modals Sistem Kendaraan */}
      <VehicleDealerModal
        open={dealerModal.open}
        initialDealerId={dealerModal.dealerId}
        character={character}
        bankAccount={bankAccount}
        vehicles={vehicles}
        vehicleListings={vehicleListings}
        businesses={businesses}
        playerPos={effectiveWorldPos}
        serverNowMs={serverNow}
        onGuideToDealer={(dealerId) => {
          clearOpenGatedModal('dealer');
          openDealerGated(dealerId);
        }}
        onClose={() => {
          setDealerModal((prev) => ({ ...prev, open: false }));
          clearOpenGatedModal('dealer');
        }}
        onNotify={showToast}
      />

      <SpbuModal
        open={spbuOpen}
        character={character}
        vehicles={vehicles}
        onClose={() => {
          setSpbuOpen(false);
          clearOpenGatedModal('spbu');
        }}
        onNotify={showToast}
      />

      <WorkshopModal
        open={workshopModal.open}
        initialBusinessId={workshopModal.businessId}
        character={character}
        vehicles={vehicles}
        businesses={businesses}
        onClose={() => {
          setWorkshopModal((prev) => ({ ...prev, open: false }));
          clearOpenGatedModal('workshop');
        }}
        onNotify={showToast}
      />

      <SamsatSimModal
        open={samsatSimOpen}
        character={character}
        vehicles={vehicles}
        driverLicense={driverLicense}
        serverNowMs={serverNow}
        onClose={() => {
          setSamsatSimOpen(false);
          clearOpenGatedModal('samsat_sim');
        }}
        onNotify={showToast}
      />

      <VehicleGarageModal
        open={garageOpen}
        character={character}
        vehicles={vehicles}
        vehicleLeases={vehicleLeases}
        vehicleListings={vehicleListings}
        properties={properties}
        businesses={businesses}
        driverLicense={driverLicense}
        serverNowMs={serverNow}
        notifications={vehicleNotifications}
        onGuideToFacility={(menu) => {
          if (menu === 'dealer') openDealerGated(null);
          else if (menu === 'spbu') openSpbuGated();
          else if (menu === 'workshop') openWorkshopGated(null);
          else openSamsatSimGated();
        }}
        onGuideToVehicle={(v) => {
          guideToWorldPoint({
            id: `veh_${v.id}`,
            label: `${v.name} (${v.plateNumber})`,
            subtitle: 'Lokasi Kendaraan Terparkir',
            x: v.parkedPos.x,
            z: v.parkedPos.z,
            zone: v.parkedPos.zone || 'cicalengka',
          });
        }}
        onOpenBills={() => {
          setProfileTab('bills');
          setProfileOpen(true);
        }}
        onClose={() => setGarageOpen(false)}
        onNotify={showToast}
      />

      <PhoneModal
        open={phoneOpen}
        initialApp={phoneInitialApp}
        initialTarget={phoneTargetChat}
        onConsumeInitialTarget={handleConsumePhoneTarget}
        initialP2pTarget={phoneP2pTarget}
        onConsumeInitialP2pTarget={handleConsumePhoneP2pTarget}
        onClose={() => setPhoneOpen(false)}
        character={character}
        stats={computedStats}
        rawStats={rawStats}
        gameConfig={gameConfig}
        balance={phase2Config.balance}
        economy={phase2Config.economy}
        housing={phase2Config.housing}
        homeProperty={homeProperty}
        bankAccount={bankAccount}
        inventory={inventory}
        onlinePlayers={onlinePlayersForPhone}
        p2pInvoices={p2pInvoices}
        p2pSplitBills={p2pSplitBills}
        p2pGifts={p2pGifts}
        p2pTrades={p2pTrades}
        p2pLoans={p2pLoans}
        p2pGigs={p2pGigs}
        businessPartnerships={businessPartnerships}
        groupSavings={groupSavings}
        clock={clock}
        realClock={realClock}
        serverNowMs={serverNow}
        onlineCount={onlineCount}
        friends={friends}
        friendRequests={friendRequests}
        blockedPlayers={blockedPlayers}
        dmThreads={dmThreads}
        myGroupMemberships={myGroupMemberships}
        onlineUidSet={onlineUidSet}
        onlinePresenceByUid={onlinePresenceByUid}
        playerPos={currentPlayerPos}
        playerYaw={currentPlayerYaw}
        activeNav={activeNav}
        remotePlayers={mapRemotePlayers}
        weather={effectiveWeather}
        initialOjekPangkalanId={phoneOjekPangkalanId}
        onConsumeInitialOjekPangkalanId={() => setPhoneOjekPangkalanId(null)}
        bills={bills}
        offers={offers}
        vehicleNotifications={vehicleNotifications}
        questLogs={questLogs}
        properties={properties}
        vehicles={vehicles}
        wantedLevel={wantedLevel}
        isJailed={isJailed}
        isDriving={Boolean(activeDriveVehicle)}
        isShiftLocked={Boolean(
          activeWorkSession &&
            activeWorkSession.status === 'working' &&
            activeWorkSession.runtimeFamily !== 'rute_armada' &&
            activeWorkSession.runtimeFamily !== 'polisi_patroli' &&
            activeWorkSession.runtimeFamily !== 'administrasi_properti'
        )}
        simActive={simState.active}
        simDmMessages={simState.dmMessages}
        simGroupMembers={simState.groupMembers}
        simGroupMessages={simState.groupMessages}
        simTypingByRoom={simState.typingByRoom}
        unpaidBillsCount={unpaidBillsCount}
        housingNotifCount={housingNotifCount}
        businessNotifCount={businessNotifCount}
        auctionNotifCount={auctionNotifCount}
        activeQuestsCount={activeQuestsCount}
        menuDistances={menuDistances}
        onOpenProfileFinance={(tab = 'profile') => {
          setProfileTab(tab);
          setProfileOpen(true);
        }}
        onOpenBank={() => openBankGated(false)}
        onOpenMarketplace={() => setMarketplaceOpen(true)}
        onOpenOffers={() => setOffersOpen(true)}
        onOpenJobs={() => openJobsGated(null)}
        onOpenCourses={openCoursesGated}
        onOpenTrain={() => openTrainGated(null)}
        onOpenClinic={() => openClinicGated(null)}
        onOpenMinigames={() => openMinigameLobby(null)}
        onOpenHouseSearch={() => setHouseSearchOpen(true)}
        onOpenMyProperty={() => setMyPropertyOpen(true)}
        onOpenBusiness={() => openBusinessGated()}
        onOpenAuction={openAuctionGated}
        onOpenEconomy={() => setEconomyOpen(true)}
        onOpenLandConstruction={() =>
          setLandConstructionModal({ open: true, tab: 'land', plotId: null })
        }
        onOpenMortgageSecurity={() => setMortgageSecurityModal({ open: true, tab: 'mortgage' })}
        onOpenAgentDeveloper={() => openAgentGated('agent')}
        onOpenPolice={() => setPoliceOpen(true)}
        onOpenDealer={() => openDealerGated(null)}
        onOpenWorkshop={() => openWorkshopGated(null)}
        onOpenQuests={() => setQuestsOpen(true)}
        onOpenVehiclesGarage={() => setGarageOpen(true)}
        onOpenSamsatSim={openSamsatSimGated}
        onOpenSpbu={openSpbuGated}
        onOpenLaw={openLawGated}
        quality={quality}
        weatherMode={weatherMode}
        workHintsEnabled={workHintsEnabled}
        textSizeMode={textSizeMode}
        highContrastMode={highContrastMode}
        largeTouchControls={largeTouchControls}
        musicEnabled={musicEnabled}
        musicVolume={musicVolume}
        musicTheme={musicTheme}
        onChangeQuality={handleChangeQuality}
        onChangeWeatherMode={handleChangeWeatherMode}
        onChangeWorkHints={handleChangeWorkHints}
        onChangeTextSize={handleChangeTextSize}
        onChangeHighContrast={handleChangeHighContrast}
        onChangeLargeTouch={handleChangeLargeTouch}
        onChangeMusicEnabled={handleChangeMusicEnabled}
        onChangeMusicVolume={handleChangeMusicVolume}
        onChangeMusicTheme={handleChangeMusicTheme}
        onReplayIntro={() => {
          setSettingsOpen(false);
          setPhoneOpen(false);
          setDroneMode(false);
          setObserveTarget(null);
          cutsceneElapsedRef.current = 0;
          setArrivalCutsceneActive(false);
          setReplayCutsceneActive(true);
        }}
        onLogout={() => {
          setSettingsOpen(false);
          setPhoneOpen(false);
          void signOut(auth);
        }}
        cameraMode={cameraMode}
        onSelectCameraMode={handleSelectCameraMode}
        observeTarget={observeTarget}
        availableObserveTargets={availableObserveTargets}
        canObserve={canObserveNpc}
        onRefreshObserveTargets={() => setObserveSnapshotTick((t) => t + 1)}
        onSelectObserveTarget={(target) => {
          setObserveTarget(target);
          setObserveDrawerOpen(false);
        }}
        onStopObserving={() => setObserveTarget(null)}
        canUseDrone={canUseDrone}
        onToggleDrone={handleToggleDroneMode}
        onGuideToPoint={(target) =>
          guideToWorldPoint({
            ...target,
            zone: target.zone || character.currentZone || 'cicalengka',
          })
        }
        onOpenFullMap={() => setWorldMapOpen(true)}
        onNotificationPrefsChange={handleNotificationPrefsChange}
        onNotify={showToast}
      />

      {worldMapOpen && (
        <Suspense fallback={null}>
          <WorldMapModal
            open={worldMapOpen}
            currentZone={currentZoneId}
            playerPos={currentPlayerPos}
            playerYaw={currentPlayerYaw}
            activeNav={activeNav}
            vehicles={vehicles}
            remotePlayers={mapRemotePlayers}
            activeOjek={character.activeOjekRide}
            homeProperty={homeProperty}
            drivingMode={Boolean(activeDriveVehicle)}
            onGuideToPoint={(target) => guideToWorldPoint(target)}
            onCancelNav={cancelNavigation}
            onClose={() => setWorldMapOpen(false)}
          />
        </Suspense>
      )}

      <MinigameLobbyModal
        open={minigameLobby.open}
        initialVenueId={minigameLobby.venueId}
        character={character}
        rooms={minigameRooms}
        activeRoom={activeMinigameRoom}
        claimedRewards={minigameClaimedRewards}
        busy={minigameBusy}
        onCreateRoom={createMinigameRoom}
        onPlaySoloVsNpc={(venueId, title) => {
          if (
            venueId.startsWith('balap_') &&
            vehicles.some(
              (v) => v.status === 'driving' && v.driverId === character.uid && v.category === 'mobil'
            )
          ) {
            showToast('Parkirkan mobilmu [F] terlebih dahulu sebelum mulai Balap Motor!');
            return Promise.resolve(null);
          }
          return startMinigameSoloVsNpc(venueId, title);
        }}
        onJoinRoom={joinMinigameRoom}
        onJoinRoomByCode={joinMinigameRoomByCode}
        onLeaveRoom={leaveMinigameRoom}
        onSwitchTeam={switchMinigameTeam}
        onStartMatch={(roomId) => {
          const targetRoom = minigameRooms.find((r) => r.id === roomId) ?? activeMinigameRoom;
          if (
            targetRoom?.kind === 'balap_motor' &&
            vehicles.some(
              (v) => v.status === 'driving' && v.driverId === character.uid && v.category === 'mobil'
            )
          ) {
            showToast('Parkirkan mobilmu [F] terlebih dahulu sebelum mulai Balap Motor!');
            return Promise.resolve();
          }
          return startMinigameMatch(roomId);
        }}
        onClaimReward={claimMinigameReward}
        onGuideToVenue={guideToMinigameVenue}
        onNotify={showToast}
        onClose={() => setMinigameLobby((prev) => ({ ...prev, open: false }))}
      />

      <SettingsModal
        open={settingsOpen}
        quality={quality}
        weatherMode={weatherMode}
        workHintsEnabled={workHintsEnabled}
        textSizeMode={textSizeMode}
        highContrastMode={highContrastMode}
        largeTouchControls={largeTouchControls}
        musicEnabled={musicEnabled}
        musicVolume={musicVolume}
        musicTheme={musicTheme}
        onChangeQuality={handleChangeQuality}
        onChangeWeatherMode={handleChangeWeatherMode}
        onChangeWorkHints={handleChangeWorkHints}
        onChangeTextSize={handleChangeTextSize}
        onChangeHighContrast={handleChangeHighContrast}
        onChangeLargeTouch={handleChangeLargeTouch}
        onChangeMusicEnabled={handleChangeMusicEnabled}
        onChangeMusicVolume={handleChangeMusicVolume}
        onChangeMusicTheme={handleChangeMusicTheme}
        onReplayIntro={() => {
          setSettingsOpen(false);
          setPhoneOpen(false);
          setDroneMode(false);
          setObserveTarget(null);
          cutsceneElapsedRef.current = 0;
          setArrivalCutsceneActive(false);
          setReplayCutsceneActive(true);
        }}
        onLogout={() => {
          setSettingsOpen(false);
          void signOut(auth);
        }}
        onClose={() => setSettingsOpen(false)}
      />

      {trafficHitFlash && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-50 bg-red-600/35 ring-8 ring-inset ring-red-500/60 transition-opacity"
        />
      )}

      {hospitalRescueModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/82 sm:p-4">
          <div className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-2xl border border-b-0 sm:border-b border-rose-500/40 bg-[#141C33] p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:p-5 text-slate-100 shadow-2xl">
            <div className="flex justify-center -mt-2 pb-2 sm:hidden" aria-hidden="true">
              <span className="h-1 w-10 rounded-full bg-white/25" />
            </div>
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-rose-500/40 bg-rose-500/15 text-base font-bold text-rose-300">
                IGD
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-white">Evakuasi Darurat Rumah Sakit</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  {hospitalRescueModal.reason}
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-2 rounded-xl border border-white/10 bg-[#10172B] p-3.5 text-xs tabular-nums">
              <div className="flex items-center justify-between gap-2 text-slate-300">
                <span>Lokasi Perawatan</span>
                <span className="font-semibold text-emerald-300 text-right">
                  {character.currentZone === 'bandung'
                    ? 'Klinik Medika / RS Bandung'
                    : character.currentZone === 'rancaekek'
                      ? 'Puskesmas / RS Rancaekek'
                      : character.currentZone === 'nagreg'
                        ? 'Puskesmas / Pos Medis Nagreg'
                        : 'Puskesmas / RS Cicalengka'}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>Total Biaya UGD</span>
                <span className="font-mono font-semibold text-white">
                  Rp{hospitalRescueModal.totalFee.toLocaleString('id-ID')}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>Dibayar Tunai Langsung</span>
                <span className="font-mono font-semibold text-amber-300">
                  Rp{hospitalRescueModal.cashPaid.toLocaleString('id-ID')}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-white/10 pt-2">
                <span className="font-semibold text-slate-200">Masuk ke Tagihan</span>
                <span
                  className={`font-mono font-bold ${
                    hospitalRescueModal.billedAmount > 0 ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {hospitalRescueModal.billedAmount > 0
                    ? `Rp${hospitalRescueModal.billedAmount.toLocaleString('id-ID')} (Belum Lunas)`
                    : 'Rp0 (Lunas Tunai)'}
                </span>
              </div>
            </div>

            {hospitalRescueModal.billedAmount > 0 && (
              <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-200">
                Karena uang tunai tidak mencukupi, kekurangan biaya pengobatan dicatat sebagai
                Tagihan Rumah Sakit dan dapat dilunasi nanti di menu Tagihan.
              </p>
            )}

            <div className="mt-4 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
              {hospitalRescueModal.billedAmount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setHospitalRescueModal(null);
                    setProfileTab('bills');
                    setProfileOpen(true);
                  }}
                  className="min-h-[42px] rounded-xl border border-amber-500/50 bg-amber-500/20 px-4 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/30"
                >
                  Lihat / Bayar Tagihan
                </button>
              )}
              <button
                type="button"
                onClick={() => setHospitalRescueModal(null)}
                className="min-h-[42px] rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
              >
                Lanjutkan Aktivitas
              </button>
            </div>
          </div>
        </div>
      )}

      <SceneLoadingOverlay state={sceneLoading} />

      {toast && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-50 max-w-[90vw] rounded-xl border border-emerald-500/50 bg-slate-900 px-4 py-2 text-center text-xs font-semibold text-emerald-200 shadow-2xl ${
            isMobileLandscape ? 'top-14' : isCompactHud ? 'top-20' : 'top-[106px] xl:top-16'
          }`}
        >
          {toast}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <GameApp />
    </ErrorBoundary>
  );
}
