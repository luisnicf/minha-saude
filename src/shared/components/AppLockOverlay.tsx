import { useCallback, useEffect, useState } from 'react';
import { Delete, Fingerprint, Lock } from 'lucide-react';
import { useAppLock } from '../../core/security/appLockProvider';
import { appLockService } from '../../core/security/appLockService';

const KEYPAD_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'] as const;

export function AppLockOverlay() {
  const {
    settings,
    biometricAvailable,
    isLocked,
    unlockWithPin,
    unlockWithBiometric,
  } = useAppLock();

  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);

  const canUseBiometric = settings.biometricEnabled && biometricAvailable;

  // Verifica bloqueio progressivo persistido ao exibir overlay
  useEffect(() => {
    if (!isLocked || !settings.hasPin) return;
    let active = true;
    void appLockService.getRemainingLockoutSeconds().then((sec) => {
      if (active && sec > 0) {
        setLockoutSeconds(sec);
      }
    });
    return () => {
      active = false;
    };
  }, [isLocked, settings.hasPin]);

  // Contagem regressiva do bloqueio progressivo
  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setLockoutSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutSeconds]);

  const submitPin = useCallback(
    async (candidate: string) => {
      if (candidate.length !== 6) return;
      setSubmitting(true);
      setErrorMsg(null);
      try {
        const res = await unlockWithPin(candidate);
        if (res.ok) {
          setPin('');
          setLockoutSeconds(0);
        } else {
          setPin('');
          if (res.lockoutSeconds && res.lockoutSeconds > 0) {
            setLockoutSeconds(res.lockoutSeconds);
            setErrorMsg(
              `Muitas tentativas incorretas. Aguarde ${res.lockoutSeconds}s para tentar novamente.`
            );
          } else if (
            typeof res.remainingAttempts === 'number' &&
            res.remainingAttempts > 0
          ) {
            setErrorMsg(
              `PIN incorreto. Restam ${res.remainingAttempts} tentativa(s) antes do bloqueio temporário.`
            );
          } else {
            setErrorMsg('PIN incorreto. Tente novamente.');
          }
        }
      } finally {
        setSubmitting(false);
      }
    },
    [unlockWithPin]
  );

  const appendDigit = useCallback(
    (digit: string) => {
      if (submitting || lockoutSeconds > 0) return;
      setErrorMsg(null);
      setPin((prev) => {
        if (prev.length >= 6) return prev;
        const next = `${prev}${digit}`;
        if (next.length === 6) {
          void submitPin(next);
        }
        return next;
      });
    },
    [submitting, lockoutSeconds, submitPin]
  );

  const backspace = useCallback(() => {
    if (submitting || lockoutSeconds > 0) return;
    setErrorMsg(null);
    setPin((prev) => prev.slice(0, -1));
  }, [submitting, lockoutSeconds]);

  useEffect(() => {
    if (!isLocked || !settings.hasPin) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key >= '0' && event.key <= '9') {
        event.preventDefault();
        appendDigit(event.key);
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        backspace();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLocked, settings.hasPin, appendDigit, backspace]);

  if (!isLocked || !settings.hasPin) return null;

  async function handleBiometric() {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const result = await unlockWithBiometric();
      if (result.success) {
        setPin('');
        setLockoutSeconds(0);
      } else {
        setErrorMsg(
          result.message ??
            'Biometria indisponível neste momento. Use o PIN de 6 dígitos.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  const keypadDisabled = submitting || lockoutSeconds > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Aplicativo bloqueado"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-background px-6 py-8 text-on-background"
    >
      <div className="w-full max-w-xs space-y-6 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-tint-sage text-primary shadow-soft">
          <Lock className="h-6 w-6" aria-hidden="true" />
        </div>

        <div>
          <h1 className="font-display text-2xl text-on-surface">
            Minha Saúde bloqueado
          </h1>
          <p className="mt-1 text-xs text-on-surface-variant">
            {lockoutSeconds > 0
              ? `Aguarde ${lockoutSeconds}s para tentar novamente.`
              : 'Digite seu PIN de 6 dígitos para continuar.'}
          </p>
        </div>

        <div
          aria-label={`${pin.length} de 6 dígitos informados`}
          className="flex justify-center gap-3"
        >
          {[0, 1, 2, 3, 4, 5].map((idx) => {
            const filled = idx < pin.length;
            return (
              <span
                key={idx}
                className={`h-3.5 w-3.5 rounded-full transition-colors ${
                  filled ? 'bg-primary' : 'bg-surface-container-highest'
                }`}
              />
            );
          })}
        </div>

        {errorMsg && (
          <p role="alert" className="text-xs font-semibold text-coral">
            {errorMsg}
          </p>
        )}

        <div className="grid grid-cols-3 gap-3">
          {KEYPAD_DIGITS.slice(0, 9).map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={keypadDisabled}
              onClick={() => appendDigit(digit)}
              className="flex min-h-[52px] items-center justify-center rounded-2xl bg-surface-container-low font-display text-xl text-on-surface shadow-soft transition-colors hover:bg-surface-container active:bg-surface-container-high disabled:opacity-40"
            >
              {digit}
            </button>
          ))}

          {canUseBiometric ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleBiometric()}
              aria-label="Desbloquear com biometria"
              className="flex min-h-[52px] items-center justify-center rounded-2xl bg-tint-lavender text-secondary shadow-soft transition-colors hover:bg-surface-container"
            >
              <Fingerprint className="h-6 w-6" aria-hidden="true" />
            </button>
          ) : (
            <div aria-hidden="true" />
          )}

          <button
            type="button"
            disabled={keypadDisabled}
            onClick={() => appendDigit('0')}
            className="flex min-h-[52px] items-center justify-center rounded-2xl bg-surface-container-low font-display text-xl text-on-surface shadow-soft transition-colors hover:bg-surface-container active:bg-surface-container-high disabled:opacity-40"
          >
            0
          </button>

          <button
            type="button"
            disabled={keypadDisabled || pin.length === 0}
            onClick={backspace}
            aria-label="Apagar último dígito"
            className="flex min-h-[52px] items-center justify-center rounded-2xl bg-surface-container-low text-on-surface shadow-soft transition-colors hover:bg-surface-container disabled:opacity-40"
          >
            <Delete className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
