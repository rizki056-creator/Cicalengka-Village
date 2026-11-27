import { describe, expect, it } from 'vitest';
import {
  clampWorldMusicVolume,
  DEFAULT_WORLD_MUSIC_VOLUME,
  resolveWorldMusicTrack,
  WorldMusicController,
} from '../worldMusic';

describe('worldMusic helpers & controller', () => {
  it('resolves tracks accurately for auto and manual theme modes', () => {
    expect(resolveWorldMusicTrack('auto', 'cicalengka', false, false)).toBe('priangan');
    expect(resolveWorldMusicTrack('auto', 'rancaekek', false, false)).toBe('priangan');
    expect(resolveWorldMusicTrack('auto', 'nagreg', false, false)).toBe('priangan');
    expect(resolveWorldMusicTrack('auto', 'bandung', false, false)).toBe('kota');
    expect(resolveWorldMusicTrack('auto', 'cicalengka', false, true)).toBe('kota');
    expect(resolveWorldMusicTrack('auto', 'cicalengka', true, false)).toBe('semangat');

    expect(resolveWorldMusicTrack('priangan', 'bandung', true, true)).toBe('priangan');
    expect(resolveWorldMusicTrack('kota', 'nagreg', true, false)).toBe('kota');
    expect(resolveWorldMusicTrack('semangat', 'cicalengka', false, true)).toBe('semangat');
  });

  it('clamps volume safely within 0..1', () => {
    expect(clampWorldMusicVolume(-0.4)).toBe(0);
    expect(clampWorldMusicVolume(1.8)).toBe(1);
    expect(clampWorldMusicVolume(0.556)).toBe(0.56);
    expect(clampWorldMusicVolume(Number.NaN)).toBe(DEFAULT_WORLD_MUSIC_VOLUME);
  });

  it('manages lifecycle cleanly without AudioContext in headless test environment', () => {
    const ctrl = new WorldMusicController();
    ctrl.setState({
      enabled: true,
      volume: 0.6,
      track: 'priangan',
      paused: false,
      ducked: false,
    });
    ctrl.setState({
      enabled: false,
      volume: 0.6,
      track: 'kota',
      paused: true,
      ducked: true,
    });
    ctrl.dispose();
  });
});
