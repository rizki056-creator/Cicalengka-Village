import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-3 left-3 z-[110] flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-950/95 px-3 py-2 text-xs font-semibold text-amber-100 shadow-lg pointer-events-none"
    >
      <WifiOff className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
      <span>Mode Offline — Data cache digunakan</span>
    </div>
  );
};
