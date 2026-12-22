import { useEffect, useState } from 'react';
import {
  applyPendingServiceWorkerUpdate,
  getCriticalServiceWorkerOperationCount,
  onCriticalServiceWorkerOperationChange,
  onServiceWorkerControllerChange,
  onServiceWorkerUpdate,
  onServiceWorkerUpdateDeferred,
  requestServiceWorkerReload,
} from '../../core/pwa/registerServiceWorker';

export function ServiceWorkerUpdateNotice() {
  const [updatePending, setUpdatePending] = useState(false);
  const [activatedElsewhere, setActivatedElsewhere] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [criticalOperationCount, setCriticalOperationCount] = useState(0);

  useEffect(() => {
    const unsubscribeUpdate = onServiceWorkerUpdate(() => {
      setUpdatePending(true);
      setActivatedElsewhere(false);
      setApplying(false);
      setError(null);
    });
    const unsubscribeController = onServiceWorkerControllerChange(() => {
      setUpdatePending(false);
      setActivatedElsewhere(true);
      setApplying(false);
    });
    const unsubscribeOperations = onCriticalServiceWorkerOperationChange(
      setCriticalOperationCount
    );
    const unsubscribeDeferred = onServiceWorkerUpdateDeferred((reason) => {
      setUpdatePending(true);
      setActivatedElsewhere(false);
      setApplying(false);
      setError(
        reason === 'critical-operation-active'
          ? 'A atualização foi adiada porque há uma operação crítica em outra aba. Tente novamente quando ela terminar.'
          : 'Não foi possível coordenar a atualização com segurança. Ela continua pendente.'
      );
    });
    return () => {
      unsubscribeUpdate();
      unsubscribeController();
      unsubscribeOperations();
      unsubscribeDeferred();
    };
  }, []);

  if (!updatePending && !activatedElsewhere) return null;

  const applyUpdate = async () => {
    if (activatedElsewhere) {
      if (!(await requestServiceWorkerReload())) {
        setError(
          'Não foi possível recarregar com segurança. Conclua as operações em andamento e tente novamente.'
        );
      }
      return;
    }

    setError(null);
    try {
      if (await applyPendingServiceWorkerUpdate()) {
        setApplying(true);
      } else if (getCriticalServiceWorkerOperationCount() > 0) {
        setError(
          'Conclua a operação em andamento antes de atualizar o aplicativo.'
        );
      } else {
        setError(
          'Não foi possível iniciar a atualização com segurança. Ela continua pendente.'
        );
      }
    } catch (applyError) {
      console.error('Não foi possível ativar a atualização do aplicativo:', applyError);
      setApplying(false);
      setError('Não foi possível ativar a atualização. Tente novamente.');
    }
  };

  return (
    <aside
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-lg rounded-2xl border border-outline-variant/50 bg-surface-container-lowest p-4 text-on-surface shadow-soft-elevated"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <p className="text-sm font-semibold">
            {activatedElsewhere
              ? 'Atualização pronta para usar.'
              : 'Há uma atualização disponível.'}
          </p>
          <p className="text-xs text-on-surface-variant">
            Salve alterações em andamento antes de atualizar o aplicativo.
          </p>
          {criticalOperationCount > 0 && (
            <p className="text-xs font-medium text-on-surface-variant">
              Uma operação crítica está em andamento. Conclua-a para atualizar.
            </p>
          )}
          {applying && (
            <p className="text-xs text-on-surface-variant">
              Ativando atualização...
            </p>
          )}
          {error && (
            <p role="alert" className="text-xs font-medium text-coral">
              {error}
            </p>
          )}
        </div>
        <button
          type="button"
          disabled={applying || criticalOperationCount > 0}
          onClick={() => void applyUpdate()}
          className="min-h-[44px] shrink-0 rounded-full bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
        >
          {activatedElsewhere ? 'Recarregar agora' : 'Atualizar agora'}
        </button>
      </div>
    </aside>
  );
}
