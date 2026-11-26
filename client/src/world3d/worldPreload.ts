let worldPreloadPromise: Promise<void> | null = null;

/**
 * Memuat awal modul 3D dunia utama & pembuat karakter saat layar masuk sedang idle
 * agar transisi setelah login terasa instan tanpa layar kosong.
 */
export function preloadWorldAssets(): Promise<void> {
  if (worldPreloadPromise) return worldPreloadPromise;
  worldPreloadPromise = Promise.allSettled([
    import('./GameCanvas'),
    import('../ui/CharacterCreator'),
    import('./CicalengkaWorld'),
  ]).then(() => undefined);
  return worldPreloadPromise;
}
