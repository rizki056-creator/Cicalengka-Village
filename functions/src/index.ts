export { createCharacter } from './handlers/createCharacter';
export { buyFood } from './handlers/buyFood';
export { rest } from './handlers/rest';
export { savePosition } from './handlers/savePosition';
export {
  sendChat,
  toggleBlockPlayer,
  reportChatMessage,
  scheduledChatCleanup,
} from './handlers/sendChat';

export {
  claimUsername,
  searchPlayers,
  sendFriendRequest,
  respondFriendRequest,
  removeFriend,
  sendDirectMessage,
  createGroup,
  manageGroupMember,
  sendGroupMessage,
  markChatRead,
  updateSocialPrivacy,
} from './handlers/social';

// Fase 2 Cloud Functions
export { takeBath, visitClinic, claimClinic, reportTrafficAccidentOrFaint } from './handlers/wellness';
export { applyJob, resignJob } from './handlers/jobs';
export { enrollCourse, claimCourse } from './handlers/courses';
export { getBills, payBill } from './handlers/bills';
export { buyTicket, completeTrip, crossZoneByRoad } from './handlers/train';
export { syncPlayerState, dailyJobAttendanceCheck } from './handlers/syncState';

// Fase 3 Cloud Functions (Hunian, Pasar Properti, Sewa, Beli, Roommate & Dekorasi)
export {
  createListing,
  cancelListing,
  requestViewing,
  enterProperty,
  leaveProperty,
  repairProperty,
  grantGuestAccess,
  setViewingSchedule,
} from './handlers/properties';
export { makeOffer, respondOffer } from './handlers/offers';
export {
  createLease,
  terminateLease,
  inviteRoommate,
  acceptRoommate,
  leaveRoommate,
} from './handlers/leases';
export {
  buyProperty,
  sleepAtHome,
  batheAtHome,
  eatFromInventory,
  setHomePreferences,
} from './handlers/ownership';
export { buyFurniture, placeFurniture } from './handlers/furniture';

// Fase 4 Cloud Functions: Perbankan
export {
  openAccount,
  deposit,
  withdraw,
  transfer,
  applyLoan,
  repayLoan,
  getAccountSummary,
} from './handlers/bank';

// Fase 4 Cloud Functions: Bisnis, Stok, Produksi, Karyawan & Penjualan
export {
  createBusiness,
  setBusinessSettings,
  withdrawBusinessProfit,
  closeBusiness,
  sellBusiness,
  buyStock,
  produceItem,
  setPrice,
  discardStock,
  buyFromBusiness,
  runPromotion,
  settleNpcSales,
  postBusinessJob,
  hireEmployee,
  fireEmployee,
  payWages,
} from './handlers/business';

// Fase 4 Cloud Functions: Marketplace P2P & Lelang Escrow
export {
  createMarketListing,
  buyMarketListing,
  cancelMarketListing,
} from './handlers/marketplace';
export {
  createAuction,
  placeBid,
  settleAuction,
} from './handlers/auctions';

// Fase 4 Cloud Functions: Harga Dinamis, Event Ekonomi & Scheduler Ringan
export {
  updateMarketStats,
  triggerEconomicEvent,
  scheduledMarketTick,
} from './handlers/economy';

// Fase 6 Cloud Functions: Hukum, Kriminalitas, Polisi & Penjara
export {
  attemptCrime,
  reportCrime,
  payFine,
  arrestPlayer,
  issueFine,
  releasePlayer,
  reviewPoliceAction,
  serveSentence,
  payBail,
  fileAppeal,
  getCriminalRecord,
} from './handlers/law';

// Fase 6 Cloud Functions: Keamanan Properti & Asuransi
export {
  installSecurity,
  hireGuard,
  buyInsurance,
  fileClaim,
} from './handlers/security';

// Fase 6 Cloud Functions: Dialog Bercabang & Aksi NPC Terstruktur
export {
  talkToNpc,
  advanceNpcDialogue,
  getNpcOptions,
  executeNpcAction,
  chatWithNpc,
} from './handlers/npcDialog';

// Fase 6 Cloud Functions: Quest & Misi Warga
export {
  acceptQuest,
  completeQuest,
  abandonQuest,
} from './handlers/quests';

// Fase 6 Cloud Functions: KPR Bank Priangan
export {
  applyMortgage,
  payMortgage,
  earlyRepay,
  foreclose,
} from './handlers/mortgage';

// Fase 6 Cloud Functions: Tanah Kavling, IMB & Konstruksi Multi-Fase
export {
  buyLand,
  applyPermit,
  startConstruction,
  advanceConstruction,
  completeConstruction,
} from './handlers/landConstruction';

// Fase 6 Cloud Functions: Agen Properti, Developer, Renovasi Besar & Paket Mebel
export {
  becomeAgent,
  createClientRequest,
  closeDeal,
  createDevelopmentProject,
  startRenovation,
  completeRenovation,
  buyFurnitureSet,
} from './handlers/agentRenovation';

// Fase 6 Cloud Scheduler: Rekap Kriminalitas Harian & Pembaruan Harga Tanah Dinamis
export {
  scheduledPhase6DailyMaintenance,
  triggerPhase6DailyMaintenance,
} from './handlers/phase6Scheduler';

// Sistem Kendaraan: Dealer, Leasing, Marketplace, Test Drive, SIM, STNK, SPBU, Bengkel & Berkendara
export {
  buyVehicle,
  buyVehicleOnCredit,
  sellVehicle,
  tradeInVehicle,
  listVehicleForSale,
  transferVehicle,
  testDriveStart,
  registerVehicle,
  renewRegistration,
  takeLicenseExam,
  mountVehicle,
  parkVehicle,
  dismountVehicle,
  retrieveVehicle,
  refuelVehicle,
  serviceVehicle,
  reportPedestrianCollision,
} from './handlers/vehicles';

// Sistem Interior Semua Bangunan Publik
export { enterBuilding, exitBuilding } from './handlers/interiors';

// Langkah 6: Ekonomi & Interaksi P2P Antar Pemain
export {
  transferMoney,
  createP2pInvoice,
  respondP2pInvoice,
  createSplitBill,
  respondSplitBill,
  sendPlayerGift,
  proposeP2pTrade,
  updateP2pTradeOffer,
  confirmP2pTrade,
  cancelP2pTrade,
} from './handlers/p2pEconomy';

// Langkah 7: Pinjaman P2P, Pekerjaan Lepas, Kemitraan Bisnis, Kas Kelompok & Anti-Penyalahgunaan
export {
  proposeP2pLoan,
  respondP2pLoan,
  repayP2pLoan,
  createPlayerGig,
  acceptPlayerGig,
  submitPlayerGig,
  resolvePlayerGig,
  proposeBusinessPartnership,
  respondBusinessPartnership,
  createGroupSaving,
  contributeGroupSaving,
  withdrawGroupSaving,
  reportP2pTransaction,
} from './handlers/p2pAdvanced';

// Langkah 8: Ojek NPC (Penumpang & Rute Deterministik)
export {
  requestOjek,
  boardOjek,
  completeOjek,
  cancelOjek,
} from './handlers/ojek';

// Arena Multiplayer 3D (Futsal, Basket, Balap Motor)
export { claimMinigameReward } from './handlers/minigames';

// Work System Generik (Pekerjaan Nyata 3D, Antrean Bersama, Anti-AFK)
export {
  clockIn,
  startBreak,
  endBreak,
  getWorkState,
  submitWorkEvents,
  clockOut,
  claimWage,
} from './handlers/workSystem';
