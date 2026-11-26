export type PhoneInternalScreenId =
  | 'messages'
  | 'contacts'
  | 'notifications'
  | 'map'
  | 'city_menu'
  | 'stats'
  | 'p2p'
  | 'ojek'
  | 'camera'
  | 'settings';

export type PhoneAppScreen = 'home' | PhoneInternalScreenId;

export type PhoneAppId =
  | PhoneInternalScreenId
  | 'wallet'
  | 'bank'
  | 'marketplace'
  | 'jobs'
  | 'quests'
  | 'law'
  | 'garage';

export type DrivingAccessMode = 'full' | 'read_only' | 'blocked';

export interface PhoneContextFlags {
  isJailed: boolean;
  isDriving: boolean;
  isShiftLocked: boolean;
}

export interface PhoneAppDefinition {
  id: PhoneAppId;
  label: string;
  shortDesc: string;
  kind: 'internal' | 'external';
  screen?: PhoneInternalScreenId;
  bgClass: string;
  badgeColor?: string;
  allowedInJail: boolean;
  drivingAccess: DrivingAccessMode;
  allowedDuringNonRouteShift: boolean;
}

export const PHONE_APP_REGISTRY: PhoneAppDefinition[] = [
  {
    id: 'messages',
    label: 'Pesan',
    shortDesc: 'DM & Grup warga',
    kind: 'internal',
    screen: 'messages',
    bgClass: 'bg-[#3BA9A4]',
    allowedInJail: true,
    drivingAccess: 'read_only',
    allowedDuringNonRouteShift: true,
  },
  {
    id: 'contacts',
    label: 'Kontak',
    shortDesc: '@username & teman',
    kind: 'internal',
    screen: 'contacts',
    bgClass: 'bg-[#4B96E8]',
    allowedInJail: true,
    drivingAccess: 'read_only',
    allowedDuringNonRouteShift: true,
  },
  {
    id: 'notifications',
    label: 'Notifikasi',
    shortDesc: 'Pusat peringatan',
    kind: 'internal',
    screen: 'notifications',
    bgClass: 'bg-[#F08A5D]',
    allowedInJail: true,
    drivingAccess: 'read_only',
    allowedDuringNonRouteShift: true,
  },
  {
    id: 'map',
    label: 'Peta GPS',
    shortDesc: 'Rute & lokasi kota',
    kind: 'internal',
    screen: 'map',
    bgClass: 'bg-[#6CC4A1]',
    allowedInJail: false,
    drivingAccess: 'read_only',
    allowedDuringNonRouteShift: false,
  },
  {
    id: 'city_menu',
    label: 'Menu Kota',
    shortDesc: 'Semua layanan & lokasi',
    kind: 'internal',
    screen: 'city_menu',
    bgClass: 'bg-[#F59E0B]',
    allowedInJail: true,
    drivingAccess: 'read_only',
    allowedDuringNonRouteShift: true,
  },
  {
    id: 'stats',
    label: 'Statistik',
    shortDesc: 'Tubuh, skill & kuota',
    kind: 'internal',
    screen: 'stats',
    bgClass: 'bg-[#38BDF8]',
    allowedInJail: true,
    drivingAccess: 'read_only',
    allowedDuringNonRouteShift: true,
  },
  {
    id: 'p2p',
    label: 'Pay & Trade',
    shortDesc: 'Transfer, tagih, barter',
    kind: 'internal',
    screen: 'p2p',
    bgClass: 'bg-[#F2B84B]',
    allowedInJail: false,
    drivingAccess: 'blocked',
    allowedDuringNonRouteShift: true,
  },
  {
    id: 'ojek',
    label: 'CikOjek',
    shortDesc: 'Ojek NPC antar kota',
    kind: 'internal',
    screen: 'ojek',
    bgClass: 'bg-[#16A34A]',
    badgeColor: 'bg-emerald-400 text-[#0D1326]',
    allowedInJail: false,
    drivingAccess: 'blocked',
    allowedDuringNonRouteShift: false,
  },
  {
    id: 'wallet',
    label: 'Dompet',
    shortDesc: 'Tagihan & transaksi',
    kind: 'external',
    bgClass: 'bg-[#56C25E]',
    allowedInJail: false,
    drivingAccess: 'blocked',
    allowedDuringNonRouteShift: true,
  },
  {
    id: 'bank',
    label: 'Bank',
    shortDesc: 'Rekening & tabungan',
    kind: 'external',
    bgClass: 'bg-[#F7D166]',
    allowedInJail: false,
    drivingAccess: 'blocked',
    allowedDuringNonRouteShift: false,
  },
  {
    id: 'marketplace',
    label: 'Pasar P2P',
    shortDesc: 'Jual-beli antar warga',
    kind: 'external',
    bgClass: 'bg-[#9E88F5]',
    allowedInJail: false,
    drivingAccess: 'blocked',
    allowedDuringNonRouteShift: false,
  },
  {
    id: 'jobs',
    label: 'Kerja',
    shortDesc: 'Lowongan & karir',
    kind: 'external',
    bgClass: 'bg-[#F39A68]',
    allowedInJail: false,
    drivingAccess: 'blocked',
    allowedDuringNonRouteShift: true,
  },
  {
    id: 'quests',
    label: 'Quest',
    shortDesc: 'Misi harian warga',
    kind: 'external',
    bgClass: 'bg-[#7ECBA1]',
    badgeColor: 'bg-emerald-400 text-[#0D1326]',
    allowedInJail: false,
    drivingAccess: 'blocked',
    allowedDuringNonRouteShift: true,
  },
  {
    id: 'garage',
    label: 'Garasi',
    shortDesc: 'Unit & kondisi BBM',
    kind: 'external',
    bgClass: 'bg-[#7BC4EB]',
    allowedInJail: false,
    drivingAccess: 'blocked',
    allowedDuringNonRouteShift: false,
  },
  {
    id: 'law',
    label: 'Hukum',
    shortDesc: 'Status & jaminan',
    kind: 'external',
    bgClass: 'bg-[#EC7C70]',
    allowedInJail: true,
    drivingAccess: 'blocked',
    allowedDuringNonRouteShift: true,
  },
  {
    id: 'settings',
    label: 'Setelan',
    shortDesc: 'Grafis, cuaca & privasi',
    kind: 'internal',
    screen: 'settings',
    bgClass: 'bg-slate-300',
    allowedInJail: true,
    drivingAccess: 'read_only',
    allowedDuringNonRouteShift: true,
  },
];

