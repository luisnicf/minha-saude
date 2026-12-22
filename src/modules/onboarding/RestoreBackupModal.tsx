import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Lock,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import {
  suppressAutoLockTemporarily,
  withAutoLockSuppressed,
  useAppLock,
} from '../../core/security/appLockProvider';
import { MAX_SUPPRESSION_MS } from '../../core/security/autoLockSuppression';
import { isValidSixDigitPin } from '../../core/security/appLockService';
import { beginCriticalServiceWorkerOperation } from '../../core/pwa/registerServiceWorker';
import { Modal } from '../../shared/components/Modal';
import {
  backupService,
  type BackupInspectionResult,
} from '../settings/backupService';

interface Props {
  open: boolean;
  mode: 'onboarding' | 'recovery';
  onClose: () => void;
  onSuccess: () => Promise<void>;
}

interface ValidatedState {
  fileName: string;
  plainJson: string;
  wasEncrypted: boolean;
  inspection: BackupInspectionResult;
}

export function RestoreBackupModal({ open, mode, onClose, onSuccess }: Props) {
  const { refreshSecuritySettings, unlockWithPin } = useAppLock();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [encryptedRaw, setEncryptedRaw] = useState<{
    fileName: string;
    content: string;
  } | null>(null);
  const [decryptPassword, setDecryptPassword] = useState('');
  const [decrypting, setDecrypting] = useState(false);

  const [validated, setValidated] = useState<ValidatedState | null>(null);
  const [restoreBackupPin, setRestoreBackupPin] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isRecovery = mode === 'recovery';

  function resetSelection() {
    setEncryptedRaw(null);
    setDecryptPassword('');
    setValidated(null);
    setRestoreBackupPin(false);
    setNewPin('');
    setConfirmNewPin('');
    setErrorMsg(null);
  }

  async function handleFileSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setEncryptedRaw(null);
    setValidated(null);

    try {
      const text = await file.text();
      if (backupService.isEncryptedBackup(text)) {
        setEncryptedRaw({ fileName: file.name, content: text });
        return;
      }

      const inspection = await backupService.inspectBackupFile(text);
      setValidated({
        fileName: file.name,
        plainJson: text,
        wasEncrypted: false,
        inspection,
      });
      setRestoreBackupPin(false);
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Não foi possível ler o arquivo de backup selecionado.'
      );
    }
  }

  async function handleDecrypt(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!encryptedRaw) return;
    if (!decryptPassword.trim()) {
      setErrorMsg('Informe a senha de criptografia do backup.');
      return;
    }

    setDecrypting(true);
    setErrorMsg(null);
    try {
      const plainJson = await backupService.decryptBackup(
        encryptedRaw.content,
        decryptPassword
      );
      const inspection = await backupService.inspectBackupFile(plainJson);
      setValidated({
        fileName: encryptedRaw.fileName,
        plainJson,
        wasEncrypted: true,
        inspection,
      });
      setRestoreBackupPin(inspection.backupHasPin);
      setEncryptedRaw(null);
      setDecryptPassword('');
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Senha incorreta ou backup criptografado inválido.'
      );
    } finally {
      setDecrypting(false);
    }
  }

  async function handleConfirmRestore() {
    if (!validated) return;
    setErrorMsg(null);

    if (isRecovery) {
      if (!isValidSixDigitPin(newPin)) {
        setErrorMsg('Defina um novo PIN com exatamente 6 dígitos numéricos.');
        return;
      }
      if (newPin !== confirmNewPin) {
        setErrorMsg('A confirmação do novo PIN não coincide.');
        return;
      }
    }

    setSubmitting(true);
    let releaseCriticalOperation: (() => void) | null = null;
    let restoreCommitted = false;
    try {
      releaseCriticalOperation = await beginCriticalServiceWorkerOperation();
      await withAutoLockSuppressed(async () => {
        const controller = new AbortController();
        const timeout = window.setTimeout(
          () => controller.abort(),
          MAX_SUPPRESSION_MS - 2_000
        );
        try {
          if (isRecovery) {
            await backupService.recoverAccessWithBackup(
              validated.plainJson,
              newPin,
              { signal: controller.signal }
            );
            restoreCommitted = true;
            window.clearTimeout(timeout);
            await refreshSecuritySettings({ preserveUnlock: true });
            const verifyResult = await unlockWithPin(newPin);
            if (!verifyResult.ok) {
              throw new Error(
                'O backup foi restaurado, mas não foi possível validar o novo PIN. Tente desbloquear manualmente.'
              );
            }
          } else {
            await backupService.importAllData(validated.plainJson, {
              restoreSecuritySettings:
                validated.wasEncrypted && restoreBackupPin,
              signal: controller.signal,
            });
            restoreCommitted = true;
            window.clearTimeout(timeout);
            await refreshSecuritySettings({ preserveUnlock: true });
          }

          await onSuccess();
        } finally {
          window.clearTimeout(timeout);
        }
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Não foi possível concluir a restauração do backup.';
      setErrorMsg(
        restoreCommitted && !message.toLowerCase().includes('restaur')
          ? `A restauração foi concluída, mas não foi possível finalizar: ${message}`
          : message
      );
    } finally {
      releaseCriticalOperation?.();
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      preventClose={submitting || decrypting}
      layer={isRecovery ? 'lock-modal' : 'modal'}
      variant="dialog"
      panelClassName="max-w-md"
      ariaLabel={
        isRecovery ? 'Recuperar acesso com backup' : 'Restaurar backup'
      }
    >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-tint-sage text-primary">
              {isRecovery ? (
                <KeyRound className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Upload className="h-5 w-5" aria-hidden="true" />
              )}
            </span>
            <div>
              <h2 className="font-display text-lg text-on-surface">
                {isRecovery
                  ? 'Recuperar acesso via backup'
                  : 'Restaurar backup local'}
              </h2>
              <p className="text-xs text-on-surface-variant">
                Compatível com backups v1, v2, v3 e v4 (JSON ou criptografados
                AES-GCM).
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting || decrypting}
            onClick={onClose}
            aria-label="Fechar janela de restauração"
            className="flex h-9 w-9 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {isRecovery && (
            <div className="rounded-xl bg-tint-coral p-3.5 text-xs text-on-surface">
              <div className="flex items-start gap-2">
                <ShieldAlert
                  className="mt-0.5 h-4 w-4 shrink-0 text-coral"
                  aria-hidden="true"
                />
                <p>
                  Por segurança, recuperar o acesso por backup{' '}
                  <strong>substitui integralmente os dados bloqueados</strong>{' '}
                  deste dispositivo e exige um novo PIN de 6 dígitos. Se o
                  backup estiver criptografado, a senha AES-GCM será
                  obrigatória.
                </p>
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-tint-coral px-3.5 py-2.5 text-xs font-medium text-coral"
            >
              {errorMsg}
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleFileSelected(e)}
            className="hidden"
          />

          {!encryptedRaw && !validated && (
            <div className="space-y-3 rounded-xl bg-surface-container-low p-4 text-center">
              <p className="text-xs text-on-surface-variant">
                Selecione o arquivo <code>.json</code> exportado anteriormente
                pelo Minha Saúde.
              </p>
              <button
                type="button"
                onClick={() => {
                  suppressAutoLockTemporarily(120_000);
                  fileInputRef.current?.click();
                }}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft hover:bg-primary-container"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>Selecionar arquivo de backup</span>
              </button>
            </div>
          )}

          {encryptedRaw && (
            <form
              onSubmit={(e) => void handleDecrypt(e)}
              className="space-y-3 rounded-xl bg-surface-container-low p-4"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>Backup criptografado (AES-GCM 256-bit)</span>
              </div>
              <p className="text-xs text-on-surface-variant">
                Arquivo: <strong>{encryptedRaw.fileName}</strong>. Digite a
                senha definida no momento da exportação para descriptografar.
              </p>

              <label className="block space-y-1 text-left">
                <span className="text-xs font-medium text-on-surface">
                  Senha do backup
                </span>
                <input
                  type="password"
                  value={decryptPassword}
                  onChange={(e) => setDecryptPassword(e.target.value)}
                  autoComplete="off"
                  placeholder="Digite a senha de criptografia"
                  className="w-full rounded-xl bg-background px-3.5 py-2.5 text-sm text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </label>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={decrypting}
                  onClick={resetSelection}
                  className="min-h-[44px] flex-1 rounded-full bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface"
                >
                  Trocar arquivo
                </button>
                <button
                  type="submit"
                  disabled={decrypting}
                  className="min-h-[44px] flex-1 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-soft disabled:opacity-50"
                >
                  {decrypting ? 'Verificando...' : 'Descriptografar'}
                </button>
              </div>
            </form>
          )}

          {validated && (
            <div className="space-y-4">
              <div className="space-y-2 rounded-xl bg-surface-container-low p-4 text-xs">
                <div className="flex items-center gap-2 font-semibold text-primary">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Backup validado com sucesso</span>
                </div>
                <p className="text-on-surface-variant">
                  Arquivo: <strong>{validated.fileName}</strong>
                </p>
                <ul className="grid grid-cols-2 gap-1.5 pt-1 text-on-surface">
                  <li>Versão: v{validated.inspection.schemaVersion}</li>
                  <li>Perfis: {validated.inspection.profilesCount}</li>
                  <li>Registros: {validated.inspection.recordsCount}</li>
                  <li>Anexos: {validated.inspection.filesCount}</li>
                </ul>
                {validated.inspection.warnings.map((warning) => (
                  <p key={warning} role="alert" className="text-coral">
                    {warning}
                  </p>
                ))}
              </div>

              {!isRecovery &&
                validated.wasEncrypted &&
                validated.inspection.backupHasPin && (
                  <label className="flex items-start gap-2.5 rounded-xl bg-surface-container-low p-3.5 text-xs text-on-surface">
                    <input
                      type="checkbox"
                      checked={restoreBackupPin}
                      onChange={(e) => setRestoreBackupPin(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded accent-primary"
                    />
                    <span>
                      Restaurar também o PIN de 6 dígitos salvo neste backup
                      criptografado. (Se desmarcar, você definirá um novo PIN em
                      seguida.)
                    </span>
                  </label>
                )}

              {isRecovery && (
                <div className="space-y-3 rounded-xl bg-surface-container-low p-4">
                  <p className="text-xs font-semibold text-on-surface">
                    Defina o novo PIN obrigatório de 6 dígitos
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="space-y-1">
                      <span className="text-[11px] font-medium text-on-surface-variant">
                        Novo PIN (6 números)
                      </span>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={newPin}
                        onChange={(e) =>
                          setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                        }
                        placeholder="••••••"
                        className="w-full rounded-xl bg-background px-3 py-2 text-center font-mono text-sm tracking-widest text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-medium text-on-surface-variant">
                        Confirmar PIN
                      </span>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={confirmNewPin}
                        onChange={(e) =>
                          setConfirmNewPin(
                            e.target.value.replace(/\D/g, '').slice(0, 6)
                          )
                        }
                        placeholder="••••••"
                        className="w-full rounded-xl bg-background px-3 py-2 text-center font-mono text-sm tracking-widest text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
                      />
                    </label>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-2 rounded-xl bg-tint-slate/60 p-3 text-[11px] text-on-surface-variant">
                <AlertTriangle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-tertiary"
                  aria-hidden="true"
                />
                <span>
                  Confirmar esta ação substituirá todos os dados armazenados
                  atualmente neste dispositivo pelo conteúdo do backup.
                </span>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={resetSelection}
                  className="min-h-[44px] flex-1 rounded-full bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface"
                >
                  Trocar arquivo
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleConfirmRestore()}
                  className="min-h-[44px] flex-1 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-soft disabled:opacity-50"
                >
                  {submitting
                    ? 'Restaurando...'
                    : isRecovery
                      ? 'Substituir e definir PIN'
                      : 'Confirmar restauração'}
                </button>
              </div>
            </div>
          )}
        </div>
    </Modal>
  );
}
