import { useCallback, useEffect, useState } from 'react';

/**
 * Mantém um timestamp atual (ms) atualizado automaticamente ao voltar
 * para a aba/app e periodicamente a cada minuto, evitando filtros de data
 * congelados quando o aplicativo permanece aberto na virada da meia-noite.
 */
export function useCurrentTimestamp(refreshIntervalMs = 60_000): {
  nowMs: number;
  refreshNow: () => void;
} {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const refreshNow = useCallback(() => {
    setNowMs(Date.now());
  }, []);

  useEffect(() => {
    function handleVisibility() {
      if (document.visibilityState === 'visible') {
        setNowMs(Date.now());
      }
    }

    function handleFocus() {
      setNowMs(Date.now());
    }

    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, refreshIntervalMs);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
    };
  }, [refreshIntervalMs]);

  return { nowMs, refreshNow };
}