export interface PhoneAppAccessResult {
  allowed: boolean;
  readOnly: boolean;
  reason?: string;
}

export function getPhoneAppAccess(
  app: PhoneAppDefinition,
  ctx: PhoneContextFlags
): PhoneAppAccessResult {
  if (ctx.isJailed && !app.allowedInJail) {
    return {
      allowed: false,
      readOnly: false,
      reason: `${app.label} dikunci saat berada di tahanan Polsek.`,
    };
  }
  if (ctx.isDriving) {
    if (app.drivingAccess === 'blocked') {
      return {
        allowed: false,
        readOnly: false,
        reason: `Hentikan kendaraan dahulu sebelum membuka ${app.label}.`,
      };
    }
    if (app.drivingAccess === 'read_only') {
      return {
        allowed: true,
        readOnly: true,
        reason: 'Mode berkendara: hanya dapat membaca (tidak dapat mengirim/mengubah).',
      };
    }
  }
  if (ctx.isShiftLocked && !app.allowedDuringNonRouteShift) {
    return {
      allowed: false,
      readOnly: false,
      reason: `Selesaikan shift kerja aktif sebelum membuka ${app.label}.`,
    };
  }
  return { allowed: true, readOnly: false };
}

export function getPhoneAppById(id: PhoneAppId): PhoneAppDefinition | undefined {
  return PHONE_APP_REGISTRY.find((app) => app.id === id);
}
