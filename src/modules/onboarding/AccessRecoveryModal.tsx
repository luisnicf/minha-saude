import { useState } from 'react';
import {
  AlertTriangle,
  KeyRound,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAppLock } from '../../core/security/appLockProvider';
import { Modal } from '../../shared/components/Modal';
import { backupService } from '../settings/backupService';
import { RestoreBackupModal } from './RestoreBackupModal';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function AccessRecoveryModal({ open, onClose }: Props) {
  const { refreshSecuritySettings } = useAppLock();

  const [restoreOpen, setRestoreOpen] = useState(false);
  const [wipeStepOpen, setWipeStepOpen] = useState(false);
  const [confirmWord, setConfirmWord] = useState('');
  const [wiping, setWiping] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  if (restoreOpen) {
    return (
      <RestoreBackupModal
        open={restoreOpen}
        mode="recovery"
        onClose={() => setRestoreOpen(false)}
        onSuccess={async () => {
          setRestoreOpen(false);
          onClose();
        }}
      />
    );
  }

  async function handleConfirmWipe() {
    if (confirmWord.trim().toUpperCase() !== 'APAGAR') {
      setErrorMsg('Digite APAGAR para confirmar a exclusão permanente.');
      return;
    }

    setWiping(true);
    setErrorMsg(null);
    try {
      await backupService.clearAllData();
      await refreshSecuritySettings();
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Não foi possível redefinir os dados locais.'
      );
    } finally {
      setWiping(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      preventClose={wiping}
      layer="lock-modal"
      variant="dialog"
      panelClassName="max-w-md"
      ariaLabel="Recuperação segura de acesso"
    >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-tint-coral text-coral">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-lg text-on-surface">
                Esqueceu sua senha?
              </h2>
              <p className="text-xs text-on-surface-variant">
                Procedimento seguro de recuperação de acesso offline
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={wiping}
            onClick={onClose}
            aria-label="Fechar janela de recuperação"
            className="flex h-9 w-9 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-left">
          <div className="space-y-1.5 rounded-xl bg-tint-sage/60 p-3.5 text-xs text-on-surface">
            <div className="flex items-center gap-2 font-semibold text-primary">
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Por que não existe &ldquo;redefinição simples&rdquo;?</span>
            </div>
            <p className="text-on-surface-variant">
              A senha de 6 dígitos é armazenada de forma irreversível
              (PBKDF2-SHA256) e não há conta em nuvem. Para proteger sua
              privacidade, ninguém pode trocar a senha mantendo acesso aos dados
              bloqueados neste aparelho — e redefinir o acesso nunca contorna a
              senha de backups criptografados (AES-GCM).
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-tint-coral px-3.5 py-2.5 text-xs font-medium text-coral"
            >
              {errorMsg}
            </div>
          )}

          {!wipeStepOpen ? (
            <div className="space-y-3">
              {/* Opção A: Restaurar backup verificado */}
              <div className="space-y-2.5 rounded-xl bg-surface-container-low p-4 shadow-soft">
                <div className="flex items-center gap-2 text-sm font-semibold text-on-surface">
                  <Upload className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>Opção 1: Restaurar um backup (Recomendado)</span>
                </div>
                <p className="text-xs text-on-surface-variant">
                  Substitui os dados bloqueados deste dispositivo pelo seu
                  arquivo de backup e permite cadastrar uma nova senha de 6
                  dígitos. Se o backup for criptografado, a senha de
                  criptografia será obrigatória.
                </p>
                <button
                  type="button"
                  onClick={() => setRestoreOpen(true)}
                  className="min-h-[44px] w-full rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-soft hover:bg-primary-container"
                >
                  Restaurar backup e definir nova senha
                </button>
              </div>

              {/* Opção B: Redefinir o dispositivo apagando dados locais */}
              <div className="space-y-2.5 rounded-xl bg-surface-container-low p-4 shadow-soft">
                <div className="flex items-center gap-2 text-sm font-semibold text-coral">
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Opção 2: Apagar dados locais e recomeçar</span>
                </div>
                <p className="text-xs text-on-surface-variant">
                  Se você não possui um backup, a única forma de liberar o
                  aplicativo é apagar permanentemente todos os prontuários,
                  exames, anexos e a senha atual deste dispositivo.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setConfirmWord('');
                    setWipeStepOpen(true);
                  }}
                  className="min-h-[44px] w-full rounded-full bg-tint-coral px-4 py-2 text-xs font-semibold text-coral hover:opacity-90"
                >
                  Apagar tudo e criar novo prontuário
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 rounded-xl bg-tint-coral/50 p-4">
              <div className="flex items-start gap-2 text-xs text-on-surface">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-coral"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="font-semibold text-coral">
                    Ação irreversível: exclusão total dos dados locais
                  </p>
                  <p className="text-on-surface-variant">
                    Todos os perfis, fichas clínicas, medicamentos, consultas,
                    exames, anexos e o PIN atual serão apagados permanentemente
                    deste dispositivo.
                  </p>
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-on-surface">
                  Digite <strong>APAGAR</strong> para confirmar:
                </span>
                <input
                  type="text"
                  value={confirmWord}
                  onChange={(e) => setConfirmWord(e.target.value)}
                  placeholder="APAGAR"
                  autoComplete="off"
                  className="w-full rounded-xl bg-background px-3.5 py-2.5 text-sm font-semibold uppercase text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-coral/40"
                />
              </label>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={wiping}
                  onClick={() => {
                    setWipeStepOpen(false);
                    setErrorMsg(null);
                  }}
                  className="min-h-[44px] flex-1 rounded-full bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={
                    wiping || confirmWord.trim().toUpperCase() !== 'APAGAR'
                  }
                  onClick={() => void handleConfirmWipe()}
                  className="min-h-[44px] flex-1 rounded-full bg-coral px-4 py-2 text-xs font-semibold text-background shadow-soft disabled:opacity-45"
                >
                  {wiping ? 'Apagando...' : 'Confirmar exclusão'}
                </button>
              </div>
            </div>
          )}
        </div>
    </Modal>
  );
}
