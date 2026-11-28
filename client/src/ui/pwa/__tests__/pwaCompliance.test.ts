import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { detectAndroidDevice, detectIOSDevice, detectStandaloneMode } from '../usePWAInstall';

describe('PWA compliance and install helpers', () => {
  it('provides all required PWA icon assets in public/', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    for (const file of [
      'icon.svg',
      'apple-touch-icon.png',
      'pwa-192x192.png',
      'pwa-512x512.png',
      'pwa-maskable-512x512.png',
    ]) {
      const fullPath = path.join(publicDir, file);
      expect(fs.existsSync(fullPath), `${file} harus ada di public/`).toBe(true);
      expect(fs.statSync(fullPath).size, `${file} tidak boleh kosong`).toBeGreaterThan(0);
    }
  });

  it('includes required mobile & iOS PWA meta tags in index.html', () => {
    const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    expect(html).toContain('name="theme-color"');
    expect(html).toContain('name="mobile-web-app-capable" content="yes"');
    expect(html).toContain('name="apple-mobile-web-app-capable" content="yes"');
    expect(html).toContain('rel="apple-touch-icon" href="/apple-touch-icon.png"');
    expect(html).toContain('rel="icon" type="image/svg+xml" href="/icon.svg"');
  });

  it('configures VitePWA manifest, devOptions, and Firebase Auth denylist in vite.config.ts', () => {
    const viteCfg = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
    expect(viteCfg).toContain('VitePWA(');
    expect(viteCfg).toContain("short_name: 'Cicalengka'");
    expect(viteCfg).toContain("display: 'standalone'");
    expect(viteCfg).toContain("purpose: 'any'");
    expect(viteCfg).toContain("purpose: 'maskable'");
    expect(viteCfg).toContain('enabled: true');
    expect(viteCfg).toContain('/^\\/__\\//');
  });

  it('handles platform detection helpers safely outside browser window', () => {
    expect(detectStandaloneMode()).toBe(false);
    expect(detectIOSDevice()).toBe(false);
    expect(detectAndroidDevice()).toBe(false);
  });
});
