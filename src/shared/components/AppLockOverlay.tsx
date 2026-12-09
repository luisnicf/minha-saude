import { useEffect, useState } from 'react';
import { Delete, Fingerprint, Lock } from 'lucide-react';
import { useAppLock } from '../../core/security/appLockProvider';

const KEYPAD_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'] as const;

export function AppLockOverlay() {
  const { settings, isLocked, unlockWithPin, unlockWithBiometric } =
    useAppLock();

  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmitPin = useCallbackOrDirect(async (candidate: string) => {
    if (candidate.length !== 6) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const ok = await unlockWithPin(candidate);
      if (!ok) {
        setErrorMsg('PIN incorreto. Tente novamente.');
        setPin('');
      }
    } finally {
      setSubmitting(false);
    }
  });

  useEffect(() => {
    if (!isLocked) {
      setPin('');
      setErrorMsg(null);
    }
  }, [isLocked]);

  useEffect(() => {
    if (!isLocked || pin.length !== 6) return;
    void handleSubmitPin(pin);
  }, [isLocked, pin, handleSubmitPin]);

  if (!isLocked || !settings.hasPin) return null;

  function appendDigit(digit: string) {
    if (submitting || pin.length >= 6) return;
    setErrorMsg(null);
    setPin((prev) => `${prev}${digit}`);
  }

  function backspace() {
    if (submitting) return;
    setErrorMsg(null);
    setPin((prev) => prev.slice(0, -1));
  }

  async function handleBiometric() {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const ok = await unlockWithBiometric();
      if (!ok) {
        setErrorMsg('Biometria indisponível neste momento. Use o PIN de 6 dígitos.');
      }
    } finally {
      setSubmitting(false);
    }
  }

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
            Digite seu PIN de 6 dígitos para continuar.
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
              disabled={submitting}
              onClick={() => appendDigit(digit)}
              className="flex min-h-[52px] items-center justify-center rounded-2xl bg-surface-container-low font-display text-xl text-on-surface shadow-soft transition-colors hover:bg-surface-container active:bg-surface-container-high"
            >
              {digit}
            </button>
          ))}

          {settings.biometricEnabled ? (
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
            disabled={submitting}
            onClick={() => appendDigit('0')}
            className="flex min-h-[52px] items-center justify-center rounded-2xl bg-surface-container-low font-display text-xl text-on-surface shadow-soft transition-colors hover:bg-surface-container active:bg-surface-container-high"
          >
            0
          </button>

          <button
            type="button"
            disabled={submitting || pin.length === 0}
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

function useCallbackOrDirect<TArgs extends unknown[], TResult>(
  fn: (...args: TArgs) => TResult
): (...args: TArgs) => TResult {
  return fn;
}