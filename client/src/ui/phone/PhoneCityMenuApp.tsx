import React, { useState } from 'react';
import {
  BarChart2,
  Briefcase,
  Car,
  Compass,
  FileCheck2,
  Fuel,
  Gavel,
  HardHat,
  HeartPulse,
  Landmark,
  MapPin,
  Receipt,
  Scale,
  ScrollText,
  Shield,
  ShieldAlert,
  Store,
  Trophy,
  Wrench,
} from 'lucide-react';
import type { CharacterDoc, ZoneId } from '../../types/game';
import type { InteractionMenuId } from '../../world3d/interactions/registry';
import { ActionTileIcon } from '../GameIcons';

export type CityMenuDistanceMap = Partial<
  Record<
    InteractionMenuId,
    { distanceMeters: number | null; inRange: boolean; requiresTrain: boolean }
  >
>;

interface PhoneCityMenuAppProps {
  character: CharacterDoc;
  menuDistances?: CityMenuDistanceMap;
  unpaidBillsCount: number;
  housingNotifCount: number;
  businessNotifCount?: number;
  auctionNotifCount?: number;
  wantedLevel?: number;
  isJailed?: boolean;
  activeQuestsCount?: number;
  ownedVehiclesCount?: number;
  vehicleNotifCount?: number;
  canUseDrone?: boolean;
  onLaunchModal: (fn?: () => void, fallback?: string) => void;
  onOpenJobs: () => void;
  onOpenCourses: () => void;
  onOpenTrain: () => void;
  onOpenClinic?: () => void;
  onOpenMinigames?: () => void;
  onOpenVehiclesGarage?: () => void;
  onOpenDealer?: () => void;
  onOpenSpbu?: () => void;
  onOpenWorkshop?: () => void;
  onOpenSamsatSim?: () => void;
  onOpenHouseSearch: () => void;
  onOpenMyProperty: () => void;
  onOpenOffers: () => void;
  onOpenLandConstruction?: () => void;
  onOpenMortgageSecurity?: () => void;
  onOpenAgentDeveloper?: () => void;
  onOpenProfileFinance: (tab?: 'profile' | 'bills' | 'tx') => void;
  onOpenBank: () => void;
  onOpenBusiness: () => void;
  onOpenMarketplace?: () => void;
  onOpenAuction: () => void;
  onOpenEconomy: () => void;
  onOpenQuests: () => void;
  onOpenLaw: () => void;
  onOpenPolice?: () => void;
  onToggleDrone?: () => void;
}

type CityCategory = 'all' | 'career' | 'vehicle' | 'housing' | 'finance' | 'civic';

const ZONE_LABELS: Record<ZoneId, string> = {
  cicalengka: 'Cicalengka',
  rancaekek: 'Rancaekek',
  bandung: 'Bandung',
  nagreg: 'Nagreg',
};

const CATEGORIES: Array<{ id: CityCategory; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'career', label: 'Kerja' },
  { id: 'vehicle', label: 'Kendaraan' },
  { id: 'housing', label: 'Hunian' },
  { id: 'finance', label: 'Bisnis' },
  { id: 'civic', label: 'Warga' },
];

