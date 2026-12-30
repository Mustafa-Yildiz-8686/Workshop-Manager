import React, { useEffect, useState } from 'react';
import { RefreshCw, WifiOff, Lock, Unlink } from 'lucide-react';
import { Btn } from './UI';

const SLOW_AFTER_MS = 10000;

// Shown until the first room snapshot arrives. Explains what is wrong instead of spinning forever.
const RoomLoading = ({ roomCode, isOnline, denied, onLeave, t }) => {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  const problem = !isOnline ? t('roomLoadOffline') : denied ? t('roomLoadDenied') : slow ? t('roomLoadSlow') : null;
  const Icon = !isOnline ? WifiOff : denied ? Lock : RefreshCw;

  return (
    <div className="bg-card rounded-3xl border p-12 text-center space-y-3" role="status">
      <Icon size={28} className={`text-amber-500 mx-auto ${Icon === RefreshCw ? 'animate-spin' : ''}`} />
      <p className="text-sm font-bold text-heading">{problem || t('loadingRoomData')}</p>
      <p className="text-xs font-mono-tech text-teal-500 tracking-widest">{roomCode}</p>
      {problem && (
        <Btn variant="secondary" className="mx-auto" onClick={onLeave}>
          <Unlink size={15} />
          {t('leaveRoomShort')}
        </Btn>
      )}
    </div>
  );
};

export default RoomLoading;
