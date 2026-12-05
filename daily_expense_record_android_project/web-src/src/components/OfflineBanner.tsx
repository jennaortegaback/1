import React from 'react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="mx-3.5 mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[var(--warn-border)] bg-[var(--warn-soft)] px-3 py-2 text-[11.5px] font-bold text-[var(--warn-text)]">
      <div className="flex items-center gap-2">
        <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500 animate-pulse" />
        <span>Offline Mode — All entries save locally on your device.</span>
      </div>
    </div>
  );
};
