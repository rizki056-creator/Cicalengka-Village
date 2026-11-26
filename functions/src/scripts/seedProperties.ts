/**
 * Skrip Seed 18 Properti Awal & Listing Aktif Fase 3 (Idempoten).
 * Jalankan secara lokal atau terhadap Firebase Emulator:
 *   npx tsx functions/src/scripts/seedProperties.ts
 */
import initialPropertiesData from '../config/initialProperties.json';
import { db } from '../helpers/firebase';

const ZONE_STATIONS: Record<string, { x: number; z: number }> = {
  cicalengka: { x: 0, z: -46 },
  rancaekek: { x: 0, z: -42 },
  bandung: { x: 0, z: -42 },
  nagreg: { x: 0, z: -42 },
};

function getStationDistance(
  zone: string,
  x: number,
  z: number
): { meters: number; tier: 'dekat' | 'sedang' | 'jauh' } {
  const st = ZONE_STATIONS[zone] ?? ZONE_STATIONS.cicalengka;
  const meters = Math.round(Math.hypot(x - st.x, z - st.z));
  const tier = meters <= 32 ? 'dekat' : meters <= 70 ? 'sedang' : 'jauh';
  return { meters, tier };
}

export async function seedInitialProperties() {
  const nowMs = Date.now();
  const list = initialPropertiesData.properties as Array<
    (typeof initialPropertiesData.properties)[number] & { rotationY?: number }
  >;
  let seededProps = 0;
  let seededListings = 0;

  for (const p of list) {
    const propRef = db.collection('properties').doc(p.id);
    const snap = await propRef.get();
    if (snap.exists) continue;

    const zone = p.zone || 'cicalengka';
    const dist = getStationDistance(zone, p.position.x, p.position.z);
    const listingId = `list_${p.id}`;
    const price = p.defaultListingKind === 'sale' ? p.baseValue : p.baseRent;
    const deposit = p.defaultListingKind === 'sale' ? 0 : p.baseDeposit;

    await propRef.set({
      id: p.id,
      name: p.name,
      type: p.type,
      zone,
      areaTag: p.areaTag,
      ownerId: p.ownerId,
      ownerType: p.ownerType,
      ownerName: p.ownerName,
      position: p.position,
      rotationY: typeof p.rotationY === 'number' ? p.rotationY : 0,
      stationDistanceMeters: dist.meters,
      stationDistanceTier: dist.tier,
      size: p.size,
      rooms: p.rooms,
      condition: p.condition,
      facilities: p.facilities,
      layout: p.layout,
      furniture: p.furniture,
      baseRent: p.baseRent,
      baseDeposit: p.baseDeposit,
      baseValue: p.baseValue,
      activeListingId: listingId,
      activeLeaseId: null,
      viewingSchedule: { open24h: true, startHour: 6, endHour: 22 },
      mortgageInfo: null,
      lastConditionDecayAtMs: nowMs,
      lastTaxAtMs: nowMs,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    });
    seededProps += 1;

    await db.collection('property_listings').doc(listingId).set({
      id: listingId,
      propertyId: p.id,
      propertyName: p.name,
      propertyType: p.type,
      zone,
      areaTag: p.areaTag,
      position: { x: p.position.x, z: p.position.z },
      rotationY: typeof p.rotationY === 'number' ? p.rotationY : 0,
      rooms: p.rooms,
      condition: p.condition,
      stationDistanceMeters: dist.meters,
      stationDistanceTier: dist.tier,
      ownerId: p.ownerId,
      ownerType: p.ownerType,
      ownerName: p.ownerName,
      kind: p.defaultListingKind,
      price,
      deposit,
      status: 'active',
      createdAtMs: nowMs,
      expiresAtMs: nowMs + 30 * 24 * 3_600_000,
    });
    seededListings += 1;
  }

  console.log(`Seed Fase 3 selesai: ${seededProps} properti & ${seededListings} listing dibuat.`);
}

if (require.main === module) {
  seedInitialProperties()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed properti gagal:', err);
      process.exit(1);
    });
}
