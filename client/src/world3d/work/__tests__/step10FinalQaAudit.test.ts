import { describe, expect, it } from 'vitest';
import interiorsJson from '../../../../../functions/src/config/interiors.json';
import jobsJson from '../../../../../functions/src/config/jobs.json';
import workSystemJson from '../../../../../functions/src/config/workSystem.json';
import { generateMinimarketOrder } from '../../../../../functions/src/helpers/kasirMinimarketRuntime';
import { isRuteArmadaWorkplace } from '../../../../../functions/src/helpers/ruteArmadaRuntime';
import {
  getWorkplaceSlotContext,
  JobRuntime,
  resolveJobWorkConfig,
} from '../../../../../functions/src/helpers/workRuntime';
import * as api from '../../../firebase/api';
import { localSimulation } from '../../../firebase/localSimulation';
import { parseBaseBuildingId } from '../../interiors/registry';
import { getInteriorTemplate } from '../../interiors/templates';
import { getWorkstationsForWorkplace } from '../workstationRegistry';

describe('Langkah 10 — Audit QA Akhir: 16 Pekerjaan Nyata, Antrean Multi-Pekerja & Geometri Stasiun', () => {
  it('memverifikasi 16 pekerjaan resmi & pekerjaan bisnis warga aktif di mode embodied dengan konfigurasi lengkap', () => {
    expect(jobsJson.jobs.length).toBeGreaterThanOrEqual(16);

    for (const job of jobsJson.jobs) {
      const cfg = resolveJobWorkConfig(job.id);
      expect(cfg.workMode).toBe('embodied');
      expect(cfg.workplaceId.length).toBeGreaterThan(0);
      expect(cfg.family.activeMinutePay).toBeGreaterThan(0);
      expect(cfg.family.qualityBonusMax).toBeGreaterThan(0);
    }

    for (const bizType of ['warung', 'toko', 'jasa', 'bengkel']) {
      const bizCfg = resolveJobWorkConfig(`biz_audit_${bizType}`, bizType);
      expect(bizCfg.workMode).toBe('embodied');
      expect(bizCfg.family.activeMinutePay).toBeGreaterThan(0);
    }
  });

  it('menjamin 2 pekerja di minimarket berbagi antrean bersama tanpa klaim ganda unit pelanggan', () => {
    const now = 1_760_000_000_000;
    const cfg = resolveJobWorkConfig('kasir_minimarket');
    const slot = getWorkplaceSlotContext(cfg.workplaceId, now);

    let workplace = JobRuntime.syncWorkplaceSlot(
      null,
      cfg.workplaceId,
      cfg.zone,
      slot,
      now,
      cfg.runtimeFamily
    );

    const sA = JobRuntime.createInitialSession({
      uid: 'kasir_a',
      sessionId: 'ws_a',
      jobConfig: cfg,
      rankIndex: 0,
      slot,
      nowMs: now,
    });
    const sB = JobRuntime.createInitialSession({
      uid: 'kasir_b',
      sessionId: 'ws_b',
      jobConfig: cfg,
      rankIndex: 0,
      slot,
      nowMs: now,
    });

    workplace = JobRuntime.registerWorkerInWorkplace(workplace, 'kasir_a', now);
    workplace = JobRuntime.registerWorkerInWorkplace(workplace, 'kasir_b', now);
    expect(workplace.activeWorkerUids).toEqual(['kasir_a', 'kasir_b']);

    // Worker A melayani pelanggan indeks 0
    const order0 = generateMinimarketOrder({
      workplaceId: cfg.workplaceId,
      seed: slot.seed,
      unitIndex: 0,
      rankIndex: 0,
    });
    const batchA = JobRuntime.processEventBatch({
      session: sA,
      workplace,
      jobConfig: cfg,
      events: [
        {
          eventId: 'a_serve_0',
          type: 'serve_customer',
          unitKey: order0.unitKey,
          stationId: 'pos_kasir',
          occurredAtMs: now + 5_000,
          payload: {
            kasirReceipt: {
              scannedLineIds: order0.items.filter((i) => !i.isDefective).map((i) => i.lineId),
              rejectedLineIds: order0.items.filter((i) => i.isDefective).map((i) => i.lineId),
              paymentMethodSubmitted: order0.finalPaymentMethod,
              changeGiven: order0.expectedChange,
              priceAdjusted: order0.hasPriceMismatchComplaint,
              counterfeitRejected: order0.isCounterfeitIncident,
              serviceDurationMs: 4_500,
            },
          },
        },
      ],
      rankIndex: 0,
      activeWorkerCount: 2,
      nowMs: now + 5_000,
    });
    expect(batchA.acceptedEventIds).toEqual(['a_serve_0']);
    workplace = batchA.nextWorkplace;
    expect(workplace.queueCursor).toBe(1);

    // Worker B mencoba melayani unitKey yang sama (indeks 0) -> wajib ditolak!
    const dupBatchB = JobRuntime.processEventBatch({
      session: sB,
      workplace,
      jobConfig: cfg,
      events: [
        {
          eventId: 'b_dup_0',
          type: 'serve_customer',
          unitKey: order0.unitKey,
          stationId: 'pos_kasir',
          occurredAtMs: now + 6_000,
          payload: {
            kasirReceipt: {
              scannedLineIds: order0.items.filter((i) => !i.isDefective).map((i) => i.lineId),
              rejectedLineIds: order0.items.filter((i) => i.isDefective).map((i) => i.lineId),
              paymentMethodSubmitted: order0.finalPaymentMethod,
              changeGiven: order0.expectedChange,
              priceAdjusted: order0.hasPriceMismatchComplaint,
              counterfeitRejected: order0.isCounterfeitIncident,
              serviceDurationMs: 4_500,
            },
          },
        },
      ],
      rankIndex: 0,
      activeWorkerCount: 2,
      nowMs: now + 6_000,
    });
    expect(dupBatchB.acceptedEventIds).toHaveLength(0);
    expect(dupBatchB.rejectedEvents).toHaveLength(1);

    // Worker B melayani pelanggan berikutnya (indeks 1) -> diterima dan memajukan antrean bersama
    const order1 = generateMinimarketOrder({
      workplaceId: cfg.workplaceId,
      seed: slot.seed,
      unitIndex: 1,
      rankIndex: 0,
    });
    const okBatchB = JobRuntime.processEventBatch({
      session: dupBatchB.nextSession,
      workplace: dupBatchB.nextWorkplace,
      jobConfig: cfg,
      events: [
        {
          eventId: 'b_serve_1',
          type: 'serve_customer',
          unitKey: order1.unitKey,
          stationId: 'pos_kasir',
          occurredAtMs: now + 10_000,
          payload: {
            kasirReceipt: {
              scannedLineIds: order1.items.filter((i) => !i.isDefective).map((i) => i.lineId),
              rejectedLineIds: order1.items.filter((i) => i.isDefective).map((i) => i.lineId),
              paymentMethodSubmitted: order1.finalPaymentMethod,
              changeGiven: order1.expectedChange,
              priceAdjusted: order1.hasPriceMismatchComplaint,
              counterfeitRejected: order1.isCounterfeitIncident,
              serviceDurationMs: 4_500,
            },
          },
        },
      ],
      rankIndex: 0,
      activeWorkerCount: 2,
      nowMs: now + 10_000,
    });
    expect(okBatchB.acceptedEventIds).toEqual(['b_serve_1']);
    expect(okBatchB.nextWorkplace.queueCursor).toBe(2);
  });

  it('memverifikasi seluruh stasiun kerja interior berada di dalam batas ruangan template dan depot eksterior aman di peta', () => {
    const buildings = (
      interiorsJson as {
        buildings: Array<{
          id: string;
          templateId: Parameters<typeof getInteriorTemplate>[0];
        }>;
      }
    ).buildings;
    const buildingById = new Map(buildings.map((b) => [b.id, b]));

    const workplaceIds = Array.from(
      new Set(jobsJson.jobs.map((j) => resolveJobWorkConfig(j.id).workplaceId))
    );

    for (const wpId of workplaceIds) {
      const scope = isRuteArmadaWorkplace(wpId) ? 'exterior' : 'interior';
      const stations = getWorkstationsForWorkplace(wpId, scope);
      expect(stations.length).toBeGreaterThanOrEqual(2);

      const bDef = buildingById.get(parseBaseBuildingId(wpId));
      for (const st of stations) {
        if (st.locationScope === 'interior' && bDef) {
          const tpl = getInteriorTemplate(bDef.templateId);
          const halfW = tpl.dimensions.width / 2;
          const halfD = tpl.dimensions.depth / 2;
          expect(Math.abs(st.x)).toBeLessThanOrEqual(halfW + 0.5);
          expect(Math.abs(st.z)).toBeLessThanOrEqual(halfD + 0.5);
        } else if (st.locationScope === 'exterior') {
          expect(Math.abs(st.x)).toBeLessThanOrEqual(115);
          expect(Math.abs(st.z)).toBeLessThanOrEqual(115);
        }
      }
    }

    // Pastikan tidak ada konfigurasi clock-board dengan radius sensor 0
    expect(workSystemJson.sessionRules.stationToleranceMeters).toBeGreaterThanOrEqual(2.5);
  });

  it('memastikan seluruh API dan simulator lokal bersih dari simbol mini-game pekerjaan legacy', () => {
    expect('startShift' in localSimulation).toBe(false);
    expect('endShift' in localSimulation).toBe(false);
    expect('callStartShift' in api).toBe(false);
    expect('callEndShift' in api).toBe(false);
    expect(typeof api.callClockIn).toBe('function');
    expect(typeof api.callSubmitWorkEvents).toBe('function');
    expect(typeof api.callClockOut).toBe('function');
    expect(typeof api.callClaimWage).toBe('function');
  });
});
