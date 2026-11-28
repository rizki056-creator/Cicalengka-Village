import { describe, expect, it } from 'vitest';
import {
  clampSceneLoadingProgress,
  formatSceneLoadingMeta,
  getZoneDisplayName,
} from '../SceneLoadingOverlay';

describe('SceneLoadingOverlay helpers', () => {
  it('formats contextual room, building, business, and zone loading metadata', () => {
    const bldg = formatSceneLoadingMeta('building_enter', 'Polsek Cicalengka');
    expect(bldg.title).toBe('Memasuki Polsek Cicalengka');
    expect(bldg.subtitle.length).toBeGreaterThan(10);

    const prop = formatSceneLoadingMeta('property_enter', 'Kontrakan Mawar');
    expect(prop.title).toBe('Masuk ke Kontrakan Mawar');

    const biz = formatSceneLoadingMeta('business_enter', 'Warung Teh Neng');
    expect(biz.title).toBe('Memasuki Warung Teh Neng');

    const exit = formatSceneLoadingMeta('exit_to_town', null, 'bandung');
    expect(exit.title).toBe('Kembali ke Kota Bandung');

    const zone = formatSceneLoadingMeta('zone_cross', null, 'nagreg');
    expect(zone.title).toBe('Menuju Kawasan Nagreg');

    const train = formatSceneLoadingMeta('train_arrive', null, 'rancaekek');
    expect(train.title).toBe('Tiba di Kota Rancaekek');
  });

  it('resolves all zone display names and safely clamps progress percentages', () => {
    expect(getZoneDisplayName('cicalengka')).toBe('Kota Cicalengka');
    expect(getZoneDisplayName('bandung')).toBe('Kota Bandung');
    expect(getZoneDisplayName('rancaekek')).toBe('Kota Rancaekek');
    expect(getZoneDisplayName('nagreg')).toBe('Kawasan Nagreg');
    expect(getZoneDisplayName(undefined)).toBe('Kota Cicalengka');

    expect(clampSceneLoadingProgress(-15)).toBe(0);
    expect(clampSceneLoadingProgress(64.4)).toBe(64);
    expect(clampSceneLoadingProgress(140)).toBe(100);
    expect(clampSceneLoadingProgress(Number.NaN)).toBe(0);
  });
});
