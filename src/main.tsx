import '../client/src/index.css';
import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { ErrorBoundary } from '../client/src/ui/ErrorBoundary.tsx';
import { LoadingScreen } from '../client/src/ui/LoadingScreen.tsx';
import { OfflineIndicator } from '../client/src/ui/pwa/OfflineIndicator.tsx';

const App = lazy(() => import('../client/src/App.tsx'));
const AssetGalleryPage = lazy(() =>
  import('../client/src/ui/AssetGalleryPage.tsx').then((m) => ({ default: m.AssetGalleryPage }))
);
const DialogueDevPanel = lazy(() =>
  import('../client/src/ui/DialogueDevPanel.tsx').then((m) => ({ default: m.DialogueDevPanel }))
);

const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
const isDialogueDevRoute = pathname === '/dev/dialogue';
const isAssetGalleryRoute = pathname === '/dev/asset-gallery';

if (typeof window !== 'undefined') {
  (window as unknown as { __cicalengkaBooted?: boolean }).__cicalengkaBooted = true;
  if ('serviceWorker' in navigator) {
    registerSW({ immediate: true });
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <Suspense fallback={<LoadingScreen progress={18} label="Menyiapkan Cicalengka Life 3D..." />}>
      {isDialogueDevRoute ? (
        <DialogueDevPanel />
      ) : isAssetGalleryRoute ? (
        <AssetGalleryPage />
      ) : (
        <App />
      )}
    </Suspense>
    <OfflineIndicator />
  </ErrorBoundary>
);
