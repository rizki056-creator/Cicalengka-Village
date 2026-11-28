import balanceJson from '../../../functions/src/config/balance.json';
import bankJson from '../../../functions/src/config/bank.json';
import businessJson from '../../../functions/src/config/business.json';
import clinicJson from '../../../functions/src/config/clinic.json';
import constructionJson from '../../../functions/src/config/construction.json';
import coursesJson from '../../../functions/src/config/courses.json';
import dealerJson from '../../../functions/src/config/dealer.json';
import dialoguesJson from '../../../functions/src/config/dialogues.json';
import economyJson from '../../../functions/src/config/economy.json';
import furnitureJson from '../../../functions/src/config/furniture.json';
import housingJson from '../../../functions/src/config/housing.json';
import intercityZonesJson from '../../../functions/src/config/intercityZones.json';
import jobsJson from '../../../functions/src/config/jobs.json';
import landJson from '../../../functions/src/config/land.json';
import lawJson from '../../../functions/src/config/law.json';
import mortgageJson from '../../../functions/src/config/mortgage.json';
import productsJson from '../../../functions/src/config/products.json';
import questsJson from '../../../functions/src/config/quests.json';
import socialJson from '../../../functions/src/config/social.json';
import taxJson from '../../../functions/src/config/tax.json';
import trafficJson from '../../../functions/src/config/traffic.json';
import trainScheduleJson from '../../../functions/src/config/trainSchedule.json';
import vehiclesJson from '../../../functions/src/config/vehicles.json';
import workSystemJson from '../../../functions/src/config/workSystem.json';
import {
  buildDmThreadId,
  buildFriendPairId,
  computeUsernameCooldownRemainingMs,
  normalizeSocialPrivacy,
  normalizeUsername,
  sanitizeSocialMessage,
  validateGroupName,
  validateUsernameFormat,
} from '../../../functions/src/helpers/social';
import {
  buildPairKey,
  computeP2pInvoiceQuote,
  computeP2pLoanLateFee,
  computeP2pLoanSchedule,
  computeP2pTransferQuote,
  computePlayerGigQuote,
  computeSplitBillShares,
  evaluatePairFarmingRisk,
  getEffectiveP2pLimits,
  getWibDayKey,
  normalizeP2pItemEntries,
  P2P_CONFIG,
  parsePositiveRupiah,
  SAFE_P2P_ID_RE,
  sanitizeP2pNote,
  validatePartnershipSharePercent,
  type P2pItemInput,
  type PairActivitySample,
} from '../../../functions/src/helpers/p2pEconomy';
import {
  containsProfanity,
  sanitizeAndFilterMessage,
} from '../../../functions/src/helpers/profanity';
import {
  type DialogueBundleConfig,
  type DialogueEvalContext,
  evaluateDialogueCondition,
  generateNpcFreeChatReply,
  getDeterministicWeather,
  getDialogueTimeOfDay,
  renderDialogueNode,
  resolveTreeForNpc,
} from '../../../functions/src/helpers/dialogueEngine';
import {
  computeReputationDeltaForScore,
  computeSkillGainForScore,
  evaluateJobNonVehicleEligibility,
  getJobPerformanceConfig,
  isHourWithinSchedule,
} from '../../../functions/src/helpers/jobRules';
import {
  generateClinicPracticeTask,
  generateCourseDrillTask,
  gradeClinicPractice,
  gradeCourseDrill,
  gradeWellnessSubmission,
} from '../../../functions/src/helpers/miniGames';
import {
  checkBuildingAccess,
  getBuildingDef,
  parseBaseBuildingId,
} from '../world3d/interiors/registry';
import { computeSafeExteriorExitPosition } from '../world3d/interiors/entryFlow';
import {
  computeOjekFare,
  computeOjekRoadRoute,
  findNearestPangkalan,
  findOjekDestination,
  ojekConfig,
  pickOjekDriverIdentity,
  sampleOjekPoseAlongRoute,
  snapPointToRoad,
} from '../../../functions/src/helpers/ojek';
import {
  computeMinigameReward,
  getMinigameVenueById,
  getMinigameWibDayKey,
  MAX_REWARDED_MINIGAME_MATCHES_PER_DAY,
} from '../../../functions/src/helpers/minigamesMultiplayer';
import { getRuteExteriorStationCoords } from '../../../functions/src/helpers/ruteArmadaRuntime';
import {
  generateDeterministicQueueUnits,
  getIndoorWorkstationCoords,
  getWorkplaceSlotContext,
  JobRuntime,
  resolveJobWorkConfig,
} from '../../../functions/src/helpers/workRuntime';
import type {
  AgentClientRequestDoc,
  AreaTag,
  AuctionBidDoc,
  AuctionDoc,
  AuctionSubjectType,
  BankAccountDoc,
  BillDoc,
  BlockedPlayerDoc,
  BusinessDailyReportDoc,
  BusinessDoc,
  BusinessEmployeeDoc,
  BusinessJobPostDoc,
  BusinessPartnershipDoc,
  BusinessPartnerSummary,
  BusinessStockDoc,
  BusinessType,
  CharacterDoc,
  CharacterStatsDoc,
  ConstructionDoc,
  CrimeRecordDoc,
  DevelopmentProjectDoc,
  DmMessageDoc,
  DmThreadDoc,
  DriverLicenseDoc,
  FriendDoc,
  FriendRequestDoc,
  FurniturePlacement,
  GroupChatDoc,
  GroupMemberDoc,
  GroupMessageDoc,
  GroupSavingContribution,
  GroupSavingDoc,
  InsuranceClaimDoc,
  InsurancePolicyDoc,
  InventoryItemDoc,
  JobConfigItem,
  LandPlotDoc,
  LeaseDoc,
  LedgerEntryDoc,
  LoanDoc,
  MarketListingDoc,
  MarketStatDoc,
  MinigameRewardClaimResult,
  MinigameRoomDoc,
  MinigameTeamId,
  MortgageDoc,
  NpcMemoryDoc,
  OfferDoc,
  OjekRideDoc,
  P2pAbuseFlagDoc,
  P2pGiftDoc,
  P2pGiftItemEntry,
  P2pInvoiceDoc,
  P2pLoanDoc,
  P2pReportDoc,
  P2pReportTargetType,
  P2pSplitBillDoc,
  P2pSplitBillShare,
  P2pTradeDoc,
  PlayerGigCategory,
  PlayerGigDoc,
  PlayerQuestLogDoc,
  PoliceActionDoc,
  PropertyDoc,
  PropertyListingDoc,
  PropertyType,
  QuestTemplateDoc,
  RenovationDoc,
  SecurityInstallDoc,
  SecurityModuleId,
  SentenceDoc,
  ShopMenuItem,
  SkillKey,
  SkillsMap,
  TransactionDoc,
  TreasuryStateDoc,
  TypingEntry,
  UsernameLookupResult,
  VehicleDoc,
  VehicleLeaseDoc,
  VehicleListingDoc,
  VehicleModelConfig,
  VehicleParkedType,
  VehicleServiceLogDoc,
  VehicleTestDriveDoc,
  WorkEventInput,
  WorkplaceDoc,
  WorkSessionDoc,
  WorldPosition,
  ZoneId,
} from '../types/game';
import {
  DEFAULT_GAME_CONFIG,
  distance2D,
  getStationDistanceForZone,
  INITIAL_LISTINGS_DATA,
  INITIAL_PROPERTIES_DATA,
  STATION_SPAWN,
} from '../world3d/worldConstants';
import {
  computeHomeRecoveryValues,
  computeSleepTimeAdvanceMs,
  resolveCompletedSleepStats,
  resolveSleepRules,
  validateHomeSleepAccess,
  validateSleepStartPreconditions,
  type ActiveSleepRecord,
} from '../../../functions/src/helpers/sleep';
import {
  applyCappedMoodGain,
  computeFaintReviveOutcome,
  computeWorkShiftVitalsModifiers,
  EFFECTIVE_POLICY_VERSION,
  getGameDayAndHour,
  validateWorkStartVitals,
  type MoodDailyTracker,
} from '../../../functions/src/helpers/vitals';
import { computeClientLazyStats, getGameClockInfo } from './gameTime';
import { DEFAULT_NPCS_CONFIG } from './npcDeterminism';
import { getDeterministicTrainState } from './phase2ConfigCache';
import { getDefaultMarketStats, getDefaultTreasuryState } from './phase4ConfigCache';
import {
  computeLandPlotPriceClient,
  computeLazyWantedClient,
  computeMortgageQuoteClient,
  getDefaultLandPlots,
} from './phase6ConfigCache';
import {
  computeBestVehicleCargoBonus,
  computeLazyStnkStatusClient,
  computeVehicleLeaseQuoteClient,
  computeVehicleMarketValueClient,
  evaluateVehicleJobEligibilityClient,
  getVehicleModelById,
} from './vehicleConfigCache';

export const PREVIEW_SHOP_MENU: ShopMenuItem[] = economyJson.shopMenu as ShopMenuItem[];

export interface LocalSimulationState {
  active: boolean;
  character: CharacterDoc | null;
  stats: CharacterStatsDoc | null;
  transactions: TransactionDoc[];
  bills: BillDoc[];
  properties: PropertyDoc[];
  listings: PropertyListingDoc[];
  offers: OfferDoc[];
  leases: LeaseDoc[];
  inventory: InventoryItemDoc[];
  bankAccount: BankAccountDoc | null;
  loans: LoanDoc[];
  ledger: LedgerEntryDoc[];
  businesses: BusinessDoc[];
  businessStock: Record<string, BusinessStockDoc[]>;
  businessEmployees: Record<string, BusinessEmployeeDoc[]>;
  businessReports: Record<string, BusinessDailyReportDoc[]>;
  businessJobPosts: BusinessJobPostDoc[];
  marketListings: MarketListingDoc[];
  auctions: AuctionDoc[];
  auctionBids: Record<string, AuctionBidDoc[]>;
  marketStats: MarketStatDoc[];
  treasury: TreasuryStateDoc;
  // Fase 6 state
  crimeRecords: CrimeRecordDoc[];
  policeActions: PoliceActionDoc[];
  sentence: SentenceDoc | null;
  securityInstalls: SecurityInstallDoc[];
  insurancePolicies: InsurancePolicyDoc[];
  insuranceClaims: InsuranceClaimDoc[];
  npcMemories: NpcMemoryDoc[];
  questLogs: PlayerQuestLogDoc[];
  mortgages: MortgageDoc[];
  landPlots: LandPlotDoc[];
  constructions: ConstructionDoc[];
  renovations: RenovationDoc[];
  agentClients: AgentClientRequestDoc[];
  devProjects: DevelopmentProjectDoc[];
  // Sistem Kendaraan state
  vehicles: VehicleDoc[];
  driverLicense: DriverLicenseDoc | null;
  vehicleLeases: VehicleLeaseDoc[];
  vehicleListings: VehicleListingDoc[];
  vehicleTestDrive: VehicleTestDriveDoc | null;
  vehicleServiceLogs: VehicleServiceLogDoc[];
  // Social state (Step 4 & Step 5)
  friends: FriendDoc[];
  friendRequests: FriendRequestDoc[];
  blockedPlayers: BlockedPlayerDoc[];
  socialDirectory: SocialPeerEntry[];
  dmThreads: DmThreadDoc[];
  dmMessages: Record<string, DmMessageDoc[]>;
  groups: GroupChatDoc[];
  groupMembers: Record<string, GroupMemberDoc[]>;
  groupMessages: Record<string, GroupMessageDoc[]>;
  typingByRoom: Record<string, Record<string, TypingEntry>>;
  // P2P Economy (Step 6)
  p2pInvoices: P2pInvoiceDoc[];
  p2pSplitBills: P2pSplitBillDoc[];
  p2pGifts: P2pGiftDoc[];
  p2pTrades: P2pTradeDoc[];
  // P2P Advanced & Anti-Abuse (Step 7)
  p2pLoans: P2pLoanDoc[];
  p2pGigs: PlayerGigDoc[];
  businessPartnerships: BusinessPartnershipDoc[];
  groupSavings: GroupSavingDoc[];
  p2pReports: P2pReportDoc[];
  p2pAbuseFlags: P2pAbuseFlagDoc[];
  pairActivitySamples: Record<string, PairActivitySample[]>;
  // Ojek NPC state (Step 8)
  ojekRides: OjekRideDoc[];
  // Arena Multiplayer 3D
  minigameRooms: MinigameRoomDoc[];
  minigameClaims: Record<string, MinigameRewardClaimResult>;
  // Work System Generik (Pekerjaan Nyata 3D)
  workSessions: Record<string, WorkSessionDoc>;
  workplaces: Record<string, WorkplaceDoc>;
}

export type SocialPeerEntry = UsernameLookupResult & {
  blockedByTarget?: boolean;
  socialPrivacy?: Partial<import('../types/game').SocialPrivacySettings>;
  money?: number;
  bankBalance?: number;
  inventory?: InventoryItemDoc[];
  isJailed?: boolean;
};

function createDefaultSocialDirectory(): SocialPeerEntry[] {
  return [
    { uid: 'warga_ujang', username: 'kang.ujang', characterName: 'Kang Ujang' },
    { uid: 'warga_siti', username: 'teh.siti', characterName: 'Teh Siti' },
    { uid: 'warga_dedi', username: 'bripka.dedi', characterName: 'Bripka Dedi' },
    { uid: 'warga_ratna', username: 'bu.ratna', characterName: 'Bu Ratna' },
  ];
}

type Listener = (state: LocalSimulationState) => void;

function createInitialProperties(): PropertyDoc[] {
  return INITIAL_PROPERTIES_DATA.map((p) => {
    const st = getStationDistanceForZone(p.zone, p.position.x, p.position.z);
    return {
      ...p,
      stationDistanceTier: p.stationDistanceTier ?? st.tier,
      activeListingId: `lst_${p.id}`,
      activeLeaseId: null,
      viewingSchedule: { open24h: true, startHour: 7, endHour: 21 },
      furniture: [...p.furniture],
    };
  });
}

function createInitialListings(): PropertyListingDoc[] {
  return INITIAL_LISTINGS_DATA.map((l) => {
    const m = l.stationDistanceMeters ?? 60;
    return {
      ...l,
      stationDistanceTier:
        l.stationDistanceTier ?? (m <= 32 ? 'dekat' : m <= 70 ? 'sedang' : 'jauh'),
    };
  });
}

class LocalSimulationEngine {
  private state: LocalSimulationState = {
    active: false,
    character: null,
    stats: null,
    transactions: [],
    bills: [],
    properties: createInitialProperties(),
    listings: createInitialListings(),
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
    socialDirectory: createDefaultSocialDirectory(),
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
  };
  private p2pDedupIds = new Set<string>();
  private clinicSecrets: Record<string, Record<string, unknown>> = {};
  private courseSecrets: Record<string, Record<string, unknown>> = {};
  private guestAccessMap: Record<string, Record<string, number>> = {};
  private listeners = new Set<Listener>();
  private fallbackContext: { char: CharacterDoc | null; stats: CharacterStatsDoc | null } = {
    char: null,
    stats: null,
  };

  private getStorageKey(uid: string) {
    return `cicalengka_local_sim_v1_${uid}`;
  }

  private persistToStorage() {
    if (typeof window === 'undefined') return;
    if (!this.state.active || !this.state.character?.uid) return;
    try {
      const payload = {
        version: 1,
        savedAtMs: Date.now(),
        state: this.state,
        guestAccessMap: this.guestAccessMap,
      };
      window.localStorage.setItem(
        this.getStorageKey(this.state.character.uid),
        JSON.stringify(payload)
      );
    } catch {
      // Abaikan error quota atau mode privat browser
    }
  }

  hasSavedState(uid: string): { savedAtMs: number; charUpdatedAtMs: number } | null {
    if (typeof window === 'undefined' || !uid) return null;
    try {
      const raw = window.localStorage.getItem(this.getStorageKey(uid));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as {
        savedAtMs?: number;
        state?: LocalSimulationState;
      };
      if (!parsed?.state?.active || parsed?.state?.character?.uid !== uid) return null;
      return {
        savedAtMs: Number(parsed.savedAtMs || 0),
        charUpdatedAtMs: Number(parsed.state.character.updatedAt || 0),
      };
    } catch {
      return null;
    }
  }

  restoreFromStorage(uid: string): boolean {
    if (typeof window === 'undefined' || !uid) return false;
    try {
      const raw = window.localStorage.getItem(this.getStorageKey(uid));
      if (!raw) return false;
      const parsed = JSON.parse(raw) as {
        version?: number;
        state?: LocalSimulationState;
        guestAccessMap?: Record<string, Record<string, number>>;
      };
      const savedState = parsed?.state;
      if (!savedState?.active || !savedState.character || savedState.character.uid !== uid) {
        return false;
      }
      const initialProps = createInitialProperties();
      const hasSavedProps = Array.isArray(savedState.properties) && savedState.properties.length > 0;
      const savedPropIds = new Set(hasSavedProps ? savedState.properties.map((p) => p.id) : []);
      const mergedProperties = hasSavedProps
        ? [...savedState.properties, ...initialProps.filter((p) => !savedPropIds.has(p.id))]
        : initialProps;

      const initialListings = createInitialListings();
      const hasSavedListings = Array.isArray(savedState.listings) && savedState.listings.length > 0;
      const savedListingIds = new Set(hasSavedListings ? savedState.listings.map((l) => l.id) : []);
      const mergedListings = hasSavedListings
        ? [
            ...savedState.listings,
            ...initialListings.filter(
              (l) => !savedPropIds.has(l.propertyId) && !savedListingIds.has(l.id)
            ),
          ]
        : initialListings;

      const defaultPlots = getDefaultLandPlots();
      const hasSavedPlots = Array.isArray(savedState.landPlots) && savedState.landPlots.length > 0;
      const savedPlotIds = new Set(hasSavedPlots ? savedState.landPlots.map((p) => p.id) : []);
      const mergedPlots = hasSavedPlots
        ? [...savedState.landPlots, ...defaultPlots.filter((p) => !savedPlotIds.has(p.id))]
        : defaultPlots;

      this.state = {
        active: true,
        character: savedState.character,
        stats: savedState.stats ?? {
          uid,
          hunger: 100,
          thirst: 100,
          energy: 100,
          health: savedState.character.health ?? 100,
          hygiene: savedState.character.hygiene ?? 100,
          mood: savedState.character.mood ?? 80,
          lastCalculatedAt: Date.now(),
        },
        transactions: Array.isArray(savedState.transactions) ? savedState.transactions : [],
        bills: Array.isArray(savedState.bills) ? savedState.bills : [],
        properties: mergedProperties,
        listings: mergedListings,
        offers: Array.isArray(savedState.offers) ? savedState.offers : [],
        leases: Array.isArray(savedState.leases) ? savedState.leases : [],
        inventory: Array.isArray(savedState.inventory) ? savedState.inventory : [],
        bankAccount: savedState.bankAccount ?? null,
        loans: Array.isArray(savedState.loans) ? savedState.loans : [],
        ledger: Array.isArray(savedState.ledger) ? savedState.ledger : [],
        businesses: Array.isArray(savedState.businesses) ? savedState.businesses : [],
        businessStock: savedState.businessStock ?? {},
        businessEmployees: savedState.businessEmployees ?? {},
        businessReports: savedState.businessReports ?? {},
        businessJobPosts: Array.isArray(savedState.businessJobPosts) ? savedState.businessJobPosts : [],
        marketListings: Array.isArray(savedState.marketListings) ? savedState.marketListings : [],
        auctions: Array.isArray(savedState.auctions) ? savedState.auctions : [],
        auctionBids: savedState.auctionBids ?? {},
        marketStats:
          Array.isArray(savedState.marketStats) && savedState.marketStats.length > 0
            ? savedState.marketStats
            : getDefaultMarketStats(),
        treasury: savedState.treasury ?? getDefaultTreasuryState(),
        crimeRecords: Array.isArray(savedState.crimeRecords) ? savedState.crimeRecords : [],
        policeActions: Array.isArray(savedState.policeActions) ? savedState.policeActions : [],
        sentence: savedState.sentence ?? null,
        securityInstalls: Array.isArray(savedState.securityInstalls) ? savedState.securityInstalls : [],
        insurancePolicies: Array.isArray(savedState.insurancePolicies) ? savedState.insurancePolicies : [],
        insuranceClaims: Array.isArray(savedState.insuranceClaims) ? savedState.insuranceClaims : [],
        npcMemories: Array.isArray(savedState.npcMemories) ? savedState.npcMemories : [],
        questLogs: Array.isArray(savedState.questLogs) ? savedState.questLogs : [],
        mortgages: Array.isArray(savedState.mortgages) ? savedState.mortgages : [],
        landPlots: mergedPlots,
        constructions: Array.isArray(savedState.constructions) ? savedState.constructions : [],
        renovations: Array.isArray(savedState.renovations) ? savedState.renovations : [],
        agentClients: Array.isArray(savedState.agentClients) ? savedState.agentClients : [],
        devProjects: Array.isArray(savedState.devProjects) ? savedState.devProjects : [],
        vehicles: Array.isArray(savedState.vehicles) ? savedState.vehicles : [],
        driverLicense: savedState.driverLicense ?? null,
        vehicleLeases: Array.isArray(savedState.vehicleLeases) ? savedState.vehicleLeases : [],
        vehicleListings: Array.isArray(savedState.vehicleListings) ? savedState.vehicleListings : [],
        vehicleTestDrive: savedState.vehicleTestDrive ?? null,
        vehicleServiceLogs: Array.isArray(savedState.vehicleServiceLogs) ? savedState.vehicleServiceLogs : [],
        friends: Array.isArray(savedState.friends) ? savedState.friends : [],
        friendRequests: Array.isArray(savedState.friendRequests) ? savedState.friendRequests : [],
        blockedPlayers: Array.isArray(savedState.blockedPlayers) ? savedState.blockedPlayers : [],
        socialDirectory:
          Array.isArray(savedState.socialDirectory) && savedState.socialDirectory.length > 0
            ? savedState.socialDirectory
            : createDefaultSocialDirectory(),
        dmThreads: Array.isArray(savedState.dmThreads) ? savedState.dmThreads : [],
        dmMessages: savedState.dmMessages ?? {},
        groups: Array.isArray(savedState.groups) ? savedState.groups : [],
        groupMembers: savedState.groupMembers ?? {},
        groupMessages: savedState.groupMessages ?? {},
        typingByRoom: {},
        p2pInvoices: Array.isArray(savedState.p2pInvoices) ? savedState.p2pInvoices : [],
        p2pSplitBills: Array.isArray(savedState.p2pSplitBills) ? savedState.p2pSplitBills : [],
        p2pGifts: Array.isArray(savedState.p2pGifts) ? savedState.p2pGifts : [],
        p2pTrades: Array.isArray(savedState.p2pTrades) ? savedState.p2pTrades : [],
        p2pLoans: Array.isArray(savedState.p2pLoans) ? savedState.p2pLoans : [],
        p2pGigs: Array.isArray(savedState.p2pGigs) ? savedState.p2pGigs : [],
        businessPartnerships: Array.isArray(savedState.businessPartnerships)
          ? savedState.businessPartnerships
          : [],
        groupSavings: Array.isArray(savedState.groupSavings) ? savedState.groupSavings : [],
        p2pReports: Array.isArray(savedState.p2pReports) ? savedState.p2pReports : [],
        p2pAbuseFlags: Array.isArray(savedState.p2pAbuseFlags) ? savedState.p2pAbuseFlags : [],
        pairActivitySamples: savedState.pairActivitySamples ?? {},
        ojekRides: Array.isArray(savedState.ojekRides) ? savedState.ojekRides : [],
        minigameRooms: Array.isArray(savedState.minigameRooms) ? savedState.minigameRooms : [],
        minigameClaims:
          savedState.minigameClaims && typeof savedState.minigameClaims === 'object'
            ? savedState.minigameClaims
            : {},
        workSessions:
          savedState.workSessions && typeof savedState.workSessions === 'object'
            ? savedState.workSessions
            : {},
        workplaces:
          savedState.workplaces && typeof savedState.workplaces === 'object'
            ? savedState.workplaces
            : {},
      };
      this.guestAccessMap = parsed.guestAccessMap ?? {};
      this.emit();
      return true;
    } catch {
      return false;
    }
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.state);
    return () => this.listeners.delete(fn);
  }

  getSnapshot(): LocalSimulationState {
    return this.state;
  }

  private emit() {
    this.persistToStorage();
    for (const l of this.listeners) l({ ...this.state });
  }

  isActive() {
    return this.state.active;
  }

  setFallbackContext(char: CharacterDoc | null, stats: CharacterStatsDoc | null) {
    this.fallbackContext = { char, stats };
  }

  activateFromContextIfNeeded() {
    if (!this.state.active && this.fallbackContext.char) {
      const c = this.fallbackContext.char;
      const stats: CharacterStatsDoc = this.fallbackContext.stats ?? {
        uid: c.uid,
        hunger: 100,
        thirst: 100,
        energy: 100,
        health: c.health ?? 100,
        hygiene: c.hygiene ?? 100,
        mood: c.mood ?? 80,
        lastCalculatedAt: Date.now(),
      };
      this.seedFromFirestore(c, stats);
    }
  }

  seedFromFirestore(char: CharacterDoc | null, stats: CharacterStatsDoc | null) {
    if (!this.state.active && char) {
      const resolvedStats: CharacterStatsDoc = stats ?? {
        uid: char.uid,
        hunger: 100,
        thirst: 100,
        energy: 100,
        health: char.health ?? 100,
        hygiene: char.hygiene ?? 100,
        mood: char.mood ?? 80,
        lastCalculatedAt: Date.now(),
      };
      const nextDir = [...this.state.socialDirectory];
      if (char.username) {
        const cleanUname = char.username.trim().toLowerCase();
        if (!nextDir.some((p) => p.uid === char.uid)) {
          nextDir.unshift({
            uid: char.uid,
            username: cleanUname,
            characterName: char.name,
            socialPrivacy: char.socialPrivacy,
          });
        }
      }
      this.state = {
        ...this.state,
        active: true,
        socialDirectory: nextDir,
        character: {
          ...char,
          health: char.health ?? resolvedStats.health ?? 100,
          hygiene: char.hygiene ?? resolvedStats.hygiene ?? 100,
          mood: char.mood ?? resolvedStats.mood ?? 80,
          currentZone: char.currentZone ?? 'cicalengka',
          skills: char.skills ?? { komunikasi: 0, fisik: 0, hitung: 0, teknis: 0 },
          homeless: typeof char.homeless === 'boolean' ? char.homeless : !char.currentHomeId,
          reputation: char.reputation ?? 60,
        },
        stats: resolvedStats,
      };
      this.ensureInitialDemoBill();
      this.emit();
    }
  }

  switchSimulatedCitizen(char: CharacterDoc, stats?: CharacterStatsDoc | null) {
    const resolvedStats: CharacterStatsDoc = stats ?? {
      uid: char.uid,
      hunger: 100,
      thirst: 100,
      energy: 100,
      health: char.health ?? 100,
      hygiene: char.hygiene ?? 100,
      mood: char.mood ?? 80,
      lastCalculatedAt: Date.now(),
    };
    this.state = {
      ...this.state,
      active: true,
      character: { ...char },
      stats: resolvedStats,
    };
    this.emit();
  }

  activateNewCharacter(
    uid: string,
    payload: {
      name: string;
      username?: string;
      gender: 'laki-laki' | 'perempuan';
      skinColor: string;
      hairColor: string;
      shirtColor: string;
      pantsColor: string;
    }
  ) {
    const now = Date.now();
    if (containsProfanity(payload.name)) {
      throw new Error('Nama karakter mengandung kata yang tidak pantas.');
    }
    const startMoney = Number(economyJson.startingMoney ?? 100_000);
    const directory = createDefaultSocialDirectory();
    let claimedUsername: string | undefined;
    if (typeof payload.username === 'string' && payload.username.trim().length > 0) {
      const checked = validateUsernameFormat(payload.username, socialJson);
      if (!checked.ok) {
        throw new Error(checked.error);
      }
      if (directory.some((p) => p.username === checked.username && p.uid !== uid)) {
        throw new Error(`Username @${checked.username} sudah dipakai pemain lain.`);
      }
      claimedUsername = checked.username;
      directory.unshift({ uid, username: claimedUsername, characterName: payload.name });
    }

    this.state = {
      active: true,
      character: {
        uid,
        name: payload.name,
        nameLower: payload.name.toLowerCase(),
        ...(claimedUsername ? { username: claimedUsername, usernameUpdatedAtMs: now } : {}),
        gender: payload.gender,
        skinColor: payload.skinColor,
        hairColor: payload.hairColor,
        shirtColor: payload.shirtColor,
        pantsColor: payload.pantsColor,
        money: startMoney,
        health: 100,
        hygiene: 100,
        mood: 80,
        policyVersion: EFFECTIVE_POLICY_VERSION,
        statsUpdatedAt: now,
        currentZone: 'cicalengka',
        skills: { komunikasi: 0, fisik: 0, hitung: 0, teknis: 0 },
        currentJob: null,
        activeShift: null,
        activeWorkSession: null,
        activeTrip: null,
        activeClinic: null,
        activeCourse: null,
        faintedCount: 0,
        lastBillPeriod: 0,
        currentHomeId: null,
        activeLeaseId: null,
        homeless: true,
        reputation: 60,
        starterHousingClaimed: false,
        respawnAtHome: true,
        lastPosition: STATION_SPAWN,
        createdAt: now,
        updatedAt: now,
      },
      stats: {
        uid,
        hunger: 100,
        thirst: 100,
        energy: 100,
        health: 100,
        hygiene: 100,
        mood: 80,
        policyVersion: EFFECTIVE_POLICY_VERSION,
        lastCalculatedAt: now,
      },
      transactions: [
        {
          id: `tx_${now}`,
          uid,
          type: 'income',
          category: 'awal',
          amount: startMoney,
          balanceAfter: startMoney,
          description: 'Modal awal warga baru Cicalengka',
          createdAtMs: now,
        },
      ],
      bills: [],
      properties: createInitialProperties(),
      listings: createInitialListings(),
      offers: [],
      leases: [],
      inventory: [
        {
          id: 'nasi_telur',
          uid,
          itemId: 'nasi_telur',
          category: 'food',
          name: 'Nasi + Telur (Bekal Awal)',
          quantity: 1,
          hungerRestore: 45,
          thirstRestore: 0,
          energyRestore: 10,
          updatedAtMs: now,
        },
      ],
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
      socialDirectory: directory,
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
    };
    this.p2pDedupIds.clear();
    this.ensureInitialDemoBill();
    this.emit();
  }

  private ensureInitialDemoBill() {
    if (!this.state.character || this.state.bills.length > 0) return;
    const now = Date.now();
    const uid = this.state.character.uid;
    this.state.bills = [
      {
        id: 'elec_p1',
        uid,
        billType: 'electricity',
        title: 'Tagihan Listrik Dasar Minggu ke-1',
        periodIndex: 1,
        baseAmount: economyJson.electricityBillAmount,
        lateFee: 0,
        totalDue: economyJson.electricityBillAmount,
        status: 'unpaid',
        dueAtMs: now + economyJson.billCycleMs,
      },
    ];
  }

  reset() {
    this.state = {
      active: false,
      character: null,
      stats: null,
      transactions: [],
      bills: [],
      properties: createInitialProperties(),
      listings: createInitialListings(),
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
      socialDirectory: createDefaultSocialDirectory(),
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
    };
    this.p2pDedupIds.clear();
    this.guestAccessMap = {};
    this.emit();
  }

  private addTx(
    type: 'income' | 'expense' | 'penalty',
    category: string,
    amount: number,
    balanceAfter: number,
    description: string
  ) {
    if (!this.state.character) return;
    const now = Date.now();
    this.state.transactions = [
      {
        id: `tx_${now}_${Math.random().toString(36).slice(2, 6)}`,
        uid: this.state.character.uid,
        type,
        category,
        amount,
        balanceAfter,
        description,
        createdAtMs: now,
      },
      ...this.state.transactions,
    ].slice(0, 40);
  }

  private getCurrentComputed(nowMs: number = Date.now()) {
    const s = this.state.stats!;
    const c = this.state.character!;
    const lastMs = typeof s.lastCalculatedAt === 'number' ? s.lastCalculatedAt : nowMs;
    return computeClientLazyStats(
      s.hunger,
      s.thirst,
      s.energy,
      lastMs,
      nowMs,
      DEFAULT_GAME_CONFIG,
      s.health ?? c.health ?? 100,
      s.hygiene ?? c.hygiene ?? 100,
      s.mood ?? c.mood ?? 80,
      Boolean(c.homeless),
      c.policyVersion,
      typeof c.policyVersion !== 'number'
    );
  }

  buyFood(itemId: string) {
    const item = PREVIEW_SHOP_MENU.find((m) => m.id === itemId);
    if (!item || !this.state.character || !this.state.stats) throw new Error('Menu tidak tersedia.');
    if (this.state.character.money < item.price) throw new Error('Saldo Rupiah tidak mencukupi.');

    const cur = this.getCurrentComputed();
    const money = this.state.character.money - item.price;
    const now = Date.now();

    const hunger = Math.min(100, cur.hunger + item.hungerRestore);
    const thirst = Math.min(100, cur.thirst + item.thirstRestore);
    const energy = Math.min(100, cur.energy + item.energyRestore);
    const moodRes = applyCappedMoodGain({
      currentMood: cur.mood,
      tracker: this.state.character.moodDailyTracker as MoodDailyTracker | undefined,
      category: 'food',
      nowMs: now,
      dayDurationMs: DEFAULT_GAME_CONFIG.dayDurationMs,
      epochMs: DEFAULT_GAME_CONFIG.epochMs,
    });
    const mood = moodRes.nextMood;

    // Simpan juga ke stok bekal inventori agar bisa dimakan di rumah (eatFromInventory)
    const invIdx = this.state.inventory.findIndex((i) => i.itemId === item.id);
    const nextInv = [...this.state.inventory];
    if (invIdx >= 0) {
      nextInv[invIdx] = {
        ...nextInv[invIdx],
        quantity: nextInv[invIdx].quantity + 1,
        updatedAtMs: now,
      };
    } else {
      nextInv.push({
        id: item.id,
        uid: this.state.character.uid,
        itemId: item.id,
        category: 'food',
        name: item.name,
        quantity: 1,
        hungerRestore: item.hungerRestore,
        thirstRestore: item.thirstRestore,
        energyRestore: item.energyRestore,
        updatedAtMs: now,
      });
    }

    this.state.character = {
      ...this.state.character,
      money,
      mood,
      moodDailyTracker: moodRes.tracker,
      policyVersion: EFFECTIVE_POLICY_VERSION,
      updatedAt: now,
    };
    this.state.stats = {
      ...this.state.stats,
      hunger,
      thirst,
      energy,
      health: cur.health,
      hygiene: cur.hygiene,
      mood,
      policyVersion: EFFECTIVE_POLICY_VERSION,
      lastCalculatedAt: now,
    };
    this.state.inventory = nextInv;
    const curZone = this.state.character.currentZone || 'cicalengka';
    const venueLabel =
      curZone === 'bandung'
        ? 'Kuliner Buah Batu / Braga Bandung'
        : curZone === 'rancaekek'
          ? 'Warung Kencana / Dangdeur Rancaekek'
          : curZone === 'nagreg'
            ? 'Rest Area / Kios Nagreg'
            : 'Warung Teh Neng';
    this.addTx('expense', 'warung', item.price, money, `Beli ${item.name} di ${venueLabel}`);
    this.emit();
    return { ok: true, money, itemName: item.name };
  }

  rest(submission?: Record<string, unknown>) {
    if (!this.state.character || !this.state.stats) throw new Error('Karakter belum ada.');
    if (Boolean(this.state.character.homeless)) {
      throw new Error(
        'Tidak ada kontrakan gratis untuk tunawisma. Sewa kos/kontrakan resmi atau istirahat di Penampungan Sosial.'
      );
    }
    const now = Date.now();
    const af = balanceJson.antiFarming as typeof balanceJson.antiFarming & { kontrakanRestFee?: number };
    const hasPaidHome = Boolean(this.state.character.currentHomeId);
    const restFee = hasPaidHome ? 0 : Number(af.kontrakanRestFee ?? 5000);
    if (restFee > 0 && this.state.character.money < restFee) {
      throw new Error(
        `Tidak ada kontrakan gratis! Sewa singgah sementara butuh Rp ${restFee.toLocaleString('id-ID')}.`
      );
    }

    const restCooldownMs = Number(af.restCooldownSec) * 1000;
    const lastRestMs = typeof this.state.stats.lastRestAt === 'number' ? this.state.stats.lastRestAt : 0;
    if (lastRestMs > 0 && now - lastRestMs < restCooldownMs) {
      const waitSec = Math.ceil((restCooldownMs - (now - lastRestMs)) / 1000);
      throw new Error(`Baru saja istirahat, tunggu ${waitSec} detik lagi.`);
    }

    const { dayIndex } = getGameDayAndHour(now, DEFAULT_GAME_CONFIG.dayDurationMs, DEFAULT_GAME_CONFIG.epochMs);
    const restCountToday =
      Number(this.state.character.restDayIndex ?? -1) === dayIndex
        ? Number(this.state.character.restCountToday ?? 0)
        : 0;
    if (restCountToday >= Number(af.maxFreeRestsPerGameDay)) {
      throw new Error(
        `Batas istirahat kontrakan maksimal ${af.maxFreeRestsPerGameDay}x per hari game telah tercapai. Tidurlah untuk pemulihan penuh.`
      );
    }

    const cur = this.getCurrentComputed();
    const bonus = gradeWellnessSubmission(submission);
    const baseRestEnergy = Number(af.restEnergyPerUse);
    const energy = Math.min(100, cur.energy + baseRestEnergy + bonus.extraPrimary);
    const rawMoodGain =
      Number(balanceJson.vitalsPolicy.dailyMoodCaps.rest.perActionGain) + bonus.extraMood;
    const moodRes = applyCappedMoodGain({
      currentMood: cur.mood,
      tracker: this.state.character.moodDailyTracker as MoodDailyTracker | undefined,
      category: 'rest',
      rawGain: rawMoodGain,
      nowMs: now,
      dayDurationMs: DEFAULT_GAME_CONFIG.dayDurationMs,
      epochMs: DEFAULT_GAME_CONFIG.epochMs,
    });
    const mood = moodRes.nextMood;
    const nextMoney = this.state.character.money - restFee;

    this.state.character = {
      ...this.state.character,
      money: nextMoney,
      mood,
      restDayIndex: dayIndex,
      restCountToday: restCountToday + 1,
      moodDailyTracker: moodRes.tracker,
      policyVersion: EFFECTIVE_POLICY_VERSION,
      updatedAt: now,
    };
    this.state.stats = {
      ...this.state.stats,
      ...cur,
      energy,
      mood,
      policyVersion: EFFECTIVE_POLICY_VERSION,
      lastCalculatedAt: now,
      lastRestAt: now,
    };
    if (restFee > 0) {
      this.addTx('expense', 'istirahat_kontrakan', restFee, nextMoney, 'Sewa singgah istirahat kontrakan');
    }
    this.emit();
    return {
      ok: true,
      fee: restFee,
      money: nextMoney,
      bonusEnergy: bonus.extraPrimary,
      bonusMood: bonus.extraMood,
    };
  }

  takeBath(submission?: Record<string, unknown>) {
    if (!this.state.character || !this.state.stats) throw new Error('Karakter belum ada.');
    const now = Date.now();
    const af = balanceJson.antiFarming;
    const bathCooldownMs = Number(af.bathCooldownSec ?? economyJson.bathCooldownSec) * 1000;
    const lastBathMs = typeof this.state.stats.lastBathAt === 'number' ? this.state.stats.lastBathAt : 0;
    if (lastBathMs > 0 && now - lastBathMs < bathCooldownMs) {
      const waitSec = Math.ceil((bathCooldownMs - (now - lastBathMs)) / 1000);
      throw new Error(`Baru saja mandi, tunggu ${waitSec} detik lagi.`);
    }

    const { dayIndex } = getGameDayAndHour(now, DEFAULT_GAME_CONFIG.dayDurationMs, DEFAULT_GAME_CONFIG.epochMs);
    const bathCountToday =
      Number(this.state.character.bathDayIndex ?? -1) === dayIndex
        ? Number(this.state.character.bathCountToday ?? 0)
        : 0;
    if (bathCountToday >= Number(af.maxPublicBathsPerGameDay)) {
      throw new Error(
        `Batas mandi MCK umum maksimal ${af.maxPublicBathsPerGameDay}x per hari game telah tercapai.`
      );
    }

    const publicBathFee = Number(af.publicBathFee ?? 1500);
    if (this.state.character.money < publicBathFee) {
      throw new Error(`Saldo tidak cukup untuk retribusi MCK (Rp ${publicBathFee.toLocaleString('id-ID')}).`);
    }

    const cur = this.getCurrentComputed();
    const bonus = gradeWellnessSubmission(submission);
    const money = this.state.character.money - publicBathFee;
    const hygiene = Math.min(100, cur.hygiene + economyJson.bathHygieneRestore + bonus.extraPrimary);
    const moodRes = applyCappedMoodGain({
      currentMood: cur.mood,
      tracker: this.state.character.moodDailyTracker as MoodDailyTracker | undefined,
      category: 'bath',
      rawGain: economyJson.bathMoodRestore + bonus.extraMood,
      nowMs: now,
      dayDurationMs: DEFAULT_GAME_CONFIG.dayDurationMs,
      epochMs: DEFAULT_GAME_CONFIG.epochMs,
    });
    const mood = moodRes.nextMood;

    this.state.character = {
      ...this.state.character,
      money,
      hygiene,
      mood,
      bathDayIndex: dayIndex,
      bathCountToday: bathCountToday + 1,
      moodDailyTracker: moodRes.tracker,
      policyVersion: EFFECTIVE_POLICY_VERSION,
      updatedAt: now,
    };
    this.state.stats = {
      ...this.state.stats,
      ...cur,
      hygiene,
      mood,
      policyVersion: EFFECTIVE_POLICY_VERSION,
      lastCalculatedAt: now,
      lastBathAt: now,
    };
    this.addTx('expense', 'mck', publicBathFee, money, 'Retribusi MCK Umum Cicalengka');
    this.emit();
    return {
      ok: true,
      hygiene,
      mood,
      feePaid: publicBathFee,
      money,
      bonusHygiene: bonus.extraPrimary,
      bonusMood: bonus.extraMood,
    };
  }

  visitClinic(clinicId: string, packageId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const clinic = clinicJson.clinics.find((c) => c.id === clinicId);
    const pkg = clinic?.packages.find((p) => p.id === packageId);
    if (!clinic || !pkg) throw new Error('Paket klinik tidak valid.');
    if (this.state.character.money < pkg.cost) throw new Error('Saldo tidak cukup.');

    const now = Date.now();
    const money = this.state.character.money - pkg.cost;
    const visitId = `clinic_${now}`;
    const practice = generateClinicPracticeTask(pkg.id);
    this.clinicSecrets[visitId] = practice.secret;

    const activeClinic = {
      visitId,
      clinicId: clinic.id,
      clinicName: clinic.name,
      packageId: pkg.id,
      packageName: pkg.name,
      startedAtMs: now,
      completesAtMs: now + pkg.waitSec * 1000,
      healthRestore: pkg.healthRestore,
      moodRestore: pkg.moodRestore,
      practicePrompt: practice.prompt as unknown as Record<string, unknown>,
    };
    this.state.character = { ...this.state.character, money, activeClinic, updatedAt: now };
    this.addTx('expense', 'klinik', pkg.cost, money, `${pkg.name} di ${clinic.name}`);
    this.emit();
    return { ok: true, money, activeClinic };
  }

  claimClinic(submission?: Record<string, unknown>) {
    if (!this.state.character?.activeClinic || !this.state.stats) {
      throw new Error('Tidak ada antrean klinik.');
    }
    const ac = this.state.character.activeClinic;
    const now = Date.now();
    if (now < ac.completesAtMs) {
      throw new Error(`Tunggu ${Math.ceil((ac.completesAtMs - now) / 1000)} detik lagi.`);
    }
    const secret = this.clinicSecrets[ac.visitId] || {};
    const evalRes = gradeClinicPractice(secret, submission);
    delete this.clinicSecrets[ac.visitId];

    let cur = this.getCurrentComputed();
    let nextMoney = this.state.character.money;
    if (cur.didFaint) {
      const rescue = this.applyFaintHospitalRescue(cur, now, 'Pingsan sebelum perawatan klinik');
      nextMoney = rescue.money;
      cur = rescue.stats;
    }
    const health = Math.min(100, cur.health + ac.healthRestore + evalRes.bonusHealth);
    const mood = Math.min(100, cur.mood + ac.moodRestore + evalRes.bonusMood);
    this.state.character = {
      ...this.state.character,
      money: nextMoney,
      health,
      mood,
      activeClinic: null,
      policyVersion: EFFECTIVE_POLICY_VERSION,
      updatedAt: now,
    };
    this.state.stats = {
      ...this.state.stats,
      ...cur,
      health,
      mood,
      policyVersion: EFFECTIVE_POLICY_VERSION,
      lastCalculatedAt: now,
    };
    this.emit();
    return {
      ok: true,
      health,
      mood,
      bonusHealth: evalRes.bonusHealth,
      bonusMood: evalRes.bonusMood,
      practiceScore: evalRes.score,
    };
  }

  applyJob(jobId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    if (this.state.character.currentJob) throw new Error('Resign dulu sebelum melamar pekerjaan lain.');
    const job = jobsJson.jobs.find((j) => j.id === jobId);
    if (!job) throw new Error('Pekerjaan tidak ditemukan.');

    const now = Date.now();
    const nonVehElig = evaluateJobNonVehicleEligibility(job, this.state.character, now);
    if (!nonVehElig.eligible && nonVehElig.reason) {
      throw new Error(nonVehElig.reason);
    }

    const elig = evaluateVehicleJobEligibilityClient(
      job as unknown as JobConfigItem,
      this.state.vehicles,
      this.state.character,
      now
    );
    if (elig.requiresVehicle && elig.errorReason) {
      throw new Error(elig.errorReason);
    }

    const currentJob = {
      employmentId: `emp_${now}`,
      jobId: job.id,
      title: job.title,
      employer: job.employer,
      rankIndex: 0,
      rankTitle: job.ranks[0].title,
      totalWorkSeconds: 0,
      shiftsCompleted: 0,
      hiredAtMs: now,
      lastShiftAtMs: now,
      consecutivePoorShifts: 0,
    };
    this.state.character = { ...this.state.character, currentJob, updatedAt: now };
    this.emit();
    return { ok: true, currentJob };
  }

  resignJob() {
    if (!this.state.character?.currentJob) throw new Error('Tidak sedang bekerja.');
    const uid = this.state.character.uid;
    const curJobId = String(this.state.character.currentJob.jobId || '');
    if (curJobId.startsWith('biz_')) {
      const bizId = curJobId.slice(4);
      const emps = this.state.businessEmployees[bizId] || [];
      this.state.businessEmployees[bizId] = emps.map((e) =>
        e.uid === uid ? { ...e, status: 'resigned' as const } : e
      );
    }
    const existingWs = this.state.workSessions[uid];
    if (existingWs && (existingWs.status === 'working' || existingWs.status === 'awaiting_claim')) {
      const now = Date.now();
      this.state.workSessions[uid] = {
        ...existingWs,
        mode: 'abandoned',
        status: 'abandoned',
        updatedAtMs: now,
      };
      const wp = this.state.workplaces[existingWs.workplaceId];
      if (wp) {
        this.state.workplaces[existingWs.workplaceId] = JobRuntime.unregisterWorkerFromWorkplace(
          wp,
          uid,
          now
        );
      }
    }
    this.state.character = {
      ...this.state.character,
      currentJob: null,
      activeWorkSession: null,
      updatedAt: Date.now(),
    };
    this.emit();
    return { ok: true };
  }

  private buildWorkSessionSummary(s: WorkSessionDoc) {
    return {
      sessionId: s.sessionId,
      jobId: s.jobId,
      jobTitle: s.jobTitle,
      runtimeFamily: s.runtimeFamily,
      workplaceId: s.workplaceId,
      mode: s.mode,
      status: s.status,
      clockInAtMs: s.clockInAtMs,
      unitsDone: s.counters.unitsDone,
      seed: s.seed,
      ...(s.isTraining ? { isTraining: true } : {}),
    };
  }

  clockIn(vehicleId?: string, nowOverrideMs?: number, isTraining?: boolean) {
    if (!this.state.character || !this.state.stats) throw new Error('Karakter belum ada.');
    const uid = this.state.character.uid;
    const cj = this.state.character.currentJob;
    if (!cj) throw new Error('Lamar pekerjaan terlebih dahulu.');

    const existingWs = this.state.workSessions[uid];
    if (existingWs && (existingWs.status === 'working' || existingWs.status === 'awaiting_claim')) {
      throw new Error(
        existingWs.status === 'awaiting_claim'
          ? 'Ambil gaji sesi kerja sebelumnya terlebih dahulu sebelum absen masuk lagi.'
          : 'Kamu sudah absen masuk di sesi kerja aktif.'
      );
    }

    const now = nowOverrideMs ?? Date.now();
    const isBizJob = cj.jobId.startsWith('biz_');
    const bizId = isBizJob ? cj.jobId.slice(4) : '';
    const biz = isBizJob ? this.state.businesses.find((b) => b.id === bizId && b.status === 'active') : null;
    const job = !isBizJob ? jobsJson.jobs.find((j) => j.id === cj.jobId) : null;

    if (!isBizJob && !job) throw new Error('Data konfigurasi pekerjaan tidak valid.');
    if (isBizJob && !biz) throw new Error('Bisnis tempat bekerja sedang tidak aktif.');

    if (!isBizJob && job) {
      const nonVehElig = evaluateJobNonVehicleEligibility(job, this.state.character, now);
      if (nonVehElig.isPoliceSuspended && nonVehElig.reason) {
        throw new Error(nonVehElig.reason);
      }
    }

    if (isBizJob && biz) {
      if (biz.isOpen === false) {
        throw new Error(`Usaha ${biz.name || 'ini'} sedang tutup sementara.`);
      }
      if (biz.hours && typeof biz.hours.openHour === 'number' && typeof biz.hours.closeHour === 'number') {
        const gameHour = getGameClockInfo(now).hour;
        if (!isHourWithinSchedule(gameHour, biz.hours.openHour, biz.hours.closeHour)) {
          throw new Error(
            `Usaha ${biz.name || 'ini'} hanya buka pukul ${String(biz.hours.openHour).padStart(2, '0')}:00–${String(biz.hours.closeHour).padStart(2, '0')}:00 WIB.`
          );
        }
      }
    }

    const bizProp = isBizJob && biz ? this.state.properties.find((p) => p.id === biz.propertyId) : null;
    const targetZone = isBizJob ? (bizProp?.zone ?? biz?.zone ?? 'cicalengka') : (job?.zone ?? 'cicalengka');
    if ((this.state.character.currentZone || 'cicalengka') !== targetZone) {
      throw new Error(`Pekerjaan ini berada di zona ${targetZone.toUpperCase()}. Naik kereta atau jalan antar-kota dulu.`);
    }

    const af = balanceJson.antiFarming;
    const shiftCooldownMs = Number(af.shiftCooldownSec ?? 45) * 1000;
    const lastEndedAtMs = Number(this.state.character.lastShiftEndedAtMs || 0);
    if (!isTraining && lastEndedAtMs > 0 && now - lastEndedAtMs < shiftCooldownMs) {
      const waitSec = Math.ceil((shiftCooldownMs - (now - lastEndedAtMs)) / 1000);
      throw new Error(`Baru menyelesaikan shift. Tunggu ${waitSec} detik lagi.`);
    }

    const { dayIndex } = getGameDayAndHour(now, DEFAULT_GAME_CONFIG.dayDurationMs, DEFAULT_GAME_CONFIG.epochMs);
    const maxShiftsPerGameDay = Number(af.maxShiftsPerGameDay ?? 4);
    const shiftsToday =
      Number(this.state.character.shiftDayIndex ?? -1) === dayIndex ? Number(this.state.character.shiftsToday ?? 0) : 0;
    if (!isTraining && shiftsToday >= maxShiftsPerGameDay) {
      throw new Error(`Batas maksimal ${maxShiftsPerGameDay} shift per hari game telah tercapai.`);
    }

    const cur = this.getCurrentComputed(now);
    const jobConfig = resolveJobWorkConfig(cj.jobId, biz?.type ?? null);
    const workGate = validateWorkStartVitals({
      jobId: cj.jobId,
      energyCost: jobConfig.energyCost,
      stats: cur,
    });
    if (!workGate.ok) {
      throw new Error(workGate.message);
    }

    const vehElig = !isBizJob && job
      ? evaluateVehicleJobEligibilityClient(
          job as unknown as JobConfigItem,
          this.state.vehicles,
          {
            ...this.state.character,
            drivingVehicleId: vehicleId || this.state.character.drivingVehicleId,
          },
          now
        )
      : null;
    if (vehElig?.requiresVehicle && vehElig.errorReason) {
      throw new Error(vehElig.errorReason);
    }

    const slotCtx = getWorkplaceSlotContext(
      jobConfig.workplaceId,
      now,
      DEFAULT_GAME_CONFIG.dayDurationMs,
      DEFAULT_GAME_CONFIG.epochMs
    );
    const syncedWorkplace = JobRuntime.registerWorkerInWorkplace(
      JobRuntime.syncWorkplaceSlot(
        this.state.workplaces[jobConfig.workplaceId],
        jobConfig.workplaceId,
        targetZone,
        slotCtx,
        now,
        jobConfig.runtimeFamily
      ),
      uid,
      now
    );

    let initialRankIdx = Number(cj.rankIndex || 0);
    if (!isBizJob && job) {
      const totalSec = Number(cj.totalWorkSeconds || 0);
      initialRankIdx = 0;
      for (let i = 0; i < job.ranks.length; i++) {
        if (totalSec >= job.ranks[i].minTotalWorkSec) initialRankIdx = i;
      }
    }

    const sessionId = `ws_${now}`;
    const session = JobRuntime.createInitialSession({
      uid,
      sessionId,
      jobConfig,
      slot: slotCtx,
      assignedVehicleId: vehElig?.preferredVehicle?.id ?? null,
      rankIndex: initialRankIdx,
      activeWorkerCount: syncedWorkplace.activeWorkerUids.length,
      skills: this.state.character.skills as unknown as Record<string, number>,
      isTraining: Boolean(isTraining),
      nowMs: now,
    });

    this.state.workplaces = {
      ...this.state.workplaces,
      [jobConfig.workplaceId]: syncedWorkplace,
    };
    this.state.workSessions = {
      ...this.state.workSessions,
      [uid]: session,
    };
    this.state.character = {
      ...this.state.character,
      activeWorkSession: this.buildWorkSessionSummary(session),
      updatedAt: now,
    };
    this.emit();

    const queuePreview = generateDeterministicQueueUnits({
      workplaceId: jobConfig.workplaceId,
      runtimeFamily: jobConfig.runtimeFamily,
      seed: slotCtx.seed,
      startCursor: syncedWorkplace.queueCursor,
      count: 8,
    });

    return {
      ok: true,
      fired: false,
      fainted: false,
      session,
      workplace: syncedWorkplace,
      queuePreview,
    };
  }

  startBreak(nowOverrideMs?: number) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const uid = this.state.character.uid;
    const cur = this.state.workSessions[uid];
    if (!cur) throw new Error('Tidak ada sesi kerja aktif.');
    if (cur.status !== 'working') throw new Error('Sesi kerja sudah berakhir.');
    if (cur.mode === 'break') return { ok: true, session: cur };

    const maxBreaks = Number(workSystemJson.sessionRules.maxBreaksPerShift ?? 1);
    if (cur.breaksUsed >= maxBreaks) {
      throw new Error(`Jatah istirahat maksimal ${maxBreaks}x per shift telah digunakan.`);
    }

    const now = nowOverrideMs ?? Date.now();
    const idleTimeoutMs = Number(workSystemJson.sessionRules.idleTimeoutSec ?? 45) * 1000;
    const deltaActive = Math.min(Math.max(0, now - cur.lastEventAtMs), idleTimeoutMs);

    const updated: WorkSessionDoc = {
      ...cur,
      mode: 'break',
      breakStartedAtMs: now,
      breaksUsed: cur.breaksUsed + 1,
      activeWorkMs: cur.activeWorkMs + deltaActive,
      lastActiveAtMs: now,
      version: cur.version + 1,
      updatedAtMs: now,
    };
    this.state.workSessions = { ...this.state.workSessions, [uid]: updated };
    this.state.character = {
      ...this.state.character,
      activeWorkSession: this.buildWorkSessionSummary(updated),
      updatedAt: now,
    };
    this.emit();
    return { ok: true, session: updated };
  }

  endBreak(nowOverrideMs?: number) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const uid = this.state.character.uid;
    const cur = this.state.workSessions[uid];
    if (!cur) throw new Error('Tidak ada sesi kerja aktif.');
    if (cur.status !== 'working') throw new Error('Sesi kerja sudah berakhir.');
    if (cur.mode !== 'break') return { ok: true, session: cur };

    const now = nowOverrideMs ?? Date.now();
    const breakElapsed = Math.max(0, now - Number(cur.breakStartedAtMs || now));
    const updated: WorkSessionDoc = {
      ...cur,
      mode: 'active',
      breakStartedAtMs: null,
      totalBreakMs: cur.totalBreakMs + breakElapsed,
      lastActiveAtMs: now,
      lastEventAtMs: now,
      version: cur.version + 1,
      updatedAtMs: now,
    };
    this.state.workSessions = { ...this.state.workSessions, [uid]: updated };
    this.state.character = {
      ...this.state.character,
      activeWorkSession: this.buildWorkSessionSummary(updated),
      updatedAt: now,
    };
    this.emit();
    return { ok: true, session: updated };
  }

  getWorkState(workplaceId?: string, nowOverrideMs?: number) {
    const now = nowOverrideMs ?? Date.now();
    const uid = this.state.character?.uid || '';
    const session = uid ? this.state.workSessions[uid] || null : null;
    const targetWorkplaceId = workplaceId || session?.workplaceId || null;

    let workplace: WorkplaceDoc | null = null;
    let queuePreview = [] as ReturnType<typeof generateDeterministicQueueUnits>;

    if (targetWorkplaceId) {
      const jobCfg = session
        ? resolveJobWorkConfig(session.jobId, session.runtimeFamily === 'lapak_niaga' ? 'jasa' : null)
        : resolveJobWorkConfig('kasir_minimarket');
      const slot = getWorkplaceSlotContext(
        targetWorkplaceId,
        now,
        DEFAULT_GAME_CONFIG.dayDurationMs,
        DEFAULT_GAME_CONFIG.epochMs
      );
      workplace = JobRuntime.syncWorkplaceSlot(
        this.state.workplaces[targetWorkplaceId] || null,
        targetWorkplaceId,
        session?.zone || jobCfg.zone,
        slot,
        now,
        session?.runtimeFamily || jobCfg.runtimeFamily
      );
      queuePreview = generateDeterministicQueueUnits({
        workplaceId: targetWorkplaceId,
        runtimeFamily: session?.runtimeFamily || jobCfg.runtimeFamily,
        seed: slot.seed,
        startCursor: workplace.queueCursor,
        count: 8,
      });
    }

    return {
      ok: true,
      session,
      workplace,
      queuePreview,
      serverNowMs: now,
    };
  }

  submitWorkEvents(payload: {
    sessionId: string;
    events: WorkEventInput[];
    playerPos?: { x: number; z: number; interiorId?: string | null };
    nowOverrideMs?: number;
  }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const uid = this.state.character.uid;
    const curSession = this.state.workSessions[uid];
    if (!curSession) throw new Error('Sesi kerja aktif tidak ditemukan.');
    if (curSession.sessionId !== payload.sessionId) {
      throw new Error('ID sesi kerja tidak cocok dengan sesi aktif.');
    }
    if (!Array.isArray(payload.events) || payload.events.length === 0) {
      throw new Error('Minimal satu event kerja wajib dikirim.');
    }

    const now = payload.nowOverrideMs ?? Date.now();
    const slot = getWorkplaceSlotContext(
      curSession.workplaceId,
      now,
      DEFAULT_GAME_CONFIG.dayDurationMs,
      DEFAULT_GAME_CONFIG.epochMs
    );
    const jobConfig = resolveJobWorkConfig(
      curSession.jobId,
      curSession.runtimeFamily === 'lapak_niaga' ? 'jasa' : null
    );
    const curWorkplace = JobRuntime.syncWorkplaceSlot(
      this.state.workplaces[curSession.workplaceId] || null,
      curSession.workplaceId,
      curSession.zone,
      slot,
      now,
      jobConfig.runtimeFamily
    );
    if (
      jobConfig.workMode === 'embodied' &&
      jobConfig.runtimeFamily === 'rute_armada' &&
      payload.playerPos &&
      !payload.playerPos.interiorId
    ) {
      const extStations = getRuteExteriorStationCoords(curSession.workplaceId);
      if (extStations) {
        const maxDepotDist = Number(workSystemJson.sessionRules.fieldToleranceMeters ?? 7) + 12;
        for (const ev of payload.events) {
          if (ev.stationId && extStations[ev.stationId]) {
            const stPos = extStations[ev.stationId];
            const dist = Math.hypot(payload.playerPos.x - stPos.x, payload.playerPos.z - stPos.z);
            if (dist > maxDepotDist) {
              throw new Error('Dekati loket atau area muat pangkalan kerja terlebih dahulu.');
            }
          }
        }
      }
    }

    if (
      jobConfig.workMode === 'embodied' &&
      payload.playerPos?.interiorId === curSession.workplaceId
    ) {
      const stationMap = getIndoorWorkstationCoords(curSession.workplaceId);
      if (stationMap) {
        const maxStationDist = Number(workSystemJson.sessionRules.stationToleranceMeters ?? 3.8) + 1.5;
        for (const ev of payload.events) {
          if (ev.stationId && stationMap[ev.stationId]) {
            const stPos = stationMap[ev.stationId];
            const dist = Math.hypot(payload.playerPos.x - stPos.x, payload.playerPos.z - stPos.z);
            if (dist > maxStationDist) {
              throw new Error('Dekati stasiun kerja yang sesuai terlebih dahulu untuk melakukan aksi ini.');
            }
          }
        }
      }
    }

    let curRankIdx = Number(this.state.character.currentJob?.rankIndex || 0);
    const curJobDef = !curSession.jobId.startsWith('biz_')
      ? jobsJson.jobs.find((j) => j.id === curSession.jobId)
      : null;
    if (curJobDef) {
      const totalSec = Number(this.state.character.currentJob?.totalWorkSeconds || 0);
      curRankIdx = 0;
      for (let i = 0; i < curJobDef.ranks.length; i++) {
        if (totalSec >= curJobDef.ranks[i].minTotalWorkSec) curRankIdx = i;
      }
    }

    const processed = JobRuntime.processEventBatch({
      session: curSession,
      workplace: curWorkplace,
      jobConfig,
      events: payload.events,
      rankIndex: curRankIdx,
      activeWorkerCount: Math.max(1, curWorkplace.activeWorkerUids.length),
      skills: this.state.character.skills as unknown as Record<string, number>,
      nowMs: now,
    });

    this.state.workSessions = {
      ...this.state.workSessions,
      [uid]: processed.nextSession,
    };
    this.state.workplaces = {
      ...this.state.workplaces,
      [curSession.workplaceId]: processed.nextWorkplace,
    };
    this.state.character = {
      ...this.state.character,
      activeWorkSession: this.buildWorkSessionSummary(processed.nextSession),
      updatedAt: now,
    };
    this.emit();

    const queuePreview = generateDeterministicQueueUnits({
      workplaceId: processed.nextWorkplace.workplaceId,
      runtimeFamily: processed.nextSession.runtimeFamily,
      seed: processed.nextWorkplace.seed,
      startCursor: processed.nextWorkplace.queueCursor,
      count: 8,
    });

    return {
      ok: true,
      session: processed.nextSession,
      workplace: processed.nextWorkplace,
      acceptedEventIds: processed.acceptedEventIds,
      rejectedEvents: processed.rejectedEvents,
      queuePreview,
    };
  }

  private settleWorkSessionClaimLocal(params: {
    sessionId?: string | null;
    abandon: boolean;
    settleCodAmount?: number | null;
    nowMs: number;
  }) {
    if (!this.state.character || !this.state.stats) throw new Error('Karakter tidak ditemukan.');
    const uid = this.state.character.uid;
    const session = this.state.workSessions[uid];
    if (!session) throw new Error('Sesi kerja tidak ditemukan.');
    if (params.sessionId && session.sessionId !== params.sessionId) {
      throw new Error('ID sesi kerja tidak sesuai.');
    }

    if (session.status === 'claimed' || session.status === 'abandoned') {
      const charSkills = this.state.character.skills || {
        komunikasi: 0,
        fisik: 0,
        hitung: 0,
        teknis: 0,
      };
      return {
        ok: true,
        alreadyClaimed: true,
        session,
        wageBreakdown: session.wagePreview,
        money: this.state.character.money,
        payEarned: session.status === 'claimed' ? session.wagePreview.netPay : 0,
        incomeTax: session.status === 'claimed' ? session.wagePreview.incomeTax : 0,
        score: session.wagePreview.qualityScore,
        rankTitle: this.state.character.currentJob?.rankTitle || '',
        skills: charSkills,
        skillGains: {} as Record<string, number>,
        skillBonusApplied: false,
        reputation: Number(this.state.character.reputation ?? 50),
        reputationDelta: 0,
        firedPoorPerformance: false,
        poorShiftWarnings: Number(this.state.character.currentJob?.consecutivePoorShifts ?? 0),
        vehicleUsedId: session.assignedVehicleId,
        vehicleBonusRate: 0,
        vehicleBonusPay: session.wagePreview.vehicleBonusPay,
        unpaidShortfall: 0,
        isTraining: Boolean(session.isTraining),
        completedJobTutorials: this.state.character.completedJobTutorials ?? [],
      };
    }

    const now = params.nowMs;
    const isBizJob = session.jobId.startsWith('biz_');
    const bizId = isBizJob ? session.jobId.slice(4) : '';
    const bizIdx = isBizJob ? this.state.businesses.findIndex((b) => b.id === bizId) : -1;
    const biz = bizIdx >= 0 ? this.state.businesses[bizIdx] : null;
    const job = !isBizJob ? jobsJson.jobs.find((j) => j.id === session.jobId) : null;
    const jobConfig = resolveJobWorkConfig(session.jobId, biz?.type ?? null);

    const cur = this.getCurrentComputed(now);
    const { dayIndex } = getGameDayAndHour(now, DEFAULT_GAME_CONFIG.dayDurationMs, DEFAULT_GAME_CONFIG.epochMs);
    const prevShiftsToday =
      Number(this.state.character.shiftDayIndex ?? -1) === dayIndex ? Number(this.state.character.shiftsToday ?? 0) : 0;
    const shiftNumberToday = prevShiftsToday + 1;

    const workedSec = Math.min(1800, Math.max(0, Math.round((now - session.clockInAtMs) / 1000)));
    const cj = this.state.character.currentJob || {
      jobId: session.jobId,
      title: session.jobTitle,
      employer: 'Cicalengka',
      rankIndex: 0,
      rankTitle: 'Pekerja',
      totalWorkSeconds: 0,
      shiftsCompleted: 0,
      hiredAtMs: now,
      lastShiftAtMs: now,
    };
    const newTotalSec = Number(cj.totalWorkSeconds || 0) + workedSec;

    let rankIndex = cj.rankIndex || 0;
    let rankTitle = cj.rankTitle || 'Staf Bisnis';
    let rankMultiplier = 1;
    let vehicleBonusRate = 0;
    let usedVehicleId: string | null = session.assignedVehicleId;

    if (!isBizJob && job) {
      rankIndex = 0;
      for (let i = 0; i < job.ranks.length; i++) {
        if (newTotalSec >= job.ranks[i].minTotalWorkSec) rankIndex = i;
      }
      const rank = job.ranks[rankIndex];
      rankTitle = rank.title;
      rankMultiplier = rank.payMultiplier;

      const vehEval = evaluateVehicleJobEligibilityClient(
        job as unknown as JobConfigItem,
        this.state.vehicles,
        {
          ...this.state.character,
          drivingVehicleId: session.assignedVehicleId || this.state.character.drivingVehicleId,
        },
        now
      );
      vehicleBonusRate = vehEval.bonusRate;
      if (vehEval.requiresVehicle && vehEval.preferredVehicle) {
        usedVehicleId = vehEval.preferredVehicle.id;
      }
    }

    const vitalsMod = computeWorkShiftVitalsModifiers({
      stats: cur,
      isBizJob,
      shiftNumberToday,
    });
    const emp = isBizJob
      ? (this.state.businessEmployees[bizId] || []).find((e) => e.uid === uid && e.status === 'active')
      : null;

    const activeWorkerCount = Math.max(
      1,
      this.state.workplaces[session.workplaceId]?.activeWorkerUids?.length || 1
    );

    const isTraining = Boolean(session.isTraining);
    const wageBreakdown = params.abandon
      ? {
          ...session.wagePreview,
          grossTotal: 0,
          incomeTax: 0,
          netPay: 0,
          isAfkZeroPay: !isTraining,
        }
      : JobRuntime.computeWageBreakdown({
          session,
          jobConfig,
          nowMs: now,
          bizWagePerCycle: emp?.wagePerCycle,
          rankMultiplier,
          rankIndex,
          activeWorkerCount,
          vehicleBonusRate,
          skills: this.state.character.skills as unknown as Record<string, number>,
          vitalsPayMultiplier: vitalsMod.totalPayMultiplier,
          incomeTaxRate: taxJson.incomeTaxRate,
          dayDurationMs: DEFAULT_GAME_CONFIG.dayDurationMs,
        });

    let codShortfall = 0;
    if (!params.abandon && !isTraining && session.codCash > 0) {
      const settled = typeof params.settleCodAmount === 'number' ? Math.max(0, params.settleCodAmount) : session.codCash;
      codShortfall = Math.max(0, session.codCash - settled);
    }

    let paidFromSource = isTraining ? 0 : Math.max(0, wageBreakdown.grossTotal - codShortfall);
    let unpaidShortfall = 0;
    if (!params.abandon && !isTraining && isBizJob && biz && bizIdx >= 0) {
      paidFromSource = Math.min(biz.cash, paidFromSource);
      unpaidShortfall = Math.max(0, wageBreakdown.grossTotal - codShortfall - paidFromSource);
      this.state.businesses[bizIdx] = {
        ...biz,
        cash: biz.cash - paidFromSource,
        popularity: Math.min(100, biz.popularity + (wageBreakdown.qualityScore >= 70 ? 2 : 1)),
        updatedAtMs: now,
      };
      this.state.businessEmployees[bizId] = (this.state.businessEmployees[bizId] || []).map((e) =>
        e.uid === uid
          ? {
              ...e,
              lastPaidAtMs: now,
              unpaidWage: (e.unpaidWage || 0) + unpaidShortfall,
            }
          : e
      );
    }

    const incomeTax = params.abandon || isTraining ? 0 : Math.round(paidFromSource * taxJson.incomeTaxRate);
    const netPay = params.abandon || isTraining ? 0 : Math.max(0, paidFromSource - incomeTax);
    if (incomeTax > 0) this.addTreasuryTax(incomeTax, 'income');

    const energyFactor = isTraining
      ? 0
      : params.abandon
        ? Number(workSystemJson.sessionRules.abandonedEnergyFactor ?? 0.4)
        : 1;
    const energyCost = Math.round(jobConfig.energyCost * energyFactor);
    const hygieneCost = Math.round(jobConfig.hygieneCost * energyFactor);
    const nextEnergy = Math.max(0, cur.energy - energyCost);
    const nextHygiene = Math.max(0, cur.hygiene - hygieneCost);
    const nextMood = isTraining
      ? cur.mood
      : Math.max(
          0,
          Math.min(100, cur.mood + (params.abandon || wageBreakdown.isAfkZeroPay ? -4 : wageBreakdown.qualityScore >= 70 ? 4 : -3))
        );

    const perfCfg = getJobPerformanceConfig();
    const effectiveScore = isTraining
      ? wageBreakdown.qualityScore
      : params.abandon || wageBreakdown.isAfkZeroPay
        ? 20
        : wageBreakdown.qualityScore;
    const prevPoor = Number(cj.consecutivePoorShifts || 0);
    const nextPoor = isTraining ? prevPoor : effectiveScore < perfCfg.poorScoreThreshold ? prevPoor + 1 : 0;
    const firedPoorPerformance = !isTraining && !params.abandon && nextPoor >= perfCfg.maxPoorShiftsBeforeFiring;

    const skillEval =
      isTraining || params.abandon || wageBreakdown.isAfkZeroPay
        ? { gains: {}, bonusApplied: false }
        : computeSkillGainForScore(jobConfig.skillGain, effectiveScore, perfCfg);

    const nextSkills: SkillsMap = {
      ...(this.state.character.skills || { komunikasi: 0, fisik: 0, hitung: 0, teknis: 0 }),
    };
    for (const [sk, gain] of Object.entries(skillEval.gains)) {
      nextSkills[sk as SkillKey] = (nextSkills[sk as SkillKey] || 0) + Number(gain || 0);
    }

    const polisiBribesAccepted =
      !isTraining && !params.abandon && session.runtimeFamily === 'polisi_patroli'
        ? Math.max(0, Number(session.state?.bribesAccepted || 0))
        : 0;
    const polisiBribeRepPenalty =
      polisiBribesAccepted * Number(workSystemJson.polisiPatroli.bribeReputationPenalty ?? 8);
    const repDelta = isTraining
      ? 0
      : (params.abandon ? -1 : computeReputationDeltaForScore(effectiveScore, perfCfg)) +
        vitalsMod.lowHygieneReputationDelta -
        polisiBribeRepPenalty;
    const prevRep = typeof this.state.character.reputation === 'number' ? this.state.character.reputation : 60;
    const nextRep = Math.max(0, Math.min(100, prevRep + repDelta));
    const policeSuspendedByPropam = !isTraining && polisiBribesAccepted >= 2;
    const nextMoney = this.state.character.money + netPay;

    if (usedVehicleId && !params.abandon && !isTraining) {
      this.state.vehicles = this.state.vehicles.map((v) =>
        v.id === usedVehicleId
          ? {
              ...v,
              fuel: Math.max(0, Math.round(((v.fuel ?? 100) - perfCfg.vehicleShiftFuelCost) * 10) / 10),
              condition: Math.max(5, Math.round(((v.condition ?? 100) - perfCfg.vehicleShiftConditionWear) * 10) / 10),
              updatedAtMs: now,
            }
          : v
      );
    }

    const finalSession: WorkSessionDoc = {
      ...session,
      mode: params.abandon ? 'abandoned' : 'completed',
      status: params.abandon ? 'abandoned' : 'claimed',
      codCash: 0,
      wagePreview: { ...wageBreakdown, incomeTax, netPay },
      claimedAtMs: now,
      version: session.version + 1,
      updatedAtMs: now,
    };
    this.state.workSessions = { ...this.state.workSessions, [uid]: finalSession };

    const curWp = this.state.workplaces[session.workplaceId];
    if (curWp) {
      this.state.workplaces = {
        ...this.state.workplaces,
        [session.workplaceId]: JobRuntime.unregisterWorkerFromWorkplace(curWp, uid, now),
      };
    }

    const nextPoliceStats = policeSuspendedByPropam
      ? {
          arrestsCount: 0,
          finesIssued: 0,
          abuseStrikes: 0,
          ...(this.state.character.policeStats || {}),
          suspendedUntilMs: now + 1800000,
        }
      : this.state.character.policeStats;

    const prevTutorials = Array.isArray(this.state.character.completedJobTutorials)
      ? this.state.character.completedJobTutorials
      : [];
    const nextTutorials =
      isTraining && !params.abandon && !prevTutorials.includes(session.jobId)
        ? [...prevTutorials, session.jobId]
        : prevTutorials;

    this.state.character = {
      ...this.state.character,
      money: nextMoney,
      skills: nextSkills,
      reputation: nextRep,
      policeStats: nextPoliceStats,
      health: cur.health,
      hygiene: nextHygiene,
      mood: nextMood,
      activeWorkSession: null,
      completedJobTutorials: nextTutorials,
      lastShiftEndedAtMs: isTraining ? this.state.character.lastShiftEndedAtMs ?? null : now,
      shiftDayIndex: isTraining ? this.state.character.shiftDayIndex ?? null : dayIndex,
      shiftsToday: isTraining || params.abandon ? prevShiftsToday : shiftNumberToday,
      completedShifts: Number(this.state.character.completedShifts || 0) + (isTraining || params.abandon || wageBreakdown.isAfkZeroPay ? 0 : 1),
      policyVersion: EFFECTIVE_POLICY_VERSION,
      currentJob: firedPoorPerformance
        ? null
        : isTraining
          ? cj
          : {
              ...cj,
              rankIndex,
              rankTitle,
              totalWorkSeconds: newTotalSec,
              shiftsCompleted: Number(cj.shiftsCompleted || 0) + (params.abandon ? 0 : 1),
              lastShiftAtMs: now,
              consecutivePoorShifts: nextPoor,
              lastShiftScore: effectiveScore,
            },
      updatedAt: now,
    };
    this.state.stats = {
      ...this.state.stats,
      ...cur,
      energy: nextEnergy,
      hygiene: nextHygiene,
      mood: nextMood,
      policyVersion: EFFECTIVE_POLICY_VERSION,
      lastCalculatedAt: now,
    };

    if (netPay > 0) {
      this.addTx(
        'income',
        'gaji',
        netPay,
        nextMoney,
        `Slip gaji ${jobConfig.jobTitle} (${session.counters.unitsDone} unit, kualitas ${wageBreakdown.qualityScore}%, PPh Rp ${incomeTax.toLocaleString('id-ID')})${
          firedPoorPerformance ? ' [SP3]' : ''
        }`
      );
    }

    this.emit();
    return {
      ok: true,
      alreadyClaimed: false,
      session: finalSession,
      wageBreakdown: finalSession.wagePreview,
      money: nextMoney,
      payEarned: netPay,
      incomeTax,
      score: effectiveScore,
      rankTitle,
      skills: nextSkills,
      skillGains: skillEval.gains,
      skillBonusApplied: skillEval.bonusApplied,
      reputation: nextRep,
      reputationDelta: repDelta,
      firedPoorPerformance,
      poorShiftWarnings: nextPoor,
      vehicleUsedId: usedVehicleId,
      vehicleBonusRate,
      vehicleBonusPay: wageBreakdown.vehicleBonusPay,
      unpaidShortfall,
      isTraining,
      completedJobTutorials: nextTutorials,
    };
  }

  clockOut(payload: {
    sessionId?: string;
    abandon?: false;
    autoClaim: false;
    settleCodAmount?: number;
    nowOverrideMs?: number;
  }): { ok: boolean; session: WorkSessionDoc; awaitingClaim: boolean };
  clockOut(payload?: {
    sessionId?: string;
    abandon?: boolean;
    autoClaim?: true;
    settleCodAmount?: number;
    nowOverrideMs?: number;
  }): ReturnType<LocalSimulationEngine['settleWorkSessionClaimLocal']>;
  clockOut(payload?: {
    sessionId?: string;
    abandon?: boolean;
    autoClaim?: boolean;
    settleCodAmount?: number;
    nowOverrideMs?: number;
  }):
    | ReturnType<LocalSimulationEngine['settleWorkSessionClaimLocal']>
    | { ok: boolean; session: WorkSessionDoc; awaitingClaim: boolean };
  clockOut(payload?: {
    sessionId?: string;
    abandon?: boolean;
    autoClaim?: boolean;
    settleCodAmount?: number;
    nowOverrideMs?: number;
  }) {
    if (!this.state.character) throw new Error('Karakter tidak ditemukan.');
    const uid = this.state.character.uid;
    const now = payload?.nowOverrideMs ?? Date.now();
    const abandon = Boolean(payload?.abandon);
    const autoClaim = payload?.autoClaim !== false;

    if (autoClaim || abandon) {
      return this.settleWorkSessionClaimLocal({
        sessionId: payload?.sessionId ?? null,
        abandon,
        settleCodAmount: payload?.settleCodAmount ?? null,
        nowMs: now,
      });
    }

    const cur = this.state.workSessions[uid];
    if (!cur) throw new Error('Sesi kerja tidak ditemukan.');
    if (payload?.sessionId && cur.sessionId !== payload.sessionId) {
      throw new Error('ID sesi kerja tidak cocok.');
    }
    if (cur.status !== 'working') {
      return { ok: true, session: cur, awaitingClaim: cur.status === 'awaiting_claim' };
    }

    const updated: WorkSessionDoc = {
      ...cur,
      mode: 'completed',
      status: 'awaiting_claim',
      breakStartedAtMs: null,
      version: cur.version + 1,
      updatedAtMs: now,
    };
    this.state.workSessions = { ...this.state.workSessions, [uid]: updated };
    this.state.character = {
      ...this.state.character,
      activeWorkSession: this.buildWorkSessionSummary(updated),
      updatedAt: now,
    };
    this.emit();
    return { ok: true, session: updated, awaitingClaim: true };
  }

  claimWage(payload?: { sessionId?: string; settleCodAmount?: number; nowOverrideMs?: number }) {
    const now = payload?.nowOverrideMs ?? Date.now();
    return this.settleWorkSessionClaimLocal({
      sessionId: payload?.sessionId ?? null,
      abandon: false,
      settleCodAmount: payload?.settleCodAmount ?? null,
      nowMs: now,
    });
  }

  enrollCourse(courseId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const course = coursesJson.courses.find((c) => c.id === courseId);
    if (!course) throw new Error('Kursus tidak ditemukan.');
    if (this.state.character.activeCourse) throw new Error('Sudah ada kursus aktif.');
    if (this.state.character.money < course.cost) throw new Error('Saldo tidak mencukupi.');

    const now = Date.now();
    const money = this.state.character.money - course.cost;
    const enrollmentId = `course_${now}`;
    const drill = generateCourseDrillTask(course.skillKey);
    this.courseSecrets[enrollmentId] = drill.secret;

    const activeCourse = {
      enrollmentId,
      courseId: course.id,
      title: course.title,
      skillKey: course.skillKey as SkillKey,
      skillGain: course.skillGain,
      startedAtMs: now,
      completesAtMs: now + course.durationSec * 1000,
      drillPrompt: drill.prompt as unknown as Record<string, unknown>,
    };
    this.state.character = { ...this.state.character, money, activeCourse, updatedAt: now };
    this.addTx('expense', 'kursus', course.cost, money, `Daftar ${course.title}`);
    this.emit();
    return { ok: true, money, activeCourse };
  }

  claimCourse(submission?: Record<string, unknown>) {
    if (!this.state.character?.activeCourse) throw new Error('Tidak ada kursus aktif.');
    const ac = this.state.character.activeCourse;
    const now = Date.now();
    if (now < ac.completesAtMs) {
      throw new Error(`Kursus selesai dalam ${Math.ceil((ac.completesAtMs - now) / 1000)} detik.`);
    }
    const secret = this.courseSecrets[ac.enrollmentId] || { skillKey: ac.skillKey };
    const evalRes = gradeCourseDrill(secret, submission);
    delete this.courseSecrets[ac.enrollmentId];

    const skills: SkillsMap = { ...(this.state.character.skills || { komunikasi: 0, fisik: 0, hitung: 0, teknis: 0 }) };
    const earnedGain = Math.max(4, Math.round(ac.skillGain * evalRes.multiplier) + evalRes.bonusSkill);
    skills[ac.skillKey] += earnedGain;
    this.state.character = { ...this.state.character, skills, activeCourse: null, updatedAt: now };
    this.emit();
    return {
      ok: true,
      skills,
      earnedGain,
      bonusSkill: evalRes.bonusSkill,
      drillScore: evalRes.score,
    };
  }

  private syncLazyP2pLoansLocal(nowMs: number) {
    if (!this.state.character) return;
    const ch = this.state.character;
    const activeLoans = this.state.p2pLoans.filter(
      (l) => l.borrowerUid === ch.uid && l.status === 'active'
    );
    if (activeLoans.length === 0) return;

    let changed = false;
    let nextScore = ch.creditScore ?? bankJson.creditScore.defaultScore;
    let nextRep = ch.reputation ?? 50;
    const updatedLoans = [...this.state.p2pLoans];
    let updatedBills = [...this.state.bills];

    for (const loan of activeLoans) {
      const idx = updatedLoans.findIndex((l) => l.id === loan.id);
      if (idx < 0) continue;
      if (loan.remaining <= 0) {
        updatedLoans[idx] = { ...loan, status: 'paid', remaining: 0, updatedAtMs: nowMs };
        changed = true;
        continue;
      }
      const nextDue = Number(loan.nextDueAtMs || nowMs + P2P_CONFIG.loan.cycleMs);
      const cycleIdx = loan.paidCycles + 1;
      const billId = `p2ploan_${loan.id}_c${cycleIdx}`;
      const baseDue = Math.min(loan.remaining, Math.max(1, loan.installment));
      const existingBillIdx = updatedBills.findIndex((b) => b.id === billId);

      if (existingBillIdx < 0 && nowMs >= nextDue - P2P_CONFIG.loan.cycleMs) {
        updatedBills = [
          ...updatedBills,
          {
            id: billId,
            uid: ch.uid,
            billType: 'p2p_loan_installment',
            title: `Cicilan Pinjaman P2P #${cycleIdx} (${loan.lenderName})`,
            periodIndex: cycleIdx,
            baseAmount: baseDue,
            lateFee: 0,
            totalDue: baseDue,
            status: 'unpaid',
            p2pLoanId: loan.id,
            dueAtMs: nextDue,
          },
        ];
        changed = true;
      }

      const graceEnd = nextDue + P2P_CONFIG.loan.graceMs;
      if (nowMs > graceEnd && (loan.lastPenaltyCycle || 0) < cycleIdx) {
        const nextMissed = loan.missedCount + 1;
        const defaulted = nextMissed >= P2P_CONFIG.loan.maxMissedBeforeDefault;
        nextScore = Math.max(
          bankJson.creditScore.min,
          Math.min(
            bankJson.creditScore.max,
            nextScore +
              P2P_CONFIG.loan.lateCreditPenalty +
              (defaulted ? P2P_CONFIG.loan.defaultCreditPenalty : 0)
          )
        );
        nextRep = Math.max(
          0,
          Math.min(
            100,
            nextRep + P2P_CONFIG.loan.lateRepDelta + (defaulted ? P2P_CONFIG.loan.defaultRepPenalty : 0)
          )
        );
        const lateFee = computeP2pLoanLateFee(baseDue, nextDue, nowMs, 'unpaid', P2P_CONFIG);
        const bIdx = updatedBills.findIndex((b) => b.id === billId);
        if (bIdx >= 0 && updatedBills[bIdx].status === 'unpaid') {
          updatedBills[bIdx] = {
            ...updatedBills[bIdx],
            lateFee,
            totalDue: updatedBills[bIdx].baseAmount + lateFee,
            ...(defaulted ? { status: 'defaulted' as const } : {}),
          };
        }
        updatedLoans[idx] = {
          ...loan,
          missedCount: nextMissed,
          lastPenaltyCycle: cycleIdx,
          status: defaulted ? 'defaulted' : 'active',
          updatedAtMs: nowMs,
        };
        changed = true;
      }
    }

    if (changed) {
      this.state.p2pLoans = updatedLoans;
      this.state.bills = updatedBills;
      this.state.character = { ...ch, creditScore: nextScore, reputation: nextRep };
      if (this.state.bankAccount) {
        this.state.bankAccount = { ...this.state.bankAccount, creditScore: nextScore, updatedAtMs: nowMs };
      }
    }
  }

  getBills(nowOverrideMs?: number) {
    const now = nowOverrideMs ?? Date.now();
    this.ensureInitialDemoBill();
    this.syncLazyVehicleStateLocal();
    this.syncLazyP2pLoansLocal(now);
    const bills = this.state.bills.map((b) => {
      const normalizedBase = Number(b.baseAmount ?? b.amount ?? 0);
      if (b.billType === 'p2p_loan_installment' && b.status !== 'paid') {
        const lateFee = computeP2pLoanLateFee(normalizedBase, b.dueAtMs, now, b.status, P2P_CONFIG);
        return { ...b, amount: Number(b.amount ?? normalizedBase), lateFee, totalDue: normalizedBase + lateFee };
      }
      if (
        (b.billType === 'hospital_emergency' || b.billType === 'traffic_fine') &&
        b.status !== 'paid' &&
        now > b.dueAtMs + economyJson.billGraceMs
      ) {
        const lateFee = Math.round(Number(normalizedBase || 25_000) * 0.1);
        return { ...b, amount: Number(b.amount ?? normalizedBase), lateFee, totalDue: normalizedBase + lateFee };
      }
      return b.amount === undefined ? { ...b, amount: normalizedBase } : b;
    });
    this.state.bills = bills;
    return { ok: true, bills };
  }

  payBill(billId: string) {
    if (!this.state.character || !this.state.stats) throw new Error('Karakter belum ada.');
    const idx = this.state.bills.findIndex((b) => b.id === billId);
    if (idx < 0) throw new Error('Tagihan tidak ditemukan.');
    const bill = this.state.bills[idx];
    if (bill.status === 'paid') throw new Error('Tagihan sudah lunas.');
    if (this.state.character.money < bill.totalDue) throw new Error('Saldo kurang untuk membayar tagihan.');

    const now = Date.now();
    const cur = this.getCurrentComputed();
    const money = this.state.character.money - bill.totalDue;
    const moodRes = applyCappedMoodGain({
      currentMood: cur.mood,
      tracker: this.state.character.moodDailyTracker as MoodDailyTracker | undefined,
      category: 'socialOrWorship',
      rawGain: 4,
      nowMs: now,
      dayDurationMs: DEFAULT_GAME_CONFIG.dayDurationMs,
      epochMs: DEFAULT_GAME_CONFIG.epochMs,
    });
    const mood = moodRes.nextMood;
    let nextScore = this.state.character.creditScore ?? bankJson.creditScore.defaultScore;
    let nextRep = this.state.character.reputation ?? 50;

    this.state.bills[idx] = { ...bill, status: 'paid', paidAtMs: now };

    if (bill.billType === 'vehicle_lease_installment' && bill.vehicleLeaseId) {
      const lIdx = this.state.vehicleLeases.findIndex((l) => l.id === bill.vehicleLeaseId);
      if (lIdx >= 0) {
        const ls = this.state.vehicleLeases[lIdx];
        const nextRem = Math.max(0, ls.remaining - bill.baseAmount);
        this.state.vehicleLeases[lIdx] = {
          ...ls,
          remaining: nextRem,
          paidCycles: ls.paidCycles + 1,
          nextDueAtMs: ls.nextDueAtMs + dealerJson.leasing.cycleMs,
          missedCount: 0,
          status: nextRem <= 0 ? 'paid' : 'active',
          updatedAtMs: now,
        };
        if (nextRem <= 0) {
          this.state.vehicles = this.state.vehicles.map((v) =>
            v.id === ls.vehicleId ? { ...v, leaseId: null, updatedAtMs: now } : v
          );
        }
      }
    } else if (bill.billType === 'vehicle_tax' && bill.vehicleId) {
      this.state.vehicles = this.state.vehicles.map((v) =>
        v.id === bill.vehicleId
          ? {
              ...v,
              stnkExpiresAtMs: Math.max(now, v.stnkExpiresAtMs) + vehiclesJson.stnkPeriodMs,
              taxLastPaidAtMs: now,
              updatedAtMs: now,
            }
          : v
      );
      this.addTreasuryTax(bill.totalDue, 'vehicle');
    } else if (bill.billType === 'vehicle_ticket_fine' || bill.billType === 'traffic_fine') {
      this.addTreasuryTax(bill.totalDue, 'vehicle');
    } else if (bill.billType === 'hospital_emergency') {
      this.state.ledger = [
        {
          id: `led_hosp_${now}`,
          from: this.state.character.uid,
          to: 'system:puskesmas',
          amount: bill.totalDue,
          reason: 'hospital_emergency_bill_paid',
          refId: bill.id,
          atMs: now,
        },
        ...this.state.ledger,
      ];
    } else if (bill.billType === 'p2p_loan_installment' && bill.p2pLoanId) {
      const pIdx = this.state.p2pLoans.findIndex((l) => l.id === bill.p2pLoanId);
      if (pIdx >= 0) {
        const pLoan = this.state.p2pLoans[pIdx];
        const paidBase = Math.min(pLoan.remaining, bill.baseAmount);
        const nextRem = Math.max(0, pLoan.remaining - paidBase);
        const paidOff = nextRem <= 0;
        const delta =
          (bill.lateFee === 0 ? P2P_CONFIG.loan.onTimeCreditBonus : 0) +
          (paidOff ? P2P_CONFIG.loan.paidOffCreditBonus : 0);
        nextScore = Math.max(
          bankJson.creditScore.min,
          Math.min(bankJson.creditScore.max, nextScore + delta)
        );
        nextRep = Math.max(
          0,
          Math.min(100, nextRep + (bill.lateFee === 0 ? P2P_CONFIG.loan.onTimeRepDelta : 0))
        );
        this.patchPeerInDirectory(pLoan.lenderUid, (p) => ({
          ...p,
          money: Number(p.money ?? 500_000) + bill.totalDue,
        }));
        this.state.p2pLoans[pIdx] = {
          ...pLoan,
          remaining: nextRem,
          paidCycles: pLoan.paidCycles + 1,
          nextDueAtMs: paidOff
            ? pLoan.nextDueAtMs
            : Number(pLoan.nextDueAtMs || now) + P2P_CONFIG.loan.cycleMs,
          missedCount: 0,
          status: paidOff ? 'paid' : 'active',
          updatedAtMs: now,
        };
        this.state.ledger = [
          {
            id: `led_p2pl_${now}`,
            from: this.state.character.uid,
            to: pLoan.lenderUid,
            amount: bill.totalDue,
            reason: paidOff ? 'p2p_loan_paid_off' : 'p2p_loan_repayment',
            refId: pLoan.id,
            atMs: now,
          },
          ...this.state.ledger,
        ];
      }
    }

    this.state.character = {
      ...this.state.character,
      money,
      mood,
      creditScore: nextScore,
      reputation: nextRep,
      moodDailyTracker: moodRes.tracker,
      policyVersion: EFFECTIVE_POLICY_VERSION,
      updatedAt: now,
    };
    if (this.state.bankAccount) {
      this.state.bankAccount = { ...this.state.bankAccount, creditScore: nextScore, updatedAtMs: now };
    }
    this.state.stats = {
      ...this.state.stats,
      ...cur,
      mood,
      policyVersion: EFFECTIVE_POLICY_VERSION,
      lastCalculatedAt: now,
    };

    this.addTx('expense', 'tagihan', bill.totalDue, money, `Bayar ${bill.title}`);
    this.emit();
    return { ok: true, money, totalDue: bill.totalDue, title: bill.title };
  }

  syncPlayerState(nowOverrideMs?: number) {
    if (!this.state.character || !this.state.stats) {
      return { ok: true, fainted: false, fired: false, evicted: false, offlineSleepResolved: false };
    }
    const now = nowOverrideMs ?? Date.now();
    let offlineSleepResolved = false;
    let sleepSummary: ReturnType<typeof resolveCompletedSleepStats>['summary'] | null = null;
    const activeSleep = this.state.character.activeSleep as ActiveSleepRecord | undefined;

    if (
      activeSleep &&
      now >= activeSleep.completesAtMs &&
      (!activeSleep.sleepId || this.state.character.lastAppliedSleepId !== activeSleep.sleepId)
    ) {
      const s = this.state.stats;
      const c = this.state.character;
      const lastMs = typeof s.lastCalculatedAt === 'number' ? s.lastCalculatedAt : now;
      const prop = activeSleep.propertyId
        ? this.state.properties.find((p) => p.id === activeSleep.propertyId)
        : null;
      const homeRecovery =
        activeSleep.locationType === 'home' && prop
          ? computeHomeRecoveryValues({
              type: prop.type,
              condition: prop.condition,
              furniture: prop.furniture,
            })
          : undefined;
      const resolved = resolveCompletedSleepStats({
        activeSleep,
        rawStats: {
          hunger: s.hunger,
          thirst: s.thirst,
          energy: s.energy,
          health: s.health ?? c.health ?? 100,
          hygiene: s.hygiene ?? c.hygiene ?? 100,
          mood: s.mood ?? c.mood ?? 80,
          lastCalculatedAtMs: lastMs,
          policyVersion: c.policyVersion,
        },
        nowMs: now,
        isHomeless: Boolean(c.homeless),
        rates: {
          hungerDecayPerHour: DEFAULT_GAME_CONFIG.hungerDecayPerHour,
          thirstDecayPerHour: DEFAULT_GAME_CONFIG.thirstDecayPerHour,
          energyDecayPerHour: DEFAULT_GAME_CONFIG.energyDecayPerHour,
        },
        dayDurationMs: DEFAULT_GAME_CONFIG.dayDurationMs,
        moodDailyTracker: c.moodDailyTracker as MoodDailyTracker | undefined,
        housingCfg: housingJson,
        homeRecovery,
      });

      const prevOffsetMs = Number(c.gameTimeOffsetMs || 0);
      const realSleepDurationMs = Math.max(0, resolved.completedAtMs - activeSleep.startedAtMs);
      const timeAdvanceMs = computeSleepTimeAdvanceMs(
        resolved.summary.sleepGameHours,
        DEFAULT_GAME_CONFIG.dayDurationMs,
        realSleepDurationMs
      );
      const nextGameTimeOffsetMs = prevOffsetMs + timeAdvanceMs;
      const startedWorldMs =
        typeof activeSleep.startedWorldMs === 'number'
          ? activeSleep.startedWorldMs
          : activeSleep.startedAtMs + prevOffsetMs;
      const completedWorldAtMs = resolved.completedAtMs + nextGameTimeOffsetMs;

      const sleepResult = {
        ...resolved.summary,
        startedWorldMs,
        completedWorldAtMs,
        label: activeSleep.label,
        completedAtMs: resolved.completedAtMs,
      };
      this.state.character = {
        ...c,
        activeSleep: null,
        lastAppliedSleepId: activeSleep.sleepId ?? `offline_${activeSleep.startedAtMs}`,
        lastSleepAtMs: resolved.completedAtMs,
        gameTimeOffsetMs: nextGameTimeOffsetMs,
        lastSleepResult: sleepResult,
        health: resolved.finalStats.health,
        hygiene: resolved.finalStats.hygiene,
        mood: resolved.finalStats.mood,
        ...(resolved.summary.moodDailyTracker
          ? { moodDailyTracker: resolved.summary.moodDailyTracker }
          : {}),
        policyVersion: EFFECTIVE_POLICY_VERSION,
        statsUpdatedAt: now,
        updatedAt: now,
      };
      this.state.stats = {
        ...s,
        hunger: resolved.finalStats.hunger,
        thirst: resolved.finalStats.thirst,
        energy: resolved.finalStats.energy,
        health: resolved.finalStats.health,
        hygiene: resolved.finalStats.hygiene,
        mood: resolved.finalStats.mood,
        policyVersion: EFFECTIVE_POLICY_VERSION,
        lastCalculatedAt: now,
        lastSleepAt: resolved.completedAtMs,
      };
      offlineSleepResolved = true;
      sleepSummary = sleepResult;
    }

    let fired = false;
    const cjLazy = this.state.character?.currentJob;
    if (cjLazy) {
      const lastWorkMs = Number(cjLazy.lastShiftAtMs || cjLazy.hiredAtMs || now);
      const elapsedWorkMs = Math.max(0, now - lastWorkMs);
      const missedShifts = Math.floor(elapsedWorkMs / economyJson.expectedShiftIntervalMs);
      if (missedShifts >= economyJson.maxMissedShiftsBeforeFiring) {
        this.state.character = {
          ...this.state.character,
          currentJob: null,
          activeShift: null,
          updatedAt: now,
        };
        fired = true;
      }
    }

    this.syncLazyVehicleStateLocal();

    const curAfterLazy = this.getCurrentComputed(now);
    if (curAfterLazy.didFaint && !this.state.character?.activeSleep) {
      const rescue = this.applyFaintHospitalRescue(
        curAfterLazy,
        now,
        'Kondisi tubuh melemah hingga pingsan'
      );
      this.emit();
      return {
        ok: true,
        fainted: true,
        fired,
        evicted: false,
        offlineSleepResolved,
        sleepSummary,
        cashPaid: rescue.cashPaid,
        billedAmount: rescue.billedAmount,
        totalFee: rescue.totalFee,
        billId: rescue.billId,
        hospitalPos: rescue.hospitalPos,
      };
    }

    this.emit();
    return {
      ok: true,
      fainted: false,
      fired,
      evicted: false,
      offlineSleepResolved,
      sleepSummary,
      cashPaid: 0,
      billedAmount: 0,
      totalFee: 0,
      billId: null as string | null,
      hospitalPos: null as WorldPosition | null,
    };
  }

  private applyFaintHospitalRescue(
    curStats: ReturnType<LocalSimulationEngine['getCurrentComputed']>,
    nowMs: number,
    reason?: string
  ) {
    if (!this.state.character || !this.state.stats) {
      throw new Error('Karakter belum ada.');
    }
    const c = this.state.character;
    const s = this.state.stats;
    const outcome = computeFaintReviveOutcome({
      currentMoney: c.money,
      currentStats: curStats,
    });
    if (outcome.fee > 0) {
      this.addTx(
        'penalty',
        'pingsan',
        outcome.fee,
        outcome.nextMoney,
        'Biaya evakuasi & perawatan darurat IGD Puskesmas Cicalengka'
      );
    }

    let billId: string | null = null;
    if (outcome.billedAmount > 0) {
      billId = `hosp_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
      this.state.bills = [
        {
          id: billId,
          uid: c.uid,
          billType: 'hospital_emergency',
          title:
            outcome.fee > 0
              ? 'Sisa Tagihan IGD Rumah Sakit Cicalengka'
              : 'Tagihan IGD Rumah Sakit Cicalengka',
          periodIndex: 1,
          amount: outcome.billedAmount,
          baseAmount: outcome.billedAmount,
          lateFee: 0,
          totalDue: outcome.billedAmount,
          status: 'unpaid',
          dueAtMs: nowMs + 72_000_000,
        },
        ...this.state.bills,
      ];
    }

    const penalty = clinicJson.faintPenalty;
    const hospitalPos: WorldPosition = {
      x: Number(penalty.hospitalPos.x),
      y: Number(penalty.hospitalPos.y || 1),
      z: Number(penalty.hospitalPos.z),
      rotY: Number(penalty.hospitalPos.rotY || 0),
    };
    const revivedStats = outcome.revivedStats;

    this.state.vehicles = this.state.vehicles.map((v) =>
      v.driverId === c.uid && v.status === 'driving'
        ? { ...v, status: 'parked', driverId: null, updatedAtMs: nowMs }
        : v
    );

    this.state.vehicleTestDrive = null;
    this.state.character = {
      ...c,
      money: outcome.nextMoney,
      health: revivedStats.health,
      hygiene: revivedStats.hygiene,
      mood: revivedStats.mood,
      currentZone: 'cicalengka',
      currentInteriorId: null,
      lastPosition: hospitalPos,
      activeShift: null,
      activeWorkSession: null,
      activeSleep: null,
      activeTrip: null,
      activeOjekRide: null,
      passengerVehicleId: null,
      faintedCount: Number(c.faintedCount || 0) + 1,
      policyVersion: EFFECTIVE_POLICY_VERSION,
      statsUpdatedAt: nowMs,
      updatedAt: nowMs,
    };
    this.state.stats = {
      ...s,
      hunger: revivedStats.hunger,
      thirst: revivedStats.thirst,
      energy: revivedStats.energy,
      health: revivedStats.health,
      hygiene: revivedStats.hygiene,
      mood: revivedStats.mood,
      policyVersion: EFFECTIVE_POLICY_VERSION,
      lastCalculatedAt: nowMs,
    };

    return {
      fainted: true,
      money: outcome.nextMoney,
      cashPaid: outcome.fee,
      billedAmount: outcome.billedAmount,
      totalFee: outcome.totalFee,
      billId,
      hospitalPos,
      zeroCashPenaltyApplied: outcome.zeroCashPenaltyApplied,
      stats: revivedStats,
      reason: reason || 'Kondisi tubuh melemah hingga pingsan',
    };
  }

  reportTrafficAccidentOrFaint(payload: {
    kind: 'traffic_hit' | 'faint';
    vehicleModelId?: string;
    vehicleLabel?: string;
    plateNumber?: string;
    speedMps?: number;
    damageHealth?: number;
    damageMood?: number;
    reason?: string;
  }) {
    if (!this.state.character || !this.state.stats) throw new Error('Karakter belum ada.');
    const nowMs = Date.now();
    const kind = payload.kind === 'traffic_hit' ? 'traffic_hit' : 'faint';
    const vehicleLabel = payload.vehicleLabel?.trim() || 'Kendaraan';
    const plateNumber = payload.plateNumber?.trim() || '';

    if (kind === 'traffic_hit') {
      const lastHit = Number(this.state.character.lastTrafficAccidentAtMs || 0);
      if (nowMs - lastHit < 1500) {
        return {
          ok: true,
          skipped: true,
          fainted: false,
          health: this.state.character.health ?? 100,
          mood: this.state.character.mood ?? 80,
          money: this.state.character.money,
          cashPaid: 0,
          billedAmount: 0,
          totalFee: 0,
          billId: null as string | null,
          hospitalPos: null as WorldPosition | null,
          reason: 'cooldown',
        };
      }
    }

    const cur = this.getCurrentComputed();
    const damageHealth =
      kind === 'traffic_hit'
        ? Math.max(1, Math.min(55, Math.round(Number(payload.damageHealth || 20))))
        : 0;
    const damageMood =
      kind === 'traffic_hit'
        ? Math.max(0, Math.min(25, Math.round(Number(payload.damageMood || 8))))
        : 0;
    const nextHealth =
      kind === 'traffic_hit'
        ? Math.max(0, Math.round((cur.health - damageHealth) * 10) / 10)
        : cur.health;
    const nextMood =
      kind === 'traffic_hit'
        ? Math.max(0, Math.round((cur.mood - damageMood) * 10) / 10)
        : cur.mood;
    const willFaint = nextHealth <= 0 || cur.didFaint;

    const updatedStats = {
      ...cur,
      health: nextHealth,
      mood: nextMood,
      didFaint: willFaint,
    };

    if (willFaint) {
      const rescueReason =
        kind === 'traffic_hit'
          ? `Tertabrak ${vehicleLabel}${plateNumber ? ` (${plateNumber})` : ''}`
          : payload.reason?.trim() || 'Kondisi tubuh melemah hingga pingsan';
      if (kind === 'traffic_hit') {
        this.state.character = { ...this.state.character, lastTrafficAccidentAtMs: nowMs };
      }
      const rescue = this.applyFaintHospitalRescue(updatedStats, nowMs, rescueReason);
      this.emit();
      return {
        ok: true,
        skipped: false,
        fainted: true,
        health: rescue.stats.health,
        mood: rescue.stats.mood,
        money: rescue.money,
        cashPaid: rescue.cashPaid,
        billedAmount: rescue.billedAmount,
        totalFee: rescue.totalFee,
        billId: rescue.billId,
        hospitalPos: rescue.hospitalPos,
        reason: rescue.reason,
      };
    }

    this.state.character = {
      ...this.state.character,
      health: nextHealth,
      hygiene: updatedStats.hygiene,
      mood: nextMood,
      ...(kind === 'traffic_hit' ? { lastTrafficAccidentAtMs: nowMs } : {}),
      policyVersion: EFFECTIVE_POLICY_VERSION,
      statsUpdatedAt: nowMs,
      updatedAt: nowMs,
    };
    this.state.stats = {
      ...this.state.stats,
      hunger: updatedStats.hunger,
      thirst: updatedStats.thirst,
      energy: updatedStats.energy,
      health: nextHealth,
      hygiene: updatedStats.hygiene,
      mood: nextMood,
      policyVersion: EFFECTIVE_POLICY_VERSION,
      lastCalculatedAt: nowMs,
    };
    this.emit();
    return {
      ok: true,
      skipped: false,
      fainted: false,
      health: nextHealth,
      mood: nextMood,
      money: this.state.character.money,
      cashPaid: 0,
      billedAmount: 0,
      totalFee: 0,
      billId: null as string | null,
      hospitalPos: null as WorldPosition | null,
      reason: kind === 'traffic_hit' ? `Tertabrak ${vehicleLabel}` : 'ok',
    };
  }

  buyTicket(destination: ZoneId, serverOffsetMs = 0) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    if ((this.state.character.currentZone || 'cicalengka') === destination) {
      throw new Error('Kamu sudah di stasiun tujuan ini.');
    }
    if (this.state.character.activeWorkSession?.status === 'working') throw new Error('Selesaikan shift kerja dulu.');

    const trainState = getDeterministicTrainState(Date.now() + serverOffsetMs);
    if (!trainState.boardingOpen) {
      throw new Error(`Kereta belum di peron! Tiba dalam ${trainState.nextArrivalSec} detik.`);
    }

    const dest = trainScheduleJson.destinations.find((d) => d.id === destination);
    if (!dest) throw new Error('Tujuan tidak valid.');
    if (this.state.character.money < dest.ticketPrice) throw new Error('Saldo tidak cukup membeli tiket.');

    const now = Date.now();
    const money = this.state.character.money - dest.ticketPrice;
    const activeTrip = {
      ticketId: `ticket_${now}`,
      fromZone: (this.state.character.currentZone || 'cicalengka') as ZoneId,
      toZone: destination,
      toLabel: dest.label,
      departedAtMs: now,
      arrivesAtMs: now + dest.travelDurationSec * 1000,
    };

    this.state.character = {
      ...this.state.character,
      money,
      activeTrip,
      currentInteriorId: null,
      updatedAt: now,
    };
    this.addTx('expense', 'kereta', dest.ticketPrice, money, `Tiket Kereta -> ${dest.label}`);
    this.emit();
    return { ok: true, money, activeTrip };
  }

  completeTrip() {
    if (!this.state.character?.activeTrip) throw new Error('Tidak ada perjalanan aktif.');
    const trip = this.state.character.activeTrip;
    const now = Date.now();
    if (now < trip.arrivesAtMs) {
      throw new Error(`Masih di perjalanan (${Math.ceil((trip.arrivesAtMs - now) / 1000)} detik lagi).`);
    }
    const station = trainScheduleJson.stations[trip.toZone];
    const arrivalPos = station.platformPos as WorldPosition;
    this.state.character = {
      ...this.state.character,
      currentZone: trip.toZone,
      lastPosition: arrivalPos,
      activeTrip: null,
      currentInteriorId: null,
      updatedAt: now,
    };
    this.emit();
    return { ok: true, currentZone: trip.toZone, lastPosition: arrivalPos };
  }

  crossZoneByRoad(gateId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    if (this.state.character.activeTrip) throw new Error('Sedang dalam perjalanan kereta.');
    if (this.state.character.activeWorkSession?.status === 'working') {
      throw new Error('Selesaikan shift kerja sebelum melintasi batas kota.');
    }
    if (this.state.character.sentence?.active) {
      throw new Error('Tahanan tidak diizinkan keluar kota.');
    }
    if (
      typeof this.state.character.drivingVehicleId === 'string' &&
      this.state.character.drivingVehicleId.startsWith('td_')
    ) {
      throw new Error('Kendaraan uji coba dealer hanya berlaku di dalam kota Cicalengka.');
    }

    const zonesObj = intercityZonesJson.zones as Record<
      string,
      {
        highwayGates?: Array<{
          id: string;
          fromZone: ZoneId;
          toZone: ZoneId;
          spawnPos: { x: number; y: number; z: number; rotY: number };
        }>;
      }
    >;
    const currentZone = (this.state.character.currentZone || 'cicalengka') as ZoneId;
    const gates = zonesObj[currentZone]?.highwayGates ?? [];
    const gate = gates.find((g) => g.id === gateId);
    if (!gate) {
      throw new Error('Gerbang jalan antar-kota tidak ditemukan untuk zona saat ini.');
    }

    const now = Date.now();
    const nextPos: WorldPosition = {
      x: gate.spawnPos.x,
      y: gate.spawnPos.y,
      z: gate.spawnPos.z,
      rotY: gate.spawnPos.rotY,
    };

    const drivingId = this.state.character.drivingVehicleId || null;
    if (drivingId) {
      this.state.vehicles = this.state.vehicles.map((v) =>
        v.id === drivingId
          ? {
              ...v,
              parkedPos: { ...nextPos, zone: gate.toZone },
              updatedAtMs: now,
            }
          : v
      );
    }

    this.state.character = {
      ...this.state.character,
      currentZone: gate.toZone,
      lastPosition: nextPos,
      currentInteriorId: null,
      updatedAt: now,
    };
    this.emit();
    return {
      ok: true,
      gateId: gate.id,
      fromZone: gate.fromZone,
      currentZone: gate.toZone,
      lastPosition: nextPos,
      movedVehicleId: drivingId,
    };
  }

  savePosition(pos: WorldPosition) {
    if (!this.state.character) return { ok: false };
    this.state.character = { ...this.state.character, lastPosition: pos };
    this.persistToStorage();
    return { ok: true };
  }

  syncLivePosition(pos: WorldPosition) {
    if (!this.state.active || !this.state.character) return;
    this.state.character.lastPosition = pos;
  }

  // --- FASE 3 HOUSING METHODS ---

  private getPropOrThrow(propertyId: string): PropertyDoc {
    const p = this.state.properties.find((item) => item.id === propertyId);
    if (!p) throw new Error('Properti tidak ditemukan.');
    return p;
  }

  private computeDynamicValueLocal(prop: PropertyDoc): number {
    const vf = housingJson.valuationFormula;
    const areaMult = (vf.areaMultipliers as Record<string, number>)[prop.areaTag] ?? 1.0;
    const tier = prop.stationDistanceTier ?? 'sedang';
    const stationBonus = (vf.stationTierBonus as Record<string, number>)[tier] ?? 0;
    const condFactor = vf.conditionMinFactor + (prop.condition / 100) * vf.conditionWeight;
    const furnitureVal = (prop.furniture ?? []).reduce((sum, pf) => {
      const cat = furnitureJson.items.find((i) => i.id === pf.furnitureId);
      return sum + (cat ? cat.price * vf.furnitureValueShare : 0);
    }, 0);
    const activeAreaCount = this.state.listings.filter(
      (l) => l.status === 'active' && l.areaTag === prop.areaTag
    ).length;
    const supplyPenalty = Math.min(
      vf.maxSupplyPenalty,
      activeAreaCount * vf.listingSupplyPenaltyPerListing
    );
    const raw = prop.baseValue * areaMult * (1 + stationBonus - supplyPenalty) * condFactor + furnitureVal;
    return Math.max(150_000, Math.round(raw / 1000) * 1000);
  }

  requestViewing(propertyId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const prop = this.getPropOrThrow(propertyId);
    const uid = this.state.character.uid;
    const pos = this.state.character.lastPosition;
    if (distance2D(pos.x, pos.z, prop.position.x, prop.position.z) > 15) {
      throw new Error(`Mendekatlah ke ${prop.name} untuk survei lokasi.`);
    }

    const sched = prop.viewingSchedule;
    if (sched && !sched.open24h && !sched.allowAllHours && prop.ownerId !== uid) {
      const clock = getGameClockInfo(Date.now(), DEFAULT_GAME_CONFIG);
      const start = sched.startHour ?? 7;
      const end = sched.endHour ?? 21;
      const allowed = start <= end ? clock.hour >= start && clock.hour <= end : clock.hour >= start || clock.hour <= end;
      if (!allowed) {
        throw new Error(`Pemilik membuka survei pukul ${String(start).padStart(2, '0')}:00-${String(end).padStart(2, '0')}:00.`);
      }
    }

    const estimatedValue = this.computeDynamicValueLocal(prop);
    const propOut: PropertyDoc = { ...prop, estimatedValue };
    return {
      ok: true,
      property: propOut,
      role: prop.ownerId === uid ? 'owner' : 'viewer',
      viewingOnly: prop.ownerId !== uid && this.state.character.currentHomeId !== propertyId,
    };
  }

  enterProperty(propertyId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const prop = this.getPropOrThrow(propertyId);
    const uid = this.state.character.uid;
    const isOwner = prop.ownerId === uid;
    const activeLease = this.state.leases.find(
      (l) => l.id === prop.activeLeaseId && l.status === 'active'
    );
    const isTenant = activeLease?.tenantId === uid;
    const isRoommate = Boolean(activeLease?.roommateIds.includes(uid));
    const guestExp = this.guestAccessMap[propertyId]?.[uid] ?? 0;
    const isGuest = guestExp > Date.now();

    if (!isOwner && !isTenant && !isRoommate && !isGuest) {
      throw new Error('Pintu terkunci! Kamu belum memiliki akses/kunci ke hunian ini.');
    }

    const pos = this.state.character.lastPosition;
    if (distance2D(pos.x, pos.z, prop.position.x, prop.position.z) > 15) {
      throw new Error(`Mendekatlah ke pintu ${prop.name}.`);
    }

    return {
      ok: true,
      property: { ...prop, estimatedValue: this.computeDynamicValueLocal(prop) },
      role: isOwner ? 'owner' : isTenant ? 'tenant' : isRoommate ? 'roommate' : 'guest',
    };
  }

  leaveProperty() {
    return { ok: true };
  }

  createListing(propertyId: string, kind: 'rent' | 'sale', price: number, deposit?: number) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const uid = this.state.character.uid;
    const propIdx = this.state.properties.findIndex((p) => p.id === propertyId);
    if (propIdx < 0) throw new Error('Properti tidak ditemukan.');
    const prop = this.state.properties[propIdx];
    if (prop.ownerId !== uid) throw new Error('Bukan pemilik properti.');
    if (kind === 'rent' && prop.activeLeaseId) throw new Error('Properti sedang disewa orang lain.');
    if (prop.activeListingId) throw new Error('Masih ada listing aktif pada properti ini.');

    const now = Date.now();
    const listingId = `list_${propertyId}_${now}`;
    const cleanPrice = Math.round(price);
    const finalDeposit = kind === 'rent' ? Math.max(0, Math.round(deposit ?? cleanPrice)) : 0;
    if (kind === 'rent' && prop.type === 'kontrakan') {
      const ls = housingJson.leaseSettings as {
        minKontrakanRent?: number;
        minKontrakanDeposit?: number;
      };
      const minRent = Number(ls.minKontrakanRent ?? 25_000);
      const minDep = Number(ls.minKontrakanDeposit ?? 25_000);
      if (cleanPrice < minRent || finalDeposit < minDep) {
        throw new Error(
          `Kontrakan tidak boleh gratis: minimal sewa Rp ${minRent.toLocaleString('id-ID')} dan deposit Rp ${minDep.toLocaleString('id-ID')}.`
        );
      }
    }
    const stInfo = getStationDistanceForZone(prop.zone, prop.position.x, prop.position.z);
    const newListing: PropertyListingDoc = {
      id: listingId,
      propertyId,
      propertyName: prop.name,
      propertyType: prop.type,
      areaTag: prop.areaTag,
      zone: prop.zone,
      position: { x: prop.position.x, z: prop.position.z },
      rotationY: prop.rotationY ?? 0,
      rooms: prop.rooms,
      condition: Math.round(prop.condition),
      stationDistanceTier: prop.stationDistanceTier ?? stInfo.tier,
      stationDistanceMeters: stInfo.meters,
      ownerId: uid,
      ownerType: 'player',
      ownerName: this.state.character.name,
      kind,
      price: Math.round(price),
      deposit: finalDeposit,
      status: 'active',
      createdAtMs: now,
      expiresAtMs: now + 30 * 24 * 3_600_000,
    };

    this.state.properties[propIdx] = { ...prop, activeListingId: listingId };
    this.state.listings = [newListing, ...this.state.listings];
    this.emit();
    return { ok: true, listingId, price: newListing.price, deposit: finalDeposit, kind };
  }

  cancelListing(listingId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const uid = this.state.character.uid;
    const idx = this.state.listings.findIndex((l) => l.id === listingId);
    if (idx < 0) throw new Error('Listing tidak ditemukan.');
    if (this.state.listings[idx].ownerId !== uid) throw new Error('Bukan pemilik listing.');

    const propId = this.state.listings[idx].propertyId;
    this.state.listings[idx] = { ...this.state.listings[idx], status: 'cancelled' };
    this.state.properties = this.state.properties.map((p) =>
      p.id === propId && p.activeListingId === listingId ? { ...p, activeListingId: null } : p
    );
    this.emit();
    return { ok: true, listingId };
  }

  repairProperty(propertyId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const uid = this.state.character.uid;
    const propIdx = this.state.properties.findIndex((p) => p.id === propertyId);
    if (propIdx < 0) throw new Error('Properti tidak ditemukan.');
    const prop = this.state.properties[propIdx];
    const isTenant = this.state.character.currentHomeId === propertyId;
    if (prop.ownerId !== uid && !isTenant) throw new Error('Tidak berhak merawat properti ini.');

    const missing = Math.max(0, Math.round(100 - prop.condition));
    if (missing <= 0) throw new Error('Kondisi properti sudah 100% prima.');
    const cost = missing * housingJson.valuationFormula.repairCostPerPoint;
    if (this.state.character.money < cost) {
      throw new Error(`Biaya renovasi Rp ${cost.toLocaleString('id-ID')} tidak cukup.`);
    }

    const now = Date.now();
    const money = this.state.character.money - cost;
    this.state.character = { ...this.state.character, money, updatedAt: now };
    this.state.properties[propIdx] = { ...prop, condition: 100, lastConditionDecayAtMs: now };
    this.state.listings = this.state.listings.map((l) =>
      l.propertyId === propertyId && l.status === 'active' ? { ...l, condition: 100 } : l
    );
    this.addTx('expense', 'properti', cost, money, `Renovasi ${prop.name} ke kondisi 100%`);
    this.emit();
    return { ok: true, money, condition: 100, cost };
  }

  grantGuestAccess(propertyId: string, targetName: string, durationHours = 4) {
    const uid = this.state.character?.uid;
    const prop = this.getPropOrThrow(propertyId);
    if (prop.ownerId !== uid && this.state.character?.currentHomeId !== propertyId) {
      throw new Error('Tidak berhak mengundang tamu.');
    }
    const clean = targetName.trim();
    if (clean.length < 3) throw new Error('Nama tamu minimal 3 huruf.');
    if (!this.guestAccessMap[propertyId]) this.guestAccessMap[propertyId] = {};
    this.guestAccessMap[propertyId][clean.toLowerCase()] = Date.now() + durationHours * 3_600_000;
    return { ok: true, targetUid: clean.toLowerCase(), guestName: clean, hours: durationHours };
  }

  setViewingSchedule(propertyId: string, open24h: boolean, startHour: number, endHour: number) {
    const uid = this.state.character?.uid;
    const idx = this.state.properties.findIndex((p) => p.id === propertyId);
    if (idx < 0) throw new Error('Properti tidak ditemukan.');
    if (this.state.properties[idx].ownerId !== uid) throw new Error('Hanya pemilik properti.');
    this.state.properties[idx] = {
      ...this.state.properties[idx],
      viewingSchedule: { open24h, startHour, endHour },
    };
    this.emit();
    return { ok: true, viewingSchedule: { open24h, startHour, endHour } };
  }

  makeOffer(listingId: string, amount: number, note = '') {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const listing = this.state.listings.find((l) => l.id === listingId);
    if (!listing || listing.status !== 'active') throw new Error('Listing sudah tidak aktif.');
    if (listing.ownerId === this.state.character.uid) throw new Error('Tidak bisa menawar properti sendiri.');

    const now = Date.now();
    const ns = housingJson.negotiationSettings;
    const rep = this.state.character.reputation ?? 60;
    const askingPrice = listing.price;
    const cleanAmount = Math.round(amount);
    if (listing.kind === 'rent' && listing.propertyType === 'kontrakan') {
      const minRent = Number(
        (housingJson.leaseSettings as { minKontrakanRent?: number }).minKontrakanRent ?? 25_000
      );
      if (cleanAmount < minRent) {
        throw new Error(`Tawaran sewa kontrakan minimal Rp ${minRent.toLocaleString('id-ID')}.`);
      }
    }

    let status: OfferDoc['status'] = 'pending';
    let counterAmount: number | null = null;
    let responseNote = note;

    if (listing.ownerType === 'npc') {
      const maxDiscount = rep >= ns.npcHighRepThreshold ? ns.npcMaxDiscountHighRep : ns.npcMaxDiscountBase;
      const minAcceptable = Math.round((askingPrice * (1 - maxDiscount)) / 1000) * 1000;
      if (cleanAmount >= minAcceptable) {
        status = 'accepted';
        responseNote = `Agen menyetujui tawaran Rp ${cleanAmount.toLocaleString('id-ID')}!`;
      } else if (cleanAmount >= askingPrice * ns.npcAutoCounterRatio) {
        status = 'countered';
        counterAmount = Math.round(((cleanAmount + minAcceptable) * ns.npcCounterMidpointShare) / 1000) * 1000;
        responseNote = `Agen memberi counter-offer Rp ${counterAmount.toLocaleString('id-ID')}.`;
      } else {
        status = 'rejected';
        responseNote = `Tawaran terlalu rendah. Maksimal diskon agen ${(maxDiscount * 100).toFixed(0)}%.`;
      }
    }

    const offer: OfferDoc = {
      id: `offer_${listingId}_${now}`,
      listingId,
      propertyId: listing.propertyId,
      propertyName: listing.propertyName,
      propertyType: listing.propertyType,
      kind: listing.kind,
      buyerId: this.state.character.uid,
      buyerName: this.state.character.name,
      ownerId: listing.ownerId,
      ownerType: listing.ownerType,
      askingPrice,
      amount: cleanAmount,
      counterAmount,
      status,
      note: responseNote,
      createdAtMs: now,
      expiresAtMs: now + ns.offerExpiryMs,
    };

    this.state.offers = [offer, ...this.state.offers];
    this.emit();
    return { ok: true, offerId: offer.id, status, amount: cleanAmount, counterAmount, note: responseNote, expiresAtMs: offer.expiresAtMs };
  }

  respondOffer(
    offerId: string,
    action: 'accept' | 'reject' | 'counter' | 'accept_counter',
    counterAmount?: number
  ) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const idx = this.state.offers.findIndex((o) => o.id === offerId);
    if (idx < 0) throw new Error('Tawaran tidak ditemukan.');
    const offer = this.state.offers[idx];
    const now = Date.now();
    if (now > offer.expiresAtMs) {
      this.state.offers[idx] = { ...offer, status: 'expired' };
      this.emit();
      throw new Error('Penawaran sudah kedaluwarsa.');
    }

    if (action === 'accept_counter') {
      if (!offer.counterAmount || offer.status !== 'countered') throw new Error('Tidak ada counter-offer.');
      this.state.offers[idx] = { ...offer, status: 'accepted', amount: offer.counterAmount };
      this.emit();
      return { ok: true, offerId, status: 'accepted', amount: offer.counterAmount };
    }

    if (action === 'accept') {
      this.state.offers[idx] = { ...offer, status: 'accepted' };
    } else if (action === 'reject') {
      this.state.offers[idx] = { ...offer, status: 'rejected' };
    } else {
      const cv = Math.round(Number(counterAmount || 0));
      const prop = this.state.properties.find((p) => p.id === offer.propertyId);
      const isKontrakanRent =
        offer.kind === 'rent' && (offer.propertyType === 'kontrakan' || prop?.type === 'kontrakan');
      const minCounter = isKontrakanRent
        ? Number((housingJson.leaseSettings as { minKontrakanRent?: number }).minKontrakanRent ?? 25_000)
        : 10_000;
      if (cv < minCounter || cv > 100_000_000) {
        throw new Error(`Nominal counter-offer minimal Rp ${minCounter.toLocaleString('id-ID')}.`);
      }
      this.state.offers[idx] = {
        ...offer,
        status: 'countered',
        counterAmount: cv,
        expiresAtMs: now + housingJson.negotiationSettings.offerExpiryMs,
      };
    }
    this.emit();
    return { ok: true, offerId, status: this.state.offers[idx].status };
  }

  createLease(
    propertyId: string,
    period: 'weekly' | 'monthly' = 'weekly',
    offerId?: string,
    useStarterDiscount = false
  ) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    if (this.state.character.activeLeaseId) {
      throw new Error('Kamu masih punya kontrak sewa aktif. Akhiri dulu sebelum menyewa baru.');
    }

    const propIdx = this.state.properties.findIndex((p) => p.id === propertyId);
    if (propIdx < 0) throw new Error('Properti tidak ditemukan.');
    const prop = this.state.properties[propIdx];
    const uid = this.state.character.uid;
    if (prop.ownerId === uid) throw new Error('Ini properti milikmu sendiri.');
    if (prop.activeLeaseId) throw new Error('Properti sedang disewa orang lain.');

    const ls = housingJson.leaseSettings;
    const starter = housingJson.livingAndSleep.starterOption;
    const listing = this.state.listings.find((l) => l.id === prop.activeListingId && l.status === 'active');
    const offer = offerId ? this.state.offers.find((o) => o.id === offerId) : null;

    let agreedWeeklyRent = prop.baseRent;
    let deposit = prop.baseDeposit;

    if (useStarterDiscount) {
      if (prop.type === 'kontrakan') {
        throw new Error('Kontrakan tidak menyediakan sewa atau deposit gratis.');
      }
      if (this.state.character.starterHousingClaimed) {
        throw new Error('Bantuan awal kos murah hanya berlaku 1 kali.');
      }
      if (propertyId !== starter.propertyId) {
        throw new Error('Diskon awal hanya berlaku di Kos Murah Babakan Warga.');
      }
      agreedWeeklyRent = starter.firstCycleRent;
      deposit = starter.deposit;
    } else if (offer) {
      if (offer.status !== 'accepted' || offer.propertyId !== propertyId || offer.kind !== 'rent') {
        throw new Error('Penawaran sewa belum disetujui.');
      }
      agreedWeeklyRent = offer.amount;
      deposit = listing?.deposit ?? prop.baseDeposit;
    } else {
      if (!listing || listing.kind !== 'rent') {
        throw new Error('Properti ini sedang tidak dibuka untuk sewa.');
      }
      agreedWeeklyRent = listing.price;
      deposit = listing.deposit ?? agreedWeeklyRent;
    }

    if (prop.type === 'kontrakan') {
      const lsMin = ls as typeof ls & { minKontrakanRent?: number; minKontrakanDeposit?: number };
      const minRent = Number(lsMin.minKontrakanRent ?? 25_000);
      const minDep = Number(lsMin.minKontrakanDeposit ?? 25_000);
      if (agreedWeeklyRent < minRent || deposit < minDep) {
        throw new Error(
          `Kontrakan tidak tersedia gratis: minimal sewa Rp ${minRent.toLocaleString('id-ID')} dan deposit Rp ${minDep.toLocaleString('id-ID')}.`
        );
      }
    }

    const periodMs = period === 'monthly' ? ls.monthlyPeriodMs : ls.weeklyPeriodMs;
    const periodRent =
      period === 'monthly'
        ? Math.round((agreedWeeklyRent * 4 * ls.monthlyRentDiscount) / 500) * 500
        : agreedWeeklyRent;
    const totalUpfront = periodRent + deposit;

    if (this.state.character.money < totalUpfront) {
      throw new Error(`Saldo kurang! Butuh Rp ${totalUpfront.toLocaleString('id-ID')} (Sewa + Deposit).`);
    }

    const now = Date.now();
    const money = this.state.character.money - totalUpfront;
    const leaseId = `lease_${propertyId}_${now}`;
    const newLease: LeaseDoc = {
      id: leaseId,
      propertyId,
      propertyName: prop.name,
      tenantId: uid,
      tenantName: this.state.character.name,
      ownerId: prop.ownerId,
      ownerType: prop.ownerType,
      ownerName: prop.ownerName,
      rent: periodRent,
      deposit,
      depositRefunded: false,
      conditionAtLeaseStart: prop.condition,
      period,
      periodMs,
      startAtMs: now,
      lastBilledPeriod: 0,
      nextDueAtMs: now + periodMs,
      status: 'active',
      missedPeriods: 0,
      roommates: [],
      roommateIds: [],
      pendingInvites: [],
      pendingInviteUids: [],
      rules: 'Jaga kebersihan, bayar sewa tepat waktu, dilarang merusak fasilitas.',
    };

    this.state.leases = [newLease, ...this.state.leases];
    this.state.properties[propIdx] = {
      ...prop,
      activeLeaseId: leaseId,
      activeListingId: useStarterDiscount ? prop.activeListingId : null,
    };
    if (!useStarterDiscount && listing) {
      this.state.listings = this.state.listings.map((l) =>
        l.id === listing.id ? { ...l, status: 'closed' } : l
      );
    }
    if (offer) {
      this.state.offers = this.state.offers.map((o) =>
        o.id === offer.id ? { ...o, status: 'completed' } : o
      );
    }

    this.state.character = {
      ...this.state.character,
      money,
      currentHomeId: propertyId,
      activeLeaseId: leaseId,
      homeless: false,
      starterHousingClaimed: Boolean(this.state.character.starterHousingClaimed) || useStarterDiscount,
      reputation: Math.min(100, (this.state.character.reputation ?? 60) + 2),
      updatedAt: now,
    };
    this.addTx('expense', 'sewa_rumah', totalUpfront, money, `Mulai sewa ${prop.name} (Sewa + Deposit)`);
    this.emit();
    return { ok: true, leaseId, propertyId, money, totalUpfront, rent: periodRent, deposit };
  }

  terminateLease(leaseId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const idx = this.state.leases.findIndex((l) => l.id === leaseId);
    if (idx < 0) throw new Error('Kontrak sewa tidak ditemukan.');
    const lease = this.state.leases[idx];
    if (lease.status !== 'active') throw new Error('Kontrak sudah berakhir.');

    const propIdx = this.state.properties.findIndex((p) => p.id === lease.propertyId);
    const prop = propIdx >= 0 ? this.state.properties[propIdx] : null;
    const startCond = lease.conditionAtLeaseStart ?? prop?.condition ?? 80;
    const damagePoints = Math.max(0, Math.round(startCond - (prop?.condition ?? startCond)));
    const damageDeduction = Math.min(
      lease.deposit,
      damagePoints * housingJson.leaseSettings.depositDamageDeductionPerPoint
    );
    const refund = Math.max(0, lease.deposit - damageDeduction);
    const now = Date.now();
    const uid = this.state.character.uid;

    // Kembalikan furnitur milik penyewa ke gudang inventory
    if (prop && propIdx >= 0) {
      const kept: FurniturePlacement[] = [];
      const nextInv = [...this.state.inventory];
      for (const pf of prop.furniture) {
        if (pf.ownerUid === uid) {
          const cat = furnitureJson.items.find((c) => c.id === pf.furnitureId);
          const invItem = nextInv.find((i) => i.itemId === pf.furnitureId);
          if (invItem) invItem.quantity += 1;
          else {
            nextInv.push({
              id: pf.furnitureId,
              uid,
              itemId: pf.furnitureId,
              category: 'furniture',
              name: cat?.name ?? pf.furnitureId,
              quantity: 1,
              updatedAtMs: now,
            });
          }
        } else {
          kept.push(pf);
        }
      }
      this.state.inventory = nextInv;
      this.state.properties[propIdx] = { ...prop, activeLeaseId: null, furniture: kept };
    }

    this.state.leases[idx] = { ...lease, status: 'ended', depositRefunded: true, endedAtMs: now };
    const ownedFallback = this.state.properties.find((p) => p.ownerId === uid)?.id ?? null;
    const money = this.state.character.money + refund;
    this.state.character = {
      ...this.state.character,
      money,
      currentHomeId: ownedFallback,
      activeLeaseId: null,
      homeless: !ownedFallback,
      updatedAt: now,
    };
    if (refund > 0) {
      this.addTx('income', 'refund_deposit', refund, money, `Pengembalian deposit ${lease.propertyName}`);
    }
    this.emit();
    return { ok: true, refund, damageDeduction };
  }

  inviteRoommate(leaseId: string, targetName: string, sharePercent: number) {
    const idx = this.state.leases.findIndex((l) => l.id === leaseId);
    if (idx < 0) throw new Error('Kontrak sewa tidak ditemukan.');
    const clean = targetName.trim();
    if (clean.length < 3) throw new Error('Nama pemain minimal 3 huruf.');
    const lease = this.state.leases[idx];
    const cleanShare = Math.max(10, Math.min(70, Math.round(sharePercent)));
    const nextPending = (lease.pendingInvites ?? []).filter((p) => p.name.toLowerCase() !== clean.toLowerCase());
    nextPending.push({ uid: `peer_${clean.toLowerCase()}`, name: clean, sharePercent: cleanShare, invitedAtMs: Date.now() });
    this.state.leases[idx] = {
      ...lease,
      pendingInvites: nextPending,
      pendingInviteUids: nextPending.map((p) => p.uid),
    };
    this.emit();
    return { ok: true, targetUid: `peer_${clean.toLowerCase()}`, targetName: clean, sharePercent: cleanShare };
  }

  acceptRoommate(leaseId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const idx = this.state.leases.findIndex((l) => l.id === leaseId);
    if (idx < 0) throw new Error('Undangan kontrak tidak ditemukan.');
    const lease = this.state.leases[idx];
    const uid = this.state.character.uid;
    const inv = (lease.pendingInvites ?? []).find((p) => p.uid === uid) ?? { uid, name: this.state.character.name, sharePercent: 50 };
    const nextRoommates = [...lease.roommates.filter((r) => r.uid !== uid), { uid, name: this.state.character.name, sharePercent: inv.sharePercent }];
    this.state.leases[idx] = {
      ...lease,
      roommates: nextRoommates,
      roommateIds: nextRoommates.map((r) => r.uid),
      pendingInvites: (lease.pendingInvites ?? []).filter((p) => p.uid !== uid),
    };
    this.state.character = {
      ...this.state.character,
      currentHomeId: lease.propertyId,
      activeLeaseId: lease.id,
      homeless: false,
      updatedAt: Date.now(),
    };
    this.emit();
    return { ok: true, propertyId: lease.propertyId, leaseId: lease.id, sharePercent: inv.sharePercent };
  }

  leaveRoommate(leaseId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const uid = this.state.character.uid;
    const idx = this.state.leases.findIndex((l) => l.id === leaseId);
    if (idx < 0) throw new Error('Kontrak tidak ditemukan.');
    const lease = this.state.leases[idx];
    const nextRoommates = lease.roommates.filter((r) => r.uid !== uid);
    this.state.leases[idx] = {
      ...lease,
      roommates: nextRoommates,
      roommateIds: nextRoommates.map((r) => r.uid),
    };
    const ownedFallback = this.state.properties.find((p) => p.ownerId === uid)?.id ?? null;
    this.state.character = {
      ...this.state.character,
      currentHomeId: ownedFallback,
      activeLeaseId: null,
      homeless: !ownedFallback,
      updatedAt: Date.now(),
    };
    this.emit();
    return { ok: true, leaseId };
  }

  buyProperty(propertyId: string, offerId?: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const uid = this.state.character.uid;
    const propIdx = this.state.properties.findIndex((p) => p.id === propertyId);
    if (propIdx < 0) throw new Error('Properti tidak ditemukan.');
    const prop = this.state.properties[propIdx];
    if (prop.ownerId === uid) throw new Error('Properti ini sudah menjadi milikmu.');
    if (prop.activeLeaseId) throw new Error('Properti sedang terikat kontrak sewa aktif.');

    const listing = this.state.listings.find((l) => l.id === prop.activeListingId && l.status === 'active');
    const offer = offerId ? this.state.offers.find((o) => o.id === offerId) : null;

    let price = 0;
    if (offer) {
      if (offer.status !== 'accepted' || offer.kind !== 'sale' || offer.propertyId !== propertyId) {
        throw new Error('Penawaran beli belum disetujui.');
      }
      price = offer.amount;
    } else {
      if (!listing || listing.kind !== 'sale') throw new Error('Properti ini sedang tidak dijual.');
      price = listing.price;
    }

    const transferTax = Math.round(price * housingJson.leaseSettings.saleTransferTaxRate);
    const totalCost = price + transferTax;
    if (this.state.character.money < totalCost) {
      throw new Error(`Saldo kurang! Butuh Rp ${totalCost.toLocaleString('id-ID')} (termasuk pajak balik nama 2,5%).`);
    }

    const now = Date.now();
    const money = this.state.character.money - totalCost;
    const certificateId = `SHM_${propertyId}_${now}`;

    this.state.properties[propIdx] = {
      ...prop,
      ownerId: uid,
      ownerType: 'player',
      ownerName: this.state.character.name,
      activeListingId: null,
      certificateId,
      lastTaxAtMs: now,
    };
    if (listing) {
      this.state.listings = this.state.listings.map((l) =>
        l.id === listing.id ? { ...l, status: 'closed' } : l
      );
    }
    if (offer) {
      this.state.offers = this.state.offers.map((o) =>
        o.id === offer.id ? { ...o, status: 'completed' } : o
      );
    }

    this.state.character = {
      ...this.state.character,
      money,
      currentHomeId: this.state.character.currentHomeId || propertyId,
      homeless: false,
      reputation: Math.min(100, (this.state.character.reputation ?? 60) + 5),
      updatedAt: now,
    };
    this.addTx('expense', 'beli_properti', totalCost, money, `Beli tunai ${prop.name} (${certificateId})`);
    this.emit();
    return { ok: true, propertyId, certificateId, money, totalCost, transferTax };
  }

  sleepAtHome(
    action: 'start' | 'wake',
    locationType: 'home' | 'emperan' | 'shelter' = 'home',
    propertyId?: string,
    spotId?: string,
    earlyCancel = false,
    nowOverrideMs?: number
  ) {
    if (!this.state.character || !this.state.stats) throw new Error('Karakter belum ada.');
    const now = nowOverrideMs ?? Date.now();
    const hs = housingJson.homelessSettings;
    const living = housingJson.livingAndSleep;
    const char = this.state.character;
    const stats = this.state.stats;
    const lastMs = typeof stats.lastCalculatedAt === 'number' ? stats.lastCalculatedAt : now;
    const cur = computeClientLazyStats(
      stats.hunger,
      stats.thirst,
      stats.energy,
      lastMs,
      now,
      DEFAULT_GAME_CONFIG,
      stats.health ?? char.health ?? 100,
      stats.hygiene ?? char.hygiene ?? 100,
      stats.mood ?? char.mood ?? 80,
      Boolean(char.homeless),
      char.policyVersion,
      typeof char.policyVersion !== 'number'
    );

    if (action === 'start') {
      const precheck = validateSleepStartPreconditions({
        locationType,
        currentZone: char.currentZone,
        activeTrip: char.activeTrip,
        activeShift: char.activeWorkSession?.status === 'working' ? char.activeWorkSession : null,
        sentence: char.sentence,
        drivingVehicleId: char.drivingVehicleId,
        activeSleep: char.activeSleep,
        currentStats: cur,
        lastSleepAtMs: char.lastSleepAtMs ?? (typeof stats.lastSleepAt === 'number' ? stats.lastSleepAt : null),
        sleepDayIndex: char.sleepDayIndex ?? null,
        sleepCountToday: char.sleepCountToday ?? 0,
        nowMs: now,
        gameTimeOffsetMs: Number(char.gameTimeOffsetMs || 0),
        dayDurationMs: DEFAULT_GAME_CONFIG.dayDurationMs,
        epochMs: DEFAULT_GAME_CONFIG.epochMs,
        housingCfg: housingJson,
      });
      if (!precheck.ok) {
        throw new Error(precheck.message);
      }

      let durationSec = living.sleepDurationSec;
      let label = 'Rumah';
      let sleepPropId: string | null = null;
      let nextMoney = char.money;
      let sleepCoords = { x: char.lastPosition.x, y: 1, z: char.lastPosition.z };

      if (locationType === 'home') {
        const targetId = propertyId || char.currentHomeId;
        if (!targetId) throw new Error('Kamu belum memiliki hunian.');
        const prop = this.getPropOrThrow(targetId);
        const lease = prop.activeLeaseId
          ? this.state.leases.find((l) => l.id === prop.activeLeaseId) ?? null
          : null;
        const accessData =
          lease &&
          lease.status === 'active' &&
          (lease.tenantId === char.uid || lease.roommateIds?.includes(char.uid))
            ? {
                uid: char.uid,
                propertyId: prop.id,
                role: lease.tenantId === char.uid ? 'tenant' : 'roommate',
              }
            : null;
        const accessCheck = validateHomeSleepAccess({
          uid: char.uid,
          propData: prop as unknown as Record<string, unknown>,
          accessData,
          leaseData: lease as unknown as Record<string, unknown> | null,
          nowMs: now,
        });
        if (!accessCheck.ok) {
          throw new Error(accessCheck.message);
        }
        label = prop.name;
        sleepPropId = prop.id;
        sleepCoords = { x: prop.position.x, y: 1, z: prop.position.z };
      } else if (locationType === 'shelter') {
        const clock = getGameClockInfo(now + Number(char.gameTimeOffsetMs || 0), DEFAULT_GAME_CONFIG);
        const open =
          hs.shelter.openStartHour > hs.shelter.openEndHour
            ? clock.hour >= hs.shelter.openStartHour || clock.hour < hs.shelter.openEndHour
            : clock.hour >= hs.shelter.openStartHour && clock.hour < hs.shelter.openEndHour;
        if (!open) {
          throw new Error(`Penampungan hanya buka malam hari (${hs.shelter.openStartHour}:00–0${hs.shelter.openEndHour}:00).`);
        }
        const curZone = (char.currentZone || 'cicalengka') as ZoneId;
        const regionalShelterSpots: Record<ZoneId, { label: string; x: number; z: number }> = {
          cicalengka: { label: hs.shelter.label, x: hs.shelter.x, z: hs.shelter.z },
          rancaekek: { label: 'Balai Singgah Kecamatan Rancaekek', x: -24, z: 3.6 },
          bandung: { label: 'Pos Sosial Balai Kota Bandung', x: 22, z: 58.2 },
          nagreg: { label: 'Pos Singgah Terpadu Nagreg', x: -66, z: 45.6 },
        };
        const shelterSpot = regionalShelterSpots[curZone] ?? regionalShelterSpots.cicalengka;
        const fee = nextMoney >= hs.shelter.fee ? hs.shelter.fee : 0;
        if (fee > 0) {
          nextMoney -= fee;
          this.addTx('expense', 'penampungan', fee, nextMoney, `Menginap di ${shelterSpot.label}`);
        }
        durationSec = hs.shelter.sleepDurationSec;
        label = shelterSpot.label;
        sleepCoords = { x: shelterSpot.x, y: 1, z: shelterSpot.z };
      } else {
        const regionalEmperan: Record<string, { label: string; x: number; z: number }> = {
          emperan_rancaekek: { label: 'Emperan Stasiun Rancaekek', x: -12, z: -43 },
          emperan_bandung: { label: 'Emperan Stasiun Bandung', x: -12, z: -43 },
          emperan_nagreg: { label: 'Emperan Stasiun Nagreg', x: -12, z: -43 },
        };
        const spot =
          (spotId ? regionalEmperan[spotId] : undefined) ??
          hs.emperanSpots.find((s) => s.id === spotId) ??
          hs.emperanSpots[0];
        durationSec = hs.emperanSleepDurationSec;
        label = spot.label;
        sleepCoords = { x: spot.x, y: 1, z: spot.z };
      }

      const prevOffsetMs = Number(char.gameTimeOffsetMs || 0);
      const activeSleep: ActiveSleepRecord = {
        sleepId: `sleep_${now}_${Math.random().toString(36).slice(2, 7)}`,
        locationType,
        propertyId: sleepPropId,
        label,
        startedAtMs: now,
        startedWorldMs: now + prevOffsetMs,
        completesAtMs: now + durationSec * 1000,
      };
      const prevDay = typeof char.sleepDayIndex === 'number' ? char.sleepDayIndex : -1;
      const nextCountToday =
        prevDay === precheck.gameDayIndex ? Number(char.sleepCountToday || 0) + 1 : 1;

      this.state.character = {
        ...char,
        money: nextMoney,
        activeSleep,
        sleepDayIndex: precheck.gameDayIndex,
        sleepCountToday: nextCountToday,
        lastSleepLocation: {
          zone: (char.currentZone || 'cicalengka') as ZoneId,
          propertyId: sleepPropId,
          ...sleepCoords,
        },
        updatedAt: now,
      };
      this.emit();
      return { ok: true, activeSleep, money: nextMoney };
    }

    // Wake up
    const sleep = char.activeSleep as ActiveSleepRecord | undefined;
    if (!sleep) throw new Error('Sedang tidak tidur.');
    if (sleep.sleepId && char.lastAppliedSleepId === sleep.sleepId) {
      this.state.character = { ...char, activeSleep: null, updatedAt: now };
      this.emit();
      return { ok: true, alreadyApplied: true, fainted: false, stats: cur };
    }

    const rules = resolveSleepRules(housingJson);
    const notFinishedYet = now < sleep.completesAtMs - rules.wakeSkewToleranceMs;
    if (notFinishedYet) {
      if (!earlyCancel) {
        throw new Error('Belum waktunya bangun! Tunggu hingga durasi tidur selesai atau pilih Bangun Awal.');
      }
      this.state.character = {
        ...char,
        activeSleep: null,
        lastAppliedSleepId: sleep.sleepId ?? `cancel_${sleep.startedAtMs}`,
        lastSleepAtMs: now,
        health: cur.health,
        hygiene: cur.hygiene,
        mood: cur.mood,
        statsUpdatedAt: now,
        updatedAt: now,
      };
      this.state.stats = {
        ...stats,
        hunger: cur.hunger,
        thirst: cur.thirst,
        energy: cur.energy,
        health: cur.health,
        hygiene: cur.hygiene,
        mood: cur.mood,
        lastCalculatedAt: now,
        lastSleepAt: now,
      };
      this.emit();
      return { ok: true, cancelledEarly: true, fainted: false, stats: cur };
    }

    const prop = sleep.propertyId ? this.state.properties.find((p) => p.id === sleep.propertyId) : null;
    const homeRecovery =
      sleep.locationType === 'home' && prop
        ? computeHomeRecoveryValues({
            type: prop.type,
            condition: prop.condition,
            furniture: prop.furniture,
          })
        : undefined;

    const resolved = resolveCompletedSleepStats({
      activeSleep: sleep,
      rawStats: {
        hunger: stats.hunger,
        thirst: stats.thirst,
        energy: stats.energy,
        health: stats.health ?? char.health ?? 100,
        hygiene: stats.hygiene ?? char.hygiene ?? 100,
        mood: stats.mood ?? char.mood ?? 80,
        lastCalculatedAtMs: lastMs,
        policyVersion: char.policyVersion,
      },
      nowMs: now,
      isHomeless: Boolean(char.homeless),
      rates: {
        hungerDecayPerHour: DEFAULT_GAME_CONFIG.hungerDecayPerHour,
        thirstDecayPerHour: DEFAULT_GAME_CONFIG.thirstDecayPerHour,
        energyDecayPerHour: DEFAULT_GAME_CONFIG.energyDecayPerHour,
      },
      dayDurationMs: DEFAULT_GAME_CONFIG.dayDurationMs,
      moodDailyTracker: char.moodDailyTracker as MoodDailyTracker | undefined,
      housingCfg: housingJson,
      homeRecovery,
    });

    const prevOffsetMs = Number(char.gameTimeOffsetMs || 0);
    const realSleepDurationMs = Math.max(0, resolved.completedAtMs - sleep.startedAtMs);
    const timeAdvanceMs = computeSleepTimeAdvanceMs(
      resolved.summary.sleepGameHours,
      DEFAULT_GAME_CONFIG.dayDurationMs,
      realSleepDurationMs
    );
    const nextGameTimeOffsetMs = prevOffsetMs + timeAdvanceMs;
    const startedWorldMs =
      typeof sleep.startedWorldMs === 'number'
        ? sleep.startedWorldMs
        : sleep.startedAtMs + prevOffsetMs;
    const completedWorldAtMs = resolved.completedAtMs + nextGameTimeOffsetMs;

    const sleepResult = {
      ...resolved.summary,
      startedWorldMs,
      completedWorldAtMs,
      label: sleep.label,
      completedAtMs: resolved.completedAtMs,
    };

    if (resolved.finalStats.didFaint) {
      this.state.character = {
        ...char,
        activeSleep: null,
        lastAppliedSleepId: sleep.sleepId ?? `wake_${sleep.startedAtMs}`,
        lastSleepAtMs: now,
        gameTimeOffsetMs: nextGameTimeOffsetMs,
        lastSleepResult: sleepResult,
        lastSleepAt: now,
      } as CharacterDoc;
      const rescue = this.applyFaintHospitalRescue(
        resolved.finalStats,
        now,
        'Pingsan saat tidur akibat kelelahan/kelaparan ekstrem'
      );
      this.emit();
      return {
        ok: true,
        fainted: true,
        stats: rescue.stats,
        summary: sleepResult,
        money: rescue.money,
        cashPaid: rescue.cashPaid,
        billedAmount: rescue.billedAmount,
        totalFee: rescue.totalFee,
        billId: rescue.billId,
        hospitalPos: rescue.hospitalPos,
      };
    }

    this.state.character = {
      ...char,
      activeSleep: null,
      lastAppliedSleepId: sleep.sleepId ?? `wake_${sleep.startedAtMs}`,
      lastSleepAtMs: now,
      gameTimeOffsetMs: nextGameTimeOffsetMs,
      lastSleepResult: sleepResult,
      health: resolved.finalStats.health,
      hygiene: resolved.finalStats.hygiene,
      mood: resolved.finalStats.mood,
      ...(resolved.summary.moodDailyTracker
        ? { moodDailyTracker: resolved.summary.moodDailyTracker }
        : {}),
      policyVersion: EFFECTIVE_POLICY_VERSION,
      statsUpdatedAt: now,
      updatedAt: now,
    };
    this.state.stats = {
      ...stats,
      hunger: resolved.finalStats.hunger,
      thirst: resolved.finalStats.thirst,
      energy: resolved.finalStats.energy,
      health: resolved.finalStats.health,
      hygiene: resolved.finalStats.hygiene,
      mood: resolved.finalStats.mood,
      policyVersion: EFFECTIVE_POLICY_VERSION,
      lastCalculatedAt: now,
      lastSleepAt: now,
    };
    this.emit();
    return {
      ok: true,
      fainted: false,
      stats: resolved.finalStats,
      summary: sleepResult,
    };
  }

  batheAtHome(propertyId?: string) {
    if (!this.state.character || !this.state.stats) throw new Error('Karakter belum ada.');
    const targetId = propertyId || this.state.character.currentHomeId;
    if (!targetId) throw new Error('Kamu belum punya hunian.');
    const cur = this.getCurrentComputed();
    const living = housingJson.livingAndSleep;
    const now = Date.now();
    const hygiene = Math.min(100, cur.hygiene + living.homeBathHygieneRestore);
    const moodRes = applyCappedMoodGain({
      currentMood: cur.mood,
      tracker: this.state.character.moodDailyTracker as MoodDailyTracker | undefined,
      category: 'bath',
      rawGain: living.homeBathMoodRestore,
      nowMs: now,
      dayDurationMs: DEFAULT_GAME_CONFIG.dayDurationMs,
      epochMs: DEFAULT_GAME_CONFIG.epochMs,
    });
    const mood = moodRes.nextMood;
    this.state.character = {
      ...this.state.character,
      hygiene,
      mood,
      moodDailyTracker: moodRes.tracker,
      policyVersion: EFFECTIVE_POLICY_VERSION,
      updatedAt: now,
    };
    this.state.stats = {
      ...this.state.stats,
      ...cur,
      hygiene,
      mood,
      policyVersion: EFFECTIVE_POLICY_VERSION,
      lastCalculatedAt: now,
      lastBathAt: now,
    };
    this.emit();
    return { ok: true, hygiene, mood };
  }

  eatFromInventory(itemId: string, propertyId?: string) {
    if (!this.state.character || !this.state.stats) throw new Error('Karakter belum ada.');
    const invIdx = this.state.inventory.findIndex((i) => i.itemId === itemId && i.quantity > 0);
    if (invIdx < 0) throw new Error('Stok makanan ini habis di penyimpanan.');

    const item = this.state.inventory[invIdx];
    const menuMeta = PREVIEW_SHOP_MENU.find((m) => m.id === itemId);
    const propId = propertyId || this.state.character.currentHomeId;
    const prop = propId ? this.state.properties.find((p) => p.id === propId) : null;
    let foodBonus = 0;
    for (const pf of prop?.furniture ?? []) {
      const cat = furnitureJson.items.find((c) => c.id === pf.furnitureId);
      if (cat && 'foodBonus' in cat && typeof cat.foodBonus === 'number') {
        foodBonus = Math.min(0.3, foodBonus + cat.foodBonus);
      }
    }

    const mult = 1 + foodBonus;
    const cur = this.getCurrentComputed();
    const now = Date.now();
    const moodRes = applyCappedMoodGain({
      currentMood: cur.mood,
      tracker: this.state.character.moodDailyTracker as MoodDailyTracker | undefined,
      category: 'food',
      nowMs: now,
      dayDurationMs: DEFAULT_GAME_CONFIG.dayDurationMs,
      epochMs: DEFAULT_GAME_CONFIG.epochMs,
    });
    const nextStats = {
      hunger: Math.min(100, cur.hunger + Math.round((menuMeta?.hungerRestore ?? item.hungerRestore ?? 30) * mult)),
      thirst: Math.min(100, cur.thirst + Math.round((menuMeta?.thirstRestore ?? item.thirstRestore ?? 10) * mult)),
      energy: Math.min(100, cur.energy + Math.round((menuMeta?.energyRestore ?? item.energyRestore ?? 8) * mult)),
      health: cur.health,
      hygiene: cur.hygiene,
      mood: moodRes.nextMood,
    };

    const nextInv = [...this.state.inventory];
    if (item.quantity <= 1) nextInv.splice(invIdx, 1);
    else nextInv[invIdx] = { ...item, quantity: item.quantity - 1, updatedAtMs: now };

    this.state.inventory = nextInv;
    this.state.character = {
      ...this.state.character,
      mood: nextStats.mood,
      moodDailyTracker: moodRes.tracker,
      policyVersion: EFFECTIVE_POLICY_VERSION,
      updatedAt: now,
    };
    this.state.stats = {
      ...this.state.stats,
      ...nextStats,
      policyVersion: EFFECTIVE_POLICY_VERSION,
      lastCalculatedAt: now,
    };
    this.emit();
    return { ok: true, stats: nextStats };
  }

  setHomePreferences(respawnAtHome: boolean) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    this.state.character = { ...this.state.character, respawnAtHome, updatedAt: Date.now() };
    this.emit();
    return { ok: true, respawnAtHome };
  }

  buyFurniture(furnitureId: string, quantity = 1) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const item = furnitureJson.items.find((f) => f.id === furnitureId);
    if (!item) throw new Error('Jenis furnitur tidak ditemukan.');
    const qty = Math.max(1, Math.min(5, Math.floor(quantity)));
    const totalCost = item.price * qty;
    if (this.state.character.money < totalCost) {
      throw new Error(`Saldo kurang! Butuh Rp ${totalCost.toLocaleString('id-ID')}.`);
    }
    const now = Date.now();
    const money = this.state.character.money - totalCost;
    const nextInv = [...this.state.inventory];
    const idx = nextInv.findIndex((i) => i.itemId === furnitureId);
    let newQuantity = qty;
    if (idx >= 0) {
      newQuantity = nextInv[idx].quantity + qty;
      nextInv[idx] = { ...nextInv[idx], quantity: newQuantity, updatedAtMs: now };
    } else {
      nextInv.push({
        id: furnitureId,
        uid: this.state.character.uid,
        itemId: item.id,
        category: 'furniture',
        name: item.name,
        quantity: qty,
        updatedAtMs: now,
      });
    }

    this.state.character = { ...this.state.character, money, updatedAt: now };
    this.state.inventory = nextInv;
    this.addTx('expense', 'mebel', totalCost, money, `Beli ${qty}x ${item.name} di Toko Mebel`);
    this.emit();
    return { ok: true, money, furnitureId: item.id, newQuantity, totalCost };
  }

  placeFurniture(propertyId: string, placements: FurniturePlacement[]) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const uid = this.state.character.uid;
    const propIdx = this.state.properties.findIndex((p) => p.id === propertyId);
    if (propIdx < 0) throw new Error('Properti tidak ditemukan.');
    const prop = this.state.properties[propIdx];
    const isOwner = prop.ownerId === uid;
    const isResident = this.state.character.currentHomeId === propertyId;
    if (!isOwner && !isResident) throw new Error('Tidak berhak mendekorasi hunian ini.');

    const availablePool: Record<string, number> = {};
    for (const inv of this.state.inventory) {
      if (inv.category === 'furniture') availablePool[inv.itemId] = inv.quantity;
    }

    const fixedOther: FurniturePlacement[] = [];
    for (const pf of prop.furniture) {
      if (pf.ownerUid === uid || (!pf.ownerUid && isOwner)) {
        availablePool[pf.furnitureId] = (availablePool[pf.furnitureId] || 0) + 1;
      } else {
        fixedOther.push(pf);
      }
    }

    const usedCounts: Record<string, number> = {};
    const nextMine: FurniturePlacement[] = placements.map((p, idx) => {
      usedCounts[p.furnitureId] = (usedCounts[p.furnitureId] || 0) + 1;
      if (usedCounts[p.furnitureId] > (availablePool[p.furnitureId] || 0)) {
        throw new Error(`Stok furnitur ${p.furnitureId} tidak mencukupi.`);
      }
      return {
        ...p,
        instanceId: p.instanceId || `furn_${Date.now()}_${idx}`,
        ownerUid: uid,
      };
    });

    const now = Date.now();
    let nextInv = this.state.inventory.filter((i) => i.category !== 'furniture');
    for (const fId of new Set([...Object.keys(availablePool), ...Object.keys(usedCounts)])) {
      const rem = (availablePool[fId] || 0) - (usedCounts[fId] || 0);
      if (rem > 0) {
        const cat = furnitureJson.items.find((c) => c.id === fId);
        nextInv.push({
          id: fId,
          uid,
          itemId: fId,
          category: 'furniture',
          name: cat?.name ?? fId,
          quantity: rem,
          updatedAtMs: now,
        });
      }
    }

    const finalFurniture = [...fixedOther, ...nextMine];
    this.state.properties[propIdx] = { ...prop, furniture: finalFurniture };
    this.state.inventory = nextInv;
    this.emit();
    return { ok: true, furniture: finalFurniture };
  }

  // --- FASE 4: BANKING SIMULATION ---

  private addLedger(from: string, to: string, amount: number, reason: string, refId: string, taxAmount = 0) {
    const now = Date.now();
    this.state.ledger = [
      {
        id: `ldg_${now}_${Math.random().toString(36).slice(2, 5)}`,
        from,
        to,
        amount,
        ...(taxAmount > 0 ? { taxAmount } : {}),
        reason,
        refId,
        atMs: now,
      },
      ...this.state.ledger,
    ].slice(0, 30);
  }

  private addTreasuryTax(
    amount: number,
    bucket: 'income' | 'business' | 'property' | 'market' | 'auction' | 'vehicle'
  ) {
    if (amount <= 0) return;
    const t = this.state.treasury;
    this.state.treasury = {
      ...t,
      balance: t.balance + amount,
      totalTaxCollected: t.totalTaxCollected + amount,
      incomeTaxTotal: (t.incomeTaxTotal || 0) + (bucket === 'income' ? amount : 0),
      businessTaxTotal: (t.businessTaxTotal || 0) + (bucket === 'business' ? amount : 0),
      propertyTaxTotal: (t.propertyTaxTotal || 0) + (bucket === 'property' ? amount : 0),
      marketFeeTotal: (t.marketFeeTotal || 0) + (bucket === 'market' ? amount : 0),
      auctionFeeTotal: (t.auctionFeeTotal || 0) + (bucket === 'auction' ? amount : 0),
      vehicleTaxTotal: (t.vehicleTaxTotal || 0) + (bucket === 'vehicle' ? amount : 0),
      updatedAtMs: Date.now(),
    };
  }

  private getLoanTier(score: number) {
    return bankJson.loan.tiers.find((t) => score >= t.minScore && score <= t.maxScore) ?? null;
  }

  openAccount(initialDeposit = 0) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    if (this.state.bankAccount) throw new Error('Kamu sudah memiliki rekening bank.');
    const dep = Math.max(0, Math.floor(initialDeposit));
    const total = bankJson.openAccountFee + dep;
    if (this.state.character.money < total) {
      throw new Error(`Uang tunai kurang. Butuh Rp ${total.toLocaleString('id-ID')}.`);
    }
    const now = Date.now();
    const uid = this.state.character.uid;
    const accountNumber = `CLG-${Math.floor(1000 + Math.random() * 9000)}-${uid.slice(0, 4).toUpperCase()}`;
    const creditScore = this.state.character.creditScore ?? bankJson.creditScore.defaultScore;
    const nextMoney = this.state.character.money - total;

    this.state.bankAccount = {
      uid,
      accountNumber,
      balance: dep,
      savings: 0,
      lastInterestAtMs: now,
      creditScore,
      totalInterestEarned: 0,
      createdAtMs: now,
      updatedAtMs: now,
    };
    this.state.character = {
      ...this.state.character,
      money: nextMoney,
      creditScore,
      bankAccount: { accountNumber, openedAtMs: now },
    };
    this.addTx('expense', 'bank_buka_rekening', total, nextMoney, `Buka Rekening (${accountNumber})`);
    this.addLedger(uid, 'system:bank', bankJson.openAccountFee, 'open_bank_account_fee', accountNumber);
    this.emit();
    return { ok: true, accountNumber, balance: dep, money: nextMoney, creditScore };
  }

  deposit(amount: number, target: 'balance' | 'savings' = 'balance') {
    if (!this.state.character || !this.state.bankAccount) throw new Error('Buka rekening bank dulu.');
    const clean = Math.floor(amount);
    if (clean <= 0 || clean > bankJson.maxDepositPerTx) throw new Error('Nominal setor tidak valid.');
    if (this.state.character.money < clean) throw new Error('Uang tunai dompet tidak cukup.');

    const now = Date.now();
    const nextMoney = this.state.character.money - clean;
    const acc = this.state.bankAccount;
    const nextBalance = acc.balance + (target === 'balance' ? clean : 0);
    const nextSavings = acc.savings + (target === 'savings' ? clean : 0);

    this.state.character = { ...this.state.character, money: nextMoney };
    this.state.bankAccount = { ...acc, balance: nextBalance, savings: nextSavings, updatedAtMs: now };
    this.addTx('expense', target === 'savings' ? 'bank_tabung' : 'bank_setor', clean, nextMoney, `Setor ke ${target === 'savings' ? 'Tabungan' : 'Rekening Giro'}`);
    this.addLedger(this.state.character.uid, `bank:${this.state.character.uid}`, clean, target === 'savings' ? 'bank_deposit_savings' : 'bank_deposit_checking', acc.accountNumber);
    this.emit();
    return { ok: true, money: nextMoney, balance: nextBalance, savings: nextSavings, interestCredited: 0 };
  }

  withdraw(amount: number, source: 'balance' | 'savings' = 'balance') {
    if (!this.state.character || !this.state.bankAccount) throw new Error('Rekening bank belum ada.');
    const clean = Math.floor(amount);
    if (clean <= 0) throw new Error('Nominal tarik harus positif.');
    const acc = this.state.bankAccount;
    if (source === 'savings' && acc.savings < clean) throw new Error('Saldo tabungan tidak cukup.');
    if (source === 'balance' && acc.balance < clean) throw new Error('Saldo rekening giro tidak cukup.');

    const nextBalance = acc.balance - (source === 'balance' ? clean : 0);
    const nextSavings = acc.savings - (source === 'savings' ? clean : 0);
    const nextMoney = this.state.character.money + clean;

    this.state.character = { ...this.state.character, money: nextMoney };
    this.state.bankAccount = { ...acc, balance: nextBalance, savings: nextSavings, updatedAtMs: Date.now() };
    this.addTx('income', 'bank_tarik', clean, nextMoney, `Tarik dari ${source === 'savings' ? 'Tabungan' : 'Giro'}`);
    this.addLedger(`bank:${this.state.character.uid}`, this.state.character.uid, clean, 'bank_withdraw', acc.accountNumber);
    this.emit();
    return { ok: true, money: nextMoney, balance: nextBalance, savings: nextSavings, interestCredited: 0 };
  }

  transfer(targetName: string, amount: number) {
    if (!this.state.character || !this.state.bankAccount) throw new Error('Buka rekening bank dulu.');
    const clean = Math.floor(amount);
    if (clean < bankJson.minTransferAmount) {
      throw new Error(`Minimal transfer Rp ${bankJson.minTransferAmount.toLocaleString('id-ID')}.`);
    }
    const adminFee = Math.min(
      bankJson.transferAdminFeeMax,
      bankJson.transferAdminFeeFlat + Math.round(clean * bankJson.transferAdminFeeRate)
    );
    if (this.state.bankAccount.balance < clean + adminFee) {
      throw new Error('Saldo rekening giro tidak mencukupi (termasuk biaya admin).');
    }
    const nextBalance = this.state.bankAccount.balance - (clean + adminFee);
    this.state.bankAccount = { ...this.state.bankAccount, balance: nextBalance, updatedAtMs: Date.now() };
    this.addLedger(this.state.character.uid, targetName.trim(), clean, 'bank_transfer', `trf_${Date.now()}`, adminFee);
    this.emit();
    return { ok: true, balance: nextBalance, amount: clean, adminFee, targetName: targetName.trim() };
  }

  applyLoan(amount: number) {
    if (!this.state.character || !this.state.bankAccount) throw new Error('Buka rekening bank dulu.');
    const activeLoans = this.state.loans.filter((l) => l.status === 'active');
    if (activeLoans.length >= bankJson.loan.maxActiveLoans) {
      throw new Error('Lunasi pinjaman aktif terlebih dahulu.');
    }
    const score = this.state.bankAccount.creditScore;
    const tier = this.getLoanTier(score);
    if (!tier || amount > tier.maxPrincipal) {
      throw new Error(`Plafon pinjaman untuk skor kredit ${score} maksimal Rp ${(tier?.maxPrincipal || 0).toLocaleString('id-ID')}.`);
    }
    const shifts = this.state.character.currentJob?.shiftsCompleted ?? 0;
    const hasBiz = this.state.businesses.length > 0;
    if (shifts < bankJson.loan.minCompletedShifts && !hasBiz) {
      throw new Error(`Butuh minimal ${bankJson.loan.minCompletedShifts} shift selesai atau memiliki bisnis aktif.`);
    }

    const now = Date.now();
    const totalRepayable = Math.round(amount * (1 + tier.flatInterestRate));
    const installment = Math.ceil(totalRepayable / tier.termCycles / 100) * 100;
    const loanId = `loan_${now}`;
    const loan: LoanDoc = {
      id: loanId,
      borrowerId: this.state.character.uid,
      borrowerName: this.state.character.name,
      principal: amount,
      rate: tier.flatInterestRate,
      installment,
      termCycles: tier.termCycles,
      paidCycles: 0,
      nextDueAtMs: now + bankJson.loan.cycleMs,
      remaining: totalRepayable,
      missedCount: 0,
      status: 'active',
      createdAtMs: now,
    };
    const nextBal = this.state.bankAccount.balance + amount;
    this.state.loans = [loan, ...this.state.loans];
    this.state.bankAccount = { ...this.state.bankAccount, balance: nextBal, updatedAtMs: now };
    this.addLedger('system:bank', this.state.character.uid, amount, 'bank_loan_disbursement', loanId);
    this.emit();
    return { ok: true, loanId, principal: amount, totalRepayable, installment, termCycles: tier.termCycles, nextDueAtMs: loan.nextDueAtMs, balance: nextBal };
  }

  repayLoan(loanId: string, payFull = false, source: 'bank' | 'wallet' = 'bank') {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const idx = this.state.loans.findIndex((l) => l.id === loanId);
    if (idx < 0) throw new Error('Pinjaman tidak ditemukan.');
    const loan = this.state.loans[idx];
    if (loan.status === 'paid') throw new Error('Pinjaman sudah lunas.');
    const basePay = payFull ? loan.remaining : Math.min(loan.remaining, loan.installment);

    if (source === 'wallet') {
      if (this.state.character.money < basePay) throw new Error('Uang tunai dompet kurang.');
      this.state.character = { ...this.state.character, money: this.state.character.money - basePay };
      this.addTx('expense', 'cicilan_bank', basePay, this.state.character.money, `Bayar cicilan pinjaman`);
    } else {
      if (!this.state.bankAccount || this.state.bankAccount.balance < basePay) {
        throw new Error('Saldo rekening giro kurang.');
      }
      this.state.bankAccount = { ...this.state.bankAccount, balance: this.state.bankAccount.balance - basePay };
    }

    const nextRem = Math.max(0, loan.remaining - basePay);
    const nextStatus = nextRem <= 0 ? 'paid' : 'active';
    const nextScore = Math.min(100, (this.state.bankAccount?.creditScore ?? 65) + bankJson.creditScore.onTimePaymentDelta + (nextStatus === 'paid' ? bankJson.creditScore.loanRepaidBonus : 0));

    this.state.loans[idx] = {
      ...loan,
      remaining: nextRem,
      paidCycles: (loan.paidCycles || 0) + 1,
      nextDueAtMs: loan.nextDueAtMs + bankJson.loan.cycleMs,
      status: nextStatus,
    };
    if (this.state.bankAccount) {
      this.state.bankAccount = { ...this.state.bankAccount, creditScore: nextScore };
    }
    this.state.character = { ...this.state.character, creditScore: nextScore };
    this.addLedger(this.state.character.uid, 'system:bank', basePay, nextStatus === 'paid' ? 'bank_loan_paid_off' : 'bank_loan_installment', loanId);
    this.emit();
    return { ok: true, paid: basePay, remaining: nextRem, status: nextStatus, creditScore: nextScore };
  }

  getAccountSummary() {
    const score = this.state.bankAccount?.creditScore ?? this.state.character?.creditScore ?? 65;
    return {
      ok: true,
      hasAccount: Boolean(this.state.bankAccount),
      account: this.state.bankAccount as (BankAccountDoc & { interestJustCredited?: number }) | null,
      creditScore: score,
      eligibleLoanTier: this.getLoanTier(score),
      loans: this.state.loans,
      recentLedger: this.state.ledger.slice(0, 12),
    };
  }

  // --- FASE 4: BUSINESS SIMULATION ---

  createBusiness(type: BusinessType, name: string, propertyId: string, capital: number) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const typeMeta = (
      businessJson.businessTypes as Record<
        string,
        (typeof businessJson.businessTypes)['bengkel'] | undefined
      >
    )[type];
    if (!typeMeta) throw new Error(`Tipe usaha ${type} belum aktif di konfigurasi lokal.`);
    const propIdx = this.state.properties.findIndex((p) => p.id === propertyId);
    if (propIdx < 0) throw new Error('Properti lokasi tidak ditemukan.');
    const prop = this.state.properties[propIdx];
    const isOwner = prop.ownerId === this.state.character.uid;
    const isTenant = Boolean(this.state.leases.find((l) => l.propertyId === propertyId && l.status === 'active' && l.tenantId === this.state.character!.uid));
    if (!isOwner && !isTenant) throw new Error('Kamu harus menyewa atau memiliki ruko/lapak ini.');
    if (!typeMeta.allowedPropertyTypes.includes(prop.type)) {
      throw new Error(`Tipe properti ${prop.type} tidak cocok untuk ${typeMeta.label}.`);
    }
    const cleanCap = Math.max(typeMeta.minCapital, Math.floor(capital));
    const total = typeMeta.permitFee + cleanCap;
    if (this.state.character.money < total) throw new Error(`Modal + Izin Usaha butuh Rp ${total.toLocaleString('id-ID')}.`);

    const now = Date.now();
    const bizId = `biz_${now}`;
    const biz: BusinessDoc = {
      id: bizId,
      ownerId: this.state.character.uid,
      ownerName: this.state.character.name,
      type,
      name: name.trim(),
      propertyId,
      zone: prop.zone || this.state.character.currentZone || 'cicalengka',
      areaTag: prop.areaTag,
      position: prop.position,
      capital: cleanCap,
      cash: cleanCap,
      popularity: typeMeta.basePopularity,
      level: 1,
      isOpen: true,
      hours: { openHour: 7, closeHour: 22 },
      lastSettledAtMs: now,
      lastWageAtMs: now,
      permits: { permitId: `SIUP_${now}`, issuedAtMs: now, feePaid: typeMeta.permitFee },
      status: 'active',
      createdAtMs: now,
    };

    const nextMoney = this.state.character.money - total;
    this.state.businesses = [biz, ...this.state.businesses];
    this.state.businessStock[bizId] = [];
    this.state.businessEmployees[bizId] = [];
    this.state.businessReports[bizId] = [];
    this.state.properties[propIdx] = { ...prop, activeBusinessId: bizId };
    this.state.character = {
      ...this.state.character,
      money: nextMoney,
      businesses: [...(this.state.character.businesses || []), bizId],
    };
    this.addTx('expense', 'modal_bisnis', total, nextMoney, `Buka Usaha ${name}`);
    this.addTreasuryTax(typeMeta.permitFee, 'business');
    this.emit();
    return { ok: true, business: biz, money: nextMoney };
  }

  setBusinessSettings(businessId: string, patch: { name?: string; isOpen?: boolean; openHour?: number; closeHour?: number }) {
    const idx = this.state.businesses.findIndex((b) => b.id === businessId);
    if (idx < 0) throw new Error('Bisnis tidak ditemukan.');
    this.state.businesses[idx] = {
      ...this.state.businesses[idx],
      ...(patch.name ? { name: patch.name } : {}),
      ...(typeof patch.isOpen === 'boolean' ? { isOpen: patch.isOpen } : {}),
      hours: {
        openHour: patch.openHour ?? this.state.businesses[idx].hours?.openHour ?? 7,
        closeHour: patch.closeHour ?? this.state.businesses[idx].hours?.closeHour ?? 22,
      },
    };
    this.emit();
    return { ok: true };
  }

  buyStock(businessId: string, itemId: string, qty: number, payFrom: 'business' | 'wallet' = 'business') {
    const idx = this.state.businesses.findIndex((b) => b.id === businessId);
    if (idx < 0 || !this.state.character) throw new Error('Bisnis tidak ditemukan.');
    const cargo = computeBestVehicleCargoBonus(this.state.vehicles);
    if (qty < 1 || qty > cargo.maxWholesaleQty) {
      throw new Error(
        `Kapasitas angkut grosir maksimal ${cargo.maxWholesaleQty} unit/transaksi (dasar 50 + bagasi kendaraan ${cargo.trunkCapacity}).`
      );
    }
    const meta = productsJson.products.find((p) => p.id === itemId);
    if (!meta) throw new Error('Produk tidak ditemukan.');
    const stat = this.state.marketStats.find((s) => s.itemId === itemId);
    const unitWholesale = stat?.wholesalePrice ?? meta.wholesalePrice;
    const total = unitWholesale * qty;

    if (payFrom === 'business') {
      if (this.state.businesses[idx].cash < total) throw new Error('Kas bisnis tidak cukup.');
      this.state.businesses[idx] = { ...this.state.businesses[idx], cash: this.state.businesses[idx].cash - total };
    } else {
      if (this.state.character.money < total) throw new Error('Uang dompet tidak cukup.');
      this.state.character = { ...this.state.character, money: this.state.character.money - total };
    }

    const stocks = [...(this.state.businessStock[businessId] || [])];
    const sIdx = stocks.findIndex((s) => s.itemId === itemId);
    const now = Date.now();
    if (sIdx >= 0) {
      stocks[sIdx] = { ...stocks[sIdx], qty: stocks[sIdx].qty + qty, updatedAtMs: now };
    } else {
      stocks.push({
        businessId,
        ownerId: this.state.character.uid,
        itemId,
        name: meta.name,
        category: meta.category,
        qty,
        avgCost: unitWholesale,
        sellPrice: meta.suggestedRetail,
        expiresAtMs: meta.shelfLifeGameDays > 0 ? now + meta.shelfLifeGameDays * 1_440_000 : 0,
        updatedAtMs: now,
      });
    }
    this.state.businessStock[businessId] = stocks;
    this.emit();
    return { ok: true, itemId, qty, totalCost: total };
  }

  produceItem(businessId: string, recipeId: string, batchCount = 1) {
    const recipe = productsJson.recipes.find((r) => r.id === recipeId);
    const outMeta = productsJson.products.find((p) => p.id === recipe?.outputItemId);
    if (!recipe || !outMeta || !this.state.character) throw new Error('Resep tidak valid.');
    const stocks = [...(this.state.businessStock[businessId] || [])];
    for (const inp of recipe.inputs) {
      const found = stocks.find((s) => s.itemId === inp.itemId);
      if (!found || found.qty < inp.qty * batchCount) {
        throw new Error(`Bahan baku ${inp.itemId} kurang untuk produksi.`);
      }
    }
    const now = Date.now();
    for (const inp of recipe.inputs) {
      const fIdx = stocks.findIndex((s) => s.itemId === inp.itemId);
      stocks[fIdx] = { ...stocks[fIdx], qty: stocks[fIdx].qty - inp.qty * batchCount, updatedAtMs: now };
    }
    const outQty = recipe.outputQty * batchCount;
    const oIdx = stocks.findIndex((s) => s.itemId === outMeta.id);
    if (oIdx >= 0) {
      stocks[oIdx] = { ...stocks[oIdx], qty: stocks[oIdx].qty + outQty, updatedAtMs: now };
    } else {
      stocks.push({
        businessId,
        ownerId: this.state.character.uid,
        itemId: outMeta.id,
        name: outMeta.name,
        category: outMeta.category,
        qty: outQty,
        avgCost: outMeta.wholesalePrice,
        sellPrice: outMeta.suggestedRetail,
        expiresAtMs: outMeta.shelfLifeGameDays > 0 ? now + outMeta.shelfLifeGameDays * 1_440_000 : 0,
        updatedAtMs: now,
      });
    }
    this.state.businessStock[businessId] = stocks;
    this.emit();
    return { ok: true, producedQty: outQty, itemName: outMeta.name };
  }

  setPrice(businessId: string, itemId: string, sellPrice: number) {
    const stocks = [...(this.state.businessStock[businessId] || [])];
    const sIdx = stocks.findIndex((s) => s.itemId === itemId);
    if (sIdx < 0) throw new Error('Barang belum ada di stok.');
    stocks[sIdx] = { ...stocks[sIdx], sellPrice: Math.floor(sellPrice), updatedAtMs: Date.now() };
    this.state.businessStock[businessId] = stocks;
    this.emit();
    return { ok: true, sellPrice: stocks[sIdx].sellPrice };
  }

  discardStock(businessId: string, itemId: string) {
    const stocks = (this.state.businessStock[businessId] || []).filter((s) => s.itemId !== itemId);
    this.state.businessStock[businessId] = stocks;
    this.emit();
    return { ok: true };
  }

  settleNpcSales(businessId: string) {
    const idx = this.state.businesses.findIndex((b) => b.id === businessId);
    if (idx < 0) return { ok: true, salesCount: 0, revenue: 0 };
    const biz = this.state.businesses[idx];
    if (!biz.isOpen) return { ok: true, salesCount: 0, revenue: 0 };
    const stocks = [...(this.state.businessStock[businessId] || [])];
    const sellable = stocks.filter((s) => s.qty > 0 && s.category !== 'raw');
    if (sellable.length === 0) return { ok: true, salesCount: 0, revenue: 0 };

    const target = sellable[0];
    const soldQty = Math.min(target.qty, Math.max(1, Math.round(biz.popularity / 25)));
    const gross = soldQty * target.sellPrice;
    const tax = Math.round(gross * taxJson.businessSalesVatRate);
    const net = gross - tax;

    target.qty -= soldQty;
    this.state.businessStock[businessId] = stocks;
    this.state.businesses[idx] = { ...biz, cash: biz.cash + net, lastSettledAtMs: Date.now() };
    this.addTreasuryTax(tax, 'business');

    const dayKey = `Hari ${getGameClockInfo(Date.now(), DEFAULT_GAME_CONFIG).dayNumber}`;
    const reports = [...(this.state.businessReports[businessId] || [])];
    const rIdx = reports.findIndex((r) => r.dayKey === dayKey);
    if (rIdx >= 0) {
      reports[rIdx] = {
        ...reports[rIdx],
        revenue: reports[rIdx].revenue + gross,
        npcSales: reports[rIdx].npcSales + soldQty,
        taxPaid: reports[rIdx].taxPaid + tax,
        netProfit: reports[rIdx].netProfit + net,
        updatedAtMs: Date.now(),
      };
    } else {
      reports.unshift({
        dayKey,
        businessId,
        revenue: gross,
        npcSales: soldQty,
        playerSales: 0,
        stockCost: soldQty * target.avgCost,
        wageCost: 0,
        taxPaid: tax,
        promoCost: 0,
        netProfit: net - soldQty * target.avgCost,
        updatedAtMs: Date.now(),
      });
    }
    this.state.businessReports[businessId] = reports;
    this.emit();
    return { ok: true, salesCount: soldQty, revenue: gross };
  }

  buyFromBusiness(businessId: string, itemId: string, qty = 1, _consumeNow = false) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const bIdx = this.state.businesses.findIndex((b) => b.id === businessId);
    const stocks = [...(this.state.businessStock[businessId] || [])];
    const sIdx = stocks.findIndex((s) => s.itemId === itemId);
    if (bIdx < 0 || sIdx < 0 || stocks[sIdx].qty < qty) throw new Error('Stok tidak mencukupi.');
    const total = stocks[sIdx].sellPrice * qty;
    if (this.state.character.money < total) throw new Error('Uang tunai kurang.');

    const tax = Math.round(total * taxJson.businessSalesVatRate);
    stocks[sIdx] = { ...stocks[sIdx], qty: stocks[sIdx].qty - qty };
    this.state.businessStock[businessId] = stocks;
    this.state.businesses[bIdx] = { ...this.state.businesses[bIdx], cash: this.state.businesses[bIdx].cash + total - tax };
    const nextMoney = this.state.character.money - total;
    this.state.character = { ...this.state.character, money: nextMoney };
    this.addTx('expense', 'belanja_toko', total, nextMoney, `Beli ${qty}x ${stocks[sIdx].name}`);
    this.emit();
    return { ok: true, money: nextMoney, total };
  }

  runPromotion(businessId: string, tierId: string) {
    const idx = this.state.businesses.findIndex((b) => b.id === businessId);
    const tier = businessJson.promotions.find((p) => p.id === tierId);
    if (idx < 0 || !tier) throw new Error('Paket promosi tidak valid.');
    if (this.state.businesses[idx].cash < tier.cost) throw new Error('Kas bisnis tidak cukup.');
    const now = Date.now();
    this.state.businesses[idx] = {
      ...this.state.businesses[idx],
      cash: this.state.businesses[idx].cash - tier.cost,
      popularity: Math.min(100, this.state.businesses[idx].popularity + tier.popularityBoost),
      promoBoostUntilMs: now + tier.durationMs,
      promoBoostValue: tier.popularityBoost,
    };
    this.emit();
    return { ok: true };
  }

  withdrawBusinessProfit(businessId: string, amount: number) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const idx = this.state.businesses.findIndex((b) => b.id === businessId);
    if (idx < 0) throw new Error('Bisnis tidak ditemukan.');
    const biz = this.state.businesses[idx];
    const clean = Math.floor(amount);
    if (biz.cash - clean < businessJson.withdrawal.minReserveCash) {
      throw new Error(`Sisakan kas minimal Rp ${businessJson.withdrawal.minReserveCash.toLocaleString('id-ID')}.`);
    }
    const nowMs = Date.now();
    const tax = Math.round(clean * taxJson.businessProfitTaxRate);
    const netDistributable = Math.max(0, clean - tax);

    const activePartners = (biz.partners || []).filter(
      (p) => p.uid !== this.state.character!.uid && p.sharePercent > 0
    );
    let totalPartnerShare = 0;
    const partnerPayouts: Array<{ uid: string; name: string; amount: number; partnershipId?: string }> = [];

    for (const p of activePartners) {
      const shareAmt = Math.round((netDistributable * p.sharePercent) / 100);
      if (shareAmt <= 0) continue;
      totalPartnerShare += shareAmt;
      this.patchPeerInDirectory(p.uid, (peer) => ({
        ...peer,
        money: Number(peer.money ?? 500_000) + shareAmt,
      }));
      this.state.businessPartnerships = this.state.businessPartnerships.map((bp) =>
        bp.id === p.partnershipId
          ? { ...bp, totalProfitShared: (bp.totalProfitShared || 0) + shareAmt, updatedAtMs: nowMs }
          : bp
      );
      this.state.ledger = [
        {
          id: `led_bps_${nowMs}_${p.uid.slice(-4)}`,
          from: `biz:${businessId}`,
          to: p.uid,
          amount: shareAmt,
          reason: 'business_partnership_share',
          refId: p.partnershipId || businessId,
          atMs: nowMs,
        },
        ...this.state.ledger,
      ];
      partnerPayouts.push({ uid: p.uid, name: p.name, amount: shareAmt, partnershipId: p.partnershipId });
    }

    const ownerNet = Math.max(0, netDistributable - totalPartnerShare);
    const nextMoney = this.state.character.money + ownerNet;
    this.state.businesses[idx] = { ...biz, cash: biz.cash - clean, updatedAtMs: nowMs };
    this.state.character = { ...this.state.character, money: nextMoney };
    this.addTx(
      'income',
      'tarik_laba_bisnis',
      ownerNet,
      nextMoney,
      totalPartnerShare > 0
        ? `Tarik laba ${biz.name} (mitra: Rp ${totalPartnerShare.toLocaleString('id-ID')})`
        : `Tarik laba ${biz.name}`
    );
    this.addTreasuryTax(tax, 'business');
    this.emit();
    return {
      ok: true,
      withdrawn: clean,
      tax,
      netReceived: ownerNet,
      money: nextMoney,
      partnerSharedTotal: totalPartnerShare,
      partnerPayouts,
    };
  }

  closeBusiness(businessId: string) {
    const idx = this.state.businesses.findIndex((b) => b.id === businessId);
    if (idx < 0 || !this.state.character) throw new Error('Bisnis tidak ditemukan.');
    const biz = this.state.businesses[idx];
    const refund = biz.cash;
    const nextMoney = this.state.character.money + refund;
    this.state.businesses[idx] = { ...biz, status: 'closed', isOpen: false, cash: 0 };
    this.state.character = { ...this.state.character, money: nextMoney };
    const pIdx = this.state.properties.findIndex((p) => p.id === biz.propertyId);
    if (pIdx >= 0) this.state.properties[pIdx] = { ...this.state.properties[pIdx], activeBusinessId: null };
    this.emit();
    return { ok: true, refund, money: nextMoney };
  }

  sellBusiness(businessId: string) {
    return this.closeBusiness(businessId);
  }

  postBusinessJob(businessId: string, roleTitle: string, wagePerShift: number, slotsOpen = 1) {
    const biz = this.state.businesses.find((b) => b.id === businessId);
    if (!biz) throw new Error('Bisnis tidak ditemukan.');
    const post: BusinessJobPostDoc = {
      id: `jobpost_${Date.now()}`,
      businessId,
      businessName: biz.name,
      businessType: biz.type,
      ownerId: biz.ownerId,
      roleTitle,
      wagePerShift,
      slotsOpen,
      status: 'open',
      createdAtMs: Date.now(),
    };
    this.state.businessJobPosts = [post, ...this.state.businessJobPosts];
    this.emit();
    return { ok: true, postId: post.id };
  }

  hireEmployee(
    businessId: string,
    mode: 'npc' | 'player' = 'npc',
    targetName?: string,
    wagePerShift = 25000,
    opts?: { postId?: string; roleTitle?: string }
  ) {
    const now = Date.now();
    if (opts?.postId) {
      const postIdx = this.state.businessJobPosts.findIndex((p) => p.id === opts.postId && p.status === 'open');
      if (postIdx < 0) throw new Error('Lowongan sudah tutup.');
      const post = this.state.businessJobPosts[postIdx];
      if (!this.state.character) throw new Error('Karakter belum ada.');
      if (post.ownerId === this.state.character.uid) {
        throw new Error('Pemilik tidak melamar ke lowongannya sendiri.');
      }
      const empId = `emp_${this.state.character.uid}`;
      const emps = [...(this.state.businessEmployees[post.businessId] || [])];
      const emp: BusinessEmployeeDoc = {
        id: empId,
        businessId: post.businessId,
        ownerId: post.ownerId,
        uid: this.state.character.uid,
        name: this.state.character.name,
        isNpc: false,
        roleTitle: post.roleTitle,
        wagePerCycle: post.wagePerShift,
        productivity: businessJson.playerEmployee.productivityBonus,
        status: 'active',
        hiredAtMs: now,
        lastPaidAtMs: now,
        unpaidWage: 0,
      };
      this.state.businessEmployees[post.businessId] = [...emps, emp];
      const remSlots = Math.max(0, post.slotsOpen - 1);
      this.state.businessJobPosts[postIdx] = {
        ...post,
        slotsOpen: remSlots,
        status: remSlots <= 0 ? 'closed' : 'open',
      };
      this.state.character = {
        ...this.state.character,
        currentJob: {
          employmentId: empId,
          jobId: `biz_${post.businessId}`,
          title: `${post.roleTitle} (${post.businessName})`,
          employer: post.businessName,
          rankIndex: 0,
          rankTitle: post.roleTitle,
          totalWorkSeconds: 0,
          shiftsCompleted: this.state.character.currentJob?.shiftsCompleted || 0,
          hiredAtMs: now,
          lastShiftAtMs: now,
          consecutivePoorShifts: 0,
        },
        updatedAt: now,
      };
      this.emit();
      return { ok: true, empId, name: this.state.character.name };
    }

    const emps = [...(this.state.businessEmployees[businessId] || [])];
    let resolvedName = targetName || 'Karyawan';
    let resolvedUid = `npc_${now}`;
    if (mode === 'player') {
      const cleanU = normalizeUsername(targetName || '');
      const matchedPeer = this.state.socialDirectory.find(
        (p) =>
          (cleanU && p.username === cleanU) ||
          p.characterName.toLowerCase() === (targetName || '').trim().toLowerCase()
      );
      if (matchedPeer) {
        resolvedName = matchedPeer.characterName;
        resolvedUid = matchedPeer.uid;
      } else {
        resolvedUid = `emp_pl_${now}`;
      }
    }
    const empId = mode === 'npc' ? `emp_${now}` : `emp_${resolvedUid}`;
    const emp: BusinessEmployeeDoc = {
      id: empId,
      businessId,
      ownerId: this.state.character?.uid || '',
      uid: mode === 'npc' ? `npc_${now}` : resolvedUid,
      name: mode === 'npc' ? ['Kang Dede', 'Teh Santi', 'Mang Udin'][emps.length % 3] : resolvedName,
      isNpc: mode === 'npc',
      roleTitle: mode === 'npc' ? 'Asisten Toko (NPC)' : opts?.roleTitle || 'Staf Bisnis',
      wagePerCycle: mode === 'npc' ? businessJson.npcEmployee.wagePerGameDay : wagePerShift,
      productivity: mode === 'npc' ? businessJson.npcEmployee.productivityBonus : businessJson.playerEmployee.productivityBonus,
      status: 'active',
      hiredAtMs: now,
      lastPaidAtMs: now,
      unpaidWage: 0,
    };
    this.state.businessEmployees[businessId] = [...emps, emp];
    this.emit();
    return { ok: true, empId: emp.id, name: emp.name };
  }

  fireEmployee(businessId: string, empId: string) {
    const targetEmp = (this.state.businessEmployees[businessId] || []).find((e) => e.id === empId);
    const emps = (this.state.businessEmployees[businessId] || []).map((e) =>
      e.id === empId ? { ...e, status: 'fired' as const } : e
    );
    this.state.businessEmployees[businessId] = emps;
    if (
      targetEmp &&
      this.state.character &&
      targetEmp.uid === this.state.character.uid &&
      this.state.character.currentJob?.jobId === `biz_${businessId}`
    ) {
      this.state.character = {
        ...this.state.character,
        currentJob: null,
        activeShift: null,
        updatedAt: Date.now(),
      };
    }
    this.emit();
    return { ok: true };
  }

  payWages(businessId: string) {
    const idx = this.state.businesses.findIndex((b) => b.id === businessId);
    if (idx < 0) throw new Error('Bisnis tidak ditemukan.');
    const emps = this.state.businessEmployees[businessId] || [];
    const activeEmps = emps.filter((e) => e.status === 'active');
    const due = activeEmps.reduce((sum, e) => sum + e.wagePerCycle + e.unpaidWage, 0);
    if (due <= 0) return { ok: true, totalPaid: 0 };
    if (this.state.businesses[idx].cash < due) throw new Error('Kas bisnis tidak cukup untuk bayar gaji.');
    this.state.businesses[idx] = { ...this.state.businesses[idx], cash: this.state.businesses[idx].cash - due };
    this.state.businessEmployees[businessId] = emps.map((e) =>
      e.status === 'active' ? { ...e, unpaidWage: 0, lastPaidAtMs: Date.now() } : e
    );
    this.emit();
    return { ok: true, totalPaid: due };
  }

  // --- FASE 4: MARKETPLACE, AUCTIONS & MACRO ECONOMY ---

  createMarketListing(itemId: string, qty: number, unitPrice: number, areaTag = 'pasar') {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const invIdx = this.state.inventory.findIndex((i) => i.itemId === itemId);
    if (invIdx < 0 || this.state.inventory[invIdx].quantity < qty) {
      throw new Error('Stok inventaris tidak mencukupi.');
    }
    const item = this.state.inventory[invIdx];
    if (item.quantity - qty <= 0) {
      this.state.inventory = this.state.inventory.filter((_, i) => i !== invIdx);
    } else {
      this.state.inventory[invIdx] = { ...item, quantity: item.quantity - qty };
    }
    const now = Date.now();
    const listing: MarketListingDoc = {
      id: `mkt_${now}`,
      sellerId: this.state.character.uid,
      sellerName: this.state.character.name,
      itemId,
      itemName: item.name,
      category: item.category,
      qty,
      unitPrice,
      price: qty * unitPrice,
      areaTag,
      status: 'active',
      createdAtMs: now,
    };
    this.state.marketListings = [listing, ...this.state.marketListings];
    this.emit();
    return { ok: true, listingId: listing.id };
  }

  buyMarketListing(listingId: string, buyQty?: number) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const idx = this.state.marketListings.findIndex((l) => l.id === listingId);
    if (idx < 0) throw new Error('Listing tidak ditemukan.');
    const listing = this.state.marketListings[idx];
    if (listing.sellerId === this.state.character.uid) throw new Error('Tidak dapat membeli listing sendiri.');
    const q = buyQty ?? listing.qty;
    const gross = q * listing.unitPrice;
    if (this.state.character.money < gross) throw new Error('Uang tunai kurang.');
    const nextMoney = this.state.character.money - gross;
    this.state.character = { ...this.state.character, money: nextMoney };
    const rem = listing.qty - q;
    this.state.marketListings[idx] = { ...listing, qty: rem, status: rem <= 0 ? 'sold' : 'active' };
    this.addTx('expense', 'marketplace_beli', gross, nextMoney, `Beli ${q}x ${listing.itemName}`);
    this.emit();
    return { ok: true, money: nextMoney, buyQty: q, gross };
  }

  cancelMarketListing(listingId: string) {
    const idx = this.state.marketListings.findIndex((l) => l.id === listingId);
    if (idx < 0 || !this.state.character) throw new Error('Listing tidak ditemukan.');
    const l = this.state.marketListings[idx];
    this.state.marketListings[idx] = { ...l, status: 'cancelled' };
    const iIdx = this.state.inventory.findIndex((i) => i.itemId === l.itemId);
    if (iIdx >= 0) {
      this.state.inventory[iIdx] = { ...this.state.inventory[iIdx], quantity: this.state.inventory[iIdx].quantity + l.qty };
    } else {
      this.state.inventory.push({
        id: l.itemId,
        uid: this.state.character.uid,
        itemId: l.itemId,
        category: l.category as InventoryItemDoc['category'],
        name: l.itemName,
        quantity: l.qty,
        updatedAtMs: Date.now(),
      });
    }
    this.emit();
    return { ok: true };
  }

  createAuction(subjectType: AuctionSubjectType, subjectId: string, startPrice: number, minIncrement = 5000, durationMinutes = 60, qty = 1) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const now = Date.now();
    const aucId = `auc_${now}`;
    let subject: Record<string, unknown> = { name: subjectId };
    if (subjectType === 'item') {
      const iIdx = this.state.inventory.findIndex((i) => i.itemId === subjectId);
      if (iIdx < 0 || this.state.inventory[iIdx].quantity < qty) throw new Error('Stok barang kurang.');
      const inv = this.state.inventory[iIdx];
      subject = { itemId: subjectId, itemName: inv.name, category: inv.category, qty };
      if (inv.quantity - qty <= 0) this.state.inventory = this.state.inventory.filter((_, i) => i !== iIdx);
      else this.state.inventory[iIdx] = { ...inv, quantity: inv.quantity - qty };
    } else if (subjectType === 'property') {
      const prop = this.state.properties.find((p) => p.id === subjectId);
      if (!prop || prop.ownerId !== this.state.character.uid) throw new Error('Kamu bukan pemilik properti ini.');
      subject = { propertyId: prop.id, name: prop.name, type: prop.type, areaTag: prop.areaTag };
    } else {
      const biz = this.state.businesses.find((b) => b.id === subjectId);
      if (!biz || biz.ownerId !== this.state.character.uid) throw new Error('Bukan pemilik bisnis.');
      subject = { businessId: biz.id, name: biz.name, type: biz.type, propertyId: biz.propertyId };
    }
    const auc: AuctionDoc = {
      id: aucId,
      sellerId: this.state.character.uid,
      sellerName: this.state.character.name,
      subject,
      subjectType,
      subjectId,
      startPrice,
      minIncrement,
      currentBid: 0,
      bidCount: 0,
      endsAtMs: now + durationMinutes * 60_000,
      status: 'active',
      createdAtMs: now,
    };
    this.state.auctions = [auc, ...this.state.auctions];
    this.emit();
    return { ok: true, auctionId: aucId };
  }

  placeBid(auctionId: string, amount: number, payFrom: 'wallet' | 'bank' = 'wallet') {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const idx = this.state.auctions.findIndex((a) => a.id === auctionId);
    if (idx < 0) throw new Error('Lelang tidak ditemukan.');
    const auc = this.state.auctions[idx];
    const minReq = auc.bidCount === 0 ? auc.startPrice : auc.currentBid + auc.minIncrement;
    if (amount < minReq) throw new Error(`Bid minimal Rp ${minReq.toLocaleString('id-ID')}.`);
    if (payFrom === 'bank') {
      if (!this.state.bankAccount || this.state.bankAccount.balance < amount) throw new Error('Saldo bank kurang.');
      this.state.bankAccount = { ...this.state.bankAccount, balance: this.state.bankAccount.balance - amount };
    } else {
      if (this.state.character.money < amount) throw new Error('Uang dompet kurang.');
      this.state.character = { ...this.state.character, money: this.state.character.money - amount };
    }
    const now = Date.now();
    const antiSnipeExtended = auc.endsAtMs - now <= 60_000;
    this.state.auctions[idx] = {
      ...auc,
      currentBid: amount,
      currentBidderId: this.state.character.uid,
      currentBidderName: this.state.character.name,
      currentBidderSource: payFrom,
      bidCount: auc.bidCount + 1,
      endsAtMs: antiSnipeExtended ? now + 90_000 : auc.endsAtMs,
    };
    this.state.auctionBids[auctionId] = [
      { id: `bid_${now}`, auctionId, bidderId: this.state.character.uid, bidderName: this.state.character.name, amount, createdAtMs: now },
      ...(this.state.auctionBids[auctionId] || []),
    ];
    this.emit();
    return { ok: true, currentBid: amount, antiSnipeExtended };
  }

  settleAuction(auctionId: string, cancel = false) {
    const idx = this.state.auctions.findIndex((a) => a.id === auctionId);
    if (idx < 0) throw new Error('Lelang tidak ditemukan.');
    this.state.auctions[idx] = {
      ...this.state.auctions[idx],
      status: cancel ? 'cancelled' : 'settled',
    };
    this.emit();
    return { ok: true, status: this.state.auctions[idx].status };
  }

  updateMarketStats() {
    this.state.treasury = { ...this.state.treasury, updatedAtMs: Date.now() };
    this.emit();
    return { ok: true, ...this.state.treasury };
  }

  // --- FASE 6: HUKUM, POLISI, KEAMANAN, ASURANSI, NPC AI, QUEST, KPR, KAVLING, KONSTRUKSI, AGEN ---

  attemptCrime(offenseId: string, targetType = 'public', targetId = 'public', x = 0, z = 0) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const now = Date.now();
    const offense = lawJson.offenses.find((o) => o.id === offenseId);
    if (!offense) throw new Error('Jenis pelanggaran tidak dikenal.');
    if (this.state.character.sentence?.active) throw new Error('Sedang menjalani masa tahanan.');
    if (this.state.character.currentJob?.jobId === 'polisi') {
      throw new Error('Petugas polisi aktif tidak boleh melakukan tindak kriminal.');
    }

    const lastCrime = this.state.character.lastCrimeAtMs || 0;
    const cooldownMs = lawJson.crimeCooldownSec * 1000;
    if (now - lastCrime < cooldownMs) {
      throw new Error(`Tunggu ${Math.ceil((cooldownMs - (now - lastCrime)) / 1000)} detik sebelum aksi berikutnya.`);
    }

    const reward =
      offense.rewardMax > 0
        ? Math.round(offense.rewardMin + Math.random() * (offense.rewardMax - offense.rewardMin))
        : 0;
    const caught = Math.random() < offense.baseCatchChance;
    const prevWanted = computeLazyWantedClient(
      this.state.character.wantedLevel,
      this.state.character.wantedUpdatedAtMs,
      now
    );
    const nextWanted = Math.min(lawJson.wantedMax, prevWanted + offense.wantedDelta);
    const recId = `crime_${now}`;

    const record: CrimeRecordDoc = {
      id: recId,
      characterId: this.state.character.uid,
      characterName: this.state.character.name,
      offenseId: offense.id,
      offenseTitle: offense.title,
      severity: offense.severity as 1 | 2 | 3,
      atMs: now,
      location: { x, z, zone: this.state.character.currentZone || 'cicalengka' },
      targetType: targetType as CrimeRecordDoc['targetType'],
      targetId,
      witnesses: caught ? ['Warga Sekitar'] : [],
      status: caught ? 'wanted' : 'active_evidence',
      fine: offense.fine,
      sentenceSec: offense.sentenceSec,
    };
    this.state.crimeRecords = [record, ...this.state.crimeRecords];

    let money = this.state.character.money;
    if (!caught && reward > 0) {
      money += reward;
      this.addTx('income', 'kriminal', reward, money, `Hasil ${offense.title}`);
    }

    let nextSentence = this.state.character.sentence || null;
    if (caught && offense.severity >= 2) {
      const endAtMs = now + offense.sentenceSec * 1000;
      nextSentence = {
        active: true,
        recordId: recId,
        startAtMs: now,
        endAtMs,
        reason: offense.title,
        bailAmount: Math.round(offense.fine * lawJson.bailMultiplierOfFine),
        workReductionSec: 0,
      };
      this.state.sentence = {
        uid: this.state.character.uid,
        recordId: recId,
        startAtMs: now,
        endAtMs,
        reason: offense.title,
        fineAmount: offense.fine,
        bailAmount: Math.round(offense.fine * lawJson.bailMultiplierOfFine),
        status: 'serving',
      };
    }

    this.state.character = {
      ...this.state.character,
      money,
      wantedLevel: nextWanted,
      wantedUpdatedAtMs: now,
      lastCrimeAtMs: now,
      reputation: Math.max(0, (this.state.character.reputation ?? 60) + offense.reputationDelta),
      sentence: nextSentence,
      updatedAt: now,
    };
    this.emit();
    return {
      ok: true,
      caught,
      reward: caught ? 0 : reward,
      money,
      wantedLevel: nextWanted,
      recordId: recId,
      catchChance: offense.baseCatchChance,
      witnesses: caught ? ['Warga Sekitar'] : [],
      cctvTriggered: false,
      isNight: false,
      targetOwnerId: '',
      targetPropertyId: '',
      posX: x,
      posZ: z,
      offenseTitle: offense.title,
      severity: offense.severity,
    };
  }

  reportCrime(targetUid?: string, recordId?: string, note?: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const now = Date.now();
    if (recordId) {
      this.state.crimeRecords = this.state.crimeRecords.map((r) =>
        r.id === recordId ? { ...r, status: 'reported', reportedBy: this.state.character?.name, reportedAtMs: now } : r
      );
    } else {
      this.state.crimeRecords = [
        {
          id: `rep_${now}`,
          characterId: targetUid || 'unknown',
          characterName: targetUid || 'Terlapor Warga',
          offenseId: 'buat_keributan',
          offenseTitle: note?.slice(0, 60) || 'Laporan Gangguan Ketertiban',
          severity: 1,
          atMs: now,
          location: { x: 0, z: 0, zone: 'cicalengka' },
          targetType: 'public',
          status: 'reported',
          fine: 15000,
          sentenceSec: 300,
          reportedBy: this.state.character.name,
          reportedAtMs: now,
        },
        ...this.state.crimeRecords,
      ];
    }
    this.emit();
    return { ok: true, message: 'Laporan keamanan tercatat di Polsek Cicalengka.' };
  }

  payFine(recordId: string, paymentSource: 'wallet' | 'bank' = 'wallet') {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const rec = this.state.crimeRecords.find((r) => r.id === recordId);
    if (!rec) throw new Error('Catatan pelanggaran tidak ditemukan.');
    const fine = rec.fine || 15000;
    if (paymentSource === 'bank') {
      if (!this.state.bankAccount || this.state.bankAccount.balance < fine) throw new Error('Saldo bank kurang.');
      this.state.bankAccount = { ...this.state.bankAccount, balance: this.state.bankAccount.balance - fine };
    } else {
      if (this.state.character.money < fine) throw new Error('Uang dompet kurang.');
      this.state.character = { ...this.state.character, money: this.state.character.money - fine };
    }
    const now = Date.now();
    this.state.crimeRecords = this.state.crimeRecords.map((r) =>
      r.id === recordId ? { ...r, status: 'paid', paidAtMs: now } : r
    );
    const curW = computeLazyWantedClient(this.state.character.wantedLevel, this.state.character.wantedUpdatedAtMs, now);
    this.state.character = {
      ...this.state.character,
      wantedLevel: Math.max(0, curW - 25),
      wantedUpdatedAtMs: now,
    };
    this.addTx('expense', 'bayar_denda', fine, this.state.character.money, `Bayar denda ${rec.offenseTitle}`);
    this.emit();
    return { ok: true, fine, money: this.state.character.money };
  }

  arrestPlayer(targetUid: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const now = Date.now();
    this.state.policeActions = [
      {
        id: `pa_${now}`,
        officerId: this.state.character.uid,
        officerName: this.state.character.name,
        targetId: targetUid,
        targetName: targetUid,
        action: 'arrest',
        evidence: 'Penindakan patroli lapangan',
        atMs: now,
        reviewStatus: 'pending',
      },
      ...this.state.policeActions,
    ];
    const nextMoney = this.state.character.money + lawJson.policeEnforcement.arrestReward;
    this.state.character = { ...this.state.character, money: nextMoney };
    this.addTx('income', 'polisi_tangkap', lawJson.policeEnforcement.arrestReward, nextMoney, 'Bonus penangkapan tersangka');
    this.emit();
    return { ok: true, reward: lawJson.policeEnforcement.arrestReward };
  }

  issueFine(targetUid: string, recordId?: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const now = Date.now();
    this.state.policeActions = [
      {
        id: `pa_${now}`,
        officerId: this.state.character.uid,
        officerName: this.state.character.name,
        targetId: targetUid,
        targetName: targetUid,
        action: 'fine',
        recordId,
        amount: 20000,
        atMs: now,
        reviewStatus: 'pending',
      },
      ...this.state.policeActions,
    ];
    this.emit();
    return { ok: true, fineAmount: 20000 };
  }

  releasePlayer(targetUid: string, reason = 'Masa tahanan selesai / dibebaskan') {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const now = Date.now();
    this.state.policeActions = [
      {
        id: `pa_${now}`,
        officerId: this.state.character.uid,
        officerName: this.state.character.name,
        targetId: targetUid,
        action: 'release',
        evidence: reason,
        atMs: now,
        reviewStatus: 'valid',
      },
      ...this.state.policeActions,
    ];
    if (targetUid === this.state.character.uid && this.state.sentence) {
      this.state.sentence = { ...this.state.sentence, status: 'released', releasedAtMs: now };
      this.state.character = { ...this.state.character, sentence: null };
    }
    this.emit();
    return { ok: true };
  }

  reviewPoliceAction(actionId: string) {
    this.state.policeActions = this.state.policeActions.map((a) =>
      a.id === actionId ? { ...a, reviewed: true, reviewStatus: 'valid', reviewedAtMs: Date.now() } : a
    );
    this.emit();
    return { ok: true, status: 'valid' };
  }

  serveSentence(action: 'check' | 'work') {
    if (!this.state.character || !this.state.character.sentence?.active) {
      throw new Error('Tidak sedang menjalani hukuman tahanan.');
    }
    const now = Date.now();
    let endAtMs = Number(
      this.state.character.sentence.endAtMs ?? this.state.character.sentence.endsAtMs ?? now
    );
    let money = this.state.character.money;
    let workRed = this.state.character.sentence.workReductionSec || 0;

    if (action === 'work') {
      if (this.state.stats) {
        const cur = this.getCurrentComputed();
        if (cur.energy < 8) {
          throw new Error('Energi kurang untuk kerja tahanan (butuh 8%).');
        }
        const nextEnergy = Math.max(0, cur.energy - 8);
        this.state.stats = {
          ...this.state.stats,
          ...cur,
          energy: nextEnergy,
          policyVersion: EFFECTIVE_POLICY_VERSION,
          lastCalculatedAt: now,
        };
      }
      const cutMs = lawJson.prisonWorkSentenceCutSec * 1000;
      endAtMs = Math.max(now, endAtMs - cutMs);
      money += lawJson.prisonWorkPay;
      workRed += lawJson.prisonWorkSentenceCutSec;
      this.addTx('income', 'kerja_tahanan', lawJson.prisonWorkPay, money, 'Kerja ringan di tahanan');
    }

    const released = now >= endAtMs;
    if (released) {
      this.state.sentence = this.state.sentence
        ? { ...this.state.sentence, status: 'released', releasedAtMs: now, endAtMs }
        : null;
      this.state.character = {
        ...this.state.character,
        money,
        sentence: null,
        policyVersion: EFFECTIVE_POLICY_VERSION,
      };
    } else {
      this.state.sentence = this.state.sentence
        ? { ...this.state.sentence, endAtMs, workReductionSec: workRed }
        : null;
      this.state.character = {
        ...this.state.character,
        money,
        sentence: { ...this.state.character.sentence, endAtMs, workReductionSec: workRed },
        policyVersion: EFFECTIVE_POLICY_VERSION,
      };
    }
    this.emit();
    return {
      ok: true,
      released,
      remainingSec: Math.max(0, Math.ceil((endAtMs - now) / 1000)),
      money,
    };
  }

  payBail(_targetUid?: string, targetName?: string, paymentSource: 'wallet' | 'bank' = 'wallet') {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const sent = this.state.character.sentence;
    if (!sent?.active) throw new Error('Tidak ada tahanan aktif yang membutuhkan jaminan.');
    const bailAmount = sent.bailAmount || 25000;
    if (paymentSource === 'bank') {
      if (!this.state.bankAccount || this.state.bankAccount.balance < bailAmount) throw new Error('Saldo bank kurang.');
      this.state.bankAccount = { ...this.state.bankAccount, balance: this.state.bankAccount.balance - bailAmount };
    } else {
      if (this.state.character.money < bailAmount) throw new Error('Uang dompet kurang.');
      this.state.character = { ...this.state.character, money: this.state.character.money - bailAmount };
    }
    this.state.sentence = this.state.sentence ? { ...this.state.sentence, status: 'released', bailPaid: true } : null;
    this.state.character = { ...this.state.character, sentence: null };
    this.addTx('expense', 'jaminan_tahanan', bailAmount, this.state.character.money, 'Bayar jaminan kebebasan');
    this.emit();
    return {
      ok: true,
      bailAmount,
      payerMoney: this.state.character.money,
      releasedName: targetName || this.state.character.name,
    };
  }

  fileAppeal() {
    if (!this.state.character || !this.state.character.sentence?.active) {
      throw new Error('Tidak sedang menjalani tahanan.');
    }
    if (this.state.character.money < lawJson.appealFee) throw new Error('Uang tunai kurang untuk biaya banding.');
    const nextMoney = this.state.character.money - lawJson.appealFee;
    const accepted = Math.random() < lawJson.appealSuccessChance;
    const now = Date.now();
    const curEnd = Number(
      this.state.character.sentence.endAtMs ?? this.state.character.sentence.endsAtMs ?? now
    );
    const remMs = Math.max(0, curEnd - now);
    const cutMs = accepted ? Math.round(remMs * lawJson.appealSentenceReductionRatio) : 0;
    const nextEnd = Math.max(now, curEnd - cutMs);
    this.state.character = {
      ...this.state.character,
      money: nextMoney,
      sentence: { ...this.state.character.sentence, endAtMs: nextEnd },
    };
    if (this.state.sentence) {
      this.state.sentence = {
        ...this.state.sentence,
        endAtMs: nextEnd,
        appealFiled: true,
        appealOutcome: accepted ? 'accepted' : 'rejected',
      };
    }
    this.addTx('expense', 'banding_hukum', lawJson.appealFee, nextMoney, 'Pengajuan banding tahanan');
    this.emit();
    return {
      ok: true,
      accepted,
      cutSec: Math.round(cutMs / 1000),
      remainingSec: Math.max(0, Math.ceil((nextEnd - now) / 1000)),
      money: nextMoney,
    };
  }

  getCriminalRecord() {
    const now = Date.now();
    const wantedLevel = computeLazyWantedClient(
      this.state.character?.wantedLevel,
      this.state.character?.wantedUpdatedAtMs,
      now
    );
    return {
      ok: true,
      targetUid: this.state.character?.uid || '',
      wantedLevel,
      sentence: this.state.sentence,
      records: this.state.crimeRecords,
    };
  }

  installSecurity(propertyId: string, moduleId: 'lock' | 'alarm' | 'cctv') {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const def = lawJson.securityModules[moduleId];
    if (this.state.character.money < def.installCost) throw new Error('Uang tunai kurang.');
    const existing = this.state.securityInstalls.find((s) => s.propertyId === propertyId);
    if (existing?.modules?.[moduleId]) throw new Error(`${def.label} sudah terpasang.`);
    const modules: Partial<Record<SecurityModuleId, boolean>> = {
      ...(existing?.modules || {}),
      [moduleId]: true,
    };
    const totalProtection = (Object.keys(modules) as SecurityModuleId[]).reduce(
      (sum, k) => sum + (modules[k] ? lawJson.securityModules[k].protection : 0),
      0
    );
    const monthlyFee = (Object.keys(modules) as SecurityModuleId[]).reduce(
      (sum, k) => sum + (modules[k] ? lawJson.securityModules[k].monthlyCost : 0),
      0
    );
    const nextMoney = this.state.character.money - def.installCost;
    this.state.character = { ...this.state.character, money: nextMoney };
    const doc: SecurityInstallDoc = {
      id: propertyId,
      propertyId,
      ownerId: this.state.character.uid,
      modules,
      guardName: existing?.guardName,
      totalProtection: Math.min(100, totalProtection),
      protectionScore: Math.min(100, totalProtection),
      monthlyFee,
      monthlyCost: monthlyFee,
      active: true,
      updatedAtMs: Date.now(),
    };
    this.state.securityInstalls = existing
      ? this.state.securityInstalls.map((s) => (s.propertyId === propertyId ? doc : s))
      : [doc, ...this.state.securityInstalls];
    this.addTx('expense', 'keamanan_properti', def.installCost, nextMoney, `Pasang ${def.label}`);
    this.emit();
    return { ok: true, protectionScore: doc.totalProtection, monthlyCost: doc.monthlyFee, money: nextMoney };
  }

  hireGuard(propertyId: string, guardName = 'Kang Hansip Ujang', action: 'hire' | 'dismiss' = 'hire') {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const def = lawJson.securityModules.guard;
    const existing = this.state.securityInstalls.find((s) => s.propertyId === propertyId);
    if (action === 'hire' && this.state.character.money < def.installCost) {
      throw new Error('Uang tunai kurang untuk perekrutan satpam.');
    }
    const nextMoney = action === 'hire' ? this.state.character.money - def.installCost : this.state.character.money;
    this.state.character = { ...this.state.character, money: nextMoney };
    const modules: Partial<Record<SecurityModuleId, boolean>> = {
      ...(existing?.modules || {}),
      guard: action === 'hire',
    };
    const totalProtection = (Object.keys(modules) as SecurityModuleId[]).reduce(
      (sum, k) => sum + (modules[k] ? lawJson.securityModules[k].protection : 0),
      0
    );
    const monthlyFee = (Object.keys(modules) as SecurityModuleId[]).reduce(
      (sum, k) => sum + (modules[k] ? lawJson.securityModules[k].monthlyCost : 0),
      0
    );
    const doc: SecurityInstallDoc = {
      id: propertyId,
      propertyId,
      ownerId: this.state.character.uid,
      modules,
      guardName: action === 'hire' ? guardName : '',
      totalProtection: Math.min(100, totalProtection),
      protectionScore: Math.min(100, totalProtection),
      monthlyFee,
      monthlyCost: monthlyFee,
      active: totalProtection > 0,
      updatedAtMs: Date.now(),
    };
    this.state.securityInstalls = existing
      ? this.state.securityInstalls.map((s) => (s.propertyId === propertyId ? doc : s))
      : [doc, ...this.state.securityInstalls];
    this.emit();
    return { ok: true, protectionScore: doc.totalProtection, monthlyCost: doc.monthlyFee, money: nextMoney };
  }

  buyInsurance(subjectType: 'property' | 'business', subjectId: string, planId: 'basic' | 'premium') {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const plan = lawJson.insurancePlans[planId];
    if (this.state.character.money < plan.premiumPerCycle) throw new Error('Uang tunai kurang untuk premi pertama.');
    const nextMoney = this.state.character.money - plan.premiumPerCycle;
    this.state.character = { ...this.state.character, money: nextMoney };
    const now = Date.now();
    const pol: InsurancePolicyDoc = {
      id: `ins_${now}`,
      ownerId: this.state.character.uid,
      subjectType,
      subjectId,
      planId,
      planLabel: plan.label,
      coverageAmount: plan.coverageAmount,
      premiumPerCycle: plan.premiumPerCycle,
      deductibleRate: plan.deductibleRate,
      maxClaimsPerCycle: plan.maxClaimsPerCycle,
      claimsUsed: 0,
      status: 'active',
      createdAtMs: now,
    };
    this.state.insurancePolicies = [pol, ...this.state.insurancePolicies];
    this.addTx('expense', 'asuransi', plan.premiumPerCycle, nextMoney, `Beli ${plan.label}`);
    this.emit();
    return { ok: true, insuranceId: pol.id, money: nextMoney };
  }

  fileClaim(insuranceId: string, crimeRecordId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const pol = this.state.insurancePolicies.find((p) => p.id === insuranceId);
    if (!pol) throw new Error('Polis asuransi tidak ditemukan.');
    const payout = Math.round(50000 * (1 - pol.deductibleRate));
    const nextMoney = this.state.character.money + payout;
    this.state.character = { ...this.state.character, money: nextMoney };
    this.state.insurancePolicies = this.state.insurancePolicies.map((p) =>
      p.id === insuranceId ? { ...p, claimsUsed: p.claimsUsed + 1 } : p
    );
    const claim: InsuranceClaimDoc = {
      id: `clm_${Date.now()}`,
      insuranceId,
      ownerId: this.state.character.uid,
      subjectId: pol.subjectId,
      crimeRecordId,
      lossAmount: 50000,
      payoutAmount: payout,
      status: 'paid',
      filedAtMs: Date.now(),
    };
    this.state.insuranceClaims = [claim, ...this.state.insuranceClaims];
    this.addTx('income', 'klaim_asuransi', payout, nextMoney, 'Pencairan klaim asuransi');
    this.emit();
    return { ok: true, payoutAmount: payout, money: nextMoney };
  }

  talkToNpc(npcId: string, nodeId?: string, choiceId?: string) {
    return this.advanceNpcDialogue(npcId, nodeId, choiceId);
  }

  advanceNpcDialogue(npcId: string, nodeId?: string, choiceId?: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const def = DEFAULT_NPCS_CONFIG.npcs.find((n) => n.id === npcId);
    if (!def) throw new Error('NPC tidak ditemukan.');

    const bundle = dialoguesJson as unknown as DialogueBundleConfig;
    const now = Date.now();
    const clock = getGameClockInfo(now);
    const dayIndex = Math.max(0, clock.dayNumber - 1);
    const daySeed = (dayIndex * 9301 + 49297) % 233280;
    const timeOfDay = getDialogueTimeOfDay(clock.hour);
    const weather = getDeterministicWeather(daySeed, clock.hour);

    const questStatuses: Record<string, 'active' | 'completed'> = {};
    for (const q of this.state.questLogs) {
      if (q.status === 'active') questStatuses[q.questId] = 'active';
      else if (q.status === 'completed' && !questStatuses[q.questId]) {
        questStatuses[q.questId] = 'completed';
      }
    }

    const prev = this.state.npcMemories.find((m) => m.npcId === npcId);
    let affinity = Math.max(0, Math.min(100, prev?.affinity ?? 50));
    let flags = Array.isArray(prev?.flags) ? [...prev.flags] : [];
    let summary = prev?.summary || '';
    let lastAffinityGainAtMs = prev?.lastAffinityGainAtMs ?? 0;

    const activity = def.schedule[0]?.activity || 'aktivitas';
    const zoneTag = def.schedule[0]?.zoneTag || 'cicalengka';

    const ctx: DialogueEvalContext = {
      npcId,
      npcName: def.name,
      npcRole: def.role,
      npcActivity: activity,
      zoneTag,
      playerName: this.state.character.name,
      playerJobId: this.state.character.currentJob?.jobId || null,
      playerJobTitle: this.state.character.currentJob?.title || 'Warga Umum',
      playerReputation: this.state.character.reputation ?? 50,
      playerWantedLevel: this.state.character.wantedLevel ?? 0,
      playerMoney: this.state.character.money ?? 0,
      affinity,
      flags,
      questStatuses,
      dayIndex,
      timeOfDay,
      weather,
    };

    const tree = resolveTreeForNpc(npcId, def.role, bundle);
    if (!tree) throw new Error('Pohon dialog NPC tidak ditemukan.');

    let nextNodeId = nodeId;
    let uiHint: string | undefined;
    let actionTrigger: string | undefined;
    let chosenLabel = '';
    let ended = false;

    if (choiceId) {
      const sourceId = nodeId && tree.nodes[nodeId] ? nodeId : tree.rootNodeId;
      const sourceNode = tree.nodes[sourceId];
      const selected = sourceNode?.choices.find((c) => c.id === choiceId);
      if (!selected) throw new Error('Pilihan dialog tidak ditemukan.');
      if (!evaluateDialogueCondition(selected.condition, ctx)) {
        throw new Error('Syarat pilihan dialog belum terpenuhi.');
      }

      chosenLabel = selected.label;
      const fx = selected.effects;
      if (fx?.affinityDelta) {
        const clamped = Math.max(
          -bundle.maxAffinityDeltaPerChoice,
          Math.min(bundle.maxAffinityDeltaPerChoice, fx.affinityDelta)
        );
        if (clamped < 0 || now - lastAffinityGainAtMs >= bundle.affinityGainCooldownMs) {
          affinity = Math.max(0, Math.min(100, affinity + clamped));
          if (clamped > 0) lastAffinityGainAtMs = now;
        }
      }
      if (fx?.setFlags?.length) {
        const merged = new Set(flags);
        for (const f of fx.setFlags) merged.add(f);
        flags = Array.from(merged).slice(-bundle.maxFlagsPerNpcMemory);
      }
      if (fx?.clearFlags?.length) {
        const clearSet = new Set(fx.clearFlags);
        flags = flags.filter((f) => !clearSet.has(f));
      }
      if (fx?.summaryNote) {
        summary = (summary ? `${summary} | ${fx.summaryNote}` : fx.summaryNote).slice(
          -bundle.maxSummaryChars
        );
      }
      uiHint = fx?.uiHint;
      actionTrigger = fx?.actionTrigger;

      if (selected.nextNodeId === null) {
        ended = true;
      } else {
        nextNodeId = selected.nextNodeId;
      }

      const mem: NpcMemoryDoc = {
        id: `${npcId}_${this.state.character.uid}`,
        uid: this.state.character.uid,
        npcId,
        affinity,
        flags,
        interactionCount: (prev?.interactionCount ?? 0) + 1,
        summary,
        lastMessageAtMs: now,
        lastAffinityGainAtMs,
      };
      this.state.npcMemories = prev
        ? this.state.npcMemories.map((m) => (m.npcId === npcId ? mem : m))
        : [mem, ...this.state.npcMemories];
      this.emit();
    }

    if (ended) {
      return {
        ok: true,
        npcId,
        npcName: def.name,
        npcRole: def.role,
        activity,
        zoneTag,
        treeId: tree.id,
        nodeId: null,
        reply: `Baik, ${ctx.playerName}. Sampai jumpa lagi di sekitar ${zoneTag.replace(/_/g, ' ')}.`,
        choices: [],
        endDialogue: true,
        chosenLabel,
        uiHint,
        actionTrigger,
        affinity,
        flags,
        summary,
        timeOfDay,
        weather,
      };
    }

    const updatedCtx: DialogueEvalContext = { ...ctx, affinity, flags };
    const rendered = renderDialogueNode(tree, nextNodeId, updatedCtx);
    return {
      ok: true,
      npcId,
      npcName: def.name,
      npcRole: def.role,
      activity,
      zoneTag,
      treeId: rendered.treeId,
      nodeId: rendered.nodeId,
      reply: rendered.text,
      choices: rendered.choices,
      endDialogue: rendered.endDialogue,
      chosenLabel,
      uiHint,
      actionTrigger,
      affinity,
      flags,
      summary,
      timeOfDay,
      weather,
    };
  }

  getNpcOptions(npcId: string) {
    const def = DEFAULT_NPCS_CONFIG.npcs.find((n) => n.id === npcId);
    if (!def) throw new Error('NPC tidak ditemukan.');
    const mem = this.state.npcMemories.find((m) => m.npcId === npcId);
    const options: Array<{
      actionId: string;
      label: string;
      category: 'social' | 'quest' | 'trade' | 'service';
      uiHint?: string;
      questId?: string;
      itemId?: string;
      price?: number;
    }> = [
      { actionId: 'greet', label: 'Sapa Ramah (+Keakraban)', category: 'social' },
      { actionId: 'ask_rumor', label: 'Tanya Situasi & Kabar Pasar', category: 'social' },
    ];
    for (const q of questsJson.quests as QuestTemplateDoc[]) {
      if (!q.active) continue;
      const active = this.state.questLogs.find((l) => l.questId === q.id && l.status === 'active');
      if (active && (q.npcId === npcId || q.objective?.targetNpcId === npcId)) {
        options.push({ actionId: 'complete_quest', label: `Selesaikan Tugas: ${q.title}`, category: 'quest', questId: q.id });
      } else if (!active && q.npcId === npcId) {
        options.push({
          actionId: 'accept_quest',
          label: `Ambil Tugas: ${q.title} (+Rp ${q.rewardMoney.toLocaleString('id-ID')})`,
          category: 'quest',
          questId: q.id,
        });
      }
    }
    if (['pedagang', 'pedagang_grosir', 'petani'].includes(def.role)) {
      for (const itemId of def.defaultInventory) {
        const meta = productsJson.products.find((p) => p.id === itemId);
        if (meta) {
          options.push({
            actionId: 'buy_npc_item',
            label: `Beli ${meta.name} (Rp ${meta.suggestedRetail.toLocaleString('id-ID')})`,
            category: 'trade',
            itemId,
            price: meta.suggestedRetail,
          });
        }
      }
    }
    if (def.role.startsWith('polisi')) {
      options.push({ actionId: 'open_law_panel', label: 'Buka Panel Hukum & Laporan Polisi', category: 'service', uiHint: 'law_panel' });
    } else if (def.role === 'agen_properti') {
      options.push({ actionId: 'open_agent_panel', label: 'Buka Bursa Kavling & Agen Properti', category: 'service', uiHint: 'agent_panel' });
    } else if (def.role === 'pegawai_bank') {
      options.push({ actionId: 'open_mortgage_panel', label: 'Ajukan / Cek Simulasi KPR Bank', category: 'service', uiHint: 'mortgage_panel' });
    } else if (def.role === 'pejabat_desa') {
      options.push({ actionId: 'open_land_panel', label: 'Urus IMB & Sertifikat Tanah Desa', category: 'service', uiHint: 'land_panel' });
    } else if (def.role === 'kontraktor') {
      options.push({ actionId: 'open_construction_panel', label: 'Konsultasi Bangun Rumah & Renovasi', category: 'service', uiHint: 'construction_panel' });
    }
    return {
      ok: true,
      npcId,
      name: def.name,
      role: def.role,
      personality: def.personality,
      activity: def.schedule[0]?.activity || 'aktivitas',
      zoneTag: def.schedule[0]?.zoneTag || 'cicalengka',
      isSleeping: false,
      affinity: mem?.affinity ?? 50,
      flags: mem?.flags ?? [],
      summary: mem?.summary || '',
      mood: 'ramah',
      options,
    };
  }

  executeNpcAction(npcId: string, actionId: string, itemId?: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const def = DEFAULT_NPCS_CONFIG.npcs.find((n) => n.id === npcId);
    if (!def) throw new Error('NPC tidak ditemukan.');
    const uiHints: Record<string, { uiHint: string; message: string }> = {
      open_law_panel: { uiHint: 'law_panel', message: 'Membuka layanan hukum Polsek.' },
      open_agent_panel: { uiHint: 'agent_panel', message: 'Membuka layanan agen properti.' },
      open_mortgage_panel: { uiHint: 'mortgage_panel', message: 'Membuka simulasi KPR Bank.' },
      open_land_panel: { uiHint: 'land_panel', message: 'Membuka layanan kavling & IMB.' },
      open_construction_panel: { uiHint: 'construction_panel', message: 'Membuka proyek bangun & renovasi.' },
    };
    if (uiHints[actionId]) return { ok: true, actionId, ...uiHints[actionId] };
    if (actionId === 'ask_rumor') {
      return {
        ok: true,
        actionId,
        message: `${def.name}: "Info warga hari ini: ${this.state.treasury.activeEventLabel}. Situasi relatif kondusif."`,
      };
    }
    if (actionId === 'greet') {
      const prev = this.state.npcMemories.find((m) => m.npcId === npcId);
      const nextAff = Math.min(100, (prev?.affinity ?? 50) + 2);
      const mem: NpcMemoryDoc = {
        id: `${npcId}_${this.state.character.uid}`,
        uid: this.state.character.uid,
        npcId,
        affinity: nextAff,
        interactionCount: (prev?.interactionCount ?? 0) + 1,
        summary: prev?.summary || 'Berkenalan ramah.',
        lastMessageAtMs: Date.now(),
      };
      this.state.npcMemories = prev
        ? this.state.npcMemories.map((m) => (m.npcId === npcId ? mem : m))
        : [mem, ...this.state.npcMemories];
      this.emit();
      return { ok: true, actionId, affinity: nextAff, message: `Menyapa ${def.name}. Keakraban: ${nextAff}/100.` };
    }
    if (actionId === 'buy_npc_item' && itemId) {
      const meta = productsJson.products.find((p) => p.id === itemId);
      if (!meta) throw new Error('Item tidak ditemukan.');
      if (this.state.character.money < meta.suggestedRetail) throw new Error('Uang tunai kurang.');
      const nextMoney = this.state.character.money - meta.suggestedRetail;
      this.state.character = { ...this.state.character, money: nextMoney };
      const idx = this.state.inventory.findIndex((i) => i.itemId === itemId);
      if (idx >= 0) {
        this.state.inventory[idx] = { ...this.state.inventory[idx], quantity: this.state.inventory[idx].quantity + 1 };
      } else {
        this.state.inventory.push({
          id: itemId,
          uid: this.state.character.uid,
          itemId,
          category: meta.category as InventoryItemDoc['category'],
          name: meta.name,
          quantity: 1,
          updatedAtMs: Date.now(),
        });
      }
      this.addTx('expense', 'belanja_warga', meta.suggestedRetail, nextMoney, `Beli ${meta.name} dari ${def.name}`);
      this.emit();
      return { ok: true, actionId, itemId, itemName: meta.name, pricePaid: meta.suggestedRetail, money: nextMoney, message: `Berhasil membeli 1 ${meta.name}.` };
    }
    throw new Error('Aksi NPC tidak dikenali.');
  }

  chatWithNpc(npcId: string, rawMessage: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const def = DEFAULT_NPCS_CONFIG.npcs.find((n) => n.id === npcId);
    if (!def) throw new Error('NPC tidak ditemukan.');
    const message = sanitizeAndFilterMessage(rawMessage, {
      maxLength: 200,
      blockLinks: true,
      rejectProfanity: true,
    });

    const bundle = dialoguesJson as unknown as DialogueBundleConfig;
    const now = Date.now();
    const clock = getGameClockInfo(now);
    const dayIndex = Math.max(0, clock.dayNumber - 1);
    const daySeed = (dayIndex * 9301 + 49297) % 233280;
    const timeOfDay = getDialogueTimeOfDay(clock.hour);
    const weather = getDeterministicWeather(daySeed, clock.hour);

    const questStatuses: Record<string, 'active' | 'completed'> = {};
    for (const q of this.state.questLogs) {
      if (q.status === 'active') questStatuses[q.questId] = 'active';
      else if (q.status === 'completed' && !questStatuses[q.questId]) {
        questStatuses[q.questId] = 'completed';
      }
    }

    const prev = this.state.npcMemories.find((m) => m.npcId === npcId);
    const currentAffinity = Math.max(0, Math.min(100, prev?.affinity ?? 50));
    const currentFlags = Array.isArray(prev?.flags) ? [...prev.flags] : [];
    const activity = def.schedule[0]?.activity || 'aktivitas';
    const zoneTag = def.schedule[0]?.zoneTag || 'cicalengka';

    const ctx: DialogueEvalContext = {
      npcId,
      npcName: def.name,
      npcRole: def.role,
      npcActivity: activity,
      zoneTag,
      playerName: this.state.character.name,
      playerJobId: this.state.character.currentJob?.jobId || null,
      playerJobTitle: this.state.character.currentJob?.title || 'Warga Umum',
      playerReputation: this.state.character.reputation ?? 50,
      playerWantedLevel: this.state.character.wantedLevel ?? 0,
      playerMoney: this.state.character.money ?? 0,
      affinity: currentAffinity,
      flags: currentFlags,
      questStatuses,
      dayIndex,
      timeOfDay,
      weather,
    };

    const generated = generateNpcFreeChatReply(ctx, message);
    const lastGainMs = Number(prev?.lastAffinityGainAtMs || 0);
    const canGain = now - lastGainMs >= (bundle.affinityGainCooldownMs || 60_000);
    const nextAffinity = canGain
      ? Math.min(100, currentAffinity + generated.affinityDelta)
      : currentAffinity;
    const nextSummary = (
      prev?.summary ? `${prev.summary} | ${generated.summaryNote}` : generated.summaryNote
    ).slice(-(bundle.maxSummaryChars || 280));

    const mem: NpcMemoryDoc = {
      id: `${npcId}_${this.state.character.uid}`,
      uid: this.state.character.uid,
      npcId,
      affinity: nextAffinity,
      flags: currentFlags,
      interactionCount: (prev?.interactionCount ?? 0) + 1,
      summary: nextSummary,
      lastMessageAtMs: now,
      lastAffinityGainAtMs:
        canGain && nextAffinity > currentAffinity ? now : (prev?.lastAffinityGainAtMs ?? 0),
    };
    this.state.npcMemories = prev
      ? this.state.npcMemories.map((m) => (m.npcId === npcId ? mem : m))
      : [mem, ...this.state.npcMemories];
    this.emit();

    return {
      ok: true,
      npcId,
      npcName: def.name,
      npcRole: def.role,
      reply: generated.reply,
      affinity: nextAffinity,
      summary: nextSummary,
      timeOfDay,
      weather,
    };
  }

  acceptQuest(questId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const q = (questsJson.quests as QuestTemplateDoc[]).find((x) => x.id === questId);
    if (!q) throw new Error('Quest tidak ditemukan.');
    if (this.state.questLogs.filter((l) => l.status === 'active').length >= questsJson.maxActiveQuestsPerPlayer) {
      throw new Error(`Maksimal ${questsJson.maxActiveQuestsPerPlayer} quest aktif bersamaan.`);
    }
    const now = Date.now();
    const log: PlayerQuestLogDoc = {
      id: `ql_${now}`,
      uid: this.state.character.uid,
      questId: q.id,
      npcId: q.npcId,
      npcName: q.npcName,
      title: q.title,
      description: q.description,
      type: q.type,
      status: 'active',
      progress: 0,
      targetCount: q.objective.requiredCount || 1,
      rewardMoney: q.rewardMoney,
      rewardRep: q.rewardRep,
      rewardItemId: q.rewardItemId,
      rewardItemQty: q.rewardItemQty,
      acceptedAtMs: now,
    };
    this.state.questLogs = [log, ...this.state.questLogs];
    this.emit();
    return { ok: true, logId: log.id, questId: q.id, title: q.title };
  }

  completeQuest(logId?: string, questId?: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const log = this.state.questLogs.find(
      (l) => l.status === 'active' && ((logId && l.id === logId) || (questId && l.questId === questId))
    );
    if (!log) throw new Error('Quest aktif tidak ditemukan.');
    const q = (questsJson.quests as QuestTemplateDoc[]).find((x) => x.id === log.questId);
    const rewardMoney = q?.rewardMoney ?? log.rewardMoney ?? 15000;
    const rewardRep = q?.rewardRep ?? log.rewardRep ?? 3;
    const nextMoney = this.state.character.money + rewardMoney;
    this.state.character = {
      ...this.state.character,
      money: nextMoney,
      reputation: Math.min(100, (this.state.character.reputation ?? 60) + rewardRep),
    };
    this.state.questLogs = this.state.questLogs.map((l) =>
      l.id === log.id ? { ...l, status: 'completed', progress: l.targetCount, completedAtMs: Date.now() } : l
    );
    this.addTx('income', 'quest_warga', rewardMoney, nextMoney, `Selesai quest: ${log.title}`);
    this.emit();
    return { ok: true, rewardMoney, rewardRep, money: nextMoney };
  }

  abandonQuest(logId?: string, questId?: string) {
    this.state.questLogs = this.state.questLogs.map((l) =>
      l.status === 'active' && ((logId && l.id === logId) || (questId && l.questId === questId))
        ? { ...l, status: 'abandoned', abandonedAtMs: Date.now() }
        : l
    );
    this.emit();
    return { ok: true };
  }

  applyMortgage(propertyId: string, downPaymentRate: number, termCycles: number, payFrom: 'wallet' | 'bank' = 'wallet') {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const prop = this.state.properties.find((p) => p.id === propertyId);
    if (!prop) throw new Error('Properti tidak ditemukan.');
    const listing = this.state.listings.find((l) => l.propertyId === propertyId && l.status === 'active' && l.kind === 'sale');
    const price = listing?.price ?? prop.baseValue;
    const quote = computeMortgageQuoteClient(price, downPaymentRate, termCycles);
    if (!quote) throw new Error('Parameter DP atau tenor KPR tidak valid.');
    if (payFrom === 'bank') {
      if (!this.state.bankAccount || this.state.bankAccount.balance < quote.upfrontTotal) {
        throw new Error('Saldo bank kurang untuk DP + BPHTB.');
      }
      this.state.bankAccount = { ...this.state.bankAccount, balance: this.state.bankAccount.balance - quote.upfrontTotal };
    } else {
      if (this.state.character.money < quote.upfrontTotal) throw new Error('Uang dompet kurang untuk DP + BPHTB.');
      this.state.character = { ...this.state.character, money: this.state.character.money - quote.upfrontTotal };
    }
    const now = Date.now();
    const mort: MortgageDoc = {
      id: `kpr_${now}`,
      borrowerId: this.state.character.uid,
      borrowerName: this.state.character.name,
      propertyId: prop.id,
      propertyName: prop.name,
      propertyPrice: quote.price,
      downPayment: quote.downPayment,
      principal: quote.principal,
      rate: quote.interestRatePerTerm,
      termCycles: quote.termCycles,
      paidCycles: 0,
      installment: quote.installment,
      remaining: quote.totalRepayment,
      nextDueAtMs: now + mortgageJson.cycleMs,
      missedCount: 0,
      status: 'active',
      createdAtMs: now,
      updatedAtMs: now,
    };
    this.state.mortgages = [mort, ...this.state.mortgages];
    this.state.properties = this.state.properties.map((p) =>
      p.id === prop.id
        ? { ...p, ownerId: this.state.character!.uid, ownerType: 'player', ownerName: this.state.character!.name, activeListingId: null }
        : p
    );
    this.state.listings = this.state.listings.map((l) => (l.propertyId === prop.id ? { ...l, status: 'closed' } : l));
    this.state.character = { ...this.state.character, currentHomeId: this.state.character.currentHomeId || prop.id, homeless: false };
    this.addTx('expense', 'kpr_dp', quote.upfrontTotal, this.state.character.money, `DP KPR ${prop.name}`);
    this.emit();
    return { ok: true, mortgageId: mort.id, installment: mort.installment };
  }

  payMortgage(mortgageId: string, payFrom: 'wallet' | 'bank' = 'wallet', cycles = 1) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const idx = this.state.mortgages.findIndex((m) => m.id === mortgageId);
    if (idx < 0) throw new Error('Kontrak KPR tidak ditemukan.');
    const m = this.state.mortgages[idx];
    const payAmt = Math.min(m.remaining, m.installment * Math.max(1, cycles));
    if (payFrom === 'bank') {
      if (!this.state.bankAccount || this.state.bankAccount.balance < payAmt) throw new Error('Saldo bank kurang.');
      this.state.bankAccount = { ...this.state.bankAccount, balance: this.state.bankAccount.balance - payAmt };
    } else {
      if (this.state.character.money < payAmt) throw new Error('Uang tunai kurang.');
      this.state.character = { ...this.state.character, money: this.state.character.money - payAmt };
    }
    const rem = Math.max(0, m.remaining - payAmt);
    const paidCycles = m.paidCycles + cycles;
    this.state.mortgages[idx] = {
      ...m,
      remaining: rem,
      paidCycles,
      status: rem <= 0 ? 'paid' : 'active',
      nextDueAtMs: m.nextDueAtMs + mortgageJson.cycleMs * cycles,
      updatedAtMs: Date.now(),
    };
    this.addTx('expense', 'cicilan_kpr', payAmt, this.state.character.money, `Cicilan KPR ${m.propertyName}`);
    this.emit();
    return { ok: true, paid: payAmt, remaining: rem, status: this.state.mortgages[idx].status };
  }

  earlyRepay(mortgageId: string, payFrom: 'wallet' | 'bank' = 'wallet') {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const idx = this.state.mortgages.findIndex((m) => m.id === mortgageId);
    if (idx < 0) throw new Error('Kontrak KPR tidak ditemukan.');
    const m = this.state.mortgages[idx];
    const total = Math.round(m.remaining * (1 + mortgageJson.earlyRepayPenaltyRate));
    if (payFrom === 'bank') {
      if (!this.state.bankAccount || this.state.bankAccount.balance < total) throw new Error('Saldo bank kurang.');
      this.state.bankAccount = { ...this.state.bankAccount, balance: this.state.bankAccount.balance - total };
    } else {
      if (this.state.character.money < total) throw new Error('Uang tunai kurang.');
      this.state.character = { ...this.state.character, money: this.state.character.money - total };
    }
    this.state.mortgages[idx] = { ...m, remaining: 0, status: 'paid', updatedAtMs: Date.now() };
    this.addTx('expense', 'pelunasan_kpr', total, this.state.character.money, `Pelunasan dipercepat ${m.propertyName}`);
    this.emit();
    return { ok: true, totalPaid: total };
  }

  foreclose(mortgageId: string) {
    const idx = this.state.mortgages.findIndex((m) => m.id === mortgageId);
    if (idx < 0) throw new Error('Kontrak KPR tidak ditemukan.');
    this.state.mortgages[idx] = { ...this.state.mortgages[idx], status: 'foreclosed', updatedAtMs: Date.now() };
    this.emit();
    return { ok: true };
  }

  buyLand(plotId: string, payFrom: 'wallet' | 'bank' = 'wallet', devProjectId?: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const idx = this.state.landPlots.findIndex((p) => p.id === plotId);
    if (idx < 0) throw new Error('Kavling tidak ditemukan.');
    const plot = this.state.landPlots[idx];
    if (plot.ownerId && !plot.ownerId.startsWith('npc_') && plot.status !== 'available') {
      throw new Error('Kavling sudah dimiliki warga lain.');
    }
    const price = computeLandPlotPriceClient(plot);
    const totalCost = price + Math.round(price * 0.025);
    if (payFrom === 'bank') {
      if (!this.state.bankAccount || this.state.bankAccount.balance < totalCost) throw new Error('Saldo bank kurang.');
      this.state.bankAccount = { ...this.state.bankAccount, balance: this.state.bankAccount.balance - totalCost };
    } else {
      if (this.state.character.money < totalCost) throw new Error('Uang tunai kurang.');
      this.state.character = { ...this.state.character, money: this.state.character.money - totalCost };
    }
    const now = Date.now();
    this.state.landPlots[idx] = {
      ...plot,
      ownerId: this.state.character.uid,
      ownerType: 'player',
      ownerName: this.state.character.name,
      certificateId: `SHM_TANAH_${plotId}_${now}`,
      imbStatus: 'none',
      permitStatus: 'none',
      status: 'owned',
      updatedAtMs: now,
    };
    if (devProjectId) {
      this.state.devProjects = this.state.devProjects.map((d) =>
        d.id === devProjectId
          ? { ...d, plotIds: Array.from(new Set([...d.plotIds, plotId])), totalCapitalSpent: d.totalCapitalSpent + totalCost }
          : d
      );
    }
    this.addTx('expense', 'beli_tanah', totalCost, this.state.character.money, `Beli kavling ${plot.name}`);
    this.emit();
    return { ok: true, plotId, totalCost };
  }

  applyPermit(plotId: string, payFrom: 'wallet' | 'bank' = 'wallet') {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const idx = this.state.landPlots.findIndex((p) => p.id === plotId);
    if (idx < 0) throw new Error('Kavling tidak ditemukan.');
    const plot = this.state.landPlots[idx];
    if (plot.ownerId !== this.state.character.uid) throw new Error('Kavling bukan milikmu.');
    const now = Date.now();
    const curPermit = plot.permitStatus || plot.imbStatus || 'none';
    if (curPermit === 'pending' && now >= (plot.permitReadyAtMs || plot.imbReadyAtMs || 0)) {
      this.state.landPlots[idx] = { ...plot, imbStatus: 'approved', permitStatus: 'approved', updatedAtMs: now };
      this.emit();
      return { ok: true, permitStatus: 'approved', plotId };
    }
    if (curPermit === 'approved') return { ok: true, permitStatus: 'approved', plotId };
    const fee = landJson.imbFeeBase;
    if (payFrom === 'bank') {
      if (!this.state.bankAccount || this.state.bankAccount.balance < fee) throw new Error('Saldo bank kurang untuk biaya IMB.');
      this.state.bankAccount = { ...this.state.bankAccount, balance: this.state.bankAccount.balance - fee };
    } else {
      if (this.state.character.money < fee) throw new Error('Uang dompet kurang untuk biaya IMB.');
      this.state.character = { ...this.state.character, money: this.state.character.money - fee };
    }
    const readyAt = now + landJson.imbDurationMs;
    this.state.landPlots[idx] = {
      ...plot,
      imbStatus: 'pending',
      permitStatus: 'pending',
      imbSubmittedAtMs: now,
      imbReadyAtMs: readyAt,
      permitReadyAtMs: readyAt,
      imbFeePaid: fee,
      updatedAtMs: now,
    };
    this.addTx('expense', 'izin_imb', fee, this.state.character.money, `Pengajuan IMB ${plot.name}`);
    this.emit();
    return { ok: true, permitStatus: 'pending', permitReadyAtMs: readyAt };
  }

  startConstruction(
    plotId: string,
    blueprintId: 'kecil' | 'sedang' | 'besar',
    contractorType: 'npc' | 'player' = 'npc',
    payFrom: 'wallet' | 'bank' = 'wallet',
    devProjectId?: string
  ) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const pIdx = this.state.landPlots.findIndex((p) => p.id === plotId);
    if (pIdx < 0) throw new Error('Kavling tidak ditemukan.');
    const plot = this.state.landPlots[pIdx];
    const bp = constructionJson.blueprints[blueprintId];
    const now = Date.now();
    const permitReady =
      plot.permitStatus === 'approved' ||
      plot.imbStatus === 'approved' ||
      ((plot.permitStatus === 'pending' || plot.imbStatus === 'pending') &&
        now >= (plot.permitReadyAtMs || plot.imbReadyAtMs || 0));
    if (!permitReady) throw new Error('IMB belum terbit.');

    for (const [mId, need] of Object.entries(bp.materials)) {
      const inv = this.state.inventory.find((i) => i.itemId === mId);
      if (!inv || inv.quantity < need) {
        throw new Error(`Material kurang: ${mId} (${inv?.quantity || 0}/${need}).`);
      }
    }

    const rate = constructionJson.contractorFeeRate[contractorType];
    const laborCost = Math.round(bp.laborCost * rate);
    if (payFrom === 'bank') {
      if (!this.state.bankAccount || this.state.bankAccount.balance < laborCost) throw new Error('Saldo bank kurang.');
      this.state.bankAccount = { ...this.state.bankAccount, balance: this.state.bankAccount.balance - laborCost };
    } else {
      if (this.state.character.money < laborCost) throw new Error('Uang tunai kurang.');
      this.state.character = { ...this.state.character, money: this.state.character.money - laborCost };
    }

    for (const [mId, need] of Object.entries(bp.materials)) {
      this.state.inventory = this.state.inventory
        .map((i) => (i.itemId === mId ? { ...i, quantity: i.quantity - need } : i))
        .filter((i) => i.quantity > 0);
    }

    const conId = `con_${plotId}_${now}`;
    const phaseEndsAtMs = now + bp.phaseDurationSec * 1000;
    const con: ConstructionDoc = {
      id: conId,
      plotId,
      plotName: plot.name,
      ownerId: this.state.character.uid,
      ownerName: this.state.character.name,
      blueprintId,
      blueprintName: bp.name,
      propertyType: bp.propertyType as PropertyType,
      contractorType,
      totalCost: laborCost,
      phase: 'pondasi',
      phaseIndex: 0,
      phaseDurationMs: bp.phaseDurationSec * 1000,
      phaseStartedAtMs: now,
      phaseEndsAtMs,
      startedAtMs: now,
      estimatedMarketValue: bp.estimatedMarketValue,
      baseRent: bp.baseRent,
      status: 'active',
      devProjectId: devProjectId || null,
    };
    this.state.constructions = [con, ...this.state.constructions];
    this.state.landPlots[pIdx] = {
      ...plot,
      imbStatus: 'approved',
      permitStatus: 'approved',
      constructionId: conId,
      status: 'building',
      updatedAtMs: now,
    };
    this.addTx('expense', 'konstruksi', laborCost, this.state.character.money, `Bangun ${bp.name}`);
    this.emit();
    return { ok: true, constructionId: conId, phase: 'pondasi', phaseEndsAtMs, laborCost };
  }

  advanceConstruction(constructionId: string) {
    const idx = this.state.constructions.findIndex((c) => c.id === constructionId);
    if (idx < 0) throw new Error('Proyek konstruksi tidak ditemukan.');
    const c = this.state.constructions[idx];
    const now = Date.now();
    const phases = constructionJson.phasesOrder as Array<'pondasi' | 'dinding' | 'atap' | 'finishing'>;
    const perMs = Math.max(5000, c.phaseDurationMs || 35000);
    let pIdx = Math.max(0, phases.indexOf(c.phase as 'pondasi' | 'dinding' | 'atap' | 'finishing'));
    let curEnd = c.phaseEndsAtMs || c.phaseStartedAtMs + perMs;
    let curStart = c.phaseStartedAtMs;
    let nextPhase = c.phase;
    let advanced = false;

    while (nextPhase !== 'selesai' && now >= curEnd) {
      advanced = true;
      if (pIdx >= phases.length - 1) {
        nextPhase = 'selesai';
        break;
      }
      pIdx += 1;
      curStart = curEnd;
      curEnd = curStart + perMs;
      nextPhase = phases[pIdx];
    }

    this.state.constructions[idx] = {
      ...c,
      phase: nextPhase,
      phaseIndex: pIdx,
      phaseStartedAtMs: curStart,
      phaseEndsAtMs: curEnd,
    };
    this.emit();
    return {
      ok: true,
      constructionId,
      phase: nextPhase,
      phaseEndsAtMs: curEnd,
      status: c.status,
      advanced,
      remainingSec: nextPhase === 'selesai' ? 0 : Math.max(0, Math.ceil((curEnd - now) / 1000)),
    };
  }

  completeConstruction(constructionId: string, propertyName?: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const adv = this.advanceConstruction(constructionId);
    if (adv.phase !== 'selesai') {
      throw new Error(`Masih di tahap ${adv.phase} (${adv.remainingSec}d lagi).`);
    }
    const idx = this.state.constructions.findIndex((c) => c.id === constructionId);
    const c = this.state.constructions[idx];
    const plot = this.state.landPlots.find((p) => p.id === c.plotId)!;
    const bp = constructionJson.blueprints[c.blueprintId];
    const now = Date.now();
    const propId = `prop_built_${c.plotId}_${now}`;
    const finalName = propertyName?.trim() || `${bp.name} (${plot.name})`;
    const certId = `SHM_BANGUN_${propId}`;

    const plotZone = (plot.zone || 'cicalengka') as ZoneId;
    const stInfo = getStationDistanceForZone(plotZone, plot.position.x, plot.position.z);
    const newProp: PropertyDoc = {
      id: propId,
      name: finalName,
      type: bp.propertyType as PropertyType,
      zone: plotZone,
      areaTag: plot.areaTag,
      position: { ...plot.position },
      rotationY: plot.rotationY ?? 0,
      stationDistanceTier: stInfo.tier,
      size: bp.size,
      rooms: bp.rooms,
      condition: 100,
      facilities: { electricity: true, water: true, internet: false, ac: false },
      baseRent: bp.baseRent,
      baseDeposit: bp.baseRent,
      baseValue: bp.estimatedMarketValue + Math.round(plot.price * 0.45),
      ownerId: this.state.character.uid,
      ownerType: 'player',
      ownerName: this.state.character.name,
      certificateId: certId,
      activeListingId: null,
      activeLeaseId: null,
      layout: bp.layout,
      furniture: [],
    };
    this.state.properties = [...this.state.properties, newProp];
    this.state.constructions[idx] = { ...c, status: 'completed', propertyId: propId, builtPropertyId: propId, completedAtMs: now };
    this.state.landPlots = this.state.landPlots.map((p) =>
      p.id === plot.id ? { ...p, status: 'built', propertyId: propId, builtPropertyId: propId } : p
    );
    this.state.character = {
      ...this.state.character,
      currentHomeId: this.state.character.currentHomeId || propId,
      homeless: false,
      reputation: Math.min(100, (this.state.character.reputation ?? 60) + 6),
    };
    this.emit();
    return { ok: true, constructionId, propertyId: propId, propertyName: finalName, certificateId: certId };
  }

  becomeAgent(payFrom: 'wallet' | 'bank' = 'wallet') {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const fee = constructionJson.agentSettings.licenseFee;
    if (payFrom === 'bank') {
      if (!this.state.bankAccount || this.state.bankAccount.balance < fee) throw new Error('Saldo bank kurang.');
      this.state.bankAccount = { ...this.state.bankAccount, balance: this.state.bankAccount.balance - fee };
    } else {
      if (this.state.character.money < fee) throw new Error('Uang tunai kurang.');
      this.state.character = { ...this.state.character, money: this.state.character.money - fee };
    }
    this.state.character = {
      ...this.state.character,
      isPropertyAgent: true,
      agentStats: { licensedAtMs: Date.now(), dealsClosed: 0, totalCommission: 0 },
    };
    this.addTx('expense', 'lisensi_agen', fee, this.state.character.money, 'Lisensi Resmi Agen Properti');
    this.emit();
    return { ok: true, isPropertyAgent: true, fee };
  }

  createClientRequest(desiredArea: AreaTag | 'any' = 'any', desiredType: PropertyType | 'any' = 'any', desiredKind: 'sale' | 'rent' = 'sale') {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const now = Date.now();
    const req: AgentClientRequestDoc = {
      id: `cli_${now}`,
      agentId: this.state.character.uid,
      clientName: ['Teh Rina (Pegawai Bank)', 'Kang Dedi (Insinyur)', 'Ibu Hj. Siti'][this.state.agentClients.length % 3],
      isNpc: true,
      desiredArea,
      desiredType,
      desiredKind,
      maxBudget: desiredKind === 'sale' ? 3_800_000 : 250_000,
      commissionRate: constructionJson.agentSettings.baseCommissionRate,
      status: 'open',
      createdAtMs: now,
    };
    this.state.agentClients = [req, ...this.state.agentClients];
    this.emit();
    return { ok: true, clientId: req.id, clientName: req.clientName };
  }

  closeDeal(clientId: string, listingId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const listing = this.state.listings.find((l) => l.id === listingId);
    if (!listing) throw new Error('Listing tidak ditemukan.');
    const comm = Math.round(listing.price * constructionJson.agentSettings.baseCommissionRate);
    const nextMoney = this.state.character.money + comm;
    this.state.character = { ...this.state.character, money: nextMoney };
    this.state.agentClients = this.state.agentClients.map((c) =>
      c.id === clientId
        ? { ...c, status: 'closed', matchedListingId: listingId, matchedPropertyName: listing.propertyName, commissionEarned: comm, closedAtMs: Date.now() }
        : c
    );
    this.addTx('income', 'komisi_agen', comm, nextMoney, `Komisi closing ${listing.propertyName}`);
    this.emit();
    return { ok: true, commissionEarned: comm, money: nextMoney };
  }

  createDevelopmentProject(name: string, plotIds: string[] = []) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const now = Date.now();
    const proj: DevelopmentProjectDoc = {
      id: `dev_${now}`,
      developerId: this.state.character.uid,
      developerName: this.state.character.name,
      name,
      plotIds,
      constructionIds: [],
      propertyIds: [],
      totalCapitalSpent: 0,
      totalRevenue: 0,
      status: 'planning',
      createdAtMs: now,
    };
    this.state.devProjects = [proj, ...this.state.devProjects];
    this.emit();
    return { ok: true, projectId: proj.id };
  }

  startRenovation(
    propertyId: string,
    renovationType: 'add_room' | 'add_floor' | 'garden' | 'fence' | 'garage',
    payFrom: 'wallet' | 'bank' = 'wallet'
  ) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const prop = this.state.properties.find((p) => p.id === propertyId);
    if (!prop) throw new Error('Properti tidak ditemukan.');
    const cfg = constructionJson.renovations[renovationType];
    if (payFrom === 'bank') {
      if (!this.state.bankAccount || this.state.bankAccount.balance < cfg.cost) throw new Error('Saldo bank kurang.');
      this.state.bankAccount = { ...this.state.bankAccount, balance: this.state.bankAccount.balance - cfg.cost };
    } else {
      if (this.state.character.money < cfg.cost) throw new Error('Uang tunai kurang.');
      this.state.character = { ...this.state.character, money: this.state.character.money - cfg.cost };
    }
    const now = Date.now();
    const ren: RenovationDoc = {
      id: `ren_${now}`,
      propertyId,
      propertyName: prop.name,
      ownerId: this.state.character.uid,
      renovationType,
      label: cfg.label,
      cost: cfg.cost,
      valueBoost: cfg.valueBoost,
      startedAtMs: now,
      completesAtMs: now + cfg.durationSec * 1000,
      status: 'active',
    };
    this.state.renovations = [ren, ...this.state.renovations];
    this.addTx('expense', 'renovasi', cfg.cost, this.state.character.money, `Mulai ${cfg.label} di ${prop.name}`);
    this.emit();
    return { ok: true, renovationId: ren.id, completesAtMs: ren.completesAtMs };
  }

  completeRenovation(renovationId: string) {
    const idx = this.state.renovations.findIndex((r) => r.id === renovationId);
    if (idx < 0) throw new Error('Proyek renovasi tidak ditemukan.');
    const ren = this.state.renovations[idx];
    const now = Date.now();
    if (now < ren.completesAtMs) {
      throw new Error(`Renovasi masih berjalan (${Math.ceil((ren.completesAtMs - now) / 1000)} detik lagi).`);
    }
    this.state.renovations[idx] = { ...ren, status: 'completed', completedAtMs: now };
    this.state.properties = this.state.properties.map((p) =>
      p.id === ren.propertyId ? { ...p, baseValue: p.baseValue + ren.valueBoost, condition: 100 } : p
    );
    this.emit();
    return { ok: true, propertyId: ren.propertyId, valueBoost: ren.valueBoost };
  }

  buyFurnitureSet(setId: string, payFrom: 'wallet' | 'bank' = 'wallet') {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const set = constructionJson.furnitureSets.find((s) => s.id === setId);
    if (!set) throw new Error('Paket mebel tidak ditemukan.');
    if (payFrom === 'bank') {
      if (!this.state.bankAccount || this.state.bankAccount.balance < set.bundlePrice) throw new Error('Saldo bank kurang.');
      this.state.bankAccount = { ...this.state.bankAccount, balance: this.state.bankAccount.balance - set.bundlePrice };
    } else {
      if (this.state.character.money < set.bundlePrice) throw new Error('Uang tunai kurang.');
      this.state.character = { ...this.state.character, money: this.state.character.money - set.bundlePrice };
    }
    const now = Date.now();
    for (const fId of set.itemIds) {
      const fMeta = furnitureJson.items.find((x) => x.id === fId);
      const iIdx = this.state.inventory.findIndex((i) => i.itemId === fId);
      if (iIdx >= 0) {
        this.state.inventory[iIdx] = { ...this.state.inventory[iIdx], quantity: this.state.inventory[iIdx].quantity + 1 };
      } else {
        this.state.inventory.push({
          id: fId,
          uid: this.state.character.uid,
          itemId: fId,
          category: 'furniture',
          name: fMeta?.name || fId,
          quantity: 1,
          updatedAtMs: now,
        });
      }
    }
    this.addTx('expense', 'paket_mebel', set.bundlePrice, this.state.character.money, `Beli ${set.name}`);
    this.emit();
    return { ok: true, setName: set.name, bundlePrice: set.bundlePrice, money: this.state.character.money };
  }

  // --- SISTEM KENDARAAN (MOTOR, MOBIL, DEALER, LEASING, STNK, SIM, SPBU, BENGKEL) ---

  private getDealerParkingSpawn(
    dealerId: string,
    category: 'motor' | 'mobil' = 'motor',
    excludeVehicleId?: string
  ): WorldPosition & { zone: ZoneId } {
    const spots = intercityZonesJson.parkingSpots as Record<
      string,
      { zone: ZoneId; x: number; y: number; z: number; rotY?: number; label: string }
    >;
    const chosen = spots[dealerId] || spots.alun_alun;
    const rotMap: Record<string, number> = {
      dealer_motor_baru: Math.PI,
      lapak_motor_bekas: Math.PI / 2,
      showroom_mobil_baru: Math.PI,
      showroom_mobil_bekas: 0,
      bank: Math.PI,
    };
    const rotY = typeof chosen.rotY === 'number' ? chosen.rotY : rotMap[dealerId] ?? 0;
    const targetZone = (chosen.zone || 'cicalengka') as ZoneId;
    const occupied = this.state.vehicles.filter(
      (v) =>
        v.id !== excludeVehicleId &&
        v.status === 'parked' &&
        (v.parkedPos?.zone || 'cicalengka') === targetZone
    );
    const step = category === 'motor' ? 1.8 : 2.8;
    const minGap = category === 'motor' ? 1.45 : 2.4;
    const latX = Math.cos(rotY);
    const latZ = -Math.sin(rotY);
    let finalX = chosen.x;
    let finalZ = chosen.z;
    for (const idx of [0, 1, -1, 2, -2]) {
      const cx = Math.round((chosen.x + latX * step * idx) * 100) / 100;
      const cz = Math.round((chosen.z + latZ * step * idx) * 100) / 100;
      const collides = occupied.some(
        (v) => Math.hypot((v.parkedPos?.x ?? 0) - cx, (v.parkedPos?.z ?? 0) - cz) < minGap
      );
      if (!collides) {
        finalX = cx;
        finalZ = cz;
        break;
      }
    }
    return {
      x: finalX,
      y: chosen.y,
      z: finalZ,
      rotY,
      zone: targetZone,
    };
  }

  private assertDealerCategoryMatchesModel(
    dealer: { name: string; category: string },
    model: VehicleModelConfig
  ) {
    if (model.category !== dealer.category) {
      throw new Error(
        dealer.category === 'motor'
          ? `${dealer.name} hanya melayani sepeda motor, tidak menjual mobil (${model.name}).`
          : `${dealer.name} hanya melayani mobil, tidak menjual sepeda motor (${model.name}).`
      );
    }
  }

  private generateUniquePlateLocal(): string {
    const existing = new Set(this.state.vehicles.map((v) => v.plateNumber.replace(/\s+/g, '').toUpperCase()));
    const letters = 'ABCDEFGHJKLMNPRSTUVWXYZ';
    for (let i = 0; i < 15; i++) {
      const digits = String(Math.floor(1000 + Math.random() * 8999));
      const suf =
        letters[Math.floor(Math.random() * letters.length)] +
        letters[Math.floor(Math.random() * letters.length)];
      const plate = `${vehiclesJson.platePrefix} ${digits} ${suf}`;
      const key = plate.replace(/\s+/g, '').toUpperCase();
      if (!existing.has(key)) return plate;
    }
    return `${vehiclesJson.platePrefix} ${String(Date.now()).slice(-4)} CL`;
  }

  private applyWearLocal(
    model: VehicleModelConfig,
    cur: { fuel: number; condition: number; odometerKm: number },
    distanceKm: number,
    terrainType: 'road' | 'offroad',
    crashDamage = 0
  ) {
    const d = Math.max(0, Math.min(50, distanceKm));
    const cleanCrash = Math.max(0, Math.min(35, crashDamage));
    const isTrail = model.subType === 'trail' || model.subType === 'suv';
    const terrainMult = terrainType === 'offroad' ? (isTrail ? 1.05 : 1.75) : 1.0;
    const nextFuel = Math.max(0, Math.round((cur.fuel - d * model.consumptionPerKm) * 100) / 100);
    const nextCondition = Math.max(
      5,
      Math.round((cur.condition - d * model.wearRatePerKm * terrainMult - cleanCrash) * 10) / 10
    );
    const nextOdometerKm = Math.round((cur.odometerKm + d) * 100) / 100;
    return { nextFuel, nextCondition, nextOdometerKm };
  }

  private syncLazyVehicleStateLocal() {
    if (!this.state.character) return;
    const nowMs = Date.now();
    const uid = this.state.character.uid;

    if (this.state.vehicleTestDrive?.status === 'active' && nowMs >= this.state.vehicleTestDrive.expiresAtMs) {
      this.state.vehicleTestDrive = { ...this.state.vehicleTestDrive, status: 'expired' };
      if (this.state.character.drivingVehicleId === `td_${uid}`) {
        this.state.character = { ...this.state.character, drivingVehicleId: null };
      }
    }

    for (let i = 0; i < this.state.vehicleLeases.length; i++) {
      const lease = this.state.vehicleLeases[i];
      if (lease.status !== 'active' || nowMs < lease.nextDueAtMs) continue;
      const cycleMs = dealerJson.leasing.cycleMs;
      const graceMs = dealerJson.leasing.gracePeriodMs;
      const periodsDue = Math.min(4, Math.floor((nowMs - lease.nextDueAtMs) / cycleMs) + 1);
      const overdue = nowMs - lease.nextDueAtMs;
      const nextMissed = overdue > graceMs ? Math.max(lease.missedCount, Math.floor((overdue - graceMs) / cycleMs) + 1) : lease.missedCount;

      if (nextMissed >= dealerJson.leasing.maxMissedBeforeRepossess) {
        this.state.vehicleLeases[i] = { ...lease, missedCount: nextMissed, status: 'repossessed', updatedAtMs: nowMs };
        this.state.vehicles = this.state.vehicles.filter((v) => v.id !== lease.vehicleId);
        this.state.character = {
          ...this.state.character,
          ownedVehicleCount: this.state.vehicles.length,
        };
      } else {
        this.state.vehicleLeases[i] = { ...lease, missedCount: nextMissed, updatedAtMs: nowMs };
        const pIdx = lease.paidCycles + periodsDue;
        const billId = `vlease_${lease.id}_c${pIdx}`;
        if (!this.state.bills.some((b) => b.id === billId)) {
          this.state.bills.unshift({
            id: billId,
            uid,
            billType: 'vehicle_lease_installment',
            title: `Cicilan Leasing ${lease.vehicleName} ke-${pIdx}`,
            periodIndex: pIdx,
            vehicleLeaseId: lease.id,
            vehicleId: lease.vehicleId,
            baseAmount: Math.min(lease.remaining, lease.installment),
            lateFee: overdue > graceMs ? Math.round(lease.installment * dealerJson.leasing.lateFeeRate) : 0,
            totalDue:
              Math.min(lease.remaining, lease.installment) +
              (overdue > graceMs ? Math.round(lease.installment * dealerJson.leasing.lateFeeRate) : 0),
            status: 'unpaid',
            dueAtMs: lease.nextDueAtMs,
          });
        }
      }
    }

    for (let i = 0; i < this.state.vehicles.length; i++) {
      const v = this.state.vehicles[i];
      if (v.status !== 'parked') continue;
      if (nowMs > v.stnkExpiresAtMs) {
        const model = getVehicleModelById(v.modelId);
        if (model) {
          const stnk = computeLazyStnkStatusClient(v, nowMs);
          const billId = `vstnk_${v.id}_${Math.floor(v.stnkExpiresAtMs / 60000)}`;
          if (!this.state.bills.some((b) => b.id === billId)) {
            this.state.bills.unshift({
              id: billId,
              uid,
              billType: 'vehicle_tax',
              title: `Pajak STNK ${v.name} (${v.plateNumber})`,
              periodIndex: stnk.overduePeriods,
              vehicleId: v.id,
              baseAmount: stnk.baseTax + vehiclesJson.stnkAdminFee,
              lateFee: stnk.latePenalty,
              totalDue: stnk.totalDue,
              status: 'unpaid',
              dueAtMs: v.stnkExpiresAtMs,
            });
          }
        }
      }
      if (v.parkedType === 'roadside' && nowMs - v.updatedAtMs > vehiclesJson.roadsideImpoundAfterMs) {
        this.state.vehicles[i] = {
          ...v,
          status: 'impounded',
          parkedType: 'impound',
          impoundReason: 'Parkir liar di bahu jalan terlalu lama (Dishub Cicalengka)',
          impoundedAtMs: nowMs,
          impoundFine: vehiclesJson.impoundRecoveryBaseFee,
          updatedAtMs: nowMs,
        };
      }
    }
  }

  buyVehicle(dealerId: string, modelId: string, color?: string, isUsed?: boolean, useBank = false) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const dealer = dealerJson.dealers.find((d) => d.id === dealerId);
    const model = getVehicleModelById(modelId);
    if (!dealer || !model || !model.sellable) {
      throw new Error('Dealer atau model kendaraan tidak valid.');
    }
    this.assertDealerCategoryMatchesModel(dealer, model);
    if (!dealer.modelIds.includes(model.id)) {
      throw new Error(`${model.name} tidak tersedia di ${dealer.name}.`);
    }
    if (this.state.vehicles.length >= vehiclesJson.maxOwnedVehiclesPerPlayer) {
      throw new Error(`Maksimal kepemilikan ${vehiclesJson.maxOwnedVehiclesPerPlayer} kendaraan.`);
    }
    const chosenColor = color && model.colors.some((c) => c.toUpperCase() === color.toUpperCase())
      ? color.toUpperCase()
      : model.colors[0];
    const usedFlag = dealer.isUsed || Boolean(isUsed);
    const basePrice = usedFlag
      ? Math.round(((model.usedPriceMin + model.usedPriceMax) / 2) / 500) * 500
      : model.newPrice;
    const totalCost = basePrice + vehiclesJson.stnkAdminFee;

    if (useBank) {
      if (!this.state.bankAccount || this.state.bankAccount.balance < totalCost) {
        throw new Error(`Saldo bank kurang (butuh Rp ${totalCost.toLocaleString('id-ID')}).`);
      }
      this.state.bankAccount = { ...this.state.bankAccount, balance: this.state.bankAccount.balance - totalCost };
    } else {
      if (this.state.character.money < totalCost) {
        throw new Error(`Uang tunai kurang (butuh Rp ${totalCost.toLocaleString('id-ID')}).`);
      }
      this.state.character = { ...this.state.character, money: this.state.character.money - totalCost };
    }

    const nowMs = Date.now();
    const vehicleId = `veh_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
    const plateNumber = this.generateUniquePlateLocal();
    const spawn = this.getDealerParkingSpawn(dealerId, model.category);
    const vehicle: VehicleDoc = {
      id: vehicleId,
      ownerId: this.state.character.uid,
      ownerName: this.state.character.name,
      modelId: model.id,
      category: model.category,
      name: model.name,
      plateNumber,
      color: chosenColor,
      condition: usedFlag ? 78 : 100,
      odometerKm: usedFlag ? 140 : 0,
      fuel: model.tankCapacity,
      fuelCapacity: model.tankCapacity,
      isElectric: Boolean(model.isElectric),
      registeredAtMs: nowMs,
      stnkExpiresAtMs: nowMs + vehiclesJson.stnkPeriodMs,
      taxLastPaidAtMs: nowMs,
      lastMaintenanceAtMs: nowMs,
      lastWearAtMs: nowMs,
      insuranceId: null,
      hasInsurance: false,
      leaseId: null,
      garagePropertyId: null,
      parkedPos: { ...spawn, zone: 'cicalengka' },
      parkedType: 'dealer',
      status: 'parked',
      driverId: null,
      passengerIds: [],
      isPublicActive: false,
      accessories: [],
      purchasePrice: basePrice,
      isUsed: usedFlag,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };

    this.state.vehicles = [vehicle, ...this.state.vehicles];
    this.state.character = {
      ...this.state.character,
      ownedVehicleCount: this.state.vehicles.length,
      updatedAt: nowMs,
    };
    this.addTreasuryTax(vehiclesJson.stnkAdminFee, 'vehicle');
    this.addTx('expense', 'beli_kendaraan', totalCost, this.state.character.money, `Beli ${model.name} (${plateNumber})`);
    this.addLedger(this.state.character.uid, `dealer:${dealerId}`, basePrice, 'buy_vehicle_cash', vehicleId, vehiclesJson.stnkAdminFee);
    this.emit();
    return { ok: true, vehicle, money: this.state.character.money };
  }

  buyVehicleOnCredit(
    dealerId: string,
    modelId: string,
    color?: string,
    downPaymentRate = 0.3,
    termCycles = 6
  ) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const dealer = dealerJson.dealers.find((d) => d.id === dealerId);
    const model = getVehicleModelById(modelId);
    if (!dealer || !model || !model.sellable) {
      throw new Error('Dealer atau model kendaraan tidak valid.');
    }
    this.assertDealerCategoryMatchesModel(dealer, model);
    if (!dealer.modelIds.includes(model.id)) {
      throw new Error(`${model.name} tidak tersedia di ${dealer.name}.`);
    }
    const basePrice = dealer.isUsed
      ? Math.round(((model.usedPriceMin + model.usedPriceMax) / 2) / 500) * 500
      : model.newPrice;
    const quote = computeVehicleLeaseQuoteClient(basePrice, downPaymentRate, termCycles);
    if (!quote) throw new Error('Parameter DP atau tenor leasing tidak valid.');
    if (this.state.vehicles.length >= vehiclesJson.maxOwnedVehiclesPerPlayer) {
      throw new Error('Slot garasi penuh.');
    }
    const activeLeases = this.state.vehicleLeases.filter((l) => l.status === 'active');
    if (activeLeases.length >= dealerJson.leasing.maxActiveLeases) {
      throw new Error('Batas maksimum kontrak leasing aktif tercapai.');
    }
    const creditScore = this.state.bankAccount?.creditScore ?? this.state.character.creditScore ?? 70;
    if (creditScore < dealerJson.leasing.minCreditScore) {
      throw new Error(`Skor kredit minimal ${dealerJson.leasing.minCreditScore} diperlukan.`);
    }
    const completedShifts =
      this.state.character.currentJob?.shiftsCompleted ?? this.state.character.completedShifts ?? 0;
    if (completedShifts < dealerJson.leasing.minCompletedShifts) {
      throw new Error(`Minimal ${dealerJson.leasing.minCompletedShifts} shift kerja selesai untuk leasing.`);
    }
    if (this.state.character.money < quote.upfrontTotal) {
      throw new Error(`Uang tunai DP + admin kurang (butuh Rp ${quote.upfrontTotal.toLocaleString('id-ID')}).`);
    }

    const nowMs = Date.now();
    const vehicleId = `veh_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
    const leaseId = `vlease_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
    const plateNumber = this.generateUniquePlateLocal();
    const chosenColor = color && model.colors.some((c) => c.toUpperCase() === color.toUpperCase())
      ? color.toUpperCase()
      : model.colors[0];
    const spawn = this.getDealerParkingSpawn(dealerId, model.category);

    const vehicle: VehicleDoc = {
      id: vehicleId,
      ownerId: this.state.character.uid,
      ownerName: this.state.character.name,
      modelId: model.id,
      category: model.category,
      name: model.name,
      plateNumber,
      color: chosenColor,
      condition: dealer.isUsed ? 80 : 100,
      odometerKm: dealer.isUsed ? 120 : 0,
      fuel: model.tankCapacity,
      fuelCapacity: model.tankCapacity,
      isElectric: Boolean(model.isElectric),
      registeredAtMs: nowMs,
      stnkExpiresAtMs: nowMs + vehiclesJson.stnkPeriodMs,
      taxLastPaidAtMs: nowMs,
      lastMaintenanceAtMs: nowMs,
      lastWearAtMs: nowMs,
      leaseId,
      garagePropertyId: null,
      parkedPos: { ...spawn, zone: 'cicalengka' },
      parkedType: 'dealer',
      status: 'parked',
      driverId: null,
      passengerIds: [],
      isPublicActive: false,
      accessories: [],
      purchasePrice: basePrice,
      isUsed: dealer.isUsed,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };

    const lease: VehicleLeaseDoc = {
      id: leaseId,
      borrowerId: this.state.character.uid,
      borrowerName: this.state.character.name,
      vehicleId,
      modelId: model.id,
      vehicleName: model.name,
      vehiclePrice: basePrice,
      downPayment: quote.downPayment,
      principal: quote.principal,
      rate: quote.interestRatePerTerm,
      termCycles: quote.termCycles,
      paidCycles: 0,
      installment: quote.installment,
      remaining: quote.totalRepayment,
      nextDueAtMs: nowMs + dealerJson.leasing.cycleMs,
      missedCount: 0,
      status: 'active',
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };

    const nextMoney = this.state.character.money - quote.upfrontTotal;
    this.state.vehicles = [vehicle, ...this.state.vehicles];
    this.state.vehicleLeases = [lease, ...this.state.vehicleLeases];
    this.state.character = {
      ...this.state.character,
      money: nextMoney,
      ownedVehicleCount: this.state.vehicles.length,
      updatedAt: nowMs,
    };
    this.addTreasuryTax(quote.adminAndPlateFee, 'vehicle');
    this.addTx('expense', 'dp_leasing', quote.upfrontTotal, nextMoney, `DP Kredit ${model.name} (${plateNumber})`);
    this.addLedger(this.state.character.uid, 'system:bank', quote.downPayment, 'vehicle_lease_downpayment', leaseId, quote.adminAndPlateFee);
    this.emit();
    return { ok: true, vehicle, lease, money: nextMoney };
  }

  sellVehicle(vehicleId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const vIdx = this.state.vehicles.findIndex((v) => v.id === vehicleId);
    if (vIdx < 0) throw new Error('Kendaraan tidak ditemukan.');
    const v = this.state.vehicles[vIdx];
    if (v.status === 'driving' || v.status === 'listed' || v.status === 'auctioning') {
      throw new Error('Parkir & batalkan listing sebelum menjual kendaraan.');
    }
    const nowMs = Date.now();
    const marketValue = computeVehicleMarketValueClient(v, nowMs);
    const payout = Math.round((marketValue * 0.68) / 500) * 500;
    const activeLease = v.leaseId ? this.state.vehicleLeases.find((l) => l.id === v.leaseId && l.status === 'active') : null;
    const leaseRemaining = activeLease ? activeLease.remaining : 0;
    if (payout < leaseRemaining) {
      throw new Error(`Nilai jual (Rp ${payout.toLocaleString('id-ID')}) belum menutupi sisa leasing (Rp ${leaseRemaining.toLocaleString('id-ID')}).`);
    }

    const netCash = payout - leaseRemaining;
    const nextMoney = this.state.character.money + netCash;
    this.state.vehicles = this.state.vehicles.filter((x) => x.id !== vehicleId);
    if (activeLease) {
      this.state.vehicleLeases = this.state.vehicleLeases.map((l) =>
        l.id === activeLease.id ? { ...l, remaining: 0, status: 'paid', updatedAtMs: nowMs } : l
      );
    }
    this.state.character = {
      ...this.state.character,
      money: nextMoney,
      ownedVehicleCount: this.state.vehicles.length,
      ...(this.state.character.drivingVehicleId === vehicleId ? { drivingVehicleId: null } : {}),
      updatedAt: nowMs,
    };
    this.addTx('income', 'jual_kendaraan', netCash, nextMoney, `Jual ${v.name} (${v.plateNumber}) ke dealer`);
    this.emit();
    return { ok: true, payout, leasePayoff: leaseRemaining, netCash, money: nextMoney };
  }

  tradeInVehicle(tradeInVehicleId: string, dealerId: string, targetModelId: string, color?: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const oldIdx = this.state.vehicles.findIndex((v) => v.id === tradeInVehicleId);
    if (oldIdx < 0) throw new Error('Kendaraan lama tidak ditemukan.');
    const oldV = this.state.vehicles[oldIdx];
    const dealer = dealerJson.dealers.find((d) => d.id === dealerId);
    const targetModel = getVehicleModelById(targetModelId);
    if (!dealer || !targetModel || !targetModel.sellable) {
      throw new Error('Dealer atau model tujuan tidak valid.');
    }
    this.assertDealerCategoryMatchesModel(dealer, targetModel);
    if (!dealer.modelIds.includes(targetModel.id)) {
      throw new Error(`${targetModel.name} tidak tersedia di ${dealer.name}.`);
    }
    if (oldV.status === 'driving' || oldV.status === 'listed' || oldV.leaseId) {
      throw new Error('Kendaraan sedang dipakai/listing/leasing tidak dapat tukar tambah.');
    }
    if (oldV.condition < dealerJson.tradeIn.minConditionAccepted) {
      throw new Error('Kondisi kendaraan terlalu rusak untuk tukar tambah.');
    }

    const nowMs = Date.now();
    const oldMarket = computeVehicleMarketValueClient(oldV, nowMs);
    const tradeInCredit = Math.round((oldMarket * dealerJson.tradeIn.valuationRatio) / 500) * 500;
    const targetBasePrice = dealer.isUsed
      ? Math.round(((targetModel.usedPriceMin + targetModel.usedPriceMax) / 2) / 500) * 500
      : targetModel.newPrice;
    const adminFee = vehiclesJson.stnkAdminFee;
    const netCost = Math.max(adminFee, targetBasePrice + adminFee - tradeInCredit);
    if (this.state.character.money < netCost) {
      throw new Error(`Uang tambah kurang (butuh Rp ${netCost.toLocaleString('id-ID')}).`);
    }

    const chosenColor = color && targetModel.colors.some((c) => c.toUpperCase() === color.toUpperCase())
      ? color.toUpperCase()
      : targetModel.colors[0];
    const newId = `veh_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
    const plateNumber = this.generateUniquePlateLocal();
    const spawn = this.getDealerParkingSpawn(dealerId, targetModel.category, tradeInVehicleId);

    const newVehicle: VehicleDoc = {
      id: newId,
      ownerId: this.state.character.uid,
      ownerName: this.state.character.name,
      modelId: targetModel.id,
      category: targetModel.category,
      name: targetModel.name,
      plateNumber,
      color: chosenColor,
      condition: dealer.isUsed ? 80 : 100,
      odometerKm: dealer.isUsed ? 110 : 0,
      fuel: targetModel.tankCapacity,
      fuelCapacity: targetModel.tankCapacity,
      isElectric: Boolean(targetModel.isElectric),
      registeredAtMs: nowMs,
      stnkExpiresAtMs: nowMs + vehiclesJson.stnkPeriodMs,
      taxLastPaidAtMs: nowMs,
      lastMaintenanceAtMs: nowMs,
      lastWearAtMs: nowMs,
      leaseId: null,
      garagePropertyId: null,
      parkedPos: { ...spawn, zone: 'cicalengka' },
      parkedType: 'dealer',
      status: 'parked',
      driverId: null,
      passengerIds: [],
      isPublicActive: false,
      accessories: [],
      purchasePrice: targetBasePrice,
      isUsed: dealer.isUsed,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };

    const nextMoney = this.state.character.money - netCost;
    this.state.vehicles = [newVehicle, ...this.state.vehicles.filter((v) => v.id !== tradeInVehicleId)];
    this.state.character = { ...this.state.character, money: nextMoney, updatedAt: nowMs };
    this.addTreasuryTax(adminFee, 'vehicle');
    this.addTx('expense', 'tukar_tambah', netCost, nextMoney, `Tukar tambah ${oldV.name} -> ${targetModel.name}`);
    this.emit();
    return { ok: true, newVehicle, tradeInCredit, netCost, money: nextMoney };
  }

  listVehicleForSale(payload: {
    action?: 'create' | 'cancel';
    vehicleId?: string;
    listingId?: string;
    price?: number;
    businessId?: string;
  }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const nowMs = Date.now();
    if (payload.action === 'cancel') {
      const idx = this.state.vehicleListings.findIndex((l) => l.id === payload.listingId);
      if (idx < 0) throw new Error('Listing tidak ditemukan.');
      const ld = this.state.vehicleListings[idx];
      this.state.vehicleListings[idx] = { ...ld, status: 'cancelled', updatedAtMs: nowMs };
      this.state.vehicles = this.state.vehicles.map((v) =>
        v.id === ld.vehicleId ? { ...v, status: 'parked', activeListingId: null, updatedAtMs: nowMs } : v
      );
      this.emit();
      return { ok: true, listingId: ld.id };
    }

    const vIdx = this.state.vehicles.findIndex((v) => v.id === payload.vehicleId);
    if (vIdx < 0) throw new Error('Kendaraan tidak ditemukan.');
    const v = this.state.vehicles[vIdx];
    if (v.status !== 'parked' || v.leaseId) throw new Error('Kendaraan harus terparkir & bebas leasing.');
    const askPrice = Math.round(Number(payload.price || 0));
    const market = computeVehicleMarketValueClient(v, nowMs);
    const minP = Math.round(market * dealerJson.marketplace.minPriceRatio);
    const maxP = Math.round(market * dealerJson.marketplace.maxPriceRatio);
    if (askPrice < minP || askPrice > maxP) {
      throw new Error(`Harga harus di kisaran Rp ${minP.toLocaleString('id-ID')} - Rp ${maxP.toLocaleString('id-ID')}.`);
    }
    const fee = dealerJson.marketplace.listingFee;
    if (this.state.character.money < fee) throw new Error('Saldo tidak cukup untuk biaya pasang iklan.');

    const nextMoney = this.state.character.money - fee;
    const listingId = `vlist_${nowMs}`;
    const listing: VehicleListingDoc = {
      id: listingId,
      vehicleId: v.id,
      ownerId: this.state.character.uid,
      ownerName: this.state.character.name,
      sellerBusinessId: payload.businessId || null,
      modelId: v.modelId,
      vehicleName: v.name,
      category: v.category,
      plateNumber: v.plateNumber,
      color: v.color,
      condition: v.condition,
      odometerKm: v.odometerKm,
      price: askPrice,
      status: 'active',
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };
    this.state.vehicleListings = [listing, ...this.state.vehicleListings];
    this.state.vehicles[vIdx] = { ...v, status: 'listed', activeListingId: listingId, updatedAtMs: nowMs };
    this.state.character = { ...this.state.character, money: nextMoney, updatedAt: nowMs };
    this.addTx('expense', 'listing_kendaraan', fee, nextMoney, `Pasang listing ${v.name}`);
    this.emit();
    return { ok: true, listing, money: nextMoney };
  }

  transferVehicle(listingId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const lIdx = this.state.vehicleListings.findIndex((l) => l.id === listingId && l.status === 'active');
    if (lIdx < 0) throw new Error('Listing kendaraan tidak aktif atau tidak ditemukan.');
    const ld = this.state.vehicleListings[lIdx];
    if (ld.ownerId === this.state.character.uid) throw new Error('Tidak bisa membeli listing milik sendiri.');

    const nowMs = Date.now();
    const transferTax = Math.round(ld.price * dealerJson.marketplace.titleTransferTaxRate);
    const total = ld.price + transferTax;
    if (this.state.character.money < total) {
      throw new Error(`Uang kurang (butuh Rp ${total.toLocaleString('id-ID')}).`);
    }

    const nextMoney = this.state.character.money - total;
    const model = getVehicleModelById(ld.modelId);
    const spawn = this.getDealerParkingSpawn('alun_alun');
    const newVeh: VehicleDoc = {
      id: ld.vehicleId,
      ownerId: this.state.character.uid,
      ownerName: this.state.character.name,
      modelId: ld.modelId,
      category: ld.category,
      name: ld.vehicleName,
      plateNumber: ld.plateNumber,
      color: ld.color,
      condition: ld.condition,
      odometerKm: ld.odometerKm,
      fuel: model?.tankCapacity ?? 5,
      fuelCapacity: model?.tankCapacity ?? 5,
      isElectric: Boolean(model?.isElectric),
      registeredAtMs: nowMs,
      stnkExpiresAtMs: nowMs + vehiclesJson.stnkPeriodMs,
      taxLastPaidAtMs: nowMs,
      parkedPos: { ...spawn, zone: 'cicalengka' },
      parkedType: 'parking_lot',
      status: 'parked',
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };

    this.state.vehicles = [newVeh, ...this.state.vehicles.filter((v) => v.id !== ld.vehicleId)];
    this.state.vehicleListings[lIdx] = { ...ld, status: 'sold', updatedAtMs: nowMs };
    const escrowFee = Math.round(ld.price * dealerJson.marketplace.escrowFeeRate);
    const sellerNet = Math.max(0, ld.price - escrowFee);
    if (ld.sellerBusinessId) {
      const bIdx = this.state.businesses.findIndex((b) => b.id === ld.sellerBusinessId && b.status === 'active');
      if (bIdx >= 0) {
        const curBiz = this.state.businesses[bIdx];
        this.state.businesses[bIdx] = {
          ...curBiz,
          cash: curBiz.cash + sellerNet,
          totalRevenue: (curBiz.totalRevenue || 0) + sellerNet,
          updatedAtMs: nowMs,
        };
      }
    }
    this.state.character = {
      ...this.state.character,
      money: nextMoney,
      ownedVehicleCount: this.state.vehicles.length,
      updatedAt: nowMs,
    };
    this.addTreasuryTax(transferTax + escrowFee, 'vehicle');
    this.addTx('expense', 'beli_kendaraan', total, nextMoney, `Beli & balik nama ${ld.vehicleName}`);
    this.emit();
    return { ok: true, vehicleId: ld.vehicleId, price: ld.price, transferTax, sellerNet, money: nextMoney };
  }

  testDriveStart(payload: { action?: 'start' | 'end'; dealerId?: string; modelId?: string; color?: string }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const nowMs = Date.now();
    const tdVehicleId = `td_${this.state.character.uid}`;
    if (payload.action === 'end') {
      this.state.vehicleTestDrive = this.state.vehicleTestDrive
        ? { ...this.state.vehicleTestDrive, status: 'ended' }
        : null;
      this.state.character = { ...this.state.character, drivingVehicleId: null };
      this.emit();
      return { ok: true, ended: true };
    }
    const dealer = dealerJson.dealers.find((d) => d.id === payload.dealerId);
    const model = payload.modelId ? getVehicleModelById(payload.modelId) : null;
    if (!dealer || !model || !model.sellable) {
      throw new Error('Dealer atau model uji coba tidak valid.');
    }
    this.assertDealerCategoryMatchesModel(dealer, model);
    if (!dealer.modelIds.includes(model.id)) {
      throw new Error(`${model.name} tidak tersedia untuk uji coba di ${dealer.name}.`);
    }
    const chosenColor = payload.color || model.colors[0];
    const expiresAtMs = nowMs + dealerJson.testDrive.durationSec * 1000;
    const spawn = this.getDealerParkingSpawn(dealer.id, model.category);
    this.state.vehicleTestDrive = {
      uid: this.state.character.uid,
      dealerId: dealer.id,
      modelId: model.id,
      color: chosenColor,
      startedAtMs: nowMs,
      expiresAtMs,
      zone: 'cicalengka',
      status: 'active',
    };
    this.state.character = { ...this.state.character, drivingVehicleId: tdVehicleId };
    this.emit();
    return {
      ok: true,
      vehicleId: tdVehicleId,
      modelId: model.id,
      color: chosenColor,
      expiresAtMs,
      spawnPos: spawn,
    };
  }

  registerVehicle(vehicleId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const idx = this.state.vehicles.findIndex((v) => v.id === vehicleId);
    if (idx < 0) throw new Error('Kendaraan tidak ditemukan.');
    const fee = vehiclesJson.stnkAdminFee;
    if (this.state.character.money < fee) throw new Error('Uang tidak cukup.');
    const nowMs = Date.now();
    const plateNumber = this.generateUniquePlateLocal();
    const nextMoney = this.state.character.money - fee;

    this.state.vehicles[idx] = {
      ...this.state.vehicles[idx],
      plateNumber,
      registeredAtMs: nowMs,
      stnkExpiresAtMs: nowMs + vehiclesJson.stnkPeriodMs,
      updatedAtMs: nowMs,
    };
    this.state.character = { ...this.state.character, money: nextMoney, updatedAt: nowMs };
    this.addTreasuryTax(fee, 'vehicle');
    this.addTx('expense', 'samsat', fee, nextMoney, `Registrasi ulang plat ${plateNumber}`);
    this.emit();
    return { ok: true, plateNumber, money: nextMoney };
  }

  renewRegistration(vehicleId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const idx = this.state.vehicles.findIndex((v) => v.id === vehicleId);
    if (idx < 0) throw new Error('Kendaraan tidak ditemukan.');
    const v = this.state.vehicles[idx];
    const nowMs = Date.now();
    const stnk = computeLazyStnkStatusClient(v, nowMs);
    if (this.state.character.money < stnk.totalDue) {
      throw new Error(`Uang kurang untuk bayar pajak STNK (Rp ${stnk.totalDue.toLocaleString('id-ID')}).`);
    }
    const nextMoney = this.state.character.money - stnk.totalDue;
    const nextExp = Math.max(nowMs, v.stnkExpiresAtMs) + vehiclesJson.stnkPeriodMs;
    this.state.vehicles[idx] = {
      ...v,
      stnkExpiresAtMs: nextExp,
      taxLastPaidAtMs: nowMs,
      updatedAtMs: nowMs,
    };
    this.state.bills = this.state.bills.map((b) =>
      b.billType === 'vehicle_tax' && b.vehicleId === vehicleId && b.status === 'unpaid'
        ? { ...b, status: 'paid', paidAtMs: nowMs }
        : b
    );
    this.state.character = { ...this.state.character, money: nextMoney, updatedAt: nowMs };
    this.addTreasuryTax(stnk.totalDue, 'vehicle');
    this.addTx('expense', 'pajak_kendaraan', stnk.totalDue, nextMoney, `Perpanjang STNK ${v.plateNumber}`);
    this.emit();
    return { ok: true, stnkExpiresAtMs: nextExp, totalDue: stnk.totalDue, money: nextMoney };
  }

  takeLicenseExam(category: 'C' | 'A', answers: number[]) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const cfg = category === 'A' ? vehiclesJson.licenseSettings.simA : vehiclesJson.licenseSettings.simC;
    if (this.state.character.money < cfg.fee) {
      throw new Error(`Biaya ujian SIM ${category} Rp ${cfg.fee.toLocaleString('id-ID')}.`);
    }
    const keyC = [1, 0, 2, 1, 0];
    const keyA = [2, 1, 0, 2, 1];
    const key = category === 'A' ? keyA : keyC;
    let correct = 0;
    for (let i = 0; i < key.length; i++) {
      if (answers[i] === key[i]) correct++;
    }
    const score = Math.round((correct / key.length) * 100);
    const passed = score >= cfg.passScore;
    const nowMs = Date.now();
    const nextMoney = this.state.character.money - cfg.fee;

    const prevLic: DriverLicenseDoc = this.state.driverLicense || {
      uid: this.state.character.uid,
      simA: null,
      simC: null,
      updatedAtMs: nowMs,
    };
    const slotKey = category === 'A' ? 'simA' : 'simC';
    const prevEntry = prevLic[slotKey];
    const entry = {
      active: passed,
      licenseNumber: passed ? prevEntry?.licenseNumber || `SIM${category}-CLG-${String(nowMs).slice(-6)}` : prevEntry?.licenseNumber || '',
      issuedAtMs: nowMs,
      expiresAtMs: passed ? nowMs + cfg.validMs : 0,
      lastExamScore: score,
      attempts: (prevEntry?.attempts || 0) + 1,
    };
    this.state.driverLicense = {
      ...prevLic,
      [slotKey]: entry,
      updatedAtMs: nowMs,
    };
    this.state.character = {
      ...this.state.character,
      money: nextMoney,
      ...(passed ? { [slotKey]: { active: true, issuedAtMs: nowMs, expiresAtMs: entry.expiresAtMs } } : {}),
      updatedAt: nowMs,
    };
    this.addTreasuryTax(cfg.fee, 'vehicle');
    this.addTx('expense', 'ujian_sim', cfg.fee, nextMoney, `Ujian SIM ${category} (${passed ? 'LULUS' : 'GAGAL'} - ${score}%)`);
    this.emit();
    return { ok: true, passed, score, license: entry, money: nextMoney };
  }

  mountVehicle(vehicleId: string, asPassenger = false) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const idx = this.state.vehicles.findIndex((v) => v.id === vehicleId);
    if (idx < 0) throw new Error('Kendaraan tidak ditemukan.');
    const v = this.state.vehicles[idx];
    const model = getVehicleModelById(v.modelId);
    if (!model) throw new Error('Model kendaraan tidak dikenal.');
    if (v.status === 'impounded' || v.status === 'listed' || v.status === 'auctioning' || v.status === 'stolen') {
      throw new Error(`Kendaraan berstatus ${v.status} tidak bisa dinaiki.`);
    }
    const nowMs = Date.now();
    let seatIndex = 0;
    if (!asPassenger) {
      if (v.fuel <= 0) throw new Error('Bahan bakar / baterai habis!');
      if (v.condition <= 5) throw new Error('Mesin mogok berat! Bawa ke bengkel terlebih dahulu.');
      this.state.vehicles[idx] = {
        ...v,
        status: 'driving',
        driverId: this.state.character.uid,
        passengerIds: [],
        isPublicActive: true,
        updatedAtMs: nowMs,
      };
      this.state.character = { ...this.state.character, drivingVehicleId: vehicleId, passengerVehicleId: null };
    } else {
      if (model.seats <= 1) throw new Error('Kendaraan ini tidak memiliki kursi penumpang.');
      const existingPass = v.passengerIds || [];
      if (!existingPass.includes(this.state.character.uid) && existingPass.length + 1 >= model.seats) {
        throw new Error('Kursi penumpang sudah penuh.');
      }
      const passengers = Array.from(new Set([...existingPass, this.state.character.uid]));
      seatIndex = Math.max(1, passengers.indexOf(this.state.character.uid) + 1);
      this.state.vehicles[idx] = { ...v, passengerIds: passengers, updatedAtMs: nowMs };
      this.state.character = { ...this.state.character, passengerVehicleId: vehicleId };
    }
    this.emit();
    return { ok: true, vehicleId, asPassenger, maxSpeedMps: model.maxSpeedMps, seatIndex };
  }

  parkVehicle(payload: {
    vehicleId: string;
    x: number;
    y: number;
    z: number;
    rotY?: number;
    parkedType?: VehicleParkedType;
    garagePropertyId?: string | null;
    distanceKm?: number;
    terrainType?: 'road' | 'offroad';
    crashDamage?: number;
  }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const idx = this.state.vehicles.findIndex((v) => v.id === payload.vehicleId);
    if (idx < 0) throw new Error('Kendaraan tidak ditemukan.');
    const v = this.state.vehicles[idx];
    const model = getVehicleModelById(v.modelId);
    const nowMs = Date.now();
    const wear = model
      ? this.applyWearLocal(
          model,
          v,
          payload.distanceKm ?? 0,
          payload.terrainType ?? 'road',
          payload.crashDamage ?? 0
        )
      : {
          nextFuel: v.fuel,
          nextCondition: Math.max(5, v.condition - (payload.crashDamage ?? 0)),
          nextOdometerKm: v.odometerKm,
        };
    const activeZone = (this.state.character.currentZone || v.parkedPos?.zone || 'cicalengka') as ZoneId;
    const safePos = {
      x: payload.x,
      y: payload.y,
      z: payload.z,
      rotY: payload.rotY ?? 0,
      zone: activeZone,
    };
    const pType: VehicleParkedType = payload.parkedType || 'roadside';

    this.state.vehicles[idx] = {
      ...v,
      status: 'parked',
      driverId: null,
      passengerIds: [],
      isPublicActive: false,
      parkedPos: safePos,
      parkedType: pType,
      garagePropertyId: pType === 'garage' ? payload.garagePropertyId || null : null,
      fuel: wear.nextFuel,
      condition: wear.nextCondition,
      odometerKm: wear.nextOdometerKm,
      lastWearAtMs: nowMs,
      updatedAtMs: nowMs,
    };
    this.state.character = {
      ...this.state.character,
      drivingVehicleId: null,
      passengerVehicleId: null,
      lastPosition: { x: safePos.x, y: safePos.y, z: safePos.z, rotY: safePos.rotY },
    };
    this.emit();
    return { ok: true, ...wear, parkedPos: safePos, parkedType: pType };
  }

  dismountVehicle(payload: {
    vehicleId: string;
    x?: number;
    y?: number;
    z?: number;
    rotY?: number;
    distanceKm?: number;
    terrainType?: 'road' | 'offroad';
    crashDamage?: number;
  }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    if (payload.vehicleId === `td_${this.state.character.uid}`) {
      this.state.vehicleTestDrive = this.state.vehicleTestDrive
        ? { ...this.state.vehicleTestDrive, status: 'ended' }
        : null;
      this.state.character = { ...this.state.character, drivingVehicleId: null };
      this.emit();
      return { ok: true, isTestDrive: true };
    }
    const v = this.state.vehicles.find((item) => item.id === payload.vehicleId);
    if (v && v.driverId === this.state.character.uid) {
      this.parkVehicle({
        vehicleId: payload.vehicleId,
        x: payload.x ?? v.parkedPos.x,
        y: payload.y ?? v.parkedPos.y,
        z: payload.z ?? v.parkedPos.z,
        rotY: payload.rotY ?? v.parkedPos.rotY,
        parkedType: 'roadside',
        distanceKm: payload.distanceKm ?? 0,
        terrainType: payload.terrainType ?? 'road',
        crashDamage: payload.crashDamage ?? 0,
      });
      return { ok: true, isDriver: true };
    }
    this.state.character = { ...this.state.character, passengerVehicleId: null };
    this.emit();
    return { ok: true, isDriver: false };
  }

  retrieveVehicle(vehicleId: string, spotId?: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const idx = this.state.vehicles.findIndex((v) => v.id === vehicleId);
    if (idx < 0) throw new Error('Kendaraan tidak ditemukan.');
    const v = this.state.vehicles[idx];
    const nowMs = Date.now();
    let fee = 5000;
    if (v.status === 'impounded') {
      const days = Math.max(0, Math.floor((nowMs - (v.impoundedAtMs || nowMs)) / 86_400_000));
      fee = (v.impoundFine || vehiclesJson.impoundRecoveryBaseFee) + days * vehiclesJson.impoundDailyStorageFee;
    } else if (v.status === 'stolen') {
      fee = Math.round(vehiclesJson.impoundRecoveryBaseFee * 0.6);
    }
    if (this.state.character.money < fee) {
      throw new Error(`Saldo kurang untuk biaya derek/tebus Rp ${fee.toLocaleString('id-ID')}.`);
    }
    const activeZone = (this.state.character.currentZone || 'cicalengka') as ZoneId;
    const defaultSpotByZone = intercityZonesJson.defaultParkingSpotByZone as Record<string, string>;
    const resolvedSpotId = spotId || defaultSpotByZone[activeZone] || 'alun_alun';
    const spot = this.getDealerParkingSpawn(resolvedSpotId);
    const nextMoney = this.state.character.money - fee;
    this.state.vehicles[idx] = {
      ...v,
      status: 'parked',
      parkedType: 'parking_lot',
      parkedPos: { x: spot.x, y: spot.y, z: spot.z, rotY: spot.rotY, zone: spot.zone },
      impoundReason: null,
      impoundedAtMs: null,
      impoundFine: 0,
      updatedAtMs: nowMs,
    };
    this.state.character = { ...this.state.character, money: nextMoney, updatedAt: nowMs };
    this.addTreasuryTax(fee, 'vehicle');
    this.addTx('expense', 'derek_kendaraan', fee, nextMoney, `Tebus / Derek ${v.name}`);
    this.emit();
    return { ok: true, fee, money: nextMoney, parkedPos: spot };
  }

  refuelVehicle(vehicleId: string, amount?: number) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const idx = this.state.vehicles.findIndex((v) => v.id === vehicleId);
    if (idx < 0) throw new Error('Kendaraan tidak ditemukan.');
    const v = this.state.vehicles[idx];
    const model = getVehicleModelById(v.modelId);
    if (!model) throw new Error('Model kendaraan tidak valid.');

    const needed = Math.max(0, model.tankCapacity - v.fuel);
    if (needed <= 0.05) throw new Error(model.isElectric ? 'Baterai sudah penuh.' : 'Tangki sudah penuh.');
    const reqUnits = amount && amount > 0 ? Math.min(needed, amount) : needed;
    const unitPrice = model.isElectric
      ? vehiclesJson.fuelPrices.electricPerPercent
      : vehiclesJson.fuelPrices.bensinPerUnit;
    const cost = Math.max(500, Math.round((reqUnits * unitPrice) / 100) * 100);
    if (this.state.character.money < cost) {
      throw new Error(`Uang kurang (butuh Rp ${cost.toLocaleString('id-ID')}).`);
    }
    const nowMs = Date.now();
    const nextFuel = Math.min(model.tankCapacity, Math.round((v.fuel + reqUnits) * 100) / 100);
    const nextMoney = this.state.character.money - cost;
    this.state.vehicles[idx] = { ...v, fuel: nextFuel, updatedAtMs: nowMs };
    this.state.character = { ...this.state.character, money: nextMoney, updatedAt: nowMs };
    this.state.vehicleServiceLogs = [
      {
        id: `srv_${nowMs}`,
        vehicleId,
        ownerId: this.state.character.uid,
        serviceType: model.isElectric ? ('charge' as const) : ('refuel' as const),
        providerType: 'spbu' as const,
        cost,
        details: model.isElectric ? `Isi daya +${Math.round(reqUnits)}%` : `Isi BBM +${reqUnits.toFixed(1)}L`,
        createdAtMs: nowMs,
      },
      ...this.state.vehicleServiceLogs,
    ].slice(0, 30);
    this.addTx('expense', 'spbu', cost, nextMoney, `${model.isElectric ? 'Cas EV' : 'Isi Bensin'} ${v.name}`);
    this.emit();
    return { ok: true, fuel: nextFuel, cost, money: nextMoney };
  }

  serviceVehicle(payload: {
    vehicleId: string;
    serviceType: 'repair' | 'oil_change' | 'paint' | 'accessory';
    color?: string;
    accessoryId?: string;
    businessId?: string;
  }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const idx = this.state.vehicles.findIndex((v) => v.id === payload.vehicleId);
    if (idx < 0) throw new Error('Kendaraan tidak ditemukan.');
    const v = this.state.vehicles[idx];
    const model = getVehicleModelById(v.modelId);
    if (!model) throw new Error('Model tidak valid.');

    const nowMs = Date.now();
    const condBefore = v.condition;
    let condAfter = condBefore;
    let cost = 0;
    let details = '';
    const patch: Partial<VehicleDoc> = { updatedAtMs: nowMs };

    if (payload.serviceType === 'repair') {
      const missing = Math.max(0, 100 - condBefore);
      if (missing <= 1) throw new Error('Kondisi kendaraan sudah prima.');
      cost = Math.max(
        model.serviceCostBase,
        Math.round((missing * vehiclesJson.maintenanceSettings.repairPerConditionPoint) / 500) * 500
      );
      condAfter = 100;
      patch.condition = 100;
      patch.lastMaintenanceAtMs = nowMs;
      details = 'Perbaikan penuh mesin & bodi';
    } else if (payload.serviceType === 'oil_change') {
      cost = Math.max(vehiclesJson.maintenanceSettings.oilChangeCostBase, Math.round(model.serviceCostBase * 0.7));
      condAfter = Math.min(100, condBefore + 18);
      patch.condition = condAfter;
      patch.lastMaintenanceAtMs = nowMs;
      details = 'Ganti oli & tune up ringan';
    } else if (payload.serviceType === 'paint') {
      if (!payload.color) throw new Error('Pilih warna cat.');
      cost = vehiclesJson.maintenanceSettings.repaintCost;
      patch.color = payload.color.toUpperCase();
      details = `Cat ulang ${patch.color}`;
    } else if (payload.serviceType === 'accessory') {
      const acc = vehiclesJson.accessories.find((a) => a.id === payload.accessoryId);
      if (!acc || (acc.category !== 'all' && acc.category !== model.category)) {
        throw new Error('Aksesori tidak cocok untuk kendaraan ini.');
      }
      const existing = [...(v.accessories || [])];
      if (existing.includes(acc.id)) throw new Error(`${acc.label} sudah terpasang.`);
      existing.push(acc.id);
      cost = acc.cost;
      patch.accessories = existing;
      details = `Pasang aksesori ${acc.label}`;
    }

    if (this.state.character.money < cost) {
      throw new Error(`Uang kurang (butuh Rp ${cost.toLocaleString('id-ID')}).`);
    }

    const nextMoney = this.state.character.money - cost;
    this.state.vehicles[idx] = { ...v, ...patch };
    this.state.character = { ...this.state.character, money: nextMoney, updatedAt: nowMs };
    let usingPlayerWorkshop = false;
    if (payload.businessId) {
      const bIdx = this.state.businesses.findIndex(
        (b) => b.id === payload.businessId && b.status === 'active' && b.type === 'bengkel'
      );
      if (bIdx >= 0) {
        usingPlayerWorkshop = true;
        const tax = Math.round(cost * 0.05);
        const net = cost - tax;
        const curBiz = this.state.businesses[bIdx];
        this.state.businesses[bIdx] = {
          ...curBiz,
          cash: curBiz.cash + net,
          totalRevenue: (curBiz.totalRevenue || 0) + net,
          updatedAtMs: nowMs,
        };
        this.addTreasuryTax(tax, 'business');
      }
    }
    this.state.vehicleServiceLogs = [
      {
        id: `srv_${nowMs}`,
        vehicleId: v.id,
        ownerId: this.state.character.uid,
        serviceType: payload.serviceType,
        providerType: usingPlayerWorkshop ? ('player_business' as const) : ('npc' as const),
        businessId: usingPlayerWorkshop ? payload.businessId || null : null,
        cost,
        conditionBefore: condBefore,
        conditionAfter: condAfter,
        details,
        createdAtMs: nowMs,
      },
      ...this.state.vehicleServiceLogs,
    ].slice(0, 30);
    this.addTx('expense', 'bengkel', cost, nextMoney, `${details} (${v.name})`);
    this.emit();
    return { ok: true, cost, condition: condAfter, details, money: nextMoney, updates: patch };
  }

  reportPedestrianCollision(payload: {
    targetName?: string;
    targetType?: 'npc' | 'player';
    x?: number;
    z?: number;
    zone?: string;
  }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const nowMs = Date.now();
    const fineAmount = Number((trafficJson.trafficOffenseFines as Record<string, number>).pedestrianCollision ?? 35000);
    const wallet = this.state.character.money;
    const finePaid = Math.min(wallet, fineAmount);
    const remainingFine = Math.max(0, fineAmount - finePaid);
    const nextMoney = wallet - finePaid;
    const nextWanted = Math.min(100, (this.state.character.wantedLevel || 0) + 10);
    const targetName = payload.targetName || 'Warga';

    const rec: CrimeRecordDoc = {
      id: `crm_traf_${nowMs}`,
      characterId: this.state.character.uid,
      characterName: this.state.character.name,
      offenseId: 'tabrak_pejalan',
      offenseTitle: `Menyenggol Pejalan Kaki (${targetName})`,
      severity: 2,
      atMs: nowMs,
      location: { zone: (payload.zone as ZoneId) || 'cicalengka', x: payload.x ?? 0, z: payload.z ?? -20 },
      targetType: payload.targetType === 'player' ? 'player' : 'npc',
      targetId: targetName,
      witnesses: [targetName],
      status: remainingFine > 0 ? 'wanted' : 'paid',
      fine: fineAmount,
      sentenceSec: 420,
      evidenceScore: 85,
    };

    this.state.crimeRecords = [rec, ...this.state.crimeRecords];
    if (remainingFine > 0) {
      this.state.bills = [
        {
          id: `fine_ped_${nowMs}`,
          uid: this.state.character.uid,
          billType: 'traffic_fine' as BillDoc['billType'],
          title: `Denda Lalu Lintas (${targetName})`,
          periodIndex: 1,
          baseAmount: remainingFine,
          lateFee: 0,
          totalDue: remainingFine,
          status: 'unpaid',
          dueAtMs: nowMs + 72_000_000,
        },
        ...this.state.bills,
      ];
    }

    this.state.character = {
      ...this.state.character,
      money: nextMoney,
      wantedLevel: nextWanted,
      wantedUpdatedAtMs: nowMs,
      criminalRecordCount: (this.state.character.criminalRecordCount || 0) + 1,
      reputation: Math.max(0, (this.state.character.reputation ?? 50) - 6),
      creditScore: Math.max(0, (this.state.character.creditScore ?? 65) - 3),
    };
    if (finePaid > 0) {
      this.addTreasuryTax(finePaid, 'vehicle');
      this.addTx('penalty', 'tilang_lalu_lintas', finePaid, nextMoney, `Denda menyenggol pejalan kaki (${targetName})`);
    }
    this.emit();
    return { ok: true, skipped: false, fineAmount, finePaid, remainingFine, money: nextMoney, wantedLevel: nextWanted };
  }

  enterBuilding(buildingId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    if (ch.activeTrip) throw new Error('Sedang berada dalam perjalanan kereta.');
    if (ch.activeSleep) throw new Error('Sedang tidur, bangun terlebih dahulu.');
    if (ch.drivingVehicleId || ch.passengerVehicleId) {
      throw new Error('Turun dari kendaraan sebelum masuk bangunan.');
    }

    const buildingDef = getBuildingDef(buildingId);
    if (!buildingDef) {
      throw new Error('Bangunan ini tidak memiliki interior yang bisa dimasuki.');
    }
    const currentZone = (ch.currentZone || 'cicalengka') as ZoneId;
    if (currentZone !== buildingDef.zone) {
      throw new Error(`${buildingDef.name} berada di zona ${buildingDef.zone}.`);
    }

    const gameHour = getGameClockInfo(Date.now()).hour;
    const access = checkBuildingAccess(buildingId, ch, gameHour);
    if (!access.allowed) {
      throw new Error(access.reason || `Tidak dapat masuk ke ${buildingDef.name}.`);
    }

    const isJailed = Boolean(ch.sentence?.active);
    const alreadyInsideThis =
      typeof ch.currentInteriorId === 'string' &&
      parseBaseBuildingId(ch.currentInteriorId) === buildingId;
    if (!isJailed && !alreadyInsideThis) {
      const distDoor = distance2D(
        ch.lastPosition.x,
        ch.lastPosition.z,
        buildingDef.entrance.x,
        buildingDef.entrance.z
      );
      const distCenter = distance2D(
        ch.lastPosition.x,
        ch.lastPosition.z,
        buildingDef.entrance.buildingX,
        buildingDef.entrance.buildingZ
      );
      if (Math.min(distDoor, distCenter) > buildingDef.entrance.radius + 2.5) {
        throw new Error(`Mendekatlah ke pintu masuk ${buildingDef.name}.`);
      }
    }

    const existingOut = ch.lastOutsidePosition;
    let lastOutsidePosition: { x: number; y: number; z: number; rotY: number; zone: ZoneId };
    if (ch.currentInteriorId && existingOut && typeof existingOut.x === 'number') {
      lastOutsidePosition = {
        x: existingOut.x,
        y: existingOut.y ?? 0.6,
        z: existingOut.z,
        rotY: existingOut.rotY ?? 0,
        zone: (existingOut.zone || currentZone) as ZoneId,
      };
    } else {
      const safeOut = computeSafeExteriorExitPosition({
        buildingX: buildingDef.entrance.buildingX,
        buildingZ: buildingDef.entrance.buildingZ,
        doorX: buildingDef.entrance.x,
        doorZ: buildingDef.entrance.z,
        zone: currentZone,
      });
      lastOutsidePosition = {
        x: safeOut.x,
        y: safeOut.y,
        z: safeOut.z,
        rotY: safeOut.rotY,
        zone: currentZone,
      };
    }

    const roomId = alreadyInsideThis && ch.currentInteriorId ? ch.currentInteriorId : buildingId;
    this.state.character = {
      ...ch,
      currentInteriorId: roomId,
      lastOutsidePosition,
    };
    this.emit();
    return {
      ok: true,
      buildingId,
      roomId,
      instanceIndex: 1,
      templateId: buildingDef.templateId,
      name: buildingDef.name,
      lastOutsidePosition,
    };
  }

  exitBuilding() {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const curInterior = ch.currentInteriorId;
    if (ch.sentence?.active && curInterior && parseBaseBuildingId(curInterior) === 'polsek') {
      throw new Error('Kamu sedang menjalani masa tahanan di Polsek. Bayar jaminan atau selesaikan hukuman.');
    }

    const buildingDef = curInterior ? getBuildingDef(curInterior) : null;
    const saved = ch.lastOutsidePosition;
    const restoreZone = (saved?.zone || buildingDef?.zone || ch.currentZone || 'cicalengka') as ZoneId;
    const restorePos: WorldPosition = {
      x: saved?.x ?? buildingDef?.entrance.x ?? ch.lastPosition.x,
      y: Math.max(0.5, saved?.y ?? 0.6),
      z: saved?.z ?? buildingDef?.entrance.z ?? ch.lastPosition.z,
      rotY: saved?.rotY ?? 0,
    };

    this.state.character = {
      ...ch,
      currentInteriorId: null,
      lastPosition: restorePos,
      currentZone: restoreZone,
    };
    this.emit();
    return {
      ok: true,
      zone: restoreZone,
      position: restorePos,
    };
  }

  // --- Step 4: Username, Pencarian Pemain, Pertemanan & Blokir ---

  setSocialDirectoryForTest(peers: SocialPeerEntry[]) {
    const ownEntry = this.state.character?.username
      ? [
          {
            uid: this.state.character.uid,
            username: this.state.character.username,
            characterName: this.state.character.name,
          },
        ]
      : [];
    this.state.socialDirectory = [...ownEntry, ...peers.filter((p) => p.uid !== this.state.character?.uid)];
    this.emit();
  }

  injectIncomingFriendRequestForTest(fromPeer: { uid: string; name: string; username?: string }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const nowMs = Date.now();
    const pairId = buildFriendPairId(this.state.character.uid, fromPeer.uid);
    const req: FriendRequestDoc = {
      id: pairId,
      uids:
        this.state.character.uid < fromPeer.uid
          ? [this.state.character.uid, fromPeer.uid]
          : [fromPeer.uid, this.state.character.uid],
      fromUid: fromPeer.uid,
      fromName: fromPeer.name,
      fromUsername: fromPeer.username || '',
      toUid: this.state.character.uid,
      toName: this.state.character.name,
      toUsername: this.state.character.username || '',
      status: 'pending',
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };
    this.state.friendRequests = [
      req,
      ...this.state.friendRequests.filter((r) => r.id !== pairId),
    ];
    this.emit();
    return req;
  }

  claimUsername(rawUsername: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const checked = validateUsernameFormat(rawUsername, socialJson);
    if (!checked.ok) {
      throw new Error(checked.error);
    }

    const ch = this.state.character;
    const nowMs = Date.now();
    const currentUsername = (ch.username || '').trim().toLowerCase();

    if (currentUsername === checked.username) {
      return {
        ok: true,
        username: checked.username,
        unchanged: true,
        usernameUpdatedAtMs: Number(ch.usernameUpdatedAtMs || nowMs),
      };
    }

    if (currentUsername) {
      const remaining = computeUsernameCooldownRemainingMs(ch.usernameUpdatedAtMs, nowMs, socialJson);
      if (remaining > 0) {
        const hours = Math.max(1, Math.ceil(remaining / 3_600_000));
        throw new Error(`Username baru bisa diganti lagi dalam sekitar ${hours} jam.`);
      }
    }

    if (this.state.socialDirectory.some((p) => p.username === checked.username && p.uid !== ch.uid)) {
      throw new Error(`Username @${checked.username} sudah dipakai pemain lain.`);
    }

    const nextDir = this.state.socialDirectory.filter((p) => p.uid !== ch.uid);
    nextDir.unshift({ uid: ch.uid, username: checked.username, characterName: ch.name });

    this.state.socialDirectory = nextDir;
    this.state.character = {
      ...ch,
      username: checked.username,
      usernameUpdatedAtMs: nowMs,
      updatedAt: nowMs,
    };
    this.emit();

    return {
      ok: true,
      username: checked.username,
      unchanged: false,
      usernameUpdatedAtMs: nowMs,
    };
  }

  syncDiscoveredPeers(peers: Array<{ uid: string; name?: string; username?: string }>) {
    if (!peers.length) return;
    const selfUid = this.state.character?.uid;
    let changed = false;
    const map = new Map<string, SocialPeerEntry>(
      this.state.socialDirectory.map((p) => [p.uid, p])
    );

    for (const peer of peers) {
      const uid = String(peer.uid || '').trim();
      if (!uid || uid === selfUid) continue;
      const cleanName = String(peer.name || '').trim();
      const cleanUname = peer.username ? normalizeUsername(peer.username) : '';
      const existing = map.get(uid);
      if (!existing) {
        map.set(uid, {
          uid,
          username: cleanUname,
          characterName: cleanName || 'Warga',
        });
        changed = true;
      } else {
        const nextName =
          cleanName && (!existing.characterName || existing.characterName === 'Warga')
            ? cleanName
            : existing.characterName;
        const nextUname = existing.username || cleanUname;
        if (nextName !== existing.characterName || nextUname !== existing.username) {
          map.set(uid, { ...existing, characterName: nextName, username: nextUname });
          changed = true;
        }
      }
    }

    if (changed) {
      this.state.socialDirectory = Array.from(map.values());
    }
  }

  searchPlayers(queryText: string): { ok: true; results: UsernameLookupResult[] } {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const rawLower = String(queryText || '').trim().replace(/^@+/, '').toLowerCase();
    const clean = normalizeUsername(queryText);
    const compactLen = rawLower.replace(/\s+/g, '').length;
    if (compactLen < 2 && clean.length < 2) {
      throw new Error('Ketik minimal 2 huruf/angka untuk mencari username.');
    }

    const selfUid = this.state.character.uid;
    const blockedSet = new Set(this.state.blockedPlayers.map((b) => b.targetUid));
    const scored = this.state.socialDirectory
      .map((p) => {
        if (
          p.uid === selfUid ||
          blockedSet.has(p.uid) ||
          p.blockedByTarget ||
          p.socialPrivacy?.searchable === false
        ) {
          return null;
        }
        const uname = (p.username || '').toLowerCase();
        const cname = (p.characterName || '').toLowerCase();
        let score = 99;
        if (clean && uname === clean) {
          score = 0;
        } else if (clean && uname.startsWith(clean)) {
          score = 1;
        } else if (rawLower && cname.startsWith(rawLower)) {
          score = 2;
        } else if (
          (clean && uname.includes(clean)) ||
          (rawLower && uname.includes(rawLower)) ||
          (rawLower && cname.includes(rawLower))
        ) {
          score = 3;
        } else {
          return null;
        }
        return {
          uid: p.uid,
          username: p.username,
          characterName: p.characterName,
          score,
        };
      })
      .filter((item): item is UsernameLookupResult & { score: number } => item !== null)
      .sort((a, b) => a.score - b.score || a.characterName.localeCompare(b.characterName))
      .slice(0, socialJson.maxSearchResults)
      .map(({ uid, username, characterName }) => ({ uid, username, characterName }));

    return { ok: true, results: scored };
  }

  sendFriendRequest(payload: { targetUid?: string; targetUsername?: string; targetName?: string }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();

    let targetEntry: SocialPeerEntry | undefined;
    if (payload.targetUsername) {
      const cleanUname = normalizeUsername(payload.targetUsername);
      targetEntry = this.state.socialDirectory.find((p) => p.username === cleanUname);
      if (!targetEntry) {
        throw new Error(`Pemain @${cleanUname} tidak ditemukan.`);
      }
    } else if (payload.targetUid) {
      targetEntry =
        this.state.socialDirectory.find((p) => p.uid === payload.targetUid) || {
          uid: payload.targetUid,
          username: '',
          characterName: payload.targetName || 'Warga',
        };
    }

    if (!targetEntry || !targetEntry.uid || targetEntry.uid === ch.uid) {
      throw new Error('Target teman tidak valid.');
    }

    if (
      this.state.blockedPlayers.some((b) => b.targetUid === targetEntry!.uid) ||
      targetEntry.blockedByTarget
    ) {
      throw new Error('Tidak dapat mengirim permintaan teman karena ada status blokir.');
    }

    if (this.state.friends.some((f) => f.friendUid === targetEntry!.uid)) {
      throw new Error('Pemain tersebut sudah ada di daftar teman Anda.');
    }

    if (this.state.friends.length >= socialJson.maxFriends) {
      throw new Error(`Daftar teman Anda sudah mencapai batas maksimal (${socialJson.maxFriends}).`);
    }

    const pairId = buildFriendPairId(ch.uid, targetEntry.uid);
    const existingReq = this.state.friendRequests.find((r) => r.id === pairId);

    if (existingReq && existingReq.status === 'pending') {
      if (existingReq.fromUid === ch.uid) {
        throw new Error('Permintaan teman sudah dikirim dan masih menunggu konfirmasi.');
      }
      // Reverse pending request -> auto-accept cleanly
      this.state.friendRequests = this.state.friendRequests.map((r) =>
        r.id === pairId ? { ...r, status: 'accepted' as const, updatedAtMs: nowMs } : r
      );
      this.state.friends = [
        {
          friendUid: targetEntry.uid,
          friendName: targetEntry.characterName,
          friendUsername: targetEntry.username,
          sinceMs: nowMs,
          updatedAtMs: nowMs,
        },
        ...this.state.friends,
      ];
      this.emit();
      return {
        ok: true,
        requestId: pairId,
        status: 'accepted' as const,
        targetUid: targetEntry.uid,
        targetName: targetEntry.characterName,
      };
    }

    if (targetEntry.socialPrivacy?.allowFriendRequests === 'none') {
      throw new Error('Pemain tersebut sedang menonaktifkan permintaan teman baru.');
    }

    const pendingSentCount = this.state.friendRequests.filter(
      (r) => r.fromUid === ch.uid && r.status === 'pending'
    ).length;
    if (pendingSentCount >= socialJson.maxPendingFriendRequests) {
      throw new Error(
        `Terlalu banyak permintaan teman tertunda (maks ${socialJson.maxPendingFriendRequests}).`
      );
    }

    if (
      existingReq &&
      nowMs - Number(existingReq.updatedAtMs || 0) < socialJson.friendRequestCooldownMs
    ) {
      throw new Error('Tunggu beberapa detik sebelum mengirim ulang.');
    }

    const nextReq: FriendRequestDoc = {
      id: pairId,
      uids: ch.uid < targetEntry.uid ? [ch.uid, targetEntry.uid] : [targetEntry.uid, ch.uid],
      fromUid: ch.uid,
      fromName: ch.name,
      fromUsername: ch.username || '',
      toUid: targetEntry.uid,
      toName: targetEntry.characterName,
      toUsername: targetEntry.username,
      status: 'pending',
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };

    this.state.friendRequests = [
      nextReq,
      ...this.state.friendRequests.filter((r) => r.id !== pairId),
    ];
    this.emit();

    return {
      ok: true,
      requestId: pairId,
      status: 'pending' as const,
      targetUid: targetEntry.uid,
      targetName: targetEntry.characterName,
    };
  }

  respondFriendRequest(requestId: string, accept: boolean) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    const req = this.state.friendRequests.find((r) => r.id === requestId);
    if (!req) throw new Error('Permintaan teman tidak ditemukan.');
    if (req.fromUid !== ch.uid && req.toUid !== ch.uid) {
      throw new Error('Anda bukan pihak dalam permintaan ini.');
    }
    if (req.status !== 'pending') {
      throw new Error('Permintaan teman sudah diproses sebelumnya.');
    }

    if (!accept) {
      const nextStatus: 'cancelled' | 'rejected' = req.fromUid === ch.uid ? 'cancelled' : 'rejected';
      this.state.friendRequests = this.state.friendRequests.map((r) =>
        r.id === requestId ? { ...r, status: nextStatus, updatedAtMs: nowMs } : r
      );
      this.emit();
      return { ok: true, requestId, status: nextStatus };
    }

    if (req.toUid !== ch.uid) {
      throw new Error('Hanya penerima permintaan yang dapat menyetujui.');
    }
    if (this.state.friends.length >= socialJson.maxFriends) {
      throw new Error(`Daftar teman Anda sudah mencapai batas maksimal (${socialJson.maxFriends}).`);
    }

    const peer = this.state.socialDirectory.find((p) => p.uid === req.fromUid);
    if (this.state.blockedPlayers.some((b) => b.targetUid === req.fromUid) || peer?.blockedByTarget) {
      throw new Error('Tidak dapat berteman karena ada status blokir.');
    }

    this.state.friendRequests = this.state.friendRequests.map((r) =>
      r.id === requestId ? { ...r, status: 'accepted' as const, updatedAtMs: nowMs } : r
    );
    if (!this.state.friends.some((f) => f.friendUid === req.fromUid)) {
      this.state.friends = [
        {
          friendUid: req.fromUid,
          friendName: req.fromName,
          friendUsername: req.fromUsername || '',
          sinceMs: nowMs,
          updatedAtMs: nowMs,
        },
        ...this.state.friends,
      ];
    }
    this.emit();
    return { ok: true, requestId, status: 'accepted' as const, friendUid: req.fromUid };
  }

  removeFriend(friendUid: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const pairId = buildFriendPairId(this.state.character.uid, friendUid);
    this.state.friends = this.state.friends.filter((f) => f.friendUid !== friendUid);
    this.state.friendRequests = this.state.friendRequests.filter((r) => r.id !== pairId);
    this.emit();
    return { ok: true, friendUid };
  }

  toggleBlockPlayer(targetUid: string, targetName: string, block: boolean) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    if (!targetUid || targetUid === this.state.character.uid) {
      throw new Error('Target pemain tidak valid.');
    }
    const pairId = buildFriendPairId(this.state.character.uid, targetUid);
    if (block) {
      if (!this.state.blockedPlayers.some((b) => b.targetUid === targetUid)) {
        this.state.blockedPlayers = [
          {
            targetUid,
            targetName: targetName || 'Warga',
            createdAtMs: Date.now(),
          },
          ...this.state.blockedPlayers,
        ];
      }
      this.state.friends = this.state.friends.filter((f) => f.friendUid !== targetUid);
      this.state.friendRequests = this.state.friendRequests.filter((r) => r.id !== pairId);
    } else {
      this.state.blockedPlayers = this.state.blockedPlayers.filter((b) => b.targetUid !== targetUid);
    }
    this.emit();
    return { ok: true, targetUid, blocked: block };
  }

  sendDirectMessage(payload: { targetUid: string; targetName?: string; text: string; clientMsgId?: string }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const targetUid = payload.targetUid?.trim();
    if (!targetUid || targetUid === ch.uid) {
      throw new Error('Penerima pesan tidak valid.');
    }

    const peer = this.state.socialDirectory.find((p) => p.uid === targetUid);
    const friend = this.state.friends.find((f) => f.friendUid === targetUid);
    if (
      this.state.blockedPlayers.some((b) => b.targetUid === targetUid) ||
      peer?.blockedByTarget
    ) {
      throw new Error('Tidak dapat mengirim pesan karena ada status blokir.');
    }

    if (peer?.socialPrivacy?.allowDmFrom === 'friends' && !friend) {
      throw new Error('Pemain ini hanya menerima pesan pribadi dari teman.');
    }

    const cleanText = sanitizeSocialMessage(payload.text, socialJson.dmMaxMessageLength);
    const threadId = buildDmThreadId(ch.uid, targetUid);
    const existingList = this.state.dmMessages[threadId] || [];
    if (
      payload.clientMsgId &&
      existingList.some((m) => m.senderUid === ch.uid && m.clientMsgId === payload.clientMsgId)
    ) {
      return { ok: true, deduped: true, threadId, text: cleanText, clientMsgId: payload.clientMsgId };
    }

    const nowMs = Date.now();
    const targetName = friend?.friendName || peer?.characterName || payload.targetName?.trim() || 'Warga';
    const targetUsername = friend?.friendUsername || peer?.username || '';
    const prevThread = this.state.dmThreads.find((t) => t.id === threadId);

    const nextThread: DmThreadDoc = {
      id: threadId,
      memberUids: ch.uid < targetUid ? [ch.uid, targetUid] : [targetUid, ch.uid],
      memberMeta: {
        ...(prevThread?.memberMeta || {}),
        [ch.uid]: { name: ch.name, username: ch.username || '' },
        [targetUid]: { name: targetName, username: targetUsername },
      },
      lastMessageText: cleanText.slice(0, 160),
      lastSenderUid: ch.uid,
      lastMessageAtMs: nowMs,
      unreadCounts: {
        [ch.uid]: 0,
        [targetUid]: Number(prevThread?.unreadCounts?.[targetUid] || 0) + 1,
      },
      createdAtMs: prevThread?.createdAtMs || nowMs,
      updatedAtMs: nowMs,
    };

    const msgId = payload.clientMsgId
      ? `dm_${ch.uid}_${payload.clientMsgId}`
      : `dm_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
    const nextMsg: DmMessageDoc = {
      id: msgId,
      threadId,
      senderUid: ch.uid,
      senderName: ch.name,
      senderUsername: ch.username || '',
      text: cleanText,
      ...(payload.clientMsgId ? { clientMsgId: payload.clientMsgId } : {}),
      createdAtMs: nowMs,
    };

    this.state.dmThreads = [
      nextThread,
      ...this.state.dmThreads.filter((t) => t.id !== threadId),
    ];
    this.state.dmMessages = {
      ...this.state.dmMessages,
      [threadId]: [...existingList, nextMsg].slice(-socialJson.dmMessagesLimit),
    };
    this.emit();
    return { ok: true, threadId, messageId: msgId, text: cleanText, createdAtMs: nowMs };
  }

  simulateIncomingDm(
    fromPeer: { uid: string; name: string; username?: string },
    text: string
  ) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const cleanText = sanitizeSocialMessage(text, socialJson.dmMaxMessageLength);
    const threadId = buildDmThreadId(ch.uid, fromPeer.uid);
    const nowMs = Date.now();
    const prevThread = this.state.dmThreads.find((t) => t.id === threadId);
    const existingList = this.state.dmMessages[threadId] || [];

    const nextThread: DmThreadDoc = {
      id: threadId,
      memberUids: ch.uid < fromPeer.uid ? [ch.uid, fromPeer.uid] : [fromPeer.uid, ch.uid],
      memberMeta: {
        ...(prevThread?.memberMeta || {}),
        [ch.uid]: { name: ch.name, username: ch.username || '' },
        [fromPeer.uid]: { name: fromPeer.name, username: fromPeer.username || '' },
      },
      lastMessageText: cleanText.slice(0, 160),
      lastSenderUid: fromPeer.uid,
      lastMessageAtMs: nowMs,
      unreadCounts: {
        [ch.uid]: Number(prevThread?.unreadCounts?.[ch.uid] || 0) + 1,
        [fromPeer.uid]: 0,
      },
      createdAtMs: prevThread?.createdAtMs || nowMs,
      updatedAtMs: nowMs,
    };

    const nextMsg: DmMessageDoc = {
      id: `dm_in_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      threadId,
      senderUid: fromPeer.uid,
      senderName: fromPeer.name,
      senderUsername: fromPeer.username || '',
      text: cleanText,
      createdAtMs: nowMs,
    };

    this.state.dmThreads = [
      nextThread,
      ...this.state.dmThreads.filter((t) => t.id !== threadId),
    ];
    this.state.dmMessages = {
      ...this.state.dmMessages,
      [threadId]: [...existingList, nextMsg].slice(-socialJson.dmMessagesLimit),
    };
    this.emit();
    return nextMsg;
  }

  createGroup(payload: { name: string; memberUids?: string[] }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const validated = validateGroupName(payload.name, socialJson);
    if (!validated.ok) throw new Error(validated.error);

    if (this.state.groups.length >= socialJson.maxGroupsPerPlayer) {
      throw new Error(`Anda sudah mencapai batas maksimal ${socialJson.maxGroupsPerPlayer} grup.`);
    }

    const inviteUids = Array.from(
      new Set((payload.memberUids || []).map((x) => x.trim()).filter((x) => x && x !== ch.uid))
    );
    if (inviteUids.length + 1 > socialJson.maxGroupMembers) {
      throw new Error(`Maksimal ${socialJson.maxGroupMembers} anggota per grup.`);
    }

    const invites = inviteUids.map((mUid) => {
      const fr = this.state.friends.find((f) => f.friendUid === mUid);
      const peer = this.state.socialDirectory.find((p) => p.uid === mUid);
      if (!fr) {
        throw new Error('Hanya teman yang dapat langsung ditambahkan ke grup baru.');
      }
      if (this.state.blockedPlayers.some((b) => b.targetUid === mUid) || peer?.blockedByTarget) {
        throw new Error('Tidak dapat mengundang pemain yang diblokir.');
      }
      return {
        uid: mUid,
        name: fr.friendName || peer?.characterName || 'Warga',
        username: fr.friendUsername || peer?.username || '',
      };
    });

    const nowMs = Date.now();
    const groupId = `grp_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
    const initText = `Grup "${validated.name}" dibuat oleh ${ch.name}.`;
    const memberCount = 1 + invites.length;

    const newGroup: GroupChatDoc = {
      id: groupId,
      name: validated.name,
      ownerUid: ch.uid,
      memberCount,
      lastMessageText: initText,
      lastSenderUid: ch.uid,
      lastSenderName: ch.name,
      lastMessageAtMs: nowMs,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };

    const members: GroupMemberDoc[] = [
      {
        groupId,
        groupName: validated.name,
        ownerUid: ch.uid,
        memberCount,
        uid: ch.uid,
        name: ch.name,
        username: ch.username || '',
        role: 'owner',
        joinedAtMs: nowMs,
        unreadCount: 0,
        lastReadAtMs: nowMs,
        lastMessageText: initText,
        lastSenderUid: ch.uid,
        lastSenderName: ch.name,
        lastMessageAtMs: nowMs,
      },
      ...invites.map((m) => ({
        groupId,
        groupName: validated.name,
        ownerUid: ch.uid,
        memberCount,
        uid: m.uid,
        name: m.name,
        username: m.username,
        role: 'member' as const,
        joinedAtMs: nowMs,
        unreadCount: 1,
        lastReadAtMs: 0,
        lastMessageText: initText,
        lastSenderUid: ch.uid,
        lastSenderName: ch.name,
        lastMessageAtMs: nowMs,
      })),
    ];

    const initMsg: GroupMessageDoc = {
      id: `gmsg_${nowMs}`,
      groupId,
      senderUid: ch.uid,
      senderName: ch.name,
      senderUsername: ch.username || '',
      text: initText,
      isSystem: true,
      createdAtMs: nowMs,
    };

    this.state.groups = [newGroup, ...this.state.groups];
    this.state.groupMembers = { ...this.state.groupMembers, [groupId]: members };
    this.state.groupMessages = { ...this.state.groupMessages, [groupId]: [initMsg] };
    this.emit();
    return { ok: true, groupId, name: validated.name, memberCount };
  }

  manageGroupMember(payload: {
    groupId: string;
    action: 'add' | 'remove' | 'leave';
    targetUid?: string;
  }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const group = this.state.groups.find((g) => g.id === payload.groupId);
    if (!group) throw new Error('Grup tidak ditemukan.');
    const members = this.state.groupMembers[payload.groupId] || [];
    if (!members.some((m) => m.uid === ch.uid)) {
      throw new Error('Anda bukan anggota grup ini.');
    }

    const nowMs = Date.now();
    if (payload.action === 'leave') {
      const remaining = members.filter((m) => m.uid !== ch.uid);
      if (remaining.length === 0) {
        this.state.groups = this.state.groups.filter((g) => g.id !== payload.groupId);
        const nextMembers = { ...this.state.groupMembers };
        delete nextMembers[payload.groupId];
        this.state.groupMembers = nextMembers;
        const nextMsgs = { ...this.state.groupMessages };
        delete nextMsgs[payload.groupId];
        this.state.groupMessages = nextMsgs;
        this.emit();
        return { ok: true, groupId: payload.groupId, action: 'leave' as const, disbanded: true };
      }

      const nextOwnerUid = group.ownerUid === ch.uid ? remaining[0].uid : group.ownerUid;
      const nextCount = remaining.length;
      const updatedRemaining = remaining.map((m) => ({
        ...m,
        ownerUid: nextOwnerUid,
        memberCount: nextCount,
        role: m.uid === nextOwnerUid ? ('owner' as const) : ('member' as const),
      }));
      this.state.groups = this.state.groups.map((g) =>
        g.id === payload.groupId
          ? { ...g, ownerUid: nextOwnerUid, memberCount: nextCount, updatedAtMs: nowMs }
          : g
      );
      this.state.groupMembers = { ...this.state.groupMembers, [payload.groupId]: updatedRemaining };
      this.emit();
      return {
        ok: true,
        groupId: payload.groupId,
        action: 'leave' as const,
        disbanded: false,
        memberCount: nextCount,
      };
    }

    const targetUid = payload.targetUid?.trim() || '';
    if (!targetUid || targetUid === ch.uid) {
      throw new Error('Target anggota tidak valid.');
    }

    if (payload.action === 'add') {
      if (members.length >= socialJson.maxGroupMembers) {
        throw new Error(`Grup sudah penuh (maks ${socialJson.maxGroupMembers} anggota).`);
      }
      if (members.some((m) => m.uid === targetUid)) {
        throw new Error('Pemain sudah tergabung di grup ini.');
      }
      const fr = this.state.friends.find((f) => f.friendUid === targetUid);
      const peer = this.state.socialDirectory.find((p) => p.uid === targetUid);
      if (!fr) {
        throw new Error('Hanya teman Anda yang bisa ditambahkan ke grup.');
      }
      if (this.state.blockedPlayers.some((b) => b.targetUid === targetUid) || peer?.blockedByTarget) {
        throw new Error('Tidak dapat menambah pemain yang diblokir.');
      }
      const nextCount = members.length + 1;
      const nextMembers: GroupMemberDoc[] = [
        ...members.map((m) => ({ ...m, memberCount: nextCount })),
        {
          groupId: payload.groupId,
          groupName: group.name,
          ownerUid: group.ownerUid,
          memberCount: nextCount,
          uid: targetUid,
          name: fr.friendName || peer?.characterName || 'Warga',
          username: fr.friendUsername || peer?.username || '',
          role: 'member',
          joinedAtMs: nowMs,
          unreadCount: 0,
          lastReadAtMs: nowMs,
          lastMessageText: group.lastMessageText,
          lastSenderUid: group.lastSenderUid,
          lastSenderName: group.lastSenderName,
          lastMessageAtMs: group.lastMessageAtMs,
        },
      ];
      this.state.groups = this.state.groups.map((g) =>
        g.id === payload.groupId ? { ...g, memberCount: nextCount, updatedAtMs: nowMs } : g
      );
      this.state.groupMembers = { ...this.state.groupMembers, [payload.groupId]: nextMembers };
      this.emit();
      return {
        ok: true,
        groupId: payload.groupId,
        action: 'add' as const,
        targetUid,
        memberCount: nextCount,
      };
    }

    // remove
    if (group.ownerUid !== ch.uid) {
      throw new Error('Hanya pembuat grup yang dapat mengeluarkan anggota.');
    }
    if (!members.some((m) => m.uid === targetUid)) {
      throw new Error('Anggota tidak ditemukan di grup ini.');
    }
    const remaining = members.filter((m) => m.uid !== targetUid);
    const nextCount = remaining.length;
    this.state.groups = this.state.groups.map((g) =>
      g.id === payload.groupId ? { ...g, memberCount: nextCount, updatedAtMs: nowMs } : g
    );
    this.state.groupMembers = {
      ...this.state.groupMembers,
      [payload.groupId]: remaining.map((m) => ({ ...m, memberCount: nextCount })),
    };
    this.emit();
    return {
      ok: true,
      groupId: payload.groupId,
      action: 'remove' as const,
      targetUid,
      memberCount: nextCount,
    };
  }

  sendGroupMessage(payload: { groupId: string; text: string; clientMsgId?: string }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const group = this.state.groups.find((g) => g.id === payload.groupId);
    if (!group) throw new Error('Grup tidak ditemukan.');
    const members = this.state.groupMembers[payload.groupId] || [];
    if (!members.some((m) => m.uid === ch.uid)) {
      throw new Error('Anda bukan anggota grup ini.');
    }

    const cleanText = sanitizeSocialMessage(payload.text, socialJson.groupMaxMessageLength);
    const existingMsgs = this.state.groupMessages[payload.groupId] || [];
    if (
      payload.clientMsgId &&
      existingMsgs.some((m) => m.senderUid === ch.uid && m.clientMsgId === payload.clientMsgId)
    ) {
      return {
        ok: true,
        deduped: true,
        groupId: payload.groupId,
        text: cleanText,
        clientMsgId: payload.clientMsgId,
      };
    }

    const nowMs = Date.now();
    const preview = cleanText.slice(0, 160);
    const msgId = payload.clientMsgId
      ? `grp_${ch.uid}_${payload.clientMsgId}`
      : `gmsg_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
    const nextMsg: GroupMessageDoc = {
      id: msgId,
      groupId: payload.groupId,
      senderUid: ch.uid,
      senderName: ch.name,
      senderUsername: ch.username || '',
      text: cleanText,
      ...(payload.clientMsgId ? { clientMsgId: payload.clientMsgId } : {}),
      createdAtMs: nowMs,
    };

    this.state.groups = this.state.groups.map((g) =>
      g.id === payload.groupId
        ? {
            ...g,
            lastMessageText: preview,
            lastSenderUid: ch.uid,
            lastSenderName: ch.name,
            lastMessageAtMs: nowMs,
            updatedAtMs: nowMs,
          }
        : g
    );
    this.state.groupMembers = {
      ...this.state.groupMembers,
      [payload.groupId]: members.map((m) => ({
        ...m,
        lastMessageText: preview,
        lastSenderUid: ch.uid,
        lastSenderName: ch.name,
        lastMessageAtMs: nowMs,
        unreadCount: m.uid === ch.uid ? 0 : m.unreadCount + 1,
        lastReadAtMs: m.uid === ch.uid ? nowMs : m.lastReadAtMs,
      })),
    };
    this.state.groupMessages = {
      ...this.state.groupMessages,
      [payload.groupId]: [...existingMsgs, nextMsg].slice(-socialJson.dmMessagesLimit),
    };
    this.emit();
    return { ok: true, groupId: payload.groupId, messageId: msgId, text: cleanText, createdAtMs: nowMs };
  }

  simulateIncomingGroupMessage(
    groupId: string,
    fromPeer: { uid: string; name: string; username?: string },
    text: string
  ) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const members = this.state.groupMembers[groupId] || [];
    const cleanText = sanitizeSocialMessage(text, socialJson.groupMaxMessageLength);
    const nowMs = Date.now();
    const preview = cleanText.slice(0, 160);
    const nextMsg: GroupMessageDoc = {
      id: `gmsg_in_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      groupId,
      senderUid: fromPeer.uid,
      senderName: fromPeer.name,
      senderUsername: fromPeer.username || '',
      text: cleanText,
      createdAtMs: nowMs,
    };
    this.state.groups = this.state.groups.map((g) =>
      g.id === groupId
        ? {
            ...g,
            lastMessageText: preview,
            lastSenderUid: fromPeer.uid,
            lastSenderName: fromPeer.name,
            lastMessageAtMs: nowMs,
            updatedAtMs: nowMs,
          }
        : g
    );
    this.state.groupMembers = {
      ...this.state.groupMembers,
      [groupId]: members.map((m) => ({
        ...m,
        lastMessageText: preview,
        lastSenderUid: fromPeer.uid,
        lastSenderName: fromPeer.name,
        lastMessageAtMs: nowMs,
        unreadCount: m.uid === ch.uid ? m.unreadCount + 1 : m.unreadCount,
      })),
    };
    this.state.groupMessages = {
      ...this.state.groupMessages,
      [groupId]: [...(this.state.groupMessages[groupId] || []), nextMsg].slice(
        -socialJson.dmMessagesLimit
      ),
    };
    this.emit();
    return nextMsg;
  }

  markChatRead(kind: 'dm' | 'group', targetId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();

    if (kind === 'dm') {
      this.state.dmThreads = this.state.dmThreads.map((t) =>
        t.id === targetId
          ? {
              ...t,
              unreadCounts: {
                ...t.unreadCounts,
                [ch.uid]: 0,
              },
            }
          : t
      );
      this.emit();
      return { ok: true, kind, targetId };
    }

    const members = this.state.groupMembers[targetId];
    if (members) {
      this.state.groupMembers = {
        ...this.state.groupMembers,
        [targetId]: members.map((m) =>
          m.uid === ch.uid ? { ...m, unreadCount: 0, lastReadAtMs: nowMs } : m
        ),
      };
      this.emit();
    }
    return { ok: true, kind, targetId };
  }

  setTypingState(roomId: string, active: boolean, actor?: { uid: string; name: string }) {
    const ch = this.state.character;
    const uid = actor?.uid || ch?.uid;
    const name = actor?.name || ch?.name || 'Warga';
    if (!uid || !roomId) return;

    const currentRoom = { ...(this.state.typingByRoom[roomId] || {}) };
    if (active) {
      currentRoom[uid] = { uid, name, atMs: Date.now() };
    } else {
      delete currentRoom[uid];
    }
    this.state.typingByRoom = {
      ...this.state.typingByRoom,
      [roomId]: currentRoom,
    };
    this.emit();
  }

  updateSocialPrivacy(patch: Partial<import('../types/game').SocialPrivacySettings>) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const cur = normalizeSocialPrivacy(this.state.character.socialPrivacy);
    const nextPrivacy: import('../types/game').SocialPrivacySettings = normalizeSocialPrivacy(
      { ...cur, ...patch },
      cur
    );
    this.state.character = {
      ...this.state.character,
      socialPrivacy: nextPrivacy,
      updatedAt: Date.now(),
    };
    this.emit();
    return { ok: true, socialPrivacy: nextPrivacy };
  }

  // --- Step 6: Ekonomi P2P (Transfer, Tagihan, Patungan, Hadiah, Trade Escrow) ---

  private assertNotJailedSim(nowMs: number) {
    const s = this.state.sentence;
    const cs = this.state.character?.sentence;
    const jailed =
      Boolean(s && s.status === 'serving' && Number(s.endAtMs || 0) > nowMs) ||
      Boolean(cs?.active && Number(cs.endAtMs ?? cs.endsAtMs ?? 0) > nowMs);
    if (jailed) {
      throw new Error('Kamu sedang menjalani masa tahanan Polsek dan tidak dapat bertransaksi P2P.');
    }
  }

  private assertP2pCooldownSim(nowMs: number) {
    const lastAt = Number(this.state.character?.p2pLastActionAtMs || 0);
    if (lastAt > 0 && nowMs - lastAt < P2P_CONFIG.cooldownMs) {
      throw new Error('Terlalu cepat. Tunggu sebentar sebelum transaksi berikutnya.');
    }
  }

  private assertNotP2pRestrictedSim(nowMs: number) {
    const untilMs = Number(this.state.character?.p2pRestrictedUntilMs || 0);
    if (untilMs > nowMs) {
      const waitSec = Math.max(1, Math.ceil((untilMs - nowMs) / 1000));
      const reason = this.state.character?.p2pRestrictionReason
        ? ` (${this.state.character.p2pRestrictionReason})`
        : '';
      throw new Error(`Akun dibatasi sementara untuk transaksi P2P${reason}. Tunggu ${waitSec} detik.`);
    }
  }

  private recordPairActivitySim(fromUid: string, toUid: string, amount: number, kind: string, nowMs: number) {
    const pairKey = buildPairKey(fromUid, toUid);
    const existing = this.state.pairActivitySamples[pairKey] || [];
    const evalRes = evaluatePairFarmingRisk(
      existing,
      { fromUid, toUid, amount: Math.max(0, Math.round(amount)), atMs: nowMs, kind },
      P2P_CONFIG
    );
    if (evalRes.flagged) {
      const restrictedUntil = evalRes.shouldThrottle
        ? nowMs + P2P_CONFIG.antiAbuse.autoThrottleCooldownMs
        : null;
      const mappedFlagType: P2pAbuseFlagDoc['flagType'] =
        evalRes.reason === 'closed_loop_farming'
          ? 'round_trip_farming'
          : evalRes.reason === 'excessive_pair_volume'
            ? 'pair_volume'
            : 'pair_frequency';
      const flag: P2pAbuseFlagDoc = {
        id: `flg_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
        uids: [fromUid, toUid].sort(),
        targetUid: fromUid,
        flagType: mappedFlagType,
        severity: evalRes.shouldThrottle ? 'throttled' : 'warning',
        details: evalRes.detail || 'Anomali sirkulasi P2P antar pasangan.',
        restrictedUntilMs: restrictedUntil,
        createdAtMs: nowMs,
      };
      this.state.p2pAbuseFlags = [flag, ...this.state.p2pAbuseFlags];
      if (evalRes.shouldThrottle && this.state.character && this.state.character.uid === fromUid) {
        this.state.character = {
          ...this.state.character,
          p2pRestrictedUntilMs: restrictedUntil ?? undefined,
          p2pRestrictionReason: evalRes.detail || undefined,
          p2pAbuseFlagCount: (this.state.character.p2pAbuseFlagCount || 0) + 1,
        };
      }
      this.emit();
    }
    if (evalRes.shouldThrottle) {
      throw new Error(evalRes.detail || 'Aktivitas P2P dengan pemain ini terlalu padat.');
    }
    this.state.pairActivitySamples = {
      ...this.state.pairActivitySamples,
      [pairKey]: evalRes.nextSamples.slice(-40),
    };
  }

  private getP2pDailyTracker(nowMs: number) {
    const dayKey = getWibDayKey(nowMs);
    const raw = this.state.character?.p2pDailyTracker;
    if (!raw || raw.dayKey !== dayKey) {
      return { dayKey, transferTotal: 0, giftCount: 0 };
    }
    return {
      dayKey,
      transferTotal: Math.max(0, Number(raw.transferTotal || 0)),
      giftCount: Math.max(0, Number(raw.giftCount || 0)),
    };
  }

  private resolveP2pPeer(targetUid?: string, targetUsername?: string): SocialPeerEntry {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    let peer: SocialPeerEntry | undefined;
    if (targetUsername) {
      const clean = normalizeUsername(targetUsername);
      peer = this.state.socialDirectory.find((p) => p.username === clean);
      if (!peer) throw new Error(`Pemain @${clean} tidak ditemukan.`);
    } else if (targetUid) {
      const cleanUid = targetUid.trim();
      peer = this.state.socialDirectory.find((p) => p.uid === cleanUid);
      if (!peer) {
        const friend = this.state.friends.find((f) => f.friendUid === cleanUid);
        if (friend) {
          peer = {
            uid: friend.friendUid,
            username: friend.friendUsername || '',
            characterName: friend.friendName,
            money: 500_000,
            bankBalance: 500_000,
            inventory: [],
          };
          this.state.socialDirectory = [...this.state.socialDirectory, peer];
        } else {
          throw new Error('Warga tujuan tidak ditemukan.');
        }
      }
    }
    if (!peer || !SAFE_P2P_ID_RE.test(peer.uid)) {
      throw new Error('Target pemain tidak valid.');
    }
    if (peer.uid === ch.uid) {
      throw new Error('Tidak dapat bertransaksi P2P dengan diri sendiri.');
    }
    if (this.state.blockedPlayers.some((b) => b.targetUid === peer!.uid) || peer.blockedByTarget) {
      throw new Error('Transaksi P2P diblokir karena status blokir antar pemain.');
    }
    return peer;
  }

  private patchPeerInDirectory(uid: string, updater: (p: SocialPeerEntry) => SocialPeerEntry) {
    this.state.socialDirectory = this.state.socialDirectory.map((p) =>
      p.uid === uid ? updater(p) : p
    );
  }

  private debitSelfInventoryForP2p(items: P2pItemInput[], nowMs: number): P2pGiftItemEntry[] {
    const resolved: P2pGiftItemEntry[] = [];
    let nextInv = [...this.state.inventory];
    for (const req of items) {
      const idx = nextInv.findIndex((x) => x.itemId === req.itemId);
      const found = idx >= 0 ? nextInv[idx] : null;
      if (!found || found.quantity < req.qty) {
        throw new Error(`Stok ${found?.name || req.itemId} tidak cukup.`);
      }
      resolved.push({
        itemId: found.itemId,
        name: found.name,
        category: found.category,
        qty: req.qty,
      });
      const rem = found.quantity - req.qty;
      if (rem <= 0) {
        nextInv = nextInv.filter((_, i) => i !== idx);
      } else {
        nextInv[idx] = { ...found, quantity: rem, updatedAtMs: nowMs };
      }
    }
    this.state.inventory = nextInv;
    return resolved;
  }

  private creditSelfInventoryForP2p(items: P2pGiftItemEntry[], uid: string, nowMs: number) {
    let nextInv = [...this.state.inventory];
    for (const item of items) {
      const idx = nextInv.findIndex((x) => x.itemId === item.itemId);
      if (idx >= 0) {
        nextInv[idx] = {
          ...nextInv[idx],
          quantity: nextInv[idx].quantity + item.qty,
          updatedAtMs: nowMs,
        };
      } else {
        nextInv.push({
          id: item.itemId,
          uid,
          itemId: item.itemId,
          category: (item.category as InventoryItemDoc['category']) || 'misc',
          name: item.name,
          quantity: item.qty,
          updatedAtMs: nowMs,
        });
      }
    }
    this.state.inventory = nextInv;
  }

  private creditPeerInventoryForP2p(peerUid: string, items: P2pGiftItemEntry[], nowMs: number) {
    this.patchPeerInDirectory(peerUid, (peer) => {
      const nextInv = [...(peer.inventory || [])];
      for (const item of items) {
        const idx = nextInv.findIndex((x) => x.itemId === item.itemId);
        if (idx >= 0) {
          nextInv[idx] = {
            ...nextInv[idx],
            quantity: nextInv[idx].quantity + item.qty,
            updatedAtMs: nowMs,
          };
        } else {
          nextInv.push({
            id: item.itemId,
            uid: peerUid,
            itemId: item.itemId,
            category: (item.category as InventoryItemDoc['category']) || 'misc',
            name: item.name,
            quantity: item.qty,
            updatedAtMs: nowMs,
          });
        }
      }
      return { ...peer, inventory: nextInv };
    });
  }

  private debitPeerInventoryForP2p(peerUid: string, items: P2pGiftItemEntry[], nowMs: number) {
    const peer = this.state.socialDirectory.find((p) => p.uid === peerUid);
    if (!peer) throw new Error('Partner trade tidak ditemukan.');
    let nextInv = [...(peer.inventory || [])];
    for (const item of items) {
      const idx = nextInv.findIndex((x) => x.itemId === item.itemId);
      const found = idx >= 0 ? nextInv[idx] : null;
      if (!found || found.quantity < item.qty) {
        throw new Error(`Stok ${item.name} milik ${peer.characterName} tidak mencukupi.`);
      }
      const rem = found.quantity - item.qty;
      if (rem <= 0) {
        nextInv = nextInv.filter((_, i) => i !== idx);
      } else {
        nextInv[idx] = { ...found, quantity: rem, updatedAtMs: nowMs };
      }
    }
    this.patchPeerInDirectory(peerUid, (p) => ({ ...p, inventory: nextInv }));
  }

  transferMoney(payload: {
    targetUid?: string;
    targetUsername?: string;
    amount: number;
    source?: 'wallet' | 'bank';
    note?: string;
    clientTxId?: string;
  }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    const source: 'wallet' | 'bank' = payload.source === 'bank' ? 'bank' : 'wallet';

    const quote = computeP2pTransferQuote(payload.amount, source);
    if (!quote.ok) throw new Error(quote.error);
    const noteRes = sanitizeP2pNote(payload.note);
    if (!noteRes.ok) throw new Error(noteRes.error);

    const peer = this.resolveP2pPeer(payload.targetUid, payload.targetUsername);
    if (payload.clientTxId && SAFE_P2P_ID_RE.test(payload.clientTxId) && this.p2pDedupIds.has(payload.clientTxId)) {
      return {
        ok: true,
        deduped: true,
        amount: quote.amount,
        fee: quote.fee,
        source,
        targetUid: peer.uid,
        targetName: peer.characterName,
        money: ch.money,
        bankBalance: this.state.bankAccount?.balance ?? 0,
      };
    }

    this.assertNotJailedSim(nowMs);
    if (peer.isJailed) throw new Error('Penerima sedang menjalani masa tahanan Polsek dan tidak dapat bertransaksi P2P.');
    this.assertNotP2pRestrictedSim(nowMs);
    this.assertP2pCooldownSim(nowMs);

    const limits = getEffectiveP2pLimits(ch, nowMs);
    if (quote.amount > limits.maxTransferAmount) {
      throw new Error(
        `Akun baru dibatasi maksimal Rp ${limits.maxTransferAmount.toLocaleString('id-ID')} per transfer.`
      );
    }

    const daily = this.getP2pDailyTracker(nowMs);
    if (daily.transferTotal + quote.amount > limits.maxDailyTransferTotal) {
      throw new Error(`Batas transfer harian Rp ${limits.maxDailyTransferTotal.toLocaleString('id-ID')} tercapai.`);
    }

    this.recordPairActivitySim(ch.uid, peer.uid, quote.amount, source === 'bank' ? 'transfer_bank' : 'transfer_wallet', nowMs);

    let nextMoney = ch.money;
    let nextBank = this.state.bankAccount?.balance ?? 0;

    if (source === 'bank') {
      if (!this.state.bankAccount) throw new Error('Kamu belum memiliki rekening Bank Priangan.');
      if (peer.bankBalance === undefined && peer.username === 'priv.warga') {
        throw new Error(`${peer.characterName} belum memiliki rekening bank.`);
      }
      if (nextBank < quote.totalDebit) {
        throw new Error(`Saldo rekening kurang. Butuh Rp ${quote.totalDebit.toLocaleString('id-ID')}.`);
      }
      nextBank -= quote.totalDebit;
      this.state.bankAccount = { ...this.state.bankAccount, balance: nextBank, updatedAtMs: nowMs };
      this.patchPeerInDirectory(peer.uid, (p) => ({
        ...p,
        bankBalance: Number(p.bankBalance ?? 500_000) + quote.amount,
      }));
    } else {
      if (nextMoney < quote.totalDebit) {
        throw new Error(`Uang tunai kurang. Butuh Rp ${quote.totalDebit.toLocaleString('id-ID')}.`);
      }
      nextMoney -= quote.totalDebit;
      this.patchPeerInDirectory(peer.uid, (p) => ({
        ...p,
        money: Number(p.money ?? 500_000) + quote.amount,
      }));
      this.addTx(
        'expense',
        'p2p_transfer_out',
        quote.totalDebit,
        nextMoney,
        `Kirim ke ${peer.characterName}${noteRes.note ? ` (${noteRes.note})` : ''}`
      );
    }

    if (quote.fee > 0) {
      this.state.treasury = {
        ...this.state.treasury,
        balance: this.state.treasury.balance + quote.fee,
        totalTaxCollected: this.state.treasury.totalTaxCollected + quote.fee,
        updatedAtMs: nowMs,
      };
    }

    this.state.ledger = [
      {
        id: `led_p2p_${nowMs}`,
        from: ch.uid,
        to: peer.uid,
        amount: quote.amount,
        taxAmount: quote.fee,
        reason: source === 'bank' ? 'p2p_transfer_bank' : 'p2p_transfer_wallet',
        refId: `p2ptrf_${nowMs}`,
        atMs: nowMs,
      },
      ...this.state.ledger,
    ];

    this.state.character = {
      ...ch,
      money: nextMoney,
      p2pLastActionAtMs: nowMs,
      p2pDailyTracker: { ...daily, transferTotal: daily.transferTotal + quote.amount },
      updatedAt: nowMs,
    };
    if (payload.clientTxId && SAFE_P2P_ID_RE.test(payload.clientTxId)) {
      this.p2pDedupIds.add(payload.clientTxId);
    }
    this.emit();
    return {
      ok: true,
      deduped: false,
      amount: quote.amount,
      fee: quote.fee,
      source,
      targetUid: peer.uid,
      targetName: peer.characterName,
      money: nextMoney,
      bankBalance: nextBank,
    };
  }

  createP2pInvoice(payload: {
    targetUid?: string;
    targetUsername?: string;
    amount: number;
    note?: string;
  }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    const quote = computeP2pInvoiceQuote(payload.amount);
    if (!quote.ok) throw new Error(quote.error);
    const noteRes = sanitizeP2pNote(payload.note);
    if (!noteRes.ok) throw new Error(noteRes.error);

    const peer = this.resolveP2pPeer(payload.targetUid, payload.targetUsername);
    this.assertNotJailedSim(nowMs);
    this.assertP2pCooldownSim(nowMs);

    const pendingCount = this.state.p2pInvoices.filter(
      (i) => i.fromUid === ch.uid && i.status === 'pending' && i.expiresAtMs > nowMs
    ).length;
    if (pendingCount >= P2P_CONFIG.maxActiveInvoicesSent) {
      throw new Error(`Maksimal ${P2P_CONFIG.maxActiveInvoicesSent} tagihan aktif menunggu dibayar.`);
    }

    const invoice: P2pInvoiceDoc = {
      id: `inv_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      fromUid: ch.uid,
      fromName: ch.name,
      ...(ch.username ? { fromUsername: ch.username } : {}),
      toUid: peer.uid,
      toName: peer.characterName,
      ...(peer.username ? { toUsername: peer.username } : {}),
      amount: quote.amount,
      feeAmount: quote.fee,
      note: noteRes.note || 'Tagihan warga',
      status: 'pending',
      paidSource: null,
      createdAtMs: nowMs,
      expiresAtMs: nowMs + P2P_CONFIG.invoice.expireMs,
      updatedAtMs: nowMs,
      paidAtMs: null,
    };

    this.state.p2pInvoices = [invoice, ...this.state.p2pInvoices];
    this.state.character = { ...ch, p2pLastActionAtMs: nowMs, updatedAt: nowMs };
    this.emit();
    return { ok: true, invoice };
  }

  respondP2pInvoice(payload: {
    invoiceId: string;
    action: 'pay' | 'reject' | 'cancel';
    source?: 'wallet' | 'bank';
  }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    const source: 'wallet' | 'bank' = payload.source === 'bank' ? 'bank' : 'wallet';
    const inv = this.state.p2pInvoices.find((i) => i.id === payload.invoiceId);
    if (!inv) throw new Error('Tagihan tidak ditemukan.');
    if (inv.fromUid !== ch.uid && inv.toUid !== ch.uid) throw new Error('Bukan tagihan milikmu.');
    if (inv.status !== 'pending') throw new Error(`Tagihan sudah berstatus ${inv.status}.`);

    if (nowMs > inv.expiresAtMs) {
      this.state.p2pInvoices = this.state.p2pInvoices.map((i) =>
        i.id === inv.id ? { ...i, status: 'expired', updatedAtMs: nowMs } : i
      );
      this.emit();
      throw new Error('Tagihan sudah kedaluwarsa.');
    }

    if (payload.action === 'cancel') {
      if (ch.uid !== inv.fromUid) throw new Error('Hanya penagih yang dapat membatalkan.');
      this.state.p2pInvoices = this.state.p2pInvoices.map((i) =>
        i.id === inv.id ? { ...i, status: 'cancelled', updatedAtMs: nowMs } : i
      );
      this.emit();
      return { ok: true, invoiceId: inv.id, status: 'cancelled' as const };
    }

    if (payload.action === 'reject') {
      if (ch.uid !== inv.toUid) throw new Error('Hanya tertagih yang dapat menolak.');
      this.state.p2pInvoices = this.state.p2pInvoices.map((i) =>
        i.id === inv.id ? { ...i, status: 'rejected', updatedAtMs: nowMs } : i
      );
      this.emit();
      return { ok: true, invoiceId: inv.id, status: 'rejected' as const };
    }

    if (ch.uid !== inv.toUid) throw new Error('Hanya tertagih yang dapat membayar.');
    this.assertNotJailedSim(nowMs);

    const netRecipient = Math.max(0, inv.amount - inv.feeAmount);
    let nextMoney = ch.money;
    let nextBank = this.state.bankAccount?.balance ?? 0;

    if (source === 'bank') {
      if (!this.state.bankAccount) throw new Error('Kamu belum membuka rekening Bank Priangan.');
      if (nextBank < inv.amount) throw new Error('Saldo rekening bank tidak cukup.');
      nextBank -= inv.amount;
      this.state.bankAccount = { ...this.state.bankAccount, balance: nextBank, updatedAtMs: nowMs };
      this.patchPeerInDirectory(inv.fromUid, (p) => ({
        ...p,
        bankBalance: Number(p.bankBalance ?? 500_000) + netRecipient,
      }));
    } else {
      if (nextMoney < inv.amount) throw new Error('Uang tunai dompet tidak cukup.');
      nextMoney -= inv.amount;
      this.patchPeerInDirectory(inv.fromUid, (p) => ({
        ...p,
        money: Number(p.money ?? 500_000) + netRecipient,
      }));
      this.state.character = { ...ch, money: nextMoney, updatedAt: nowMs };
      this.addTx(
        'expense',
        'p2p_invoice_pay',
        inv.amount,
        nextMoney,
        `Bayar tagihan ke ${inv.fromName}: ${inv.note}`
      );
    }

    this.state.p2pInvoices = this.state.p2pInvoices.map((i) =>
      i.id === inv.id
        ? { ...i, status: 'paid', paidSource: source, paidAtMs: nowMs, updatedAtMs: nowMs }
        : i
    );
    this.state.ledger = [
      {
        id: `led_inv_${nowMs}`,
        from: inv.toUid,
        to: inv.fromUid,
        amount: netRecipient,
        taxAmount: inv.feeAmount,
        reason: source === 'bank' ? 'p2p_invoice_bank' : 'p2p_invoice_wallet',
        refId: inv.id,
        atMs: nowMs,
      },
      ...this.state.ledger,
    ];
    this.emit();
    return {
      ok: true,
      invoiceId: inv.id,
      status: 'paid' as const,
      amount: inv.amount,
      source,
      money: nextMoney,
      bankBalance: nextBank,
    };
  }

  createSplitBill(payload: { title: string; totalAmount: number; memberUids: string[] }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    const cleanTitle = sanitizeAndFilterMessage(payload.title, {
      maxLength: 60,
      blockLinks: true,
      rejectAnyLink: true,
    });
    if (cleanTitle.length < 3) throw new Error('Judul patungan minimal 3 karakter.');

    this.assertNotJailedSim(nowMs);
    this.assertP2pCooldownSim(nowMs);

    const activeCount = this.state.p2pSplitBills.filter(
      (s) => s.creatorUid === ch.uid && s.status === 'open' && s.expiresAtMs > nowMs
    ).length;
    if (activeCount >= P2P_CONFIG.maxActiveSplitBills) {
      throw new Error(`Maksimal ${P2P_CONFIG.maxActiveSplitBills} patungan aktif.`);
    }

    const otherUids = Array.from(
      new Set((payload.memberUids || []).map((x) => x.trim()).filter((x) => x && x !== ch.uid))
    );
    const members = [
      { uid: ch.uid, name: ch.name, ...(ch.username ? { username: ch.username } : {}) },
      ...otherUids.map((oid) => {
        const peer = this.resolveP2pPeer(oid);
        return {
          uid: peer.uid,
          name: peer.characterName,
          ...(peer.username ? { username: peer.username } : {}),
        };
      }),
    ];

    const shareRes = computeSplitBillShares(payload.totalAmount, members, ch.uid);
    if (!shareRes.ok) throw new Error(shareRes.error);

    const sharesMap: Record<string, P2pSplitBillShare> = {};
    let creatorShare = 0;
    for (const s of shareRes.shares) {
      if (s.isCreator) creatorShare = s.amount;
      sharesMap[s.uid] = {
        uid: s.uid,
        name: s.name,
        ...(s.username ? { username: s.username } : {}),
        amount: s.amount,
        status: s.isCreator ? 'paid' : 'pending',
        paidAtMs: s.isCreator ? nowMs : null,
        source: null,
      };
    }

    const splitBill: P2pSplitBillDoc = {
      id: `spl_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      creatorUid: ch.uid,
      creatorName: ch.name,
      ...(ch.username ? { creatorUsername: ch.username } : {}),
      title: cleanTitle,
      totalAmount: shareRes.totalAmount,
      memberUids: members.map((m) => m.uid),
      shares: sharesMap,
      paidCount: 1,
      totalCollected: creatorShare,
      status: 'open',
      createdAtMs: nowMs,
      expiresAtMs: nowMs + P2P_CONFIG.splitBill.expireMs,
      updatedAtMs: nowMs,
    };

    this.state.p2pSplitBills = [splitBill, ...this.state.p2pSplitBills];
    this.state.character = { ...ch, p2pLastActionAtMs: nowMs, updatedAt: nowMs };
    this.emit();
    return { ok: true, splitBill };
  }

  respondSplitBill(payload: {
    splitId: string;
    action: 'pay' | 'reject' | 'cancel';
    source?: 'wallet' | 'bank';
  }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    const source: 'wallet' | 'bank' = payload.source === 'bank' ? 'bank' : 'wallet';
    const split = this.state.p2pSplitBills.find((s) => s.id === payload.splitId);
    if (!split) throw new Error('Patungan tidak ditemukan.');
    if (!split.memberUids.includes(ch.uid)) throw new Error('Kamu bukan peserta patungan ini.');
    if (split.status !== 'open') throw new Error(`Patungan sudah berstatus ${split.status}.`);
    if (nowMs > split.expiresAtMs) {
      this.state.p2pSplitBills = this.state.p2pSplitBills.map((s) =>
        s.id === split.id ? { ...s, status: 'expired', updatedAtMs: nowMs } : s
      );
      this.emit();
      throw new Error('Patungan sudah kedaluwarsa.');
    }

    if (payload.action === 'cancel') {
      if (ch.uid !== split.creatorUid) throw new Error('Hanya pembuat patungan yang dapat membatalkan.');
      const othersPaid = Object.values(split.shares).some(
        (sh) => sh.uid !== split.creatorUid && sh.status === 'paid'
      );
      if (othersPaid) {
        throw new Error('Tidak dapat membatalkan patungan karena sudah ada peserta lain yang membayar.');
      }
      this.state.p2pSplitBills = this.state.p2pSplitBills.map((s) =>
        s.id === split.id ? { ...s, status: 'cancelled', updatedAtMs: nowMs } : s
      );
      this.emit();
      return { ok: true, splitId: split.id, status: 'cancelled' as const };
    }

    const myShare = split.shares[ch.uid];
    if (!myShare || ch.uid === split.creatorUid) {
      throw new Error('Porsi patungan Anda tidak ditemukan atau sudah dicatat.');
    }
    if (myShare.status !== 'pending') {
      throw new Error(`Porsi Anda sudah berstatus ${myShare.status}.`);
    }

    if (payload.action === 'reject') {
      const nextShares = {
        ...split.shares,
        [ch.uid]: { ...myShare, status: 'rejected' as const, paidAtMs: null, source: null },
      };
      this.state.p2pSplitBills = this.state.p2pSplitBills.map((s) =>
        s.id === split.id ? { ...s, shares: nextShares, updatedAtMs: nowMs } : s
      );
      this.emit();
      return { ok: true, splitId: split.id, status: 'open' as const, myStatus: 'rejected' as const };
    }

    this.assertNotJailedSim(nowMs);
    let nextMoney = ch.money;
    let nextBank = this.state.bankAccount?.balance ?? 0;

    if (source === 'bank') {
      if (!this.state.bankAccount) throw new Error('Kamu belum punya rekening bank.');
      if (nextBank < myShare.amount) throw new Error('Saldo rekening bank tidak cukup.');
      nextBank -= myShare.amount;
      this.state.bankAccount = { ...this.state.bankAccount, balance: nextBank, updatedAtMs: nowMs };
      this.patchPeerInDirectory(split.creatorUid, (p) => ({
        ...p,
        bankBalance: Number(p.bankBalance ?? 500_000) + myShare.amount,
      }));
    } else {
      if (nextMoney < myShare.amount) throw new Error('Uang tunai dompet tidak cukup.');
      nextMoney -= myShare.amount;
      this.patchPeerInDirectory(split.creatorUid, (p) => ({
        ...p,
        money: Number(p.money ?? 500_000) + myShare.amount,
      }));
      this.state.character = { ...ch, money: nextMoney, updatedAt: nowMs };
      this.addTx(
        'expense',
        'p2p_split_pay',
        myShare.amount,
        nextMoney,
        `Patungan "${split.title}" ke ${split.creatorName}`
      );
    }

    const nextShares: Record<string, P2pSplitBillShare> = {
      ...split.shares,
      [ch.uid]: { ...myShare, status: 'paid', paidAtMs: nowMs, source },
    };
    const allShares = Object.values(nextShares);
    const paidCount = allShares.filter((s) => s.status === 'paid').length;
    const totalCollected = allShares
      .filter((s) => s.status === 'paid')
      .reduce((acc, s) => acc + s.amount, 0);
    const nextStatus: P2pSplitBillDoc['status'] = allShares.every((s) => s.status === 'paid')
      ? 'completed'
      : 'open';

    this.state.p2pSplitBills = this.state.p2pSplitBills.map((s) =>
      s.id === split.id
        ? { ...s, shares: nextShares, paidCount, totalCollected, status: nextStatus, updatedAtMs: nowMs }
        : s
    );
    this.state.ledger = [
      {
        id: `led_spl_${nowMs}`,
        from: ch.uid,
        to: split.creatorUid,
        amount: myShare.amount,
        reason: source === 'bank' ? 'p2p_split_bank' : 'p2p_split_wallet',
        refId: split.id,
        atMs: nowMs,
      },
      ...this.state.ledger,
    ];
    this.emit();
    return {
      ok: true,
      splitId: split.id,
      status: nextStatus,
      myStatus: 'paid' as const,
      amount: myShare.amount,
      money: nextMoney,
      bankBalance: nextBank,
    };
  }

  sendPlayerGift(payload: {
    targetUid?: string;
    targetUsername?: string;
    moneyAmount?: number;
    items?: Array<{ itemId: string; qty: number }>;
    note?: string;
  }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();

    const rawMoney = Number(payload.moneyAmount || 0);
    let moneyAmount = 0;
    if (rawMoney !== 0) {
      const mRes = parsePositiveRupiah(rawMoney, P2P_CONFIG.gift.minMoney, P2P_CONFIG.gift.maxMoney, 'Nominal hadiah');
      if (!mRes.ok) throw new Error(mRes.error);
      moneyAmount = mRes.amount;
    }

    const itemsRes = normalizeP2pItemEntries(
      payload.items,
      P2P_CONFIG.gift.maxItemStacks,
      P2P_CONFIG.gift.maxItemQtyPerStack
    );
    if (!itemsRes.ok) throw new Error(itemsRes.error);
    if (moneyAmount === 0 && itemsRes.items.length === 0) {
      throw new Error('Pilih minimal uang tunai atau barang untuk dikirim sebagai hadiah.');
    }

    const noteRes = sanitizeP2pNote(payload.note);
    if (!noteRes.ok) throw new Error(noteRes.error);

    const peer = this.resolveP2pPeer(payload.targetUid, payload.targetUsername);
    this.assertNotJailedSim(nowMs);
    if (peer.isJailed) throw new Error('Penerima sedang menjalani masa tahanan Polsek dan tidak dapat bertransaksi P2P.');
    this.assertNotP2pRestrictedSim(nowMs);
    this.assertP2pCooldownSim(nowMs);

    const limits = getEffectiveP2pLimits(ch, nowMs);
    const daily = this.getP2pDailyTracker(nowMs);
    if (daily.giftCount + 1 > limits.maxDailyGifts) {
      throw new Error(`Batas kirim hadiah harian (${limits.maxDailyGifts}x) tercapai.`);
    }
    if (moneyAmount > limits.maxTransferAmount) {
      throw new Error(`Nominal hadiah tunai akun baru maksimal Rp ${limits.maxTransferAmount.toLocaleString('id-ID')}.`);
    }
    this.recordPairActivitySim(ch.uid, peer.uid, moneyAmount, 'gift', nowMs);

    let nextMoney = ch.money;
    if (moneyAmount > 0) {
      if (nextMoney < moneyAmount) throw new Error('Uang tunai dompet tidak cukup.');
      nextMoney -= moneyAmount;
    }

    const resolvedItems = this.debitSelfInventoryForP2p(itemsRes.items, nowMs);
    if (resolvedItems.length > 0) {
      this.creditPeerInventoryForP2p(peer.uid, resolvedItems, nowMs);
    }
    if (moneyAmount > 0) {
      this.patchPeerInDirectory(peer.uid, (p) => ({
        ...p,
        money: Number(p.money ?? 500_000) + moneyAmount,
      }));
      this.addTx('expense', 'p2p_gift_out', moneyAmount, nextMoney, `Hadiah tunai ke ${peer.characterName}`);
    }

    const gift: P2pGiftDoc = {
      id: `gft_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      fromUid: ch.uid,
      fromName: ch.name,
      ...(ch.username ? { fromUsername: ch.username } : {}),
      toUid: peer.uid,
      toName: peer.characterName,
      ...(peer.username ? { toUsername: peer.username } : {}),
      moneyAmount,
      items: resolvedItems,
      note: noteRes.note || 'Hadiah warga',
      createdAtMs: nowMs,
    };

    this.state.p2pGifts = [gift, ...this.state.p2pGifts];
    this.state.ledger = [
      {
        id: `led_gft_${nowMs}`,
        from: ch.uid,
        to: peer.uid,
        amount: moneyAmount,
        reason: 'p2p_gift',
        refId: gift.id,
        atMs: nowMs,
      },
      ...this.state.ledger,
    ];
    this.state.character = {
      ...ch,
      money: nextMoney,
      p2pLastActionAtMs: nowMs,
      p2pDailyTracker: { ...daily, giftCount: daily.giftCount + 1 },
      updatedAt: nowMs,
    };
    this.emit();
    return { ok: true, gift, money: nextMoney };
  }

  proposeP2pTrade(payload: { targetUid?: string; targetUsername?: string; note?: string }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    const noteRes = sanitizeP2pNote(payload.note);
    if (!noteRes.ok) throw new Error(noteRes.error);

    const peer = this.resolveP2pPeer(payload.targetUid, payload.targetUsername);
    this.assertNotJailedSim(nowMs);
    if (peer.isJailed) throw new Error('Partner trade sedang menjalani masa tahanan Polsek.');
    this.assertP2pCooldownSim(nowMs);

    const openCount = this.state.p2pTrades.filter(
      (t) => t.uids.includes(ch.uid) && t.status === 'open' && t.expiresAtMs > nowMs
    ).length;
    if (openCount >= P2P_CONFIG.maxActiveTrades) {
      throw new Error(`Maksimal ${P2P_CONFIG.maxActiveTrades} sesi trade aktif bersamaan.`);
    }

    const trade: P2pTradeDoc = {
      id: `trd_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      uids: [ch.uid, peer.uid],
      initiatorUid: ch.uid,
      initiatorName: ch.name,
      ...(ch.username ? { initiatorUsername: ch.username } : {}),
      partnerUid: peer.uid,
      partnerName: peer.characterName,
      ...(peer.username ? { partnerUsername: peer.username } : {}),
      offers: {
        [ch.uid]: { money: 0, items: [] },
        [peer.uid]: { money: 0, items: [] },
      },
      confirmedUids: [],
      revision: 1,
      status: 'open',
      note: noteRes.note || 'Barter & Trade Warga',
      createdAtMs: nowMs,
      expiresAtMs: nowMs + P2P_CONFIG.trade.expireMs,
      updatedAtMs: nowMs,
      completedAtMs: null,
    };

    this.state.p2pTrades = [trade, ...this.state.p2pTrades];
    this.state.character = { ...ch, p2pLastActionAtMs: nowMs, updatedAt: nowMs };
    this.emit();
    return { ok: true, trade };
  }

  updateP2pTradeOffer(payload: {
    tradeId: string;
    money: number;
    items: Array<{ itemId: string; qty: number }>;
  }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    this.assertNotJailedSim(nowMs);

    const rawMoney = Number(payload.money || 0);
    if (!Number.isInteger(rawMoney) || rawMoney < 0 || rawMoney > P2P_CONFIG.trade.maxMoneyPerSide) {
      throw new Error(`Uang tawaran harus 0–Rp ${P2P_CONFIG.trade.maxMoneyPerSide.toLocaleString('id-ID')}.`);
    }
    const itemsRes = normalizeP2pItemEntries(
      payload.items,
      P2P_CONFIG.trade.maxItemsPerSide,
      P2P_CONFIG.trade.maxItemQtyPerStack
    );
    if (!itemsRes.ok) throw new Error(itemsRes.error);

    const trade = this.state.p2pTrades.find((t) => t.id === payload.tradeId);
    if (!trade) throw new Error('Sesi trade tidak ditemukan.');
    if (!trade.uids.includes(ch.uid)) throw new Error('Bukan sesi trade milikmu.');
    if (trade.status !== 'open') throw new Error(`Sesi trade sudah ${trade.status}.`);
    if (nowMs > trade.expiresAtMs) {
      this.state.p2pTrades = this.state.p2pTrades.map((t) =>
        t.id === trade.id ? { ...t, status: 'expired', updatedAtMs: nowMs } : t
      );
      this.emit();
      throw new Error('Sesi trade sudah kedaluwarsa.');
    }
    if (ch.money < rawMoney) throw new Error('Uang tunai dompet tidak mencukupi penawaran ini.');

    const resolvedItems: P2pGiftItemEntry[] = itemsRes.items.map((it) => {
      const slot = this.state.inventory.find((x) => x.itemId === it.itemId);
      if (!slot || slot.quantity < it.qty) {
        throw new Error(`Stok ${slot?.name || it.itemId} tidak mencukupi penawaran.`);
      }
      return { itemId: it.itemId, name: slot.name, category: slot.category, qty: it.qty };
    });

    const nextOffers = {
      ...trade.offers,
      [ch.uid]: { money: rawMoney, items: resolvedItems },
    };
    const nextRevision = trade.revision + 1;

    this.state.p2pTrades = this.state.p2pTrades.map((t) =>
      t.id === trade.id
        ? { ...t, offers: nextOffers, confirmedUids: [], revision: nextRevision, updatedAtMs: nowMs }
        : t
    );
    this.emit();
    return { ok: true, tradeId: trade.id, revision: nextRevision, offers: nextOffers };
  }

  confirmP2pTrade(payload: { tradeId: string; expectedRevision: number }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    this.assertNotJailedSim(nowMs);

    const trade = this.state.p2pTrades.find((t) => t.id === payload.tradeId);
    if (!trade) throw new Error('Sesi trade tidak ditemukan.');
    if (!trade.uids.includes(ch.uid)) throw new Error('Bukan peserta trade ini.');
    if (trade.status !== 'open') throw new Error(`Sesi trade sudah ${trade.status}.`);
    if (nowMs > trade.expiresAtMs) {
      this.state.p2pTrades = this.state.p2pTrades.map((t) =>
        t.id === trade.id ? { ...t, status: 'expired', updatedAtMs: nowMs } : t
      );
      this.emit();
      throw new Error('Sesi trade sudah kedaluwarsa.');
    }
    if (trade.revision !== payload.expectedRevision) {
      throw new Error('Isi penawaran baru saja berubah. Periksa ulang kesepakatan sebelum mengonfirmasi.');
    }

    const partnerUid = trade.initiatorUid === ch.uid ? trade.partnerUid : trade.initiatorUid;
    const partner = this.state.socialDirectory.find((p) => p.uid === partnerUid);
    if (partner?.isJailed) {
      throw new Error('Partner trade sedang menjalani masa tahanan Polsek.');
    }

    const myOffer = trade.offers[ch.uid] || { money: 0, items: [] };
    const partnerOffer = trade.offers[partnerUid] || { money: 0, items: [] };
    if (
      myOffer.money === 0 &&
      partnerOffer.money === 0 &&
      myOffer.items.length === 0 &&
      partnerOffer.items.length === 0
    ) {
      throw new Error('Minimal salah satu pihak harus menawarkan uang atau barang sebelum konfirmasi.');
    }

    const nextConfirmed = Array.from(new Set([...trade.confirmedUids, ch.uid]));
    if (!nextConfirmed.includes(trade.initiatorUid) || !nextConfirmed.includes(trade.partnerUid)) {
      this.state.p2pTrades = this.state.p2pTrades.map((t) =>
        t.id === trade.id ? { ...t, confirmedUids: nextConfirmed, updatedAtMs: nowMs } : t
      );
      this.emit();
      return { ok: true, tradeId: trade.id, status: 'open' as const, confirmedUids: nextConfirmed };
    }

    // Kedua pihak konfirmasi -> pertukaran atomik
    if (ch.money < myOffer.money) throw new Error('Uang tunai dompet kamu tidak cukup.');
    const partnerMoney = Number(partner?.money ?? 500_000);
    if (partnerMoney < partnerOffer.money) {
      throw new Error(`Uang tunai ${partner?.characterName || 'partner'} tidak cukup.`);
    }

    this.debitSelfInventoryForP2p(
      myOffer.items.map((x) => ({ itemId: x.itemId, qty: x.qty })),
      nowMs
    );
    this.debitPeerInventoryForP2p(partnerUid, partnerOffer.items, nowMs);
    this.creditPeerInventoryForP2p(partnerUid, myOffer.items, nowMs);
    this.creditSelfInventoryForP2p(partnerOffer.items, ch.uid, nowMs);

    const nextSelfMoney = ch.money - myOffer.money + partnerOffer.money;
    const nextPartnerMoney = partnerMoney - partnerOffer.money + myOffer.money;
    this.patchPeerInDirectory(partnerUid, (p) => ({ ...p, money: nextPartnerMoney }));
    this.state.character = { ...ch, money: nextSelfMoney, updatedAt: nowMs };

    if (myOffer.money > 0) {
      this.addTx('expense', 'p2p_trade_out', myOffer.money, nextSelfMoney, `Trade dengan ${partner?.characterName || 'Warga'}`);
    }
    if (partnerOffer.money > 0) {
      this.addTx('income', 'p2p_trade_in', partnerOffer.money, nextSelfMoney, `Terima uang trade dari ${partner?.characterName || 'Warga'}`);
    }

    this.state.p2pTrades = this.state.p2pTrades.map((t) =>
      t.id === trade.id
        ? {
            ...t,
            confirmedUids: nextConfirmed,
            status: 'completed',
            completedAtMs: nowMs,
            updatedAtMs: nowMs,
          }
        : t
    );
    this.emit();
    return {
      ok: true,
      tradeId: trade.id,
      status: 'completed' as const,
      confirmedUids: nextConfirmed,
      money: nextSelfMoney,
    };
  }

  cancelP2pTrade(tradeId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    const trade = this.state.p2pTrades.find((t) => t.id === tradeId);
    if (!trade) throw new Error('Sesi trade tidak ditemukan.');
    if (!trade.uids.includes(ch.uid)) throw new Error('Bukan sesi trade milikmu.');
    if (trade.status !== 'open') throw new Error(`Sesi trade sudah ${trade.status}.`);

    this.state.p2pTrades = this.state.p2pTrades.map((t) =>
      t.id === trade.id ? { ...t, status: 'cancelled', updatedAtMs: nowMs } : t
    );
    this.emit();
    return { ok: true, tradeId: trade.id, status: 'cancelled' as const };
  }

  // Test helpers untuk skenario P2P multi-pemain di Vitest
  injectIncomingP2pInvoiceForTest(fromPeer: { uid: string; name: string; username?: string }, amount: number, note = 'Tagihan warung') {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    const inv: P2pInvoiceDoc = {
      id: `inv_in_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      fromUid: fromPeer.uid,
      fromName: fromPeer.name,
      ...(fromPeer.username ? { fromUsername: fromPeer.username } : {}),
      toUid: ch.uid,
      toName: ch.name,
      ...(ch.username ? { toUsername: ch.username } : {}),
      amount,
      feeAmount: 0,
      note,
      status: 'pending',
      paidSource: null,
      createdAtMs: nowMs,
      expiresAtMs: nowMs + P2P_CONFIG.invoice.expireMs,
      updatedAtMs: nowMs,
      paidAtMs: null,
    };
    this.state.p2pInvoices = [inv, ...this.state.p2pInvoices];
    this.emit();
    return inv;
  }

  injectIncomingSplitBillForTest(
    creator: { uid: string; name: string; username?: string },
    title: string,
    totalAmount: number,
    otherMembers: Array<{ uid: string; name: string; username?: string }>
  ) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    const allMembers = [
      creator,
      { uid: ch.uid, name: ch.name, ...(ch.username ? { username: ch.username } : {}) },
      ...otherMembers,
    ];
    const shareRes = computeSplitBillShares(totalAmount, allMembers, creator.uid);
    if (!shareRes.ok) throw new Error(shareRes.error);
    const sharesMap: Record<string, P2pSplitBillShare> = {};
    let creatorShare = 0;
    for (const s of shareRes.shares) {
      if (s.isCreator) creatorShare = s.amount;
      sharesMap[s.uid] = {
        uid: s.uid,
        name: s.name,
        ...(s.username ? { username: s.username } : {}),
        amount: s.amount,
        status: s.isCreator ? 'paid' : 'pending',
        paidAtMs: s.isCreator ? nowMs : null,
        source: null,
      };
    }
    const split: P2pSplitBillDoc = {
      id: `spl_in_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      creatorUid: creator.uid,
      creatorName: creator.name,
      ...(creator.username ? { creatorUsername: creator.username } : {}),
      title,
      totalAmount: shareRes.totalAmount,
      memberUids: allMembers.map((m) => m.uid),
      shares: sharesMap,
      paidCount: 1,
      totalCollected: creatorShare,
      status: 'open',
      createdAtMs: nowMs,
      expiresAtMs: nowMs + P2P_CONFIG.splitBill.expireMs,
      updatedAtMs: nowMs,
    };
    this.state.p2pSplitBills = [split, ...this.state.p2pSplitBills];
    this.emit();
    return split;
  }

  simulatePeerTradeOfferForTest(
    tradeId: string,
    peerUid: string,
    money: number,
    items: P2pGiftItemEntry[]
  ) {
    const nowMs = Date.now();
    const trade = this.state.p2pTrades.find((t) => t.id === tradeId);
    if (!trade) throw new Error('Trade tidak ditemukan.');
    const nextRev = trade.revision + 1;
    this.state.p2pTrades = this.state.p2pTrades.map((t) =>
      t.id === tradeId
        ? {
            ...t,
            offers: { ...t.offers, [peerUid]: { money, items } },
            confirmedUids: [],
            revision: nextRev,
            updatedAtMs: nowMs,
          }
        : t
    );
    this.emit();
    return nextRev;
  }

  simulatePeerTradeConfirmForTest(tradeId: string, peerUid: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    const trade = this.state.p2pTrades.find((t) => t.id === tradeId);
    if (!trade || trade.status !== 'open') throw new Error('Trade tidak aktif.');
    const nextConfirmed = Array.from(new Set([...trade.confirmedUids, peerUid]));
    if (!nextConfirmed.includes(trade.initiatorUid) || !nextConfirmed.includes(trade.partnerUid)) {
      this.state.p2pTrades = this.state.p2pTrades.map((t) =>
        t.id === tradeId ? { ...t, confirmedUids: nextConfirmed, updatedAtMs: nowMs } : t
      );
      this.emit();
      return { status: 'open' as const, confirmedUids: nextConfirmed };
    }

    const myOffer = trade.offers[ch.uid] || { money: 0, items: [] };
    const partnerOffer = trade.offers[peerUid] || { money: 0, items: [] };
    const partner = this.state.socialDirectory.find((p) => p.uid === peerUid);
    const partnerMoney = Number(partner?.money ?? 500_000);
    if (ch.money < myOffer.money) throw new Error('Uang tunai dompet kamu tidak cukup.');
    if (partnerMoney < partnerOffer.money) throw new Error('Uang tunai partner tidak cukup.');

    this.debitSelfInventoryForP2p(
      myOffer.items.map((x) => ({ itemId: x.itemId, qty: x.qty })),
      nowMs
    );
    this.debitPeerInventoryForP2p(peerUid, partnerOffer.items, nowMs);
    this.creditPeerInventoryForP2p(peerUid, myOffer.items, nowMs);
    this.creditSelfInventoryForP2p(partnerOffer.items, ch.uid, nowMs);

    const nextSelfMoney = ch.money - myOffer.money + partnerOffer.money;
    const nextPartnerMoney = partnerMoney - partnerOffer.money + myOffer.money;
    this.patchPeerInDirectory(peerUid, (p) => ({ ...p, money: nextPartnerMoney }));
    this.state.character = { ...ch, money: nextSelfMoney, updatedAt: nowMs };
    this.state.p2pTrades = this.state.p2pTrades.map((t) =>
      t.id === tradeId
        ? { ...t, confirmedUids: nextConfirmed, status: 'completed', completedAtMs: nowMs, updatedAtMs: nowMs }
        : t
    );
    this.emit();
    return { status: 'completed' as const, confirmedUids: nextConfirmed, money: nextSelfMoney };
  }

  // --- Step 7: Pinjaman P2P, Pekerjaan Lepas, Kemitraan, Kas Grup & Laporan Penipuan ---

  proposeP2pLoan(payload: {
    targetUid?: string;
    targetUsername?: string;
    mode: 'borrower_request' | 'lender_offer';
    principal: number;
    interestRate: number;
    termCycles: number;
    collateralNote?: string;
    collateralType?: 'property' | 'vehicle' | 'none';
    collateralRefId?: string;
    note?: string;
  }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    this.assertNotJailedSim(nowMs);
    this.assertNotP2pRestrictedSim(nowMs);
    this.assertP2pCooldownSim(nowMs);

    const peer = this.resolveP2pPeer(payload.targetUid, payload.targetUsername);
    if (peer.isJailed) throw new Error('Target sedang menjalani masa tahanan Polsek.');

    const mode = payload.mode === 'lender_offer' ? 'lender_offer' : 'borrower_request';
    const lenderUid = mode === 'lender_offer' ? ch.uid : peer.uid;
    const borrowerUid = mode === 'borrower_request' ? ch.uid : peer.uid;

    const borrowerLimits = getEffectiveP2pLimits(
      borrowerUid === ch.uid ? ch : { createdAtMs: nowMs - 7 * 86_400_000, completedShifts: 5 },
      nowMs
    );
    const sched = computeP2pLoanSchedule(
      payload.principal,
      payload.interestRate,
      payload.termCycles,
      P2P_CONFIG,
      borrowerLimits.maxLoanPrincipal
    );
    if (!sched.ok) throw new Error(sched.error);

    const noteRes = sanitizeP2pNote(payload.note);
    if (!noteRes.ok) throw new Error(noteRes.error);
    const colNoteRes = sanitizeP2pNote(payload.collateralNote, 80);
    if (!colNoteRes.ok) throw new Error(colNoteRes.error);

    if (mode === 'lender_offer' && ch.money < sched.principal) {
      throw new Error(`Uang tunai tidak cukup untuk menawarkan pinjaman Rp ${sched.principal.toLocaleString('id-ID')}.`);
    }

    const borrowerCount = this.state.p2pLoans.filter(
      (l) => l.borrowerUid === borrowerUid && (l.status === 'active' || (l.status === 'pending' && l.expiresAtMs > nowMs))
    ).length;
    if (borrowerCount >= P2P_CONFIG.loan.maxActiveAsBorrower) {
      throw new Error(`Peminjam maksimal memiliki ${P2P_CONFIG.loan.maxActiveAsBorrower} pinjaman P2P aktif.`);
    }

    const loan: P2pLoanDoc = {
      id: `p2pl_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      uids: [lenderUid, borrowerUid],
      proposerUid: ch.uid,
      mode,
      lenderUid,
      lenderName: lenderUid === ch.uid ? ch.name : peer.characterName,
      ...(lenderUid === ch.uid ? (ch.username ? { lenderUsername: ch.username } : {}) : (peer.username ? { lenderUsername: peer.username } : {})),
      borrowerUid,
      borrowerName: borrowerUid === ch.uid ? ch.name : peer.characterName,
      ...(borrowerUid === ch.uid ? (ch.username ? { borrowerUsername: ch.username } : {}) : (peer.username ? { borrowerUsername: peer.username } : {})),
      principal: sched.principal,
      interestRate: sched.interestRate,
      totalRepayable: sched.totalRepayable,
      termCycles: sched.termCycles,
      installment: sched.installment,
      remaining: sched.totalRepayable,
      paidCycles: 0,
      missedCount: 0,
      lastPenaltyCycle: 0,
      nextDueAtMs: null,
      collateralType: payload.collateralType || 'none',
      ...(payload.collateralRefId ? { collateralRefId: payload.collateralRefId } : {}),
      collateralNote: colNoteRes.note || '',
      note: noteRes.note || 'Kontrak pinjaman warga',
      status: 'pending',
      createdAtMs: nowMs,
      expiresAtMs: nowMs + P2P_CONFIG.loan.expireMs,
      activatedAtMs: null,
      updatedAtMs: nowMs,
    };

    this.state.p2pLoans = [loan, ...this.state.p2pLoans];
    this.state.character = { ...ch, p2pLastActionAtMs: nowMs, updatedAt: nowMs };
    this.emit();
    return { ok: true, loan };
  }

  respondP2pLoan(payload: { loanId: string; action: 'accept' | 'reject' | 'cancel' }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    const loan = this.state.p2pLoans.find((l) => l.id === payload.loanId);
    if (!loan) throw new Error('Kontrak pinjaman tidak ditemukan.');
    if (!loan.uids.includes(ch.uid)) throw new Error('Bukan kontrak pinjaman milikmu.');
    if (loan.status !== 'pending') throw new Error(`Kontrak sudah berstatus ${loan.status}.`);

    if (nowMs > loan.expiresAtMs) {
      this.state.p2pLoans = this.state.p2pLoans.map((l) =>
        l.id === loan.id ? { ...l, status: 'expired', updatedAtMs: nowMs } : l
      );
      this.emit();
      throw new Error('Tawaran pinjaman sudah kedaluwarsa.');
    }

    if (payload.action === 'cancel') {
      if (ch.uid !== loan.proposerUid) throw new Error('Hanya pembuat pengajuan yang dapat membatalkan.');
      this.state.p2pLoans = this.state.p2pLoans.map((l) =>
        l.id === loan.id ? { ...l, status: 'cancelled', updatedAtMs: nowMs } : l
      );
      this.emit();
      return { ok: true, loanId: loan.id, status: 'cancelled' as const };
    }

    if (ch.uid === loan.proposerUid) throw new Error('Menunggu respon dari pihak lawan kontrak.');
    if (payload.action === 'reject') {
      this.state.p2pLoans = this.state.p2pLoans.map((l) =>
        l.id === loan.id ? { ...l, status: 'rejected', updatedAtMs: nowMs } : l
      );
      this.emit();
      return { ok: true, loanId: loan.id, status: 'rejected' as const };
    }

    this.assertNotJailedSim(nowMs);
    this.assertNotP2pRestrictedSim(nowMs);

    const isSelfLender = ch.uid === loan.lenderUid;
    const peerUid = isSelfLender ? loan.borrowerUid : loan.lenderUid;
    const peer = this.state.socialDirectory.find((p) => p.uid === peerUid);
    const lenderMoney = isSelfLender ? ch.money : Number(peer?.money ?? 500_000);
    if (lenderMoney < loan.principal) {
      throw new Error(`Uang tunai ${loan.lenderName} tidak cukup untuk mencairkan pinjaman.`);
    }
    this.recordPairActivitySim(loan.lenderUid, loan.borrowerUid, loan.principal, 'loan_disburse', nowMs);

    let nextSelfMoney = ch.money;
    if (isSelfLender) {
      nextSelfMoney -= loan.principal;
      this.patchPeerInDirectory(loan.borrowerUid, (p) => ({
        ...p,
        money: Number(p.money ?? 500_000) + loan.principal,
      }));
      this.addTx('expense', 'p2p_loan_out', loan.principal, nextSelfMoney, `Cairkan pinjaman P2P ke ${loan.borrowerName}`);
    } else {
      nextSelfMoney += loan.principal;
      this.patchPeerInDirectory(loan.lenderUid, (p) => ({
        ...p,
        money: Number(p.money ?? 500_000) - loan.principal,
      }));
      this.addTx('income', 'p2p_loan_in', loan.principal, nextSelfMoney, `Terima pinjaman P2P dari ${loan.lenderName}`);
    }

    const nextDueAtMs = nowMs + P2P_CONFIG.loan.cycleMs;
    this.state.character = { ...ch, money: nextSelfMoney, updatedAt: nowMs };
    this.state.p2pLoans = this.state.p2pLoans.map((l) =>
      l.id === loan.id
        ? { ...l, status: 'active', activatedAtMs: nowMs, nextDueAtMs, updatedAtMs: nowMs }
        : l
    );
    this.state.ledger = [
      {
        id: `led_pld_${nowMs}`,
        from: loan.lenderUid,
        to: loan.borrowerUid,
        amount: loan.principal,
        reason: 'p2p_loan_disbursement',
        refId: loan.id,
        atMs: nowMs,
      },
      ...this.state.ledger,
    ];
    this.emit();
    return { ok: true, loanId: loan.id, status: 'active' as const, nextDueAtMs, money: nextSelfMoney };
  }

  repayP2pLoan(payload: { loanId: string; mode?: 'installment' | 'full'; source?: 'wallet' | 'bank' }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    const loan = this.state.p2pLoans.find((l) => l.id === payload.loanId);
    if (!loan) throw new Error('Pinjaman P2P tidak ditemukan.');
    if (loan.borrowerUid !== ch.uid) throw new Error('Hanya peminjam yang dapat melunasi pinjaman ini.');
    if (loan.status !== 'active' && loan.status !== 'defaulted') {
      throw new Error(`Pinjaman sudah berstatus ${loan.status}.`);
    }

    this.assertNotJailedSim(nowMs);
    this.assertNotP2pRestrictedSim(nowMs);

    const source: 'wallet' | 'bank' = payload.source === 'bank' ? 'bank' : 'wallet';
    const payMode = payload.mode === 'full' ? 'full' : 'installment';
    const basePay = payMode === 'full' ? loan.remaining : Math.min(loan.remaining, loan.installment);
    const nextDue = Number(loan.nextDueAtMs || nowMs + P2P_CONFIG.loan.cycleMs);
    const lateFee = computeP2pLoanLateFee(basePay, nextDue, nowMs, 'unpaid', P2P_CONFIG);
    const totalPay = basePay + lateFee;

    this.recordPairActivitySim(ch.uid, loan.lenderUid, totalPay, 'loan_repay', nowMs);

    let nextMoney = ch.money;
    let nextBank = this.state.bankAccount?.balance ?? 0;

    if (source === 'bank') {
      if (!this.state.bankAccount) throw new Error('Kamu belum memiliki rekening Bank Priangan.');
      if (nextBank < totalPay) throw new Error(`Saldo bank kurang. Butuh Rp ${totalPay.toLocaleString('id-ID')}.`);
      nextBank -= totalPay;
      this.state.bankAccount = { ...this.state.bankAccount, balance: nextBank, updatedAtMs: nowMs };
      this.patchPeerInDirectory(loan.lenderUid, (p) => ({
        ...p,
        bankBalance: Number(p.bankBalance ?? 500_000) + totalPay,
      }));
    } else {
      if (nextMoney < totalPay) throw new Error(`Uang tunai kurang. Butuh Rp ${totalPay.toLocaleString('id-ID')}.`);
      nextMoney -= totalPay;
      this.patchPeerInDirectory(loan.lenderUid, (p) => ({
        ...p,
        money: Number(p.money ?? 500_000) + totalPay,
      }));
      this.addTx('expense', 'p2p_loan_repay', totalPay, nextMoney, `Bayar cicilan pinjaman ke ${loan.lenderName}`);
    }

    const nextRemaining = Math.max(0, loan.remaining - basePay);
    const paidOff = nextRemaining <= 0;
    const curScore = ch.creditScore ?? bankJson.creditScore.defaultScore;
    const nextScore = Math.max(
      bankJson.creditScore.min,
      Math.min(
        bankJson.creditScore.max,
        curScore + (lateFee === 0 ? P2P_CONFIG.loan.onTimeCreditBonus : 0) + (paidOff ? P2P_CONFIG.loan.paidOffCreditBonus : 0)
      )
    );
    const nextRep = Math.max(
      0,
      Math.min(100, (ch.reputation ?? 50) + (lateFee === 0 ? P2P_CONFIG.loan.onTimeRepDelta : 0))
    );

    this.state.character = { ...ch, money: nextMoney, creditScore: nextScore, reputation: nextRep, updatedAt: nowMs };
    if (this.state.bankAccount) {
      this.state.bankAccount = { ...this.state.bankAccount, creditScore: nextScore, updatedAtMs: nowMs };
    }
    this.state.p2pLoans = this.state.p2pLoans.map((l) =>
      l.id === loan.id
        ? {
            ...l,
            remaining: nextRemaining,
            paidCycles: l.paidCycles + 1,
            nextDueAtMs: paidOff ? nextDue : nextDue + P2P_CONFIG.loan.cycleMs,
            missedCount: 0,
            status: paidOff ? 'paid' : 'active',
            updatedAtMs: nowMs,
          }
        : l
    );
    const syncedBillId = `p2ploan_${loan.id}_c${loan.paidCycles + 1}`;
    this.state.bills = this.state.bills.map((b) =>
      b.id === syncedBillId && b.status !== 'paid' ? { ...b, lateFee, status: 'paid', paidAtMs: nowMs } : b
    );
    this.state.ledger = [
      {
        id: `led_plr_${nowMs}`,
        from: ch.uid,
        to: loan.lenderUid,
        amount: totalPay,
        reason: paidOff ? 'p2p_loan_paid_off' : 'p2p_loan_repayment',
        refId: loan.id,
        atMs: nowMs,
      },
      ...this.state.ledger,
    ];
    this.emit();
    return {
      ok: true,
      loanId: loan.id,
      status: paidOff ? ('paid' as const) : ('active' as const),
      paidAmount: totalPay,
      lateFee,
      remaining: nextRemaining,
      creditScore: nextScore,
      reputation: nextRep,
      money: nextMoney,
      bankBalance: nextBank,
    };
  }

  createPlayerGig(payload: { title: string; description?: string; category: PlayerGigCategory; reward: number }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    this.assertNotJailedSim(nowMs);
    this.assertNotP2pRestrictedSim(nowMs);
    this.assertP2pCooldownSim(nowMs);

    const cleanTitle = sanitizeAndFilterMessage(payload.title, { maxLength: 60, blockLinks: true, rejectAnyLink: true });
    if (cleanTitle.length < 4) throw new Error('Judul jasa minimal 4 karakter.');
    const descRes = sanitizeP2pNote(payload.description, 160);
    if (!descRes.ok) throw new Error(descRes.error);

    const limits = getEffectiveP2pLimits(ch, nowMs);
    const quote = computePlayerGigQuote(payload.reward, P2P_CONFIG, limits.maxGigEscrow);
    if (!quote.ok) throw new Error(quote.error);

    const openCount = this.state.p2pGigs.filter(
      (g) => g.posterUid === ch.uid && (g.status === 'in_progress' || g.status === 'submitted' || (g.status === 'open' && g.expiresAtMs > nowMs))
    ).length;
    if (openCount >= P2P_CONFIG.gig.maxOpenGigsPerPoster) {
      throw new Error(`Maksimal ${P2P_CONFIG.gig.maxOpenGigsPerPoster} pesanan jasa aktif bersamaan.`);
    }
    if (ch.money < quote.reward) {
      throw new Error(`Uang tunai kurang untuk escrow imbalan Rp ${quote.reward.toLocaleString('id-ID')}.`);
    }

    const nextMoney = ch.money - quote.reward;
    const category = P2P_CONFIG.gig.categories.includes(payload.category) ? payload.category : 'umum';
    const gig: PlayerGigDoc = {
      id: `gig_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      posterUid: ch.uid,
      posterName: ch.name,
      ...(ch.username ? { posterUsername: ch.username } : {}),
      workerUid: null,
      workerName: null,
      workerUsername: null,
      title: cleanTitle,
      description: descRes.note || 'Pekerjaan lepas warga Cicalengka',
      category,
      reward: quote.reward,
      platformFee: quote.platformFee,
      netPayout: quote.netPayout,
      escrowHeld: quote.reward,
      status: 'open',
      submissionNote: null,
      createdAtMs: nowMs,
      expiresAtMs: nowMs + P2P_CONFIG.gig.expireMs,
      acceptedAtMs: null,
      submittedAtMs: null,
      reviewAutoReleaseAtMs: null,
      completedAtMs: null,
      updatedAtMs: nowMs,
    };

    this.state.character = { ...ch, money: nextMoney, p2pLastActionAtMs: nowMs, updatedAt: nowMs };
    this.state.p2pGigs = [gig, ...this.state.p2pGigs];
    this.addTx('expense', 'p2p_gig_escrow', quote.reward, nextMoney, `Escrow order jasa "${cleanTitle}"`);
    this.state.ledger = [
      { id: `led_ge_${nowMs}`, from: ch.uid, to: 'escrow:p2p_gig', amount: quote.reward, reason: 'p2p_gig_escrow_hold', refId: gig.id, atMs: nowMs },
      ...this.state.ledger,
    ];
    this.emit();
    return { ok: true, gig, money: nextMoney };
  }

  acceptPlayerGig(gigId: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    this.assertNotJailedSim(nowMs);
    this.assertNotP2pRestrictedSim(nowMs);

    const gig = this.state.p2pGigs.find((g) => g.id === gigId);
    if (!gig) throw new Error('Order jasa tidak ditemukan.');
    if (gig.posterUid === ch.uid) throw new Error('Tidak dapat mengambil order jasa milik sendiri.');
    if (gig.status !== 'open') throw new Error(`Order jasa sudah berstatus ${gig.status}.`);
    if (nowMs > gig.expiresAtMs) throw new Error('Order jasa sudah kedaluwarsa.');
    if (this.state.blockedPlayers.some((b) => b.targetUid === gig.posterUid)) {
      throw new Error('Order jasa diblokir karena status blokir.');
    }
    const activeWorkerCount = this.state.p2pGigs.filter(
      (g) => g.workerUid === ch.uid && (g.status === 'in_progress' || g.status === 'submitted')
    ).length;
    if (activeWorkerCount >= P2P_CONFIG.gig.maxActiveAcceptedPerWorker) {
      throw new Error(`Maksimal ${P2P_CONFIG.gig.maxActiveAcceptedPerWorker} order jasa aktif yang sedang dikerjakan.`);
    }

    this.state.p2pGigs = this.state.p2pGigs.map((g) =>
      g.id === gigId
        ? {
            ...g,
            workerUid: ch.uid,
            workerName: ch.name,
            workerUsername: ch.username || null,
            status: 'in_progress',
            acceptedAtMs: nowMs,
            updatedAtMs: nowMs,
          }
        : g
    );
    this.emit();
    return { ok: true, gigId, status: 'in_progress' as const };
  }

  submitPlayerGig(payload: { gigId: string; submissionNote?: string }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    const gig = this.state.p2pGigs.find((g) => g.id === payload.gigId);
    if (!gig) throw new Error('Order jasa tidak ditemukan.');
    if (gig.workerUid !== ch.uid) throw new Error('Hanya pekerja yang ditugaskan yang dapat melaporkan selesai.');
    if (gig.status !== 'in_progress') throw new Error(`Order jasa berstatus ${gig.status}.`);
    const noteRes = sanitizeP2pNote(payload.submissionNote, 120);
    if (!noteRes.ok) throw new Error(noteRes.error);

    const reviewAutoReleaseAtMs = nowMs + P2P_CONFIG.gig.reviewAutoReleaseMs;
    this.state.p2pGigs = this.state.p2pGigs.map((g) =>
      g.id === gig.id
        ? {
            ...g,
            status: 'submitted',
            submissionNote: noteRes.note || 'Pekerjaan selesai dilaksanakan.',
            submittedAtMs: nowMs,
            reviewAutoReleaseAtMs,
            updatedAtMs: nowMs,
          }
        : g
    );
    this.emit();
    return { ok: true, gigId: gig.id, status: 'submitted' as const, reviewAutoReleaseAtMs };
  }

  resolvePlayerGig(payload: { gigId: string; action: 'approve' | 'cancel' | 'auto_release' | 'abandon' }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    const gig = this.state.p2pGigs.find((g) => g.id === payload.gigId);
    if (!gig) throw new Error('Order jasa tidak ditemukan.');

    if (payload.action === 'abandon') {
      if (gig.workerUid !== ch.uid) throw new Error('Hanya pekerja yang dapat melepas order.');
      if (gig.status !== 'in_progress') throw new Error('Hanya order berjalan yang dapat dilepas.');
      this.state.p2pGigs = this.state.p2pGigs.map((g) =>
        g.id === gig.id ? { ...g, workerUid: null, workerName: null, workerUsername: null, status: 'open', acceptedAtMs: null, updatedAtMs: nowMs } : g
      );
      this.emit();
      return { ok: true, gigId: gig.id, status: 'open' as const };
    }

    if (payload.action === 'cancel') {
      if (gig.posterUid !== ch.uid) throw new Error('Hanya pembuat order yang dapat membatalkan.');
      if (gig.status !== 'open') throw new Error('Order yang sudah diambil tidak dapat dibatalkan sepihak.');
      const nextMoney = ch.money + gig.escrowHeld;
      this.state.character = { ...ch, money: nextMoney, updatedAt: nowMs };
      this.state.p2pGigs = this.state.p2pGigs.map((g) =>
        g.id === gig.id ? { ...g, status: 'cancelled', escrowHeld: 0, updatedAtMs: nowMs } : g
      );
      this.addTx('income', 'p2p_gig_refund', gig.escrowHeld, nextMoney, `Refund escrow order jasa "${gig.title}"`);
      this.state.ledger = [
        { id: `led_gr_${nowMs}`, from: 'escrow:p2p_gig', to: ch.uid, amount: gig.escrowHeld, reason: 'p2p_gig_escrow_refund', refId: gig.id, atMs: nowMs },
        ...this.state.ledger,
      ];
      this.emit();
      return { ok: true, gigId: gig.id, status: 'cancelled' as const, money: nextMoney };
    }

    if (!gig.workerUid) throw new Error('Belum ada pekerja pada order jasa ini.');
    if (payload.action === 'approve') {
      if (gig.posterUid !== ch.uid) throw new Error('Hanya pemberi order yang dapat menyetujui.');
      if (gig.status !== 'in_progress' && gig.status !== 'submitted') throw new Error(`Order jasa berstatus ${gig.status}.`);
    } else {
      if (gig.workerUid !== ch.uid) throw new Error('Hanya pekerja yang dapat mencairkan auto-release.');
      if (gig.status !== 'submitted') throw new Error('Laporan hasil kerja belum dikirim.');
      if (nowMs < (gig.reviewAutoReleaseAtMs || Number.MAX_SAFE_INTEGER)) {
        throw new Error('Masa tunggu tinjauan pemberi order belum selesai.');
      }
    }

    this.recordPairActivitySim(gig.posterUid, gig.workerUid, gig.netPayout, 'gig_payout', nowMs);

    let nextSelfMoney = ch.money;
    if (gig.workerUid === ch.uid) {
      nextSelfMoney += gig.netPayout;
      this.state.character = {
        ...ch,
        money: nextSelfMoney,
        reputation: Math.min(100, (ch.reputation ?? 50) + P2P_CONFIG.gig.completionRepDelta),
        updatedAt: nowMs,
      };
      this.addTx('income', 'p2p_gig_income', gig.netPayout, nextSelfMoney, `Upah jasa "${gig.title}"`);
    } else {
      this.patchPeerInDirectory(gig.workerUid, (p) => ({ ...p, money: Number(p.money ?? 500_000) + gig.netPayout }));
    }
    if (gig.platformFee > 0) this.addTreasuryTax(gig.platformFee, 'income');

    this.state.p2pGigs = this.state.p2pGigs.map((g) =>
      g.id === gig.id ? { ...g, status: 'completed', escrowHeld: 0, completedAtMs: nowMs, updatedAtMs: nowMs } : g
    );
    this.state.ledger = [
      {
        id: `led_gp_${nowMs}`,
        from: 'escrow:p2p_gig',
        to: gig.workerUid,
        amount: gig.netPayout,
        taxAmount: gig.platformFee,
        reason: 'p2p_gig_payout',
        refId: gig.id,
        atMs: nowMs,
      },
      ...this.state.ledger,
    ];
    this.emit();
    return {
      ok: true,
      gigId: gig.id,
      status: 'completed' as const,
      netPayout: gig.netPayout,
      platformFee: gig.platformFee,
      money: gig.workerUid === ch.uid ? nextSelfMoney : undefined,
    };
  }

  proposeBusinessPartnership(payload: {
    businessId: string;
    targetUid?: string;
    targetUsername?: string;
    roleTitle?: string;
    sharePercent: number;
    note?: string;
  }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    this.assertNotJailedSim(nowMs);
    this.assertNotP2pRestrictedSim(nowMs);
    this.assertP2pCooldownSim(nowMs);

    const biz = this.state.businesses.find((b) => b.id === payload.businessId);
    if (!biz) throw new Error('Bisnis tidak ditemukan.');
    if (biz.ownerId !== ch.uid) throw new Error('Hanya pemilik bisnis yang dapat mengundang mitra.');
    if (biz.status !== 'active') throw new Error('Bisnis harus berstatus aktif.');

    const peer = this.resolveP2pPeer(payload.targetUid, payload.targetUsername);
    const activePartners = biz.partners || [];
    if (activePartners.length >= P2P_CONFIG.partnership.maxPartnersPerBusiness) {
      throw new Error(`Maksimal ${P2P_CONFIG.partnership.maxPartnersPerBusiness} mitra aktif per bisnis.`);
    }
    if (activePartners.some((p) => p.uid === peer.uid)) {
      throw new Error('Warga tersebut sudah menjadi mitra bisnis ini.');
    }
    const existingSum = activePartners.reduce((acc, p) => acc + p.sharePercent, 0);
    const shareCheck = validatePartnershipSharePercent(payload.sharePercent, existingSum);
    if (!shareCheck.ok) throw new Error(shareCheck.error);
    const noteRes = sanitizeP2pNote(payload.note);
    if (!noteRes.ok) throw new Error(noteRes.error);

    const partnership: BusinessPartnershipDoc = {
      id: `prt_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      uids: [ch.uid, peer.uid],
      businessId: biz.id,
      businessName: biz.name,
      businessType: biz.type,
      ownerUid: ch.uid,
      ownerName: ch.name,
      ...(ch.username ? { ownerUsername: ch.username } : {}),
      partnerUid: peer.uid,
      partnerName: peer.characterName,
      ...(peer.username ? { partnerUsername: peer.username } : {}),
      roleTitle: (payload.roleTitle || 'Mitra Usaha').trim().slice(0, 36) || 'Mitra Usaha',
      sharePercent: shareCheck.sharePercent,
      note: noteRes.note || 'Undangan kemitraan bagi hasil',
      totalProfitShared: 0,
      status: 'pending',
      createdAtMs: nowMs,
      expiresAtMs: nowMs + P2P_CONFIG.partnership.expireMs,
      acceptedAtMs: null,
      updatedAtMs: nowMs,
    };

    this.state.businessPartnerships = [partnership, ...this.state.businessPartnerships];
    this.state.character = { ...ch, p2pLastActionAtMs: nowMs, updatedAt: nowMs };
    this.emit();
    return { ok: true, partnership };
  }

  respondBusinessPartnership(payload: { partnershipId: string; action: 'accept' | 'reject' | 'cancel' | 'terminate' }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    const part = this.state.businessPartnerships.find((p) => p.id === payload.partnershipId);
    if (!part) throw new Error('Data kemitraan tidak ditemukan.');
    if (!part.uids.includes(ch.uid)) throw new Error('Bukan kontrak kemitraan milikmu.');

    if (payload.action === 'terminate') {
      if (part.status !== 'active') throw new Error('Hanya kemitraan aktif yang dapat diakhiri.');
      this.state.businessPartnerships = this.state.businessPartnerships.map((p) =>
        p.id === part.id ? { ...p, status: 'terminated', updatedAtMs: nowMs } : p
      );
      this.state.businesses = this.state.businesses.map((b) => {
        if (b.id !== part.businessId) return b;
        const nextPartners = (b.partners || []).filter((mp) => mp.partnershipId !== part.id && mp.uid !== part.partnerUid);
        return { ...b, partners: nextPartners, partnerUids: nextPartners.map((mp) => mp.uid), updatedAtMs: nowMs };
      });
      this.emit();
      return { ok: true, partnershipId: part.id, status: 'terminated' as const };
    }

    if (part.status !== 'pending') throw new Error(`Undangan kemitraan sudah ${part.status}.`);
    if (payload.action === 'cancel') {
      if (ch.uid !== part.ownerUid) throw new Error('Hanya pemilik bisnis yang dapat membatalkan.');
      this.state.businessPartnerships = this.state.businessPartnerships.map((p) =>
        p.id === part.id ? { ...p, status: 'cancelled', updatedAtMs: nowMs } : p
      );
      this.emit();
      return { ok: true, partnershipId: part.id, status: 'cancelled' as const };
    }
    if (payload.action === 'reject') {
      if (ch.uid !== part.partnerUid) throw new Error('Hanya calon mitra yang dapat menolak.');
      this.state.businessPartnerships = this.state.businessPartnerships.map((p) =>
        p.id === part.id ? { ...p, status: 'rejected', updatedAtMs: nowMs } : p
      );
      this.emit();
      return { ok: true, partnershipId: part.id, status: 'rejected' as const };
    }

    if (ch.uid !== part.partnerUid) throw new Error('Hanya calon mitra yang dapat menerima.');
    this.assertNotJailedSim(nowMs);
    this.assertNotP2pRestrictedSim(nowMs);

    const biz = this.state.businesses.find((b) => b.id === part.businessId);
    const curPartners = biz?.partners || [];
    const curSum = curPartners.reduce((acc, p) => acc + p.sharePercent, 0);
    const shareCheck = validatePartnershipSharePercent(part.sharePercent, curSum);
    if (!shareCheck.ok) throw new Error(shareCheck.error);

    const newSummary: BusinessPartnerSummary = {
      partnershipId: part.id,
      uid: part.partnerUid,
      name: ch.uid === part.partnerUid ? ch.name : part.partnerName,
      ...(part.partnerUsername ? { username: part.partnerUsername } : {}),
      roleTitle: part.roleTitle,
      sharePercent: shareCheck.sharePercent,
      joinedAtMs: nowMs,
    };
    const nextPartners = [...curPartners, newSummary];

    this.state.businessPartnerships = this.state.businessPartnerships.map((p) =>
      p.id === part.id ? { ...p, status: 'active', acceptedAtMs: nowMs, updatedAtMs: nowMs } : p
    );
    if (biz) {
      this.state.businesses = this.state.businesses.map((b) =>
        b.id === biz.id
          ? { ...b, partners: nextPartners, partnerUids: nextPartners.map((mp) => mp.uid), updatedAtMs: nowMs }
          : b
      );
    }
    this.emit();
    return { ok: true, partnershipId: part.id, status: 'active' as const, partners: nextPartners };
  }

  createGroupSaving(payload: { title: string; targetAmount: number; memberUids?: string[] }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    this.assertNotJailedSim(nowMs);
    this.assertNotP2pRestrictedSim(nowMs);

    const cleanTitle = sanitizeAndFilterMessage(payload.title, { maxLength: 60, blockLinks: true, rejectAnyLink: true });
    if (cleanTitle.length < 3) throw new Error('Nama kas kelompok minimal 3 karakter.');
    const targetRes = parsePositiveRupiah(
      payload.targetAmount,
      P2P_CONFIG.groupSaving.minTargetAmount,
      P2P_CONFIG.groupSaving.maxTargetAmount,
      'Target kas kelompok'
    );
    if (!targetRes.ok) throw new Error(targetRes.error);

    const members = Array.from(new Set([ch.uid, ...(payload.memberUids || []).map((x) => x.trim()).filter(Boolean)]));
    if (members.length > P2P_CONFIG.groupSaving.maxMembers) {
      throw new Error(`Maksimal ${P2P_CONFIG.groupSaving.maxMembers} anggota per kas kelompok.`);
    }
    const openCount = this.state.groupSavings.filter((s) => s.creatorUid === ch.uid && s.status === 'open').length;
    if (openCount >= P2P_CONFIG.groupSaving.maxActivePerCreator) {
      throw new Error(`Maksimal ${P2P_CONFIG.groupSaving.maxActivePerCreator} kas kelompok aktif.`);
    }

    const saving: GroupSavingDoc = {
      id: `sav_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      creatorUid: ch.uid,
      creatorName: ch.name,
      ...(ch.username ? { creatorUsername: ch.username } : {}),
      title: cleanTitle,
      targetAmount: targetRes.amount,
      currentAmount: 0,
      memberUids: members,
      contributions: {},
      status: 'open',
      createdAtMs: nowMs,
      withdrawnAtMs: null,
      updatedAtMs: nowMs,
    };

    this.state.groupSavings = [saving, ...this.state.groupSavings];
    this.emit();
    return { ok: true, saving };
  }

  contributeGroupSaving(payload: { savingId: string; amount: number }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    this.assertNotJailedSim(nowMs);
    this.assertNotP2pRestrictedSim(nowMs);

    const saving = this.state.groupSavings.find((s) => s.id === payload.savingId);
    if (!saving) throw new Error('Kas kelompok tidak ditemukan.');
    if (saving.status !== 'open') throw new Error(`Kas kelompok sudah ${saving.status}.`);
    if (!saving.memberUids.includes(ch.uid)) throw new Error('Kamu bukan anggota kas kelompok ini.');

    const amtRes = parsePositiveRupiah(
      payload.amount,
      P2P_CONFIG.groupSaving.minContribution,
      P2P_CONFIG.groupSaving.maxTargetAmount,
      'Nominal setoran'
    );
    if (!amtRes.ok) throw new Error(amtRes.error);
    if (ch.money < amtRes.amount) throw new Error('Uang tunai dompet tidak cukup.');

    const nextMoney = ch.money - amtRes.amount;
    const prev = saving.contributions[ch.uid];
    const nextContrib: Record<string, GroupSavingContribution> = {
      ...saving.contributions,
      [ch.uid]: {
        uid: ch.uid,
        name: ch.name,
        ...(ch.username ? { username: ch.username } : {}),
        contributed: (prev?.contributed || 0) + amtRes.amount,
        lastAtMs: nowMs,
      },
    };
    const nextTotal = saving.currentAmount + amtRes.amount;

    this.state.character = { ...ch, money: nextMoney, updatedAt: nowMs };
    this.state.groupSavings = this.state.groupSavings.map((s) =>
      s.id === saving.id ? { ...s, currentAmount: nextTotal, contributions: nextContrib, updatedAtMs: nowMs } : s
    );
    this.addTx('expense', 'group_saving_in', amtRes.amount, nextMoney, `Setor urunan kas "${saving.title}"`);
    this.state.ledger = [
      { id: `led_gsi_${nowMs}`, from: ch.uid, to: 'pot:group_saving', amount: amtRes.amount, reason: 'group_saving_contribute', refId: saving.id, atMs: nowMs },
      ...this.state.ledger,
    ];
    this.emit();
    return { ok: true, savingId: saving.id, currentAmount: nextTotal, money: nextMoney };
  }

  withdrawGroupSaving(payload: { savingId: string; action?: 'withdraw' | 'cancel' }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    const action = payload.action === 'cancel' ? 'cancel' : 'withdraw';
    const saving = this.state.groupSavings.find((s) => s.id === payload.savingId);
    if (!saving) throw new Error('Kas kelompok tidak ditemukan.');
    if (saving.creatorUid !== ch.uid) throw new Error('Hanya pembuat kas yang dapat mencairkan atau membubarkan.');
    if (saving.status !== 'open') throw new Error(`Kas kelompok sudah ${saving.status}.`);

    if (action === 'cancel') {
      let nextSelfMoney = ch.money;
      for (const c of Object.values(saving.contributions)) {
        if (c.contributed <= 0) continue;
        if (c.uid === ch.uid) {
          nextSelfMoney += c.contributed;
          this.addTx('income', 'group_saving_refund', c.contributed, nextSelfMoney, `Refund kas "${saving.title}"`);
        } else {
          this.patchPeerInDirectory(c.uid, (p) => ({ ...p, money: Number(p.money ?? 500_000) + c.contributed }));
        }
      }
      this.state.character = { ...ch, money: nextSelfMoney, updatedAt: nowMs };
      this.state.groupSavings = this.state.groupSavings.map((s) =>
        s.id === saving.id ? { ...s, status: 'cancelled', currentAmount: 0, updatedAtMs: nowMs } : s
      );
      this.emit();
      return { ok: true, savingId: saving.id, status: 'cancelled' as const, money: nextSelfMoney };
    }

    if (saving.currentAmount <= 0) throw new Error('Belum ada dana terkumpul untuk dicairkan.');
    const pool = saving.currentAmount;
    const nextMoney = ch.money + pool;
    this.state.character = { ...ch, money: nextMoney, updatedAt: nowMs };
    this.state.groupSavings = this.state.groupSavings.map((s) =>
      s.id === saving.id ? { ...s, status: 'withdrawn', withdrawnAtMs: nowMs, updatedAtMs: nowMs } : s
    );
    this.addTx('income', 'group_saving_out', pool, nextMoney, `Cairkan kas kelompok "${saving.title}"`);
    this.state.ledger = [
      { id: `led_gso_${nowMs}`, from: 'pot:group_saving', to: ch.uid, amount: pool, reason: 'group_saving_withdraw', refId: saving.id, atMs: nowMs },
      ...this.state.ledger,
    ];
    this.emit();
    return { ok: true, savingId: saving.id, status: 'withdrawn' as const, withdrawnAmount: pool, money: nextMoney };
  }

  reportP2pTransaction(payload: {
    targetUid?: string;
    targetUsername?: string;
    targetType: P2pReportTargetType;
    targetRefId?: string;
    reason: string;
    details?: string;
  }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    const peer = this.resolveP2pPeer(payload.targetUid, payload.targetUsername);
    const cleanReason = sanitizeAndFilterMessage(payload.reason, { maxLength: 80, blockLinks: true, rejectAnyLink: true });
    if (cleanReason.length < 4) throw new Error('Jelaskan alasan laporan minimal 4 karakter.');
    const detailsRes = sanitizeP2pNote(payload.details, 200);
    if (!detailsRes.ok) throw new Error(detailsRes.error);

    const recentWindowStart = nowMs - P2P_CONFIG.antiAbuse.reportWindowMs;
    const existingForTarget = this.state.p2pReports.filter(
      (r) => r.reportedUid === peer.uid && r.createdAtMs >= recentWindowStart
    );
    const uniqueReporters = new Set<string>([ch.uid, ...existingForTarget.map((r) => r.reporterUid)]);
    const autoRestricted = uniqueReporters.size >= P2P_CONFIG.antiAbuse.reportsThresholdForRestriction;

    const report: P2pReportDoc = {
      id: `rep_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      reporterUid: ch.uid,
      reporterName: ch.name,
      reportedUid: peer.uid,
      reportedName: peer.characterName,
      targetType: payload.targetType || 'other',
      targetRefId: payload.targetRefId || '',
      reason: cleanReason,
      details: detailsRes.note || '',
      evidenceSnapshot: { refId: payload.targetRefId || 'manual', type: payload.targetType },
      status: autoRestricted ? 'auto_restricted' : 'submitted',
      createdAtMs: nowMs,
    };
    this.state.p2pReports = [report, ...this.state.p2pReports];
    if (autoRestricted) {
      const restrictedUntilMs = nowMs + P2P_CONFIG.antiAbuse.restrictionDurationMs;
      this.state.p2pAbuseFlags = [
        {
          id: `flg_rep_${nowMs}`,
          uids: [peer.uid],
          targetUid: peer.uid,
          flagType: 'community_reports',
          severity: 'throttled',
          details: `${uniqueReporters.size} warga melaporkan aktivitas P2P: ${cleanReason}`,
          restrictedUntilMs,
          createdAtMs: nowMs,
        },
        ...this.state.p2pAbuseFlags,
      ];
    }
    this.emit();
    return { ok: true, report, autoRestricted };
  }

  // Test helpers untuk skenario Step 7 di Vitest
  injectIncomingP2pLoanForTest(
    lender: { uid: string; name: string; username?: string },
    principal: number,
    interestRate = 0.05,
    termCycles = 2
  ) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const nowMs = Date.now();
    const sched = computeP2pLoanSchedule(principal, interestRate, termCycles);
    if (!sched.ok) throw new Error(sched.error);
    const loan: P2pLoanDoc = {
      id: `p2pl_in_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      uids: [lender.uid, ch.uid],
      proposerUid: lender.uid,
      mode: 'lender_offer',
      lenderUid: lender.uid,
      lenderName: lender.name,
      ...(lender.username ? { lenderUsername: lender.username } : {}),
      borrowerUid: ch.uid,
      borrowerName: ch.name,
      ...(ch.username ? { borrowerUsername: ch.username } : {}),
      principal: sched.principal,
      interestRate: sched.interestRate,
      totalRepayable: sched.totalRepayable,
      termCycles: sched.termCycles,
      installment: sched.installment,
      remaining: sched.totalRepayable,
      paidCycles: 0,
      missedCount: 0,
      lastPenaltyCycle: 0,
      nextDueAtMs: null,
      collateralType: 'none',
      collateralNote: '',
      note: 'Tawaran modal usaha warga',
      status: 'pending',
      createdAtMs: nowMs,
      expiresAtMs: nowMs + P2P_CONFIG.loan.expireMs,
      activatedAtMs: null,
      updatedAtMs: nowMs,
    };
    this.state.p2pLoans = [loan, ...this.state.p2pLoans];
    this.emit();
    return loan;
  }

  injectIncomingGigForTest(
    poster: { uid: string; name: string; username?: string },
    title: string,
    reward: number,
    category: PlayerGigCategory = 'antar_barang'
  ) {
    const nowMs = Date.now();
    const quote = computePlayerGigQuote(reward);
    if (!quote.ok) throw new Error(quote.error);
    const gig: PlayerGigDoc = {
      id: `gig_in_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      posterUid: poster.uid,
      posterName: poster.name,
      ...(poster.username ? { posterUsername: poster.username } : {}),
      workerUid: null,
      workerName: null,
      workerUsername: null,
      title,
      description: 'Order jasa dari warga sekitar',
      category,
      reward: quote.reward,
      platformFee: quote.platformFee,
      netPayout: quote.netPayout,
      escrowHeld: quote.reward,
      status: 'open',
      submissionNote: null,
      createdAtMs: nowMs,
      expiresAtMs: nowMs + P2P_CONFIG.gig.expireMs,
      acceptedAtMs: null,
      submittedAtMs: null,
      reviewAutoReleaseAtMs: null,
      completedAtMs: null,
      updatedAtMs: nowMs,
    };
    this.state.p2pGigs = [gig, ...this.state.p2pGigs];
    this.emit();
    return gig;
  }

  simulatePeerReportForTest(reporterUid: string, reporterName: string, reportedUid: string, reason = 'Dugaan penipuan') {
    const nowMs = Date.now();
    const peer = this.state.socialDirectory.find((p) => p.uid === reportedUid);
    const report: P2pReportDoc = {
      id: `rep_peer_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      reporterUid,
      reporterName,
      reportedUid,
      reportedName: peer?.characterName || 'Warga',
      targetType: 'transfer',
      targetRefId: 'ref_test',
      reason,
      details: '',
      evidenceSnapshot: { refId: 'ref_test' },
      status: 'submitted',
      createdAtMs: nowMs,
    };
    this.state.p2pReports = [report, ...this.state.p2pReports];
    this.emit();
    return report;
  }

  setCharacterCreatedAndShiftsForTest(createdAtMs: number, completedShifts: number) {
    if (!this.state.character) return;
    this.state.character = {
      ...this.state.character,
      createdAt: createdAtMs,
      completedShifts,
    };
    this.emit();
  }

  setCharacterMoneyForTest(money: number) {
    if (!this.state.character) return;
    this.state.character = { ...this.state.character, money };
    this.emit();
  }

  simulatePeerAcceptPartnershipForTest(partnershipId: string) {
    const nowMs = Date.now();
    const part = this.state.businessPartnerships.find((p) => p.id === partnershipId);
    if (!part) throw new Error('Data kemitraan tidak ditemukan.');
    if (part.status !== 'pending') throw new Error(`Kemitraan berstatus ${part.status}.`);
    const biz = this.state.businesses.find((b) => b.id === part.businessId);
    const curPartners = biz?.partners || [];
    const newSummary: BusinessPartnerSummary = {
      partnershipId: part.id,
      uid: part.partnerUid,
      name: part.partnerName,
      ...(part.partnerUsername ? { username: part.partnerUsername } : {}),
      roleTitle: part.roleTitle,
      sharePercent: part.sharePercent,
      joinedAtMs: nowMs,
    };
    const nextPartners = [...curPartners, newSummary];
    this.state.businessPartnerships = this.state.businessPartnerships.map((p) =>
      p.id === part.id ? { ...p, status: 'active', acceptedAtMs: nowMs, updatedAtMs: nowMs } : p
    );
    if (biz) {
      this.state.businesses = this.state.businesses.map((b) =>
        b.id === biz.id
          ? { ...b, partners: nextPartners, partnerUids: nextPartners.map((mp) => mp.uid), updatedAtMs: nowMs }
          : b
      );
    }
    this.emit();
    return { ok: true, partnershipId: part.id, status: 'active' as const, partners: nextPartners };
  }

  // --- Layanan Ojek NPC (Langkah 8) ---

  requestOjek(payload: { destinationId: string; pangkalanId?: string }) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    if (!ojekConfig.enabled) throw new Error('Layanan ojek NPC sedang tidak aktif.');
    if ((ch.currentZone || 'cicalengka') !== 'cicalengka') {
      throw new Error('Ojek NPC hanya beroperasi di wilayah Cicalengka.');
    }
    const isJailed = Boolean(
      this.state.sentence?.status === 'serving' || ch.sentence?.active
    );
    if (isJailed) throw new Error('Tidak dapat memesan ojek saat menjalani masa tahanan.');
    if (ch.activeWorkSession?.status === 'working') throw new Error('Selesaikan shift kerja terlebih dahulu.');
    if (ch.activeTrip) throw new Error('Tidak bisa memanggil ojek saat naik kereta.');
    if (ch.activeSleep) throw new Error('Bangun dari tidur sebelum memanggil ojek.');
    if (ch.currentInteriorId) throw new Error('Keluar dari ruangan sebelum memanggil ojek.');
    if (ch.drivingVehicleId || ch.passengerVehicleId) {
      throw new Error('Turun dari kendaraan saat ini terlebih dahulu.');
    }
    if (ch.activeOjekRide) throw new Error('Kamu sudah memiliki pesanan ojek aktif.');

    const dest = findOjekDestination(payload.destinationId);
    if (!dest) throw new Error('Tujuan ojek tidak valid.');

    const nowMs = Date.now();
    let pickupX = ch.lastPosition?.x ?? 0;
    let pickupZ = ch.lastPosition?.z ?? -10;
    let pickupLabel = 'Lokasi Jemput Jalan';

    if (payload.pangkalanId) {
      const pangkalan = ojekConfig.pangkalans.find((p) => p.id === payload.pangkalanId);
      if (!pangkalan) throw new Error('Pangkalan ojek tidak dikenal.');
      const distP = Math.hypot(pickupX - pangkalan.spotX, pickupZ - pangkalan.spotZ);
      if (distP > Math.max(8, ojekConfig.pangkalanPickupRadiusMeters + 6)) {
        throw new Error(`Mendekatlah ke ${pangkalan.label} terlebih dahulu.`);
      }
      pickupX = pangkalan.x;
      pickupZ = pangkalan.z;
      pickupLabel = pangkalan.label;
    }

    const laneRatio = Number(trafficJson.laneOffsetRatio ?? 0.25);
    const route = computeOjekRoadRoute(pickupX, pickupZ, dest.x, dest.z, laneRatio);
    if (route.distanceMeters < 14 && Math.hypot(dest.x - pickupX, dest.z - pickupZ) < 12) {
      throw new Error('Lokasi tujuan sudah sangat dekat dengan posisimu.');
    }

    const nearestP = findNearestPangkalan(route.snappedPickup.x, route.snappedPickup.z);
    let dispatchX = nearestP ? nearestP.pangkalan.x : 0;
    let dispatchZ = nearestP ? nearestP.pangkalan.z : -10;
    if (Math.hypot(dispatchX - route.snappedPickup.x, dispatchZ - route.snappedPickup.z) < 18) {
      const alt = ojekConfig.pangkalans.find((p) => p.id !== nearestP?.pangkalan.id);
      if (alt) {
        dispatchX = alt.x;
        dispatchZ = alt.z;
      } else {
        const snapAlt = snapPointToRoad(route.snappedPickup.x + 28, route.snappedPickup.z);
        dispatchX = snapAlt.x;
        dispatchZ = snapAlt.z;
      }
    }
    const approachRoute = computeOjekRoadRoute(
      dispatchX,
      dispatchZ,
      route.snappedPickup.x,
      route.snappedPickup.z,
      laneRatio
    );

    const clock = getGameClockInfo(nowMs, DEFAULT_GAME_CONFIG);
    const weatherSlot = (clock.dayNumber * 7 + clock.hour) % 13;
    const weather = weatherSlot === 0 ? 'hujan_deras' : weatherSlot === 1 ? 'gerimis' : 'cerah';
    const quote = computeOjekFare(route.distanceMeters, clock.hour, weather);

    if (ch.money < quote.fare) {
      throw new Error(`Saldo tidak cukup. Tarif ojek Rp ${quote.fare.toLocaleString('id-ID')}.`);
    }

    const approachRawSec = approachRoute.distanceMeters / Math.max(4, ojekConfig.approachSpeedMps);
    const approachSec = Math.max(
      ojekConfig.approachMinSec,
      Math.min(ojekConfig.approachMaxSec, approachRawSec)
    );
    const driverArrivesAtMs = nowMs + Math.round(approachSec * 1000);
    const driver = pickOjekDriverIdentity(nowMs + ch.uid.length * 97);
    const rideId = `ojek_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;

    const activeOjekRide = {
      rideId,
      driverName: driver.driverName,
      motorModelId: driver.motorModelId,
      motorColor: driver.motorColor,
      plateNumber: driver.plateNumber,
      status: 'approaching' as const,
      pickup: {
        x: route.snappedPickup.x,
        z: route.snappedPickup.z,
        label: pickupLabel,
      },
      destination: {
        id: dest.id,
        label: dest.label,
        x: route.waypoints[route.waypoints.length - 1]?.x ?? dest.x,
        z: route.waypoints[route.waypoints.length - 1]?.z ?? dest.z,
      },
      approachWaypoints: approachRoute.waypoints,
      waypoints: route.waypoints,
      distanceMeters: route.distanceMeters,
      fare: quote.fare,
      requestedAtMs: nowMs,
      driverArrivesAtMs,
      boardedAtMs: null,
      arrivesAtMs: null,
    };

    const rideDoc: OjekRideDoc = {
      id: rideId,
      uid: ch.uid,
      zone: 'cicalengka',
      ...activeOjekRide,
      approachWaypoints: approachRoute.waypoints,
      completedAtMs: null,
      cancelledAtMs: null,
      updatedAtMs: nowMs,
    };

    this.state.ojekRides = [rideDoc, ...this.state.ojekRides.slice(0, 29)];
    this.state.character = { ...ch, activeOjekRide, updatedAt: nowMs };
    this.emit();
    return { ok: true, ride: rideDoc };
  }

  boardOjek(rideId?: string) {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const active = ch.activeOjekRide;
    if (!active || active.status !== 'approaching') {
      throw new Error('Tidak ada ojek yang menunggu di titik jemput.');
    }
    if (rideId && active.rideId !== rideId) {
      throw new Error('ID pesanan ojek tidak cocok.');
    }
    const nowMs = Date.now();
    if (nowMs < active.driverArrivesAtMs - 1000) {
      const rem = Math.max(1, Math.ceil((active.driverArrivesAtMs - nowMs) / 1000));
      throw new Error(`${active.driverName} sedang menuju titik jemput (${rem} detik lagi).`);
    }
    const px = ch.lastPosition?.x ?? 0;
    const pz = ch.lastPosition?.z ?? -10;
    if (Math.hypot(px - active.pickup.x, pz - active.pickup.z) > 18) {
      throw new Error('Mendekatlah ke motor ojek di titik jemput untuk naik.');
    }
    if (ch.money < active.fare) {
      throw new Error(`Saldo kurang untuk membayar tarif ojek Rp ${active.fare.toLocaleString('id-ID')}.`);
    }

    const rideDurationMs = Math.max(
      3500,
      Math.round((active.distanceMeters / Math.max(4, ojekConfig.rideSpeedMps)) * 1000)
    );
    const arrivesAtMs = nowMs + rideDurationMs;
    const nextMoney = ch.money - active.fare;

    const updatedActive = {
      ...active,
      status: 'riding' as const,
      boardedAtMs: nowMs,
      arrivesAtMs,
    };

    this.state.character = {
      ...ch,
      money: nextMoney,
      activeOjekRide: updatedActive,
      updatedAt: nowMs,
    };
    this.state.ojekRides = this.state.ojekRides.map((r) =>
      r.id === active.rideId
        ? { ...r, status: 'riding', boardedAtMs: nowMs, arrivesAtMs, updatedAtMs: nowMs }
        : r
    );
    this.addTx(
      'expense',
      'ojek',
      active.fare,
      nextMoney,
      `Ojek NPC ke ${active.destination.label} (${active.driverName})`
    );
    this.state.ledger = [
      {
        id: `led_ojk_${nowMs}`,
        from: ch.uid,
        to: 'system_ojek',
        amount: active.fare,
        reason: 'ojek_fare',
        refId: active.rideId,
        atMs: nowMs,
      },
      ...this.state.ledger,
    ];
    this.emit();
    return { ok: true, money: nextMoney, activeOjekRide: updatedActive };
  }

  completeOjek() {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const active = ch.activeOjekRide;
    if (!active || active.status !== 'riding') {
      throw new Error('Tidak ada perjalanan ojek yang sedang berlangsung.');
    }
    const nowMs = Date.now();
    const arrivesAtMs = Number(active.arrivesAtMs || 0);
    if (nowMs < arrivesAtMs - 1500) {
      const rem = Math.max(1, Math.ceil((arrivesAtMs - nowMs) / 1000));
      throw new Error(`Masih di perjalanan ojek (${rem} detik lagi tiba).`);
    }

    const endPose = sampleOjekPoseAlongRoute(active.waypoints, 1);
    const lastPosition = {
      x: Number(endPose.x.toFixed(2)),
      y: 0.9,
      z: Number(endPose.z.toFixed(2)),
      rotY: Number(endPose.rotY.toFixed(3)),
    };

    this.state.character = {
      ...ch,
      lastPosition,
      activeOjekRide: null,
      updatedAt: nowMs,
    };
    this.state.ojekRides = this.state.ojekRides.map((r) =>
      r.id === active.rideId
        ? { ...r, status: 'completed', completedAtMs: nowMs, updatedAtMs: nowMs }
        : r
    );
    this.emit();
    return { ok: true, lastPosition, destination: active.destination };
  }

  cancelOjek() {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const active = ch.activeOjekRide;
    if (!active) {
      throw new Error('Tidak ada pesanan ojek aktif untuk dibatalkan.');
    }
    const nowMs = Date.now();
    let nextPos: { x: number; y: number; z: number; rotY: number } | null = null;
    if (active.status === 'riding') {
      const boardedAtMs = Number(active.boardedAtMs || nowMs);
      const arrivesAtMs = Number(active.arrivesAtMs || nowMs + 1000);
      const progress = Math.max(
        0,
        Math.min(1, (nowMs - boardedAtMs) / Math.max(1000, arrivesAtMs - boardedAtMs))
      );
      const pose = sampleOjekPoseAlongRoute(active.waypoints, progress);
      nextPos = {
        x: Number(pose.x.toFixed(2)),
        y: 0.9,
        z: Number(pose.z.toFixed(2)),
        rotY: Number(pose.rotY.toFixed(3)),
      };
    }

    this.state.character = {
      ...ch,
      ...(nextPos ? { lastPosition: nextPos } : {}),
      activeOjekRide: null,
      updatedAt: nowMs,
    };
    this.state.ojekRides = this.state.ojekRides.map((r) =>
      r.id === active.rideId
        ? { ...r, status: 'cancelled', cancelledAtMs: nowMs, updatedAtMs: nowMs }
        : r
    );
    this.emit();
    return { ok: true, cancelledStatus: active.status, lastPosition: nextPos };
  }

  // --- Arena Multiplayer 3D (Offline / Dev Simulation Parity) ---

  upsertMinigameRoom(room: MinigameRoomDoc) {
    const idx = this.state.minigameRooms.findIndex((r) => r.id === room.id);
    if (idx >= 0) {
      this.state.minigameRooms = this.state.minigameRooms.map((r) => (r.id === room.id ? room : r));
    } else {
      this.state.minigameRooms = [room, ...this.state.minigameRooms].slice(0, 20);
    }
    this.emit();
  }

  deleteMinigameRoom(roomId: string) {
    this.state.minigameRooms = this.state.minigameRooms.filter((r) => r.id !== roomId);
    this.emit();
  }

  claimMinigameReward(roomId: string): MinigameRewardClaimResult {
    if (!this.state.character) throw new Error('Karakter belum ada.');
    const ch = this.state.character;
    const existing = this.state.minigameClaims[roomId];
    if (existing) {
      return { ...existing, alreadyClaimed: true, money: ch.money };
    }
    const room = this.state.minigameRooms.find((r) => r.id === roomId);
    if (!room) throw new Error('Room arena tidak ditemukan.');
    if (room.status !== 'finished') throw new Error('Pertandingan belum selesai.');
    if (!room.participantUids.includes(ch.uid)) {
      throw new Error('Kamu bukan peserta pertandingan ini.');
    }

    const nowMs = Date.now();
    const wibDayKey = getMinigameWibDayKey(nowMs);
    const venue = getMinigameVenueById(room.venueId);
    const me = room.participants[ch.uid];
    const team: MinigameTeamId = me?.team ?? (room.kind === 'balap_motor' ? 'racer' : 'a');
    const mode = room.participantUids.length > 1 ? 'multiplayer' : 'solo_practice';
    const hasNpcOpponents = Object.entries(room.participants).some(
      ([id, p]) => id.startsWith('npc_') || Boolean(p?.isNpc)
    );
    const standingIds = Array.from(
      new Set([...room.participantUids, ...Object.keys(room.participants)])
    );
    const evalResult = computeMinigameReward({
      kind: room.kind,
      mode,
      hasNpcOpponents,
      uid: ch.uid,
      participantTeam: team,
      scoreA: room.scoreA,
      scoreB: room.scoreB,
      raceStandings: standingIds.map((u) => {
        const p = room.participants[u];
        return {
          uid: u,
          finishedAtMs: p?.finishedAtMs ?? null,
          lap: p?.lap ?? 1,
          checkpoint: p?.checkpoint ?? 0,
        };
      }),
    });

    const todayClaimsCount = Object.values(this.state.minigameClaims).filter(
      (c) => (c as MinigameRewardClaimResult & { claimedDayKey?: string }).claimedDayKey === wibDayKey
    ).length;
    const cappedDaily = todayClaimsCount >= MAX_REWARDED_MINIGAME_MATCHES_PER_DAY;
    const moneyReward = cappedDaily ? 0 : evalResult.moneyReward;
    const moodGain = cappedDaily ? 2 : evalResult.moodGain;
    const fisikGain = cappedDaily ? 0.2 : evalResult.fisikGain;

    const nextMoney = ch.money + moneyReward;
    const nextMood = Math.min(100, (ch.mood ?? 80) + moodGain);
    const nextFisik = Math.min(100, Number(((ch.skills?.fisik ?? 0) + fisikGain).toFixed(2)));

    this.state.character = {
      ...ch,
      money: nextMoney,
      mood: nextMood,
      skills: { ...(ch.skills ?? { komunikasi: 0, fisik: 0, hitung: 0, teknis: 0 }), fisik: nextFisik },
      updatedAt: nowMs,
    };
    if (this.state.stats) {
      this.state.stats = { ...this.state.stats, mood: nextMood };
    }
    if (moneyReward > 0) {
      this.addTx(
        'income',
        'minigame_arena',
        moneyReward,
        nextMoney,
        `${venue?.shortName ?? 'Arena'}: ${evalResult.placementLabel}`
      );
    }

    const claimRecord: MinigameRewardClaimResult & { claimedDayKey?: string } = {
      ok: true,
      alreadyClaimed: false,
      roomId,
      moneyReward,
      moodGain,
      fisikGain,
      placementLabel: cappedDaily
        ? `${evalResult.placementLabel} (Batas Harian)`
        : evalResult.placementLabel,
      money: nextMoney,
      cappedDaily,
      claimedDayKey: wibDayKey,
    };
    this.state.minigameClaims = { ...this.state.minigameClaims, [roomId]: claimRecord };
    this.emit();
    return claimRecord;
  }
}

export const localSimulation = new LocalSimulationEngine();
