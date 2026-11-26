import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LOGIN_CONFIG } from '../../../config/loginConfig';
import { getAuthDictionary } from '../../../i18n/auth';

describe('login screen config and i18n integrity', () => {
  it('provides verified local static backdrop image paths under public/', () => {
    const publicRoot = path.resolve(process.cwd(), 'public');
    const backdropRel = LOGIN_CONFIG.scene.fallbackBackdropImage.replace(/^\//, '');
    const stationRel = LOGIN_CONFIG.scene.fallbackStationImage.replace(/^\//, '');

    expect(fs.existsSync(path.join(publicRoot, backdropRel))).toBe(true);
    expect(fs.existsSync(path.join(publicRoot, stationRel))).toBe(true);
  });

  it('has valid 3D diorama scene, FPS downgrade, and welcome splash settings', () => {
    expect(LOGIN_CONFIG.scene.cycleDurationSec).toBeGreaterThanOrEqual(30);
    expect(LOGIN_CONFIG.scene.lowFpsThreshold).toBeGreaterThanOrEqual(18);
    expect(LOGIN_CONFIG.scene.lowFpsThreshold).toBeLessThanOrEqual(30);
    expect(LOGIN_CONFIG.scene.tipRotateMs).toBeGreaterThanOrEqual(3000);
    expect(LOGIN_CONFIG.auth.welcomeSplashMs).toBeGreaterThanOrEqual(500);
    expect(LOGIN_CONFIG.announcements.length).toBeGreaterThanOrEqual(1);
    expect(LOGIN_CONFIG.loadingTips.id.length).toBeGreaterThanOrEqual(2);
    expect(LOGIN_CONFIG.loadingTips.en.length).toBeGreaterThanOrEqual(2);
  });

  it('includes all required bilingual UI keys for login diorama card and controls', () => {
    for (const locale of ['id', 'en'] as const) {
      const dict = getAuthDictionary(locale);
      expect(dict.powerSaveLabel.trim().length).toBeGreaterThan(0);
      expect(dict.mode3dLabel.trim().length).toBeGreaterThan(0);
      expect(dict.audioOnLabel.trim().length).toBeGreaterThan(0);
      expect(dict.audioMutedLabel.trim().length).toBeGreaterThan(0);
      expect(dict.announcementsLabel.trim().length).toBeGreaterThan(0);
      expect(dict.townClockPrefix.trim().length).toBeGreaterThan(0);
      expect(dict.trainArrivingIn(45).trim().length).toBeGreaterThan(0);
      expect(dict.trainAtStation.trim().length).toBeGreaterThan(0);
      expect(dict.autoDowngradeNotice.trim().length).toBeGreaterThan(0);
    }
  });
});