export const PhoneCityMenuApp: React.FC<PhoneCityMenuAppProps> = ({
  character,
  menuDistances,
  unpaidBillsCount,
  housingNotifCount,
  businessNotifCount = 0,
  auctionNotifCount = 0,
  wantedLevel = 0,
  isJailed = false,
  activeQuestsCount = 0,
  ownedVehiclesCount = 0,
  vehicleNotifCount = 0,
  canUseDrone = false,
  onLaunchModal,
  onOpenJobs,
  onOpenCourses,
  onOpenTrain,
  onOpenClinic,
  onOpenMinigames,
  onOpenVehiclesGarage,
  onOpenDealer,
  onOpenSpbu,
  onOpenWorkshop,
  onOpenSamsatSim,
  onOpenHouseSearch,
  onOpenMyProperty,
  onOpenOffers,
  onOpenLandConstruction,
  onOpenMortgageSecurity,
  onOpenAgentDeveloper,
  onOpenProfileFinance,
  onOpenBank,
  onOpenBusiness,
  onOpenMarketplace,
  onOpenAuction,
  onOpenEconomy,
  onOpenQuests,
  onOpenLaw,
  onOpenPolice,
  onToggleDrone,
}) => {
  const [category, setCategory] = useState<CityCategory>('all');
  const zone = (character.currentZone || 'cicalengka') as ZoneId;
  const isPoliceOfficer = character.currentJob?.jobId === 'polisi';

  const getDist = (menuId: InteractionMenuId) => {
    const info = menuDistances?.[menuId];
    if (!info) return undefined;
    if (info.inRange) return { text: 'Di Lokasi', inRange: true };
    if (info.requiresTrain) return { text: 'Stasiun', inRange: false };
    if (info.distanceMeters !== null) return { text: `${info.distanceMeters}m`, inRange: false };
    return { text: 'Lokasi', inRange: false };
  };

  const showSection = (id: Exclude<CityCategory, 'all'>) =>
    category === 'all' || category === id;

  return (
    <div className="flex h-full flex-col bg-[#121931] text-[#FFFDF8]">
      {/* Zona & Filter Kategori */}
      <div className="border-b border-white/10 bg-[#161E38] px-3 py-2.5 space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-white min-w-0">
            <MapPin className="h-3.5 w-3.5 text-[#7BC4EB] shrink-0" />
            <span className="truncate">Layanan Wilayah {ZONE_LABELS[zone]}</span>
          </div>
          {canUseDrone && onToggleDrone && (
            <button
              type="button"
              onClick={() => onLaunchModal(onToggleDrone)}
              className="min-h-[30px] rounded-lg border border-[#7BC4EB]/50 bg-[#7BC4EB]/15 px-2 text-[10px] font-bold text-[#BCE5F7] hover:bg-[#7BC4EB]/25 flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
            >
              <Compass className="h-3 w-3" />
              Drone
            </button>
          )}
        </div>

        <div className="flex gap-1 overflow-x-auto pb-0.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                category === cat.id
                  ? 'bg-[#3BA9A4] text-[#0D1326]'
                  : 'bg-[#0D1326] text-slate-300 hover:bg-white/10'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Daftar Layanan */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {showSection('career') && (
          <CitySection title="Karier, Kursus & Transportasi">
            <CityItem
              icon={<ActionTileIcon kind="work" className="h-4 w-4 shrink-0" />}
              label={character.currentJob ? character.currentJob.title : 'Lowongan Kerja'}
              onClick={() => onLaunchModal(onOpenJobs)}
            />
            <CityItem
              icon={<ActionTileIcon kind="apply_job" className="h-4 w-4 shrink-0" />}
              label="Balai Kursus"
              distanceInfo={getDist('courses')}
              onClick={() => onLaunchModal(onOpenCourses)}
            />
            <CityItem
              icon={<ActionTileIcon kind="ride_train" className="h-4 w-4 shrink-0" />}
              label="Stasiun Kereta"
              distanceInfo={getDist('train')}
              onClick={() => onLaunchModal(onOpenTrain)}
            />
            {onOpenClinic && (
              <CityItem
                icon={<HeartPulse className="h-4 w-4 text-rose-300 shrink-0" />}
                label="Klinik & Kesehatan"
                distanceInfo={getDist('clinic')}
                onClick={() => onLaunchModal(onOpenClinic)}
              />
            )}
            {onOpenMinigames && (
              <CityItem
                icon={<Trophy className="h-4 w-4 text-[#F7D166] shrink-0" />}
                label="Arena Olahraga & Balap"
                accentClass="bg-emerald-500/15 border-emerald-400/40"
                onClick={() => onLaunchModal(onOpenMinigames)}
              />
            )}
          </CitySection>
        )}

        {showSection('vehicle') &&
          (onOpenVehiclesGarage || onOpenDealer || onOpenSpbu || onOpenWorkshop || onOpenSamsatSim) && (
            <CitySection title="Kendaraan, Dealer & Samsat">
              {onOpenVehiclesGarage && (
                <CityItem
                  icon={<Car className="h-4 w-4 text-amber-300 shrink-0" />}
                  label="Garasi Pribadi"
                  badge={vehicleNotifCount > 0 ? vehicleNotifCount : ownedVehiclesCount}
                  badgeTone={
                    vehicleNotifCount > 0
                      ? 'bg-[#EC7C70] text-white'
                      : 'bg-amber-400 text-slate-950'
                  }
                  onClick={() => onLaunchModal(onOpenVehiclesGarage)}
                />
              )}
              {onOpenDealer && (
                <CityItem
                  icon={<Car className="h-4 w-4 text-sky-300 shrink-0" />}
                  label="Dealer & Showroom"
                  distanceInfo={getDist('dealer')}
                  onClick={() => onLaunchModal(onOpenDealer)}
                />
              )}
              {onOpenSpbu && (
                <CityItem
                  icon={<Fuel className="h-4 w-4 text-rose-300 shrink-0" />}
                  label="SPBU & Cas EV"
                  distanceInfo={getDist('spbu')}
                  onClick={() => onLaunchModal(onOpenSpbu)}
                />
              )}
              {onOpenWorkshop && (
                <CityItem
                  icon={<Wrench className="h-4 w-4 text-sky-300 shrink-0" />}
                  label="Bengkel Servis"
                  distanceInfo={getDist('workshop')}
                  onClick={() => onLaunchModal(onOpenWorkshop)}
                />
              )}
              {onOpenSamsatSim && (
                <CityItem
                  icon={<FileCheck2 className="h-4 w-4 text-emerald-300 shrink-0" />}
                  label="Samsat & SIM"
                  distanceInfo={getDist('samsat_sim')}
                  onClick={() => onLaunchModal(onOpenSamsatSim)}
                />
              )}
            </CitySection>
          )}

        {showSection('housing') && (
          <CitySection title="Hunian & Properti">
            <CityItem
              icon={<ActionTileIcon kind="map" className="h-4 w-4 shrink-0" />}
              label="Cari Rumah / Kos"
              accentClass="bg-[#3BA9A4]/20 border-[#7ECBA1]/45"
              onClick={() => onLaunchModal(onOpenHouseSearch)}
            />
            <CityItem
              icon={<ActionTileIcon kind="enter_house" className="h-4 w-4 shrink-0" />}
              label="Hunian Saya"
              onClick={() => onLaunchModal(onOpenMyProperty)}
            />
            <CityItem
              icon={<ActionTileIcon kind="trade" className="h-4 w-4 shrink-0" />}
              label="Tawaran & Undangan"
              badge={housingNotifCount}
              badgeTone="bg-[#F7D166] text-slate-950"
              onClick={() => onLaunchModal(onOpenOffers)}
            />
            {onOpenLandConstruction && (
              <CityItem
                icon={<HardHat className="h-4 w-4 text-amber-300 shrink-0" />}
                label="Kavling & Bangun"
                onClick={() => onLaunchModal(onOpenLandConstruction)}
              />
            )}
            {onOpenMortgageSecurity && (
              <CityItem
                icon={<ShieldAlert className="h-4 w-4 text-amber-300 shrink-0" />}
                label="KPR & Keamanan"
                onClick={() => onLaunchModal(onOpenMortgageSecurity)}
              />
            )}
            {onOpenAgentDeveloper && (
              <CityItem
                icon={<Briefcase className="h-4 w-4 text-teal-300 shrink-0" />}
                label="Agen Properti"
                distanceInfo={getDist('agent_developer')}
                onClick={() => onLaunchModal(onOpenAgentDeveloper)}
              />
            )}
          </CitySection>
        )}

        {showSection('finance') && (
          <CitySection title="Keuangan, Bisnis & Pasar">
            <CityItem
              icon={<Receipt className="h-4 w-4 text-[#86C76D] shrink-0" />}
              label="Tagihan & Mutasi"
              badge={unpaidBillsCount}
              badgeTone="bg-[#EC7C70] text-white"
              onClick={() =>
                onLaunchModal(() =>
                  onOpenProfileFinance(unpaidBillsCount > 0 ? 'bills' : 'tx')
                )
              }
            />
            <CityItem
              icon={<Landmark className="h-4 w-4 text-[#7BC4EB] shrink-0" />}
              label="Bank & ATM"
              distanceInfo={getDist('bank')}
              onClick={() => onLaunchModal(onOpenBank)}
            />
            <CityItem
              icon={<Store className="h-4 w-4 text-[#F7D166] shrink-0" />}
              label="Bisnis & Usaha"
              badge={businessNotifCount}
              badgeTone="bg-[#EC7C70] text-white"
              distanceInfo={getDist('business')}
              onClick={() => onLaunchModal(onOpenBusiness)}
            />
            {onOpenMarketplace && (
              <CityItem
                icon={<ActionTileIcon kind="buy" className="h-4 w-4 shrink-0" />}
                label="Pasar P2P"
                onClick={() => onLaunchModal(onOpenMarketplace)}
              />
            )}
            <CityItem
              icon={<Gavel className="h-4 w-4 text-[#F0958D] shrink-0" />}
              label="Balai Lelang"
              badge={auctionNotifCount}
              badgeTone="bg-[#EC7C70] text-white"
              distanceInfo={getDist('auction')}
              onClick={() => onLaunchModal(onOpenAuction)}
            />
            <CityItem
              icon={<BarChart2 className="h-4 w-4 text-[#7BC4EB] shrink-0" />}
              label="Pantau Ekonomi"
              onClick={() => onLaunchModal(onOpenEconomy)}
            />
          </CitySection>
        )}

        {showSection('civic') && (
          <CitySection title="Warga & Hukum">
            <CityItem
              icon={<ScrollText className="h-4 w-4 text-emerald-300 shrink-0" />}
              label="Quest Warga"
              badge={activeQuestsCount}
              badgeTone="bg-emerald-500 text-slate-950"
              onClick={() => onLaunchModal(onOpenQuests)}
            />
            <CityItem
              icon={<Scale className="h-4 w-4 text-rose-300 shrink-0" />}
              label={
                isJailed
                  ? 'Status Tahanan'
                  : wantedLevel > 0
                    ? `Buronan (${Math.round(wantedLevel)})`
                    : 'Hukum & Polsek'
              }
              badge={wantedLevel > 0 || isJailed ? 1 : 0}
              badgeTone="bg-rose-500 text-white"
              accentClass={
                wantedLevel > 0 || isJailed
                  ? 'bg-rose-500/20 border-rose-400/50'
                  : undefined
              }
              distanceInfo={isJailed ? undefined : getDist('law')}
              onClick={() => onLaunchModal(onOpenLaw)}
            />
            {isPoliceOfficer && onOpenPolice && (
              <CityItem
                icon={<Shield className="h-4 w-4 text-sky-300 shrink-0" />}
                label="Tugas Polisi"
                accentClass="bg-sky-500/20 border-sky-400/45"
                onClick={() => onLaunchModal(onOpenPolice)}
              />
            )}
          </CitySection>
        )}
      </div>
    </div>
  );
};

