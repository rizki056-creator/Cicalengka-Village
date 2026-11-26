import { describe, expect, it } from 'vitest';
import bankConfig from '../../../../../functions/src/config/bank.json';
import businessConfig from '../../../../../functions/src/config/business.json';
import clinicConfig from '../../../../../functions/src/config/clinic.json';
import constructionConfig from '../../../../../functions/src/config/construction.json';
import coursesConfig from '../../../../../functions/src/config/courses.json';
import economyConfig from '../../../../../functions/src/config/economy.json';
import furnitureConfig from '../../../../../functions/src/config/furniture.json';
import housingConfig from '../../../../../functions/src/config/housing.json';
import initialPropertiesConfig from '../../../../../functions/src/config/initialProperties.json';
import jobsConfig from '../../../../../functions/src/config/jobs.json';
import landConfig from '../../../../../functions/src/config/land.json';
import lawConfig from '../../../../../functions/src/config/law.json';
import npcsConfig from '../../../../../functions/src/config/npcs.json';
import questsConfig from '../../../../../functions/src/config/quests.json';
import trainScheduleConfig from '../../../../../functions/src/config/trainSchedule.json';
import { STREET_LAMP_POSITIONS } from '../../DayNightCycle';
import rawLayout from '../cicalengka.layout.json';
import {
  checkBuildingOverlap,
  checkBuildingSpacing,
  checkFacingAndDoorAccess,
  checkGridAndRotation,
  checkGridConnectivityAStar,
  checkIndustrialBuffer,
  checkPlazaSolidFree,
  checkRailSafety,
  checkRoadOverlap,
  checkRoadProximity,
  checkRoadSetback,
  checkTreeClearance,
  generateDeterministicPlants,
  generateDeterministicProps,
  getLotBox,
  getRailBoxes,
  getRoadBoxes,
  pointInBox,
} from '../rules';
import type { ZoneId } from '../../../types/game';
import { getZoneRoadNetwork } from '../../vehicles/vehiclePhysics';
import { FACTORY_RANCAEKEK_POS, SCHOOL_BANDUNG_POS } from '../../worldConstants';
import { DESTINATION_INFILL_BUILDINGS, type DestinationZoneId } from '../destinationInfill';
import type { CicalengkaLayout, GeneratedPlant } from '../types';
import { validateLayout } from '../validate';

function cloneLayout(): CicalengkaLayout {
  return JSON.parse(JSON.stringify(rawLayout)) as CicalengkaLayout;
}

