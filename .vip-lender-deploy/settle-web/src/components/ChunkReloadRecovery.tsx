'use client';

import { useEffect } from 'react';

/**
 * Deploy version-skew recovery. Static chunks are content-hashed per build, so
 * a deploy orphans open tabs: their lazy chunk requests 404 against the new
 * worker version and the running bundle cannot recover. When a chunk/script
 * load failure is detected, hard-reload once to pick up the fresh deployment.
 * The timestamp guard prevents reload loops when the failure is real (offline,
 * genuinely missing asset) rather than version skew.
 */
export default function ChunkReloadRecovery() {
  useEffect(() => {
    const RELOAD_GUARD_MS = 15000;
    const recentlyReloaded = () => {
      const ts = Number(sessionStorage.getItem('chunk-reload-ts') || 0);
      return ts > 0 && Date.now() - ts < RELOAD_GUARD_MS;
    };
    const reload = () => {
      if (recentlyReloaded()) return;
      sessionStorage.setItem('chunk-reload-ts', String(Date.now()));
      window.location.reload();
    };

    const isChunkUrl = (url: unknown) =>
      typeof url === 'string' && url.includes('/_next/static/chunks/');

    const onError = (event: Event) => {
      // Resource-load failures (script/link injection) surface on the target
      // element in capture phase, not as error events on window.
      const target = event.target as HTMLElement | null;
      if (target && target !== (window as unknown as HTMLElement)) {
        const url = (target as HTMLScriptElement).src || (target as HTMLLinkElement).href;
        if (isChunkUrl(url) && (target.tagName === 'SCRIPT' || target.tagName === 'LINK')) reload();
        return;
      }
      const message = (event as ErrorEvent).message || '';
      if (/chunk|dynamically imported module/i.test(message)) reload();
    };

    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const message = reason?.message || String(reason || '');
      if (reason?.name === 'ChunkLoadError' || /chunk|dynamically imported module/i.test(message)) reload();
    };

    window.addEventListener('error', onError, true);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError, true);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  return null;
}