const CitySection: React.FC<{ title: string; children: React.ReactNode }> = ({
  title,
  children,
}) => (
  <section className="space-y-1.5">
    <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-0.5">
      {title}
    </h3>
    <div className="grid grid-cols-1 gap-1.5">{children}</div>
  </section>
);

const CityItem: React.FC<{
  icon: React.ReactNode;
  label: string;
  badge?: number;
  badgeTone?: string;
  accentClass?: string;
  distanceInfo?: { text: string; inRange: boolean };
  onClick: () => void;
}> = ({
  icon,
  label,
  badge = 0,
  badgeTone = 'bg-[#EC7C70] text-white',
  accentClass = 'bg-[#19223E] border-white/10 hover:bg-[#202B4D]',
  distanceInfo,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`min-h-[44px] w-full rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs font-semibold text-[#FFFDF8] transition-colors cursor-pointer active:scale-[0.99] ${accentClass}`}
  >
    <span className="flex items-center gap-2.5 min-w-0">
      {icon}
      <span className="truncate">{label}</span>
    </span>
    <span className="flex items-center gap-1.5 shrink-0">
      {distanceInfo && (
        <span
          className={`text-[10px] font-mono tabular-nums whitespace-nowrap ${
            distanceInfo.inRange ? 'text-[#7ECBA1] font-bold' : 'text-amber-300'
          }`}
        >
          {distanceInfo.text}
        </span>
      )}
      {badge > 0 && (
        <span
          className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums ${badgeTone}`}
        >
          {badge}
        </span>
      )}
    </span>
  </button>
);

export default PhoneCityMenuApp;