describe('Cicalengka City Layout & Rules', () => {
  it('validates the production cicalengka.layout.json with 0 violations and 100% A* reachability', () => {
    const report = validateLayout();
    expect(report.violations).toEqual([]);
    expect(report.valid).toBe(true);
    expect(report.errorCount).toBe(0);
    expect(report.connectivity.unreachableIds).toEqual([]);
    expect(report.connectivity.reachableIds.length).toBeGreaterThanOrEqual(45);
  });

  it('generates deterministic trees, palms, street lamps, and fences from fixed seed', () => {
    const layoutA = cloneLayout();
    const layoutB = cloneLayout();
    const plantsA = generateDeterministicPlants(layoutA);
    const plantsB = generateDeterministicPlants(layoutB);
    expect(plantsA).toEqual(plantsB);
    expect(plantsA.trees.length).toBeGreaterThanOrEqual(18);
    expect(plantsA.palms.length).toBeGreaterThanOrEqual(6);

    const propsA = generateDeterministicProps(layoutA);
    const propsB = generateDeterministicProps(layoutB);
    expect(propsA).toEqual(propsB);
    expect(propsA.lamps.length).toBeGreaterThan(10);
  });

  it('ruleRoadOverlap: detects building placed directly on a road', () => {
    const layout = cloneLayout();
    const warung = layout.lots.find((l) => l.id === 'warung')!;
    warung.position = { x: -30, z: -10 }; // tepat di tengah jalan_raya
    const violations = checkRoadOverlap(layout);
    expect(violations.some((v) => v.id === 'warung' && v.rule === 'ruleRoadOverlap')).toBe(true);
  });

  it('ruleRoadSetback: detects building violating minimum 2m road setback', () => {
    const layout = cloneLayout();
    const warung = layout.lots.find((l) => l.id === 'warung')!;
    // jalan_raya north edge = -15.0; warung depth 5.4 => z = -18.5 puts front face at -15.8 (0.8m setback < 2m)
    warung.position = { x: -30, z: -18 };
    const violations = checkRoadSetback(layout);
    expect(violations.some((v) => v.id === 'warung' && v.rule === 'ruleRoadSetback')).toBe(true);
  });

  it('ruleBuildingOverlap: detects two overlapping buildings', () => {
    const layout = cloneLayout();
    const warung = layout.lots.find((l) => l.id === 'warung')!;
    const tokoMebel = layout.lots.find((l) => l.id === 'toko_mebel')!;
    warung.position = { ...tokoMebel.position };
    const violations = checkBuildingOverlap(layout);
    expect(violations.some((v) => v.rule === 'ruleBuildingOverlap' && (v.id === 'warung' || v.targetId === 'warung'))).toBe(true);
  });

  it('ruleBuildingSpacing: enforces minimum gap for same-zone neighbor groups (kampung/perumahan)', () => {
    const layout = cloneLayout();
    const k1 = layout.lots.find((l) => l.id === 'kontrakan_1')!;
    // kontrakan_2 berada di (-28, 40) lebar 6m (minX = -31). Geser kontrakan_1 ke -34.5 (maxX = -31.5) -> gap 0.5m < 1.0m kampung
    k1.position = { x: -34.5, z: 40 };
    const violations = checkBuildingSpacing(layout);
    expect(violations.some((v) => v.rule === 'ruleBuildingSpacing' && (v.id === 'kontrakan_1' || v.targetId === 'kontrakan_1'))).toBe(true);
  });

  it('ruleRailSafety: blocks non-exempt building inside 4m rail buffer while exempting stasiun', () => {
    const layout = cloneLayout();
    expect(checkRailSafety(layout)).toEqual([]);

    const apt = layout.lots.find((l) => l.id === 'prop_apt_raya_1')!;
    apt.position = { x: 26, z: -56 }; // z_min = -59, hanya 1m dari balas rel (-60)
    const violations = checkRailSafety(layout);
    expect(violations.some((v) => v.id === 'prop_apt_raya_1' && v.rule === 'ruleRailSafety')).toBe(true);
  });

  it('rulePlazaSolidFree: forbids solid buildings inside Alun-Alun center', () => {
    const layout = cloneLayout();
    const polsek = layout.lots.find((l) => l.id === 'polsek')!;
    polsek.position = { x: 0, z: 6 };
    const violations = checkPlazaSolidFree(layout);
    expect(violations.some((v) => v.id === 'polsek' && v.rule === 'rulePlazaSolidFree')).toBe(true);
  });

  it('ruleRoadProximity: flags isolated buildings more than 10m from any road', () => {
    const layout = cloneLayout();
    const griya = layout.lots.find((l) => l.id === 'prop_rumah_griya_1')!;
    // Taruh jauh di kuadran tengah-tenggara tanpa jalan (< -80..80)
    layout.lots.push({
      ...griya,
      id: 'isolated_test_house',
      position: { x: 0, z: 30 },
    });
    // Di (0, 30), jalan terdekat alun_selatan Z=20.5 jarak 5.5m; uji posisi lebih jauh di luar kota jika perlu
    const iso = layout.lots.find((l) => l.id === 'isolated_test_house')!;
    iso.position = { x: 0, z: -60 }; // tanpa exemption: jalan terdekat jalan_stasiun (-43.5) -> jarak ~12.5m
    const violations = checkRoadProximity(layout);
    expect(violations.some((v) => v.id === 'isolated_test_house' && v.rule === 'ruleRoadProximity')).toBe(true);
  });

  it('ruleGridAndRotation: enforces 2m grid snap and 90-degree rotation increments', () => {
    const layout = cloneLayout();
    const bank = layout.lots.find((l) => l.id === 'bank')!;
    bank.position = { x: -45, z: 2 }; // X ganjil (bukan kelipatan 2m)
    bank.rotDeg = 45 as unknown as 0; // bukan kelipatan 90°
    const violations = checkGridAndRotation(layout);
    expect(violations.filter((v) => v.id === 'bank' && v.rule === 'ruleGridAndRotation').length).toBe(2);
  });

  it('ruleFacingAndDoorAccess: detects blocked door access path to road', () => {
    const layout = cloneLayout();
    const bank = layout.lots.find((l) => l.id === 'bank')!;
    // Taruh kios solid tepat di depan pintu bank (-46, -3.2) menghalangi jalan_raya
    layout.lots.push({
      id: 'blocker_kiosk',
      label: 'Blocker Kiosk',
      type: 'stall',
      category: 'perdagangan',
      spacingGroup: 'default',
      zoneId: 'zona_perdagangan',
      footprint: { width: 3, depth: 2 },
      position: { x: -46, z: -4 },
      rotDeg: 0,
      facing: 'north',
      roadId: 'jalan_raya',
      door: { x: bank.door.x, z: -5.2 },
      solid: true,
    });
    const violations = checkFacingAndDoorAccess(layout);
    expect(violations.some((v) => v.id === 'bank' && v.rule === 'ruleFacingAndDoorAccess')).toBe(true);
  });

  it('ruleIndustrialBuffer: enforces minimum 6m industrial buffer from residential lots', () => {
    const layout = cloneLayout();
    const pabrik = layout.lots.find((l) => l.id === 'pabrik_reserved')!;
    // Pindahkan dekat prop_rumah_griya_1 (28, 38)
    pabrik.position = { x: 28, z: 30 };
    const violations = checkIndustrialBuffer(layout);
    expect(violations.some((v) => v.id === 'pabrik_reserved' && v.rule === 'ruleIndustrialBuffer')).toBe(true);
  });

  it('ruleTreeClearance: rejects trees placed on road asphalt, sidewalks, buildings, or plots', () => {
    const layout = cloneLayout();
    const fakePlants: { trees: GeneratedPlant[]; palms: GeneratedPlant[] } = {
      trees: [
        { id: 'bad_tree_road', kind: 'tree', zoneRuleId: 'test', x: 0, y: 0, z: -10, scale: 1, rotY: 0 }, // di tengah jalan_raya
        { id: 'bad_tree_sidewalk', kind: 'tree', zoneRuleId: 'test', x: -30, y: 0, z: -16, scale: 1, rotY: 0 }, // di trotoar jalan_raya
        { id: 'bad_tree_building', kind: 'tree', zoneRuleId: 'test', x: 46, y: 0, z: 4, scale: 1, rotY: 0 }, // di dalam pasar
        { id: 'bad_tree_plot', kind: 'tree', zoneRuleId: 'test', x: -46, y: 0, z: -50, scale: 1, rotY: 0 }, // di dalam plot_stasiun_1
      ],
      palms: [],
    };
    const violations = checkTreeClearance(layout, fakePlants);
    expect(violations.some((v) => v.id === 'bad_tree_road' && v.rule === 'ruleTreeClearance')).toBe(true);
    expect(violations.some((v) => v.id === 'bad_tree_sidewalk' && v.rule === 'ruleTreeClearance')).toBe(true);
    expect(violations.some((v) => v.id === 'bad_tree_building' && v.rule === 'ruleTreeClearance')).toBe(true);
    expect(violations.some((v) => v.id === 'bad_tree_plot' && v.rule === 'ruleTreeClearance')).toBe(true);
  });

  it('ruleGridConnectivityAStar: detects unreachable targets when a road connection is broken', () => {
    const layout = cloneLayout();
    // Hapus jalan_perumahan_timur sehingga pabrik_reserved di utara rel dan sawah/plot timur terputus
    layout.roads = layout.roads.filter((r) => r.id !== 'jalan_perumahan_timur');
    const conn = checkGridConnectivityAStar(layout);
    expect(conn.result.unreachableIds.some((u) => u.id === 'pabrik_reserved')).toBe(true);
    expect(conn.violations.some((v) => v.rule === 'ruleGridConnectivityAStar')).toBe(true);
  });

  it('keeps all functions/src/config JSONs synchronized with cicalengka.layout.json', () => {
    const layout = cloneLayout();
    const lotPos = (id: string) => {
      const lot = layout.lots.find((l) => l.id === id);
      expect(lot, `Missing lot ${id}`).toBeDefined();
      return lot!.position;
    };

    // law.json
    expect(lawConfig.policeStation.x).toBe(layout.anchors.policeStation.x);
    expect(lawConfig.policeStation.z).toBe(layout.anchors.policeStation.z);
    expect(lawConfig.policeStation.jailCenter).toEqual(layout.anchors.policeStation.jailCenter);
    expect(lawConfig.policeStation.releaseSpawn).toEqual(layout.anchors.policeStation.releaseSpawn);
    for (const cctv of layout.anchors.cctvs) {
      const cfgCctv = lawConfig.cctvZones.find((c) => c.id === cctv.id);
      expect(cfgCctv?.x).toBe(cctv.x);
      expect(cfgCctv?.z).toBe(cctv.z);
    }

    // land.json (Cicalengka lots)
    for (const plot of landConfig.plots.filter((p) => !('zone' in p) || !p.zone || p.zone === 'cicalengka')) {
      const expected = lotPos(plot.id);
      expect(plot.position.x).toBe(expected.x);
      expect(plot.position.z).toBe(expected.z);
    }

    // clinic.json
    expect(clinicConfig.clinics.find((c) => c.id === 'puskesmas')?.location).toEqual(lotPos('puskesmas'));
    expect(clinicConfig.clinics.find((c) => c.id === 'klinik_swasta')?.location).toEqual(lotPos('klinik_swasta'));
    expect(clinicConfig.faintPenalty.hospitalPos.x).toBe(layout.anchors.hospitalPos.x);
    expect(clinicConfig.faintPenalty.hospitalPos.z).toBe(layout.anchors.hospitalPos.z);

    // construction.json & furniture.json
    expect(constructionConfig.agentSettings.officePos.x).toBe(layout.anchors.agentOffice.x);
    expect(constructionConfig.agentSettings.officePos.z).toBe(layout.anchors.agentOffice.z);
    expect(furnitureConfig.shopLocation.x).toBe(lotPos('toko_mebel').x);
    expect(furnitureConfig.shopLocation.z).toBe(lotPos('toko_mebel').z);

    // jobs.json (Cicalengka jobs)
    const jobLotMap: Record<string, string> = {
      kasir_minimarket: 'minimarket',
      pedagang_pasar: 'pasar',
      kurir: 'pos_kurir',
      polisi: 'polsek',
      agen_properti: 'kantor_agen',
    };
    for (const [jobId, lotId] of Object.entries(jobLotMap)) {
      const job = jobsConfig.jobs.find((j) => j.id === jobId)!;
      expect(job.location.x).toBe(lotPos(lotId).x);
      expect(job.location.z).toBe(lotPos(lotId).z);
    }

    // business.json
    expect(businessConfig.kantorDesaLocation.x).toBe(lotPos('kantor_desa').x);
    expect(businessConfig.kantorDesaLocation.z).toBe(lotPos('kantor_desa').z);
    expect(businessConfig.pasarGrosirLocation.x).toBe(lotPos('pasar_grosir').x);
    expect(businessConfig.pasarGrosirLocation.z).toBe(lotPos('pasar_grosir').z);
    expect(businessConfig.balaiLelangLocation.x).toBe(lotPos('balai_lelang').x);
    expect(businessConfig.balaiLelangLocation.z).toBe(lotPos('balai_lelang').z);

    // bank.json
    expect(bankConfig.bankLocation.x).toBe(lotPos('bank').x);
    expect(bankConfig.bankLocation.z).toBe(lotPos('bank').z);
    for (const atm of layout.anchors.atms) {
      const cfgAtm = bankConfig.atmLocations.find((a) => a.id === atm.id);
      expect(cfgAtm?.x).toBe(atm.x);
      expect(cfgAtm?.z).toBe(atm.z);
    }

    // courses.json & economy.json
    expect(coursesConfig.schoolLocation.x).toBe(lotPos('sekolah').x);
    expect(coursesConfig.schoolLocation.z).toBe(lotPos('sekolah').z);
    expect(economyConfig.bathLocation.x).toBe(lotPos('bath_mck').x);
    expect(economyConfig.bathLocation.z).toBe(lotPos('bath_mck').z);
    expect(economyConfig.tokoMebelLocation.x).toBe(lotPos('toko_mebel').x);
    expect(economyConfig.tokoMebelLocation.z).toBe(lotPos('toko_mebel').z);
    expect(economyConfig.penampunganLocation.x).toBe(lotPos('penampungan').x);
    expect(economyConfig.penampunganLocation.z).toBe(lotPos('penampungan').z);

    // housing.json
    for (const spot of housingConfig.homelessSettings.emperanSpots) {
      expect(spot.x).toBe(lotPos(spot.id).x);
      expect(spot.z).toBe(lotPos(spot.id).z);
    }
    expect(housingConfig.homelessSettings.shelter.x).toBe(lotPos('penampungan').x);
    expect(housingConfig.homelessSettings.shelter.z).toBe(lotPos('penampungan').z);

    // trainSchedule.json
    expect(trainScheduleConfig.stations.cicalengka.platformPos).toEqual(layout.anchors.stationSpawn);
    expect(trainScheduleConfig.stations.cicalengka.ticketBooth).toEqual(layout.anchors.ticketBooth.cicalengka);

    // initialProperties.json (Cicalengka lots)
    for (const prop of initialPropertiesConfig.properties.filter(
      (p) => !('zone' in p) || !p.zone || p.zone === 'cicalengka'
    )) {
      const expected = lotPos(prop.id);
      expect(prop.position.x, prop.id).toBe(expected.x);
      expect(prop.position.z, prop.id).toBe(expected.z);
    }

    // quests.json
    const qPolsek = questsConfig.quests.find((q) => q.id === 'q_antar_kopi_polsek')!;
    expect(qPolsek.objective.targetPos).toEqual(lotPos('polsek'));
    const qDesa = questsConfig.quests.find((q) => q.id === 'q_cari_berkas_desa')!;
    expect(qDesa.objective.returnPos).toEqual(lotPos('kantor_desa'));
    const qGrosir = questsConfig.quests.find((q) => q.id === 'q_bantu_stok_grosir')!;
    expect(qGrosir.objective.targetPos).toEqual(lotPos('pasar_grosir'));
    const qLapor = questsConfig.quests.find((q) => q.id === 'q_lapor_keamanan')!;
    expect(qLapor.objective.checkpointPos).toEqual({
      x: layout.anchors.stationSpawn.x,
      z: layout.anchors.stationSpawn.z,
    });
    expect(qLapor.objective.returnPos).toEqual(lotPos('polsek'));
    const qGotong = questsConfig.quests.find((q) => q.id === 'q_gotong_royong_kampung')!;
    expect(qGotong.objective.targetPos).toEqual(layout.anchors.alunAlunCenter);
    const qSurvei = questsConfig.quests.find((q) => q.id === 'q_survei_kavling')!;
    expect(qSurvei.objective.searchPos).toEqual(lotPos('plot_perumahan_2'));
    expect(qSurvei.objective.returnPos).toEqual(lotPos('kantor_agen'));
  });

  it('keeps NPC home/work/patrol waypoints and colonial plaza lamps clear of solid colliders & non-crossing rails', () => {
    const layout = cloneLayout();
    const solidBoxes = layout.lots
      .filter((l) => l.solid !== false)
      .map((l) => ({ id: l.id, box: getLotBox(l) }));
    const railBoxes = getRailBoxes(layout.rails, layout.rules.railSafeMeters, layout.lots);
    const roadBoxes = getRoadBoxes(layout.roads);
    const plants = generateDeterministicPlants(layout);

    for (const npc of npcsConfig.npcs.filter(
      (n) => !('zone' in n) || !n.zone || n.zone === 'cicalengka'
    )) {
      const points: Array<{ label: string; x: number; z: number }> = [
        { label: `${npc.id}.homePos`, x: npc.homePos.x, z: npc.homePos.z },
        { label: `${npc.id}.workPos`, x: npc.workPos.x, z: npc.workPos.z },
        ...npc.patrolRoute.map(([x, z], idx) => ({
          label: `${npc.id}.patrol[${idx}]`,
          x,
          z,
        })),
      ];
      for (const pt of points) {
        const blockingLot = solidBoxes.find((b) => pointInBox(pt.x, pt.z, b.box, -0.15));
        expect(blockingLot, `${pt.label} overlaps solid lot ${blockingLot?.id}`).toBeUndefined();
        const onUnsafeRail = railBoxes.some(
          (r) => pointInBox(pt.x, pt.z, r.ballast, 0.2) && !pointInBox(pt.x, pt.z, r.crossing, 0)
        );
        expect(onUnsafeRail, `${pt.label} is inside rail ballast outside crossing`).toBe(false);
      }
    }

    for (const [lx, , lz] of STREET_LAMP_POSITIONS) {
      const onAsphalt = roadBoxes.some((r) => pointInBox(lx, lz, r.asphalt, 0.35));
      expect(onAsphalt, `Colonial lamp (${lx}, ${lz}) overlaps road asphalt`).toBe(false);

      const onSolid = solidBoxes.find((b) => pointInBox(lx, lz, b.box, 0.35));
      expect(onSolid, `Colonial lamp (${lx}, ${lz}) overlaps building ${onSolid?.id}`).toBeUndefined();

      const onTree = [...plants.trees, ...plants.palms].find(
        (t) => Math.hypot(lx - t.x, lz - t.z) < 1.8
      );
      expect(onTree, `Colonial lamp (${lx}, ${lz}) too close to tree ${onTree?.id}`).toBeUndefined();

      const onBench = layout.props.benchPositions.find(
        (b) => Math.hypot(lx - b.x, lz - b.z) < 1.6
      );
      expect(onBench, `Colonial lamp (${lx}, ${lz}) too close to bench ${onBench?.id}`).toBeUndefined();
    }
  });

  it('validates Rancaekek, Bandung, and Nagreg properties and land plots sit inside bounds with 0 road/rail/plaza/SPBU/building overlaps', () => {
    const zones: ZoneId[] = ['rancaekek', 'bandung', 'nagreg'];

    const toBox = (x: number, z: number, width: number, depth: number, rotY = 0) => {
      const swapped = Math.abs(Math.sin(rotY)) > 0.5;
      const w = swapped ? depth : width;
      const d = swapped ? width : depth;
      return {
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
      };
    };

    const boxesOverlap = (
      a: { minX: number; maxX: number; minZ: number; maxZ: number },
      b: { minX: number; maxX: number; minZ: number; maxZ: number },
      margin = 0
    ) =>
      a.minX < b.maxX + margin &&
      a.maxX + margin > b.minX &&
      a.minZ < b.maxZ + margin &&
      a.maxZ + margin > b.minZ;

    for (const zone of zones) {
      const net = getZoneRoadNetwork(zone);
      const zoneProps = initialPropertiesConfig.properties.filter(
        (p) => (p as { zone?: ZoneId }).zone === zone
      );
      const zonePlots = landConfig.plots.filter(
        (p) => (p as { zone?: ZoneId }).zone === zone
      );
      expect(zoneProps.length, `${zone} properties`).toBeGreaterThanOrEqual(10);
      expect(zonePlots.length, `${zone} land plots`).toBeGreaterThanOrEqual(4);

      const items = [
        ...zoneProps.map((p) => ({
          id: p.id,
          box: toBox(
            p.position.x,
            p.position.z,
            p.size.width,
            p.size.depth,
            (p as { rotationY?: number }).rotationY ?? 0
          ),
        })),
        ...zonePlots.map((p) => ({
          id: p.id,
          box: toBox(
            p.position.x,
            p.position.z,
            p.size.width,
            p.size.depth,
            (p as { rotationY?: number }).rotationY ?? 0
          ),
        })),
      ];

      for (const item of items) {
        expect(item.box.minX, `${zone}:${item.id} minX`).toBeGreaterThanOrEqual(-116);
        expect(item.box.maxX, `${zone}:${item.id} maxX`).toBeLessThanOrEqual(116);
        expect(item.box.minZ, `${zone}:${item.id} minZ`).toBeGreaterThanOrEqual(-116);
        expect(item.box.maxZ, `${zone}:${item.id} maxZ`).toBeLessThanOrEqual(116);

        // Rail safety strip
        expect(
          boxesOverlap(item.box, { minX: -120, maxX: 120, minZ: -62, maxZ: -48 }),
          `${zone}:${item.id} overlaps rail`
        ).toBe(false);

        // Road overlap
        for (const road of net.roads) {
          const [p0, p1] = road.points;
          const hw = road.width / 2;
          const roadBox = {
            minX: Math.min(p0[0], p1[0]) - hw,
            maxX: Math.max(p0[0], p1[0]) + hw,
            minZ: Math.min(p0[1], p1[1]) - hw,
            maxZ: Math.max(p0[1], p1[1]) + hw,
          };
          expect(
            boxesOverlap(item.box, roadBox, 0.25),
            `${zone}:${item.id} overlaps road ${road.id}`
          ).toBe(false);
        }

        // Plaza overlap
        for (const pl of net.plazas) {
          const plBox = toBox(pl.x, pl.z, pl.width, pl.depth, 0);
          expect(
            boxesOverlap(item.box, plBox, 0.5),
            `${zone}:${item.id} overlaps plaza ${pl.id}`
          ).toBe(false);
        }

        // SPBU overlap
        if (net.spbu) {
          const spbuBox = toBox(net.spbu.x, net.spbu.z, 18, 14, 0);
          expect(
            boxesOverlap(item.box, spbuBox, 0.5),
            `${zone}:${item.id} overlaps SPBU`
          ).toBe(false);
        }
      }

      // Pairwise overlap check
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          expect(
            boxesOverlap(items[i].box, items[j].box, 0.2),
            `${zone}: ${items[i].id} overlaps ${items[j].id}`
          ).toBe(false);
        }
      }
    }
  });

  it('validates Rancaekek, Bandung, and Nagreg infill buildings and destination NPCs have 0 overlaps with roads, rails, plazas, SPBU, landmarks, arenas, properties, and plots', () => {
    const zones: DestinationZoneId[] = ['rancaekek', 'bandung', 'nagreg'];

    const toBox = (x: number, z: number, width: number, depth: number, rotDeg = 0) => {
      const swapped = rotDeg === 90 || rotDeg === 270;
      const w = swapped ? depth : width;
      const d = swapped ? width : depth;
      return {
        cx: x,
        cz: z,
        width: w,
        depth: d,
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
      };
    };

    const boxesOverlap = (
      a: { minX: number; maxX: number; minZ: number; maxZ: number },
      b: { minX: number; maxX: number; minZ: number; maxZ: number },
      margin = 0
    ) =>
      a.minX < b.maxX + margin &&
      a.maxX + margin > b.minX &&
      a.minZ < b.maxZ + margin &&
      a.maxZ + margin > b.minZ;

    const getHardcodedLandmarks = (zone: DestinationZoneId) => {
      const common = [
        { id: 'station', box: toBox(0, -48, 28, 10) },
        { id: 'emperan_stasiun', box: toBox(-12, -43, 4.4, 2.8) },
        { id: 'arena_west', box: toBox(-36, 105, 26.4, 17.2) },
        { id: 'arena_east', box: toBox(36, 105, 26.4, 17.2) },
        { id: 'circuit_paddock', box: toBox(0, 102, 12, 10) },
      ];
      if (zone === 'rancaekek') {
        return [
          ...common,
          { id: 'rck_n_1', box: toBox(-66, -74, 11, 8) },
          { id: 'rck_n_2', box: toBox(-24, -74, 11, 8) },
          { id: 'rck_n_3', box: toBox(24, -74, 11, 8) },
          { id: 'rck_n_4', box: toBox(66, -74, 11, 8) },
          { id: 'rck_factory', box: toBox(FACTORY_RANCAEKEK_POS.x, FACTORY_RANCAEKEK_POS.z - 1, 21, 13.6) },
          { id: 'rck_factory_truck_e', box: toBox(FACTORY_RANCAEKEK_POS.x + 12.8, FACTORY_RANCAEKEK_POS.z, 4.8, 2.1) },
          { id: 'rck_factory_truck_w', box: toBox(FACTORY_RANCAEKEK_POS.x - 12.8, FACTORY_RANCAEKEK_POS.z, 4.8, 2.1) },
          { id: 'rck_mart', box: toBox(-66, -1, 10.4, 7.2) },
          { id: 'rck_ruko_d', box: toBox(-24, -14, 11, 7.2) },
          { id: 'rck_kec', box: toBox(-24, -1, 10.8, 7.6) },
          { id: 'rck_kantin', box: toBox(18, 1, 8.8, 6.4) },
          { id: 'rck_gudang', box: toBox(67, -12, 21, 13.6) },
          { id: 'rck_kop', box: toBox(67, 1, 11, 7.2) },
          { id: 'rck_kencana', box: toBox(-66, 26, 11, 7.2) },
          { id: 'rck_puskesmas', box: toBox(23, 26.6, 11, 7.2) },
          { id: 'rck_apotek', box: toBox(23, 41, 8.8, 6.4) },
          { id: 'rck_masjid', box: toBox(66, 25, 8.8, 8.8) },
          { id: 'rck_warung', box: toBox(66, 40, 11, 7.2) },
          { id: 'rck_bank', box: toBox(-66, 69.7, 11.2, 7.6) },
          { id: 'rck_bengkel', box: toBox(66, 70, 8.2, 5.2) },
          { id: 'rck_pasar', box: toBox(-104, 8, 8.4, 10.4) },
          { id: 'rck_smk', box: toBox(-104, 30, 7.6, 10) },
          { id: 'rck_menara', box: toBox(104, 8, 7.6, 10) },
          { id: 'rck_sawah_w', box: toBox(-23, 71, 34, 24) },
          { id: 'rck_sawah_e', box: toBox(23, 71, 34, 24) },
        ];
      }
      if (zone === 'bandung') {
        return [
          ...common,
          { id: 'bdg_n_1', box: toBox(-74, -74, 12, 8) },
          { id: 'bdg_n_2', box: toBox(-46, -74, 12, 8) },
          { id: 'bdg_n_3', box: toBox(-18, -74, 13, 8) },
          { id: 'bdg_n_4', box: toBox(18, -74, 12, 8) },
          { id: 'bdg_n_5', box: toBox(46, -74, 11, 8) },
          { id: 'bdg_n_6', box: toBox(74, -74, 12, 8) },
          { id: 'bdg_mart', box: toBox(-66, 0, 10.4, 7.2) },
          { id: 'bdg_school', box: toBox(SCHOOL_BANDUNG_POS.x, SCHOOL_BANDUNG_POS.z + 1.75, 14.8, 8.7) },
          { id: 'bdg_braga_mart', box: toBox(-35, -13, 9.6, 6.8) },
          { id: 'bdg_braga', box: toBox(-22, -1, 11, 7.2) },
          { id: 'bdg_sate', box: toBox(22, -10, 20.5, 11.4) },
          { id: 'bdg_gasibu', box: toBox(34, 1, 8.8, 6.4) },
          { id: 'bdg_pvj', box: toBox(66, -14, 14, 8) },
          { id: 'bdg_antapani', box: toBox(66, 0, 10.4, 7.2) },
          { id: 'bdg_kosambi', box: toBox(-66, 25, 11.4, 9.4) },
          { id: 'bdg_soekarno', box: toBox(-66, 40, 11, 7.2) },
          { id: 'bdg_masjid', box: toBox(66, 25, 8.8, 8.8) },
          { id: 'bdg_antapani_sq', box: toBox(66, 40, 11, 7.2) },
          { id: 'bdg_bank', box: toBox(-66, 76.7, 11.2, 7.6) },
          { id: 'bdg_kuliner', box: toBox(-24, 78, 9, 7) },
          { id: 'bdg_balkot', box: toBox(22, 63, 10.8, 7.6) },
          { id: 'bdg_klinik', box: toBox(22, 77.6, 11, 7.2) },
          { id: 'bdg_bengkel', box: toBox(66, 78, 8.2, 5.2) },
          { id: 'bdg_wisma_w', box: toBox(-104, 6, 7.6, 10) },
          { id: 'bdg_menara_e', box: toBox(104, 6, 7.6, 10) },
          { id: 'bdg_warung_e', box: toBox(104, 72, 6.4, 8.8) },
        ];
      }
      return [
        ...common,
        { id: 'ngr_n_1', box: toBox(-66, -74, 8, 7.6) },
        { id: 'ngr_n_2', box: toBox(-24, -74, 10.4, 6.8) },
        { id: 'ngr_n_3', box: toBox(24, -74, 10, 7.6) },
        { id: 'ngr_n_4', box: toBox(66, -74, 8, 6.8) },
        { id: 'ngr_gazebo', box: toBox(0, -10, 8, 8) },
        { id: 'ngr_mart', box: toBox(-66, 0, 10.4, 7.2) },
        { id: 'ngr_masjid', box: toBox(-28, -10, 8.8, 8.8) },
        { id: 'ngr_pasar', box: toBox(28, -10, 11.4, 9.4) },
        { id: 'ngr_sate', box: toBox(66, 1, 8.8, 6.4) },
        { id: 'ngr_puskesmas', box: toBox(-66, 25.6, 11, 7.2) },
        { id: 'ngr_pos', box: toBox(-66, 41, 10.8, 7.6) },
        { id: 'ngr_rest', box: toBox(-24, 30, 9, 7) },
        { id: 'ngr_gardu', box: toBox(24, 30, 11, 7.2) },
        { id: 'ngr_bengkel', box: toBox(66, 26, 8.2, 5.2) },
        { id: 'ngr_kopi', box: toBox(66, 41, 8.8, 6.4) },
        { id: 'ngr_oleholeh', box: toBox(-24, 70, 11, 7.2) },
        { id: 'ngr_bank', box: toBox(24, 69.7, 11.2, 7.6) },
        { id: 'ngr_sawah_w', box: toBox(-67, 71, 16, 9) },
        { id: 'ngr_sawah_e', box: toBox(67, 71, 16, 9) },
      ];
    };

    for (const zone of zones) {
      const net = getZoneRoadNetwork(zone);
      const infill = DESTINATION_INFILL_BUILDINGS[zone];
      expect(infill.length, `${zone} infill count`).toBeGreaterThanOrEqual(35);

      const zoneProps = initialPropertiesConfig.properties.filter(
        (p) => (p as { zone?: ZoneId }).zone === zone
      );
      const zonePlots = landConfig.plots.filter(
        (p) => (p as { zone?: ZoneId }).zone === zone
      );
      const propAndPlotItems = [
        ...zoneProps.map((p) => {
          const rotY = (p as { rotationY?: number }).rotationY ?? 0;
          const swapped = Math.abs(Math.sin(rotY)) > 0.5;
          return {
            id: p.id,
            box: toBox(p.position.x, p.position.z, swapped ? p.size.depth : p.size.width, swapped ? p.size.width : p.size.depth),
          };
        }),
        ...zonePlots.map((p) => {
          const rotY = (p as { rotationY?: number }).rotationY ?? 0;
          const swapped = Math.abs(Math.sin(rotY)) > 0.5;
          return {
            id: p.id,
            box: toBox(p.position.x, p.position.z, swapped ? p.size.depth : p.size.width, swapped ? p.size.width : p.size.depth),
          };
        }),
      ];
      const landmarks = getHardcodedLandmarks(zone);
      const roadBoxes = net.roads.map((road) => {
        const [p0, p1] = road.points;
        const hw = road.width / 2;
        return {
          id: road.id,
          box: {
            minX: Math.min(p0[0], p1[0]) - hw,
            maxX: Math.max(p0[0], p1[0]) + hw,
            minZ: Math.min(p0[1], p1[1]) - hw,
            maxZ: Math.max(p0[1], p1[1]) + hw,
          },
        };
      });

      const infillItems = infill.map((b) => ({
        id: b.id,
        box: toBox(b.x, b.z, b.width, b.depth, b.rotDeg),
      }));

      for (const item of infillItems) {
        expect(item.box.minX, `${zone}:${item.id} minX`).toBeGreaterThanOrEqual(-116);
        expect(item.box.maxX, `${zone}:${item.id} maxX`).toBeLessThanOrEqual(116);
        expect(item.box.minZ, `${zone}:${item.id} minZ`).toBeGreaterThanOrEqual(-116);
        expect(item.box.maxZ, `${zone}:${item.id} maxZ`).toBeLessThanOrEqual(116);

        expect(
          boxesOverlap(item.box, { minX: -120, maxX: 120, minZ: -62, maxZ: -48 }),
          `${zone}:${item.id} overlaps rail`
        ).toBe(false);

        for (const road of roadBoxes) {
          expect(
            boxesOverlap(item.box, road.box, 0.25),
            `${zone}:${item.id} overlaps road ${road.id}`
          ).toBe(false);
        }

        for (const pl of net.plazas) {
          expect(
            boxesOverlap(item.box, toBox(pl.x, pl.z, pl.width, pl.depth), 0.25),
            `${zone}:${item.id} overlaps plaza ${pl.id}`
          ).toBe(false);
        }

        if (net.spbu) {
          expect(
            boxesOverlap(item.box, toBox(net.spbu.x, net.spbu.z, 18, 14), 0.25),
            `${zone}:${item.id} overlaps SPBU`
          ).toBe(false);
        }

        for (const lm of landmarks) {
          expect(
            boxesOverlap(item.box, lm.box, 0.2),
            `${zone}:${item.id} overlaps landmark ${lm.id}`
          ).toBe(false);
        }

        for (const pp of propAndPlotItems) {
          expect(
            boxesOverlap(item.box, pp.box, 0.2),
            `${zone}:${item.id} overlaps property/plot ${pp.id}`
          ).toBe(false);
        }
      }

      for (let i = 0; i < infillItems.length; i++) {
        for (let j = i + 1; j < infillItems.length; j++) {
          expect(
            boxesOverlap(infillItems[i].box, infillItems[j].box, 0.2),
            `${zone}: ${infillItems[i].id} overlaps ${infillItems[j].id}`
          ).toBe(false);
        }
      }

      // Check destination NPCs stay off rail & out of solid buildings
      const zoneNpcs = npcsConfig.npcs.filter((n) => (n as { zone?: ZoneId }).zone === zone);
      expect(zoneNpcs.length, `${zone} NPC count`).toBeGreaterThanOrEqual(10);
      const solidObstacles = [
        ...infillItems,
        ...landmarks.filter((l) => !l.id.includes('sawah') && !l.id.startsWith('arena_')),
        ...propAndPlotItems,
        ...(net.spbu ? [{ id: 'spbu', box: toBox(net.spbu.x, net.spbu.z, 10, 8) }] : []),
      ];

      for (const npc of zoneNpcs) {
        const pts = [
          { label: `${npc.id}.homePos`, x: npc.homePos.x, z: npc.homePos.z },
          { label: `${npc.id}.workPos`, x: npc.workPos.x, z: npc.workPos.z },
          ...npc.patrolRoute.map(([x, z], idx) => ({ label: `${npc.id}.patrol[${idx}]`, x, z })),
        ];
        for (const pt of pts) {
          expect(
            pt.z > -60 && pt.z < -47,
            `${pt.label} is inside destination rail strip`
          ).toBe(false);
          const blocker = solidObstacles.find((ob) => pointInBox(pt.x, pt.z, ob.box, -0.15));
          expect(blocker, `${pt.label} overlaps solid ${blocker?.id}`).toBeUndefined();
        }
      }
    }
  });
});

