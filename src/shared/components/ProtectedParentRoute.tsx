import React, { useLayoutEffect, useRef } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useParentAccess } from '../contexts/useParentAccess';
import { ParentsGate } from './ParentsGate';
import { navigationHistory, normalizePath } from '../navigation/navigationHistory';
import { navigateBackToHome } from '../navigation/useSafeBack';
import {
  armSessionEntry,
  consumeInGameParentReturn,
  getInGameParentReturn,
} from '../sessionEntry';

export function ProtectedParentRoute() {
  const { unlocked, unlock, lock } = useParentAccess();
  const navigate = useNavigate();
  const wasUnlockedRef = useRef(unlocked);

  // Unlocking a gated route happens in place on the same location.key, so reset any scroll
  // offset left behind while the modal dialog was locked over the previous viewport.
  useLayoutEffect(() => {
    if (unlocked && !wasUnlockedRef.current && typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
    wasUnlockedRef.current = unlocked;
  }, [unlocked]);

  if (unlocked) return <Outlet />;

  return (
    <ParentsGate
      onSuccess={unlock}
      onCancel={() => {
        lock();
        const pendingReturn = getInGameParentReturn();
        if (pendingReturn) {
          const prev = navigationHistory.getPreviousEntry();
          if (prev && normalizePath(prev.pathname) === normalizePath(pendingReturn.path)) {
            // The popstate handler in sessionEntry.ts consumes pendingReturn and arms the game.
            navigate(-1);
            return;
          }
          consumeInGameParentReturn();
          armSessionEntry(pendingReturn.gameId);
          navigate(pendingReturn.path, { replace: true });
          return;
        }
        navigateBackToHome(navigate);
      }}
    />
  );
}
