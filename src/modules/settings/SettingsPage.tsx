import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronDown,
  Download,
  FileSpreadsheet,
  KeyRound,
  Lock,
  Send,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import { db } from '../../core/database/connection';
import {
  notificationService,
  type ExactAlarmStatus,
} from '../../core/notifications/notificationService';
import {
  suppressAutoLockTemporarily,
  useAppLock,
} from '../../core/security/appLockProvider';
import { isValidSixDigitPin } from '../../core/security/appLockService';
import { nativeFileService } from '../../core/storage/nativeFileService';
import { Modal } from '../../shared/components/Modal';
import { nowIso } from '../../shared/utils/id';
import { useProfile } from '../profile/ProfileProvider';
import {
  backupService,
  type BackupInspectionResult,
} from './backupService';
import { AppearanceSettingsSection } from './components/AppearanceSettingsSection';
import { HelpInfoSection } from './components/HelpInfoSection';

interface NotificationPrefs {
  mood_reminder_enabled: number;
  mood_reminder_time: string;
  sleep_reminder_enabled: number;
  sleep_reminder_time: string;
}

interface PendingImportState {
  fileName: string;
  rawJson: string;
  wasEncrypted: boolean;
  inspection: BackupInspectionResult;
  restoreSecuritySettings: boolean;
}

interface PendingEncryptedPrompt {
  fileName: string;
  rawEnvelope: string;
}

export function SettingsPage() {
  const { refreshProfiles } = useProfile();
  const {
    settings: lockSettings,
    biometricAvailable,
    biometricUnavailableReason,
    configurePin,
    disablePin,
    toggleBiometric,
    updateAutoLockSeconds,
    lockNow,
    refreshSecuritySettings,
  } = useAppLock();

  const [prefs, setPrefs] = useState<NotificationPrefs>({
    mood_reminder_enabled: 0,
    mood_reminder_time: '20:00',
    sleep_reminder_enabled: 0,
    sleep_reminder_time: '22:30',
  });
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [savingPin, setSavingPin] = useState(false);

  const [backupPassword, setBackupPassword] = useState('');
  const [encryptedPrompt, setEncryptedPrompt] =
    useState<PendingEncryptedPrompt | null>(null);
  const [decryptPassword, setDecryptPassword] = useState('');
  const [decrypting, setDecrypting] = useState(false);
  const [decryptError, setDecryptError] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [exactAlarmStatus, setExactAlarmStatus] =
    useState<ExactAlarmStatus>('not-applicable');
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [pendingImport, setPendingImport] =
    useState<PendingImportState | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [openSection, setOpenSection] = useState<
    'security' | 'appearance' | 'help' | 'reminders' | 'backup' | null
  >(null);

  function toggleSection(
    key: 'security' | 'appearance' | 'help' | 'reminders' | 'backup'
  ) {
    setOpenSection((prev) => (prev === key ? null : key));
  }

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchPrefs = useCallback(async () => {
    try {
      const [rows, exactStatus] = await Promise.all([
        db.query<NotificationPrefs>(
          'SELECT mood_reminder_enabled, mood_reminder_time, sleep_reminder_enabled, sleep_reminder_time FROM notification_preferences WHERE id = 1;'
        ),
        notificationService.checkExactAlarmStatus(),
      ]);
      setExactAlarmStatus(exactStatus);
      if (rows[0]) {
        setPrefs({
          mood_reminder_enabled: Number(rows[0].mood_reminder_enabled ?? 0),
          mood_reminder_time: rows[0].mood_reminder_time || '20:00',
          sleep_reminder_enabled: Number(rows[0].sleep_reminder_enabled ?? 0),
          sleep_reminder_time: rows[0].sleep_reminder_time || '22:30',
        });
      } else {
        setPrefs({
          mood_reminder_enabled: 0,
          mood_reminder_time: '20:00',
          sleep_reminder_enabled: 0,
          sleep_reminder_time: '22:30',
        });
      }
    } catch (error) {
      console.error('Erro ao carregar preferências:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => fetchPrefs());
  }, [fetchPrefs]);

  async function handleSavePrefs() {
    setSavingPrefs(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      await db.run(
        `INSERT INTO notification_preferences (
           id, mood_reminder_enabled, mood_reminder_time,
           sleep_reminder_enabled, sleep_reminder_time, updated_at
         ) VALUES (1, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           mood_reminder_enabled = excluded.mood_reminder_enabled,
           mood_reminder_time = excluded.mood_reminder_time,
           sleep_reminder_enabled = excluded.sleep_reminder_enabled,
           sleep_reminder_time = excluded.sleep_reminder_time,
           updated_at = excluded.updated_at;`,
        [
          prefs.mood_reminder_enabled ? 1 : 0,
          prefs.mood_reminder_time,
          prefs.sleep_reminder_enabled ? 1 : 0,
          prefs.sleep_reminder_time,
          nowIso(),
        ]
      );

      await notificationService.scheduleDailyCheckIn(
        'mood',
        Boolean(prefs.mood_reminder_enabled),
        prefs.mood_reminder_time
      );
      await notificationService.scheduleDailyCheckIn(
        'sleep',
        Boolean(prefs.sleep_reminder_enabled),
        prefs.sleep_reminder_time
      );

      setStatusMessage('Preferências de lembretes salvas.');
    } catch (error) {
      console.error('Erro ao salvar preferências:', error);
      setErrorMessage('Não foi possível salvar os lembretes.');
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleSavePin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatusMessage(null);
    setErrorMessage(null);

    if (lockSettings.hasPin && !isValidSixDigitPin(currentPinInput)) {
      setErrorMessage('Informe sua senha atual de 6 dígitos para alterá-la.');
      return;
    }

    if (!isValidSixDigitPin(pinInput)) {
      setErrorMessage('Digite uma nova senha com exatamente 6 números.');
      return;
    }
    if (pinInput !== confirmPinInput) {
      setErrorMessage('A confirmação da senha não coincide.');
      return;
    }

    setSavingPin(true);
    try {
      await configurePin(
        pinInput,
        lockSettings.hasPin ? currentPinInput : undefined
      );
      setCurrentPinInput('');
      setPinInput('');
      setConfirmPinInput('');
      setStatusMessage('Senha de 6 dígitos salva com proteção PBKDF2.');
    } catch (error) {
      console.error('Erro ao configurar senha:', error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar a senha.'
      );
    } finally {
      setSavingPin(false);
    }
  }

  async function handleRemovePin() {
    setStatusMessage(null);
    setErrorMessage(null);

    if (!isValidSixDigitPin(currentPinInput)) {
      setErrorMessage(
        'Informe sua senha atual no campo acima para desativar o bloqueio.'
      );
      return;
    }

    setSavingPin(true);
    try {
      await disablePin(currentPinInput);
      setCurrentPinInput('');
      setPinInput('');
      setConfirmPinInput('');
      setStatusMessage('Bloqueio por senha desativado.');
    } catch (error) {
      console.error('Erro ao desativar senha:', error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível desativar a senha.'
      );
    } finally {
      setSavingPin(false);
    }
  }

  async function handleToggleBiometric(checked: boolean) {
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      await toggleBiometric(checked);
      setStatusMessage(
        checked
          ? 'Desbloqueio biométrico ativado.'
          : 'Desbloqueio biométrico desativado.'
      );
    } catch (error) {
      console.error('Erro ao alternar biometria:', error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Biometria indisponível neste dispositivo.'
      );
    }
  }

  async function handleSendTest() {
    setStatusMessage(null);
    setErrorMessage(null);
    const ok = await notificationService.sendTestNotification();
    if (ok) {
      setStatusMessage(
        'Notificação de teste agendada para 2 segundos no aparelho.'
      );
    } else {
      setStatusMessage(
        'Notificações nativas disponíveis no aplicativo Android (ou verifique permissão do sistema).'
      );
    }
  }

  async function handleExportBackup() {
    setStatusMessage(null);
    setErrorMessage(null);

    const trimmedPwd = backupPassword.trim();
    if (trimmedPwd.length > 0 && trimmedPwd.length < 6) {
      setErrorMessage(
        'A senha do backup criptografado deve ter pelo menos 6 caracteres (ou deixe em branco para exportar sem senha).'
      );
      return;
    }

    setExporting(true);
    try {
      const jsonStr = await backupService.exportAllData({
        password: trimmedPwd || undefined,
      });
      const stamp = new Date().toISOString().slice(0, 10);
      const fileName = trimmedPwd
        ? `minha-saude-backup-${stamp}.criptografado.json`
        : `minha-saude-backup-${stamp}.json`;

      const result = await nativeFileService.exportTextFile({
        fileName,
        content: jsonStr,
        mimeType: 'application/json',
        shareTitle: 'Backup Minha Saúde',
        shareText: trimmedPwd
          ? 'Backup local criptografado (AES-256) do Minha Saúde.'
          : 'Arquivo de backup local do aplicativo Minha Saúde.',
      });

      setBackupPassword('');
      setStatusMessage(
        result.mode === 'native-share'
          ? trimmedPwd
            ? 'Backup criptografado gerado. Escolha onde salvar ou compartilhar.'
            : 'Backup JSON gerado. Escolha onde salvar ou compartilhar.'
          : trimmedPwd
            ? 'Backup criptografado (AES-256) exportado com sucesso.'
            : 'Backup JSON (v4) exportado com sucesso.'
      );
    } catch (error) {
      console.error('Erro ao exportar backup:', error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Falha ao exportar o backup.'
      );
    } finally {
      setExporting(false);
    }
  }

  async function handleFileSelected(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const text = await file.text();
      if (backupService.isEncryptedBackup(text)) {
        setEncryptedPrompt({ fileName: file.name, rawEnvelope: text });
        setDecryptPassword('');
        setDecryptError(null);
        return;
      }

      const inspection = await backupService.inspectBackupFile(text);
      setPendingImport({
        fileName: file.name,
        rawJson: text,
        wasEncrypted: false,
        inspection,
        restoreSecuritySettings: false,
      });
    } catch (error) {
      console.error('Erro ao validar backup:', error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Arquivo de backup inválido ou incompatível.'
      );
    }
  }

  async function handleUnlockEncryptedBackup(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    if (!encryptedPrompt) return;
    setDecryptError(null);

    if (!decryptPassword.trim()) {
      setDecryptError('Informe a senha do arquivo de backup.');
      return;
    }

    setDecrypting(true);
    try {
      const decryptedJson = await backupService.decryptBackup(
        encryptedPrompt.rawEnvelope,
        decryptPassword.trim()
      );
      const inspection = await backupService.inspectBackupFile(decryptedJson);
      setPendingImport({
        fileName: encryptedPrompt.fileName,
        rawJson: decryptedJson,
        wasEncrypted: true,
        inspection,
        restoreSecuritySettings: false,
      });
      setEncryptedPrompt(null);
      setDecryptPassword('');
    } catch (error) {
      console.error('Erro ao descriptografar backup:', error);
      setDecryptError(
        error instanceof Error
          ? error.message
          : 'Não foi possível descriptografar o backup.'
      );
    } finally {
      setDecrypting(false);
    }
  }

  async function handleConfirmImport() {
    if (!pendingImport) return;
    setImporting(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const res = await backupService.importAllData(pendingImport.rawJson, {
        restoreSecuritySettings: pendingImport.restoreSecuritySettings,
      });
      const shouldPreserveUnlock = !pendingImport.restoreSecuritySettings;
      setPendingImport(null);

      await Promise.all([
        fetchPrefs(),
        refreshProfiles(),
        refreshSecuritySettings({ preserveUnlock: shouldPreserveUnlock }),
      ]);

      setStatusMessage(
        `Backup restaurado: ${res.recordsCount} registros e ${res.filesCount} anexos. ${
          res.notificationsRescheduled
            ? 'Lembretes locais atualizados.'
            : 'Não foi possível atualizar os lembretes; eles serão sincronizados novamente ao abrir o aplicativo.'
        }`
      );
    } catch (error) {
      console.error('Erro ao restaurar backup:', error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Arquivo de backup inválido ou incompatível.'
      );
    } finally {
      setImporting(false);
    }
  }

  async function handleConfirmResetAll() {
    setResetting(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      await backupService.clearAllData();
      setResetConfirmOpen(false);
      await Promise.all([
        fetchPrefs(),
        refreshProfiles(),
        refreshSecuritySettings({ preserveUnlock: true }),
      ]);
      setStatusMessage(
        'Todos os registros locais foram removidos e as preferências padrão foram restauradas.'
      );
    } catch (error) {
      console.error('Erro ao limpar dados:', error);
      setErrorMessage('Não foi possível concluir a limpeza de dados.');
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="space-y-6 px-5 pt-4 pb-24">
      <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Preferências e dados
        </p>
        <h1 className="font-display text-2xl text-on-surface">
          Configurações
        </h1>
      </header>

      {statusMessage && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl bg-tint-sage p-4 text-xs font-semibold text-success shadow-soft"
        >
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl bg-tint-coral p-4 text-xs font-semibold text-coral shadow-soft"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Aparência e personalização */}
      <AppearanceSettingsSection
        open={openSection === 'appearance'}
        onToggle={() => toggleSection('appearance')}
        onFeedback={(msg) => {
          setErrorMessage(null);
          setStatusMessage(msg);
        }}
      />

      {/* Segurança: Senha de 6 dígitos e biometria (seção expansível) */}
      <section
        aria-label="Segurança e acesso"
        className="ms-glass-card overflow-hidden rounded-2xl"
      >
        <div className="flex items-center justify-between gap-2 p-4">
          <button
            type="button"
            onClick={() => toggleSection('security')}
            aria-expanded={openSection === 'security'}
            className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-tint-sage text-primary">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-on-surface">
                Segurança e acesso
              </h2>
              <p className="truncate text-xs text-on-surface-variant">
                {lockSettings.hasPin
                  ? `Senha ativa${lockSettings.biometricEnabled && biometricAvailable ? ' • Biometria ativada' : ''}`
                  : 'Nenhuma senha configurada'}
              </p>
            </div>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-on-surface-variant transition-transform duration-150 ${
                openSection === 'security' ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {lockSettings.hasPin && (
            <button
              type="button"
              onClick={lockNow}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-surface-container px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container-high"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bloquear</span>
            </button>
          )}
        </div>

        {openSection === 'security' && (
          <div className="space-y-4 border-t border-outline-variant/30 p-4">

        <form onSubmit={(e) => void handleSavePin(e)} className="space-y-3">
          {lockSettings.hasPin && (
            <div>
              <label
                htmlFor="settings-pin-current"
                className="block text-xs font-semibold text-on-surface"
              >
                Senha atual (obrigatória para alterar ou desativar)
              </label>
              <input
                id="settings-pin-current"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={currentPinInput}
                onChange={(e) =>
                  setCurrentPinInput(
                    e.target.value.replace(/\D/g, '').slice(0, 6)
                  )
                }
                placeholder="Digite a senha atual"
                className="mt-1 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-pin"
                className="block text-xs font-semibold text-on-surface"
              >
                {lockSettings.hasPin
                  ? 'Nova senha (6 dígitos)'
                  : 'Criar senha (6 dígitos)'}
              </label>
              <input
                id="settings-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                pattern="\d{6}"
                value={pinInput}
                onChange={(e) =>
                  setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                placeholder="••••••"
                className="mt-1 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="settings-pin-confirm"
                className="block text-xs font-semibold text-on-surface"
              >
                Confirmar nova senha
              </label>
              <input
                id="settings-pin-confirm"
                type="password"
                inputMode="numeric"
                maxLength={6}
                pattern="\d{6}"
                value={confirmPinInput}
                onChange={(e) =>
                  setConfirmPinInput(
                    e.target.value.replace(/\D/g, '').slice(0, 6)
                  )
                }
                placeholder="••••••"
                className="mt-1 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={savingPin}
              className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-container disabled:opacity-60"
            >
              {savingPin ? 'Salvando...' : 'Salvar senha'}
            </button>

            {lockSettings.hasPin && (
              <button
                type="button"
                disabled={savingPin}
                onClick={() => void handleRemovePin()}
                className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-tint-coral px-4 py-2.5 text-xs font-semibold text-coral"
              >
                Desativar senha
              </button>
            )}
          </div>
          <p className="text-[11px] text-on-surface-variant">
            A senha de 6 dígitos é obrigatória para acessar o prontuário. Se
            desativá-la, o aplicativo solicitará a criação de uma nova senha. Em
            caso de esquecimento, utilize a opção &ldquo;Esqueci minha
            senha&rdquo; na tela de bloqueio (recuperação por backup ou
            redefinição total).
          </p>
        </form>

        {lockSettings.hasPin && (
          <div className="space-y-3 border-t border-outline-variant/40 pt-3">
            {biometricAvailable ? (
              <label className="flex min-h-[44px] items-center justify-between gap-3 rounded-lg bg-surface-container px-3.5 py-2 text-xs font-semibold text-on-surface">
                <span>Permitir desbloqueio biométrico</span>
                <input
                  type="checkbox"
                  checked={lockSettings.biometricEnabled}
                  onChange={(e) => void handleToggleBiometric(e.target.checked)}
                  className="h-4 w-4 rounded accent-primary"
                />
              </label>
            ) : (
              <div className="rounded-lg bg-surface-container px-3.5 py-2.5 text-xs text-on-surface-variant">
                <p className="font-semibold text-on-surface">
                  Biometria indisponível
                </p>
                <p className="mt-0.5">
                  {biometricUnavailableReason ??
                    'O desbloqueio por biometria não está disponível neste ambiente. Utilize a senha de 6 dígitos.'}
                </p>
              </div>
            )}

            <div className="space-y-1.5 rounded-lg bg-surface-container px-3.5 py-2.5 text-xs text-on-surface-variant">
              <label
                htmlFor="settings-auto-lock"
                className="block font-semibold text-on-surface"
              >
                Bloqueio automático por inatividade
              </label>
              <select
                id="settings-auto-lock"
                value={lockSettings.autoLockSeconds}
                onChange={(e) => {
                  const nextSeconds = Number(e.target.value);
                  setStatusMessage(null);
                  setErrorMessage(null);
                  void updateAutoLockSeconds(nextSeconds)
                    .then(() =>
                      setStatusMessage(
                        nextSeconds > 0
                          ? 'Bloqueio automático por inatividade atualizado.'
                          : 'Bloqueio automático por inatividade desativado.'
                      )
                    )
                    .catch(() =>
                      setErrorMessage(
                        'Não foi possível salvar a preferência de bloqueio automático.'
                      )
                    );
                }}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs font-semibold text-on-surface"
              >
                <option value={0}>
                  Desativado (bloquear apenas ao fechar ou tocar em Bloquear)
                </option>
                <option value={60}>Após 1 minuto de inatividade</option>
                <option value={300}>Após 5 minutos de inatividade</option>
                <option value={900}>Após 15 minutos de inatividade</option>
                <option value={1800}>Após 30 minutos de inatividade</option>
              </select>
              <p className="leading-relaxed">
                O contador reinicia a cada toque, clique ou digitação e também
                verifica o tempo decorrido ao retornar de outra aba ou
                aplicativo.
              </p>
            </div>
          </div>
        )}
          </div>
        )}
      </section>

      {/* Ajuda e informações */}
      <HelpInfoSection
        open={openSection === 'help'}
        onToggle={() => toggleSection('help')}
      />

      {/* Lembretes diários (seção expansível) */}
      <section
        aria-label="Lembretes diários"
        className="overflow-hidden rounded-xl bg-surface-container-low shadow-soft"
      >
        <button
          type="button"
          onClick={() => toggleSection('reminders')}
          aria-expanded={openSection === 'reminders'}
          className="flex min-h-[60px] w-full items-center justify-between gap-3 p-4 text-left"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-tint-slate text-tertiary">
              <Bell className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-on-surface">
                Lembretes diários
              </h2>
              <p className="truncate text-xs text-on-surface-variant">
                {prefs.mood_reminder_enabled || prefs.sleep_reminder_enabled
                  ? [
                      prefs.mood_reminder_enabled
                        ? `Humor ${prefs.mood_reminder_time}`
                        : null,
                      prefs.sleep_reminder_enabled
                        ? `Sono ${prefs.sleep_reminder_time}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' • ')
                  : 'Check-ins de humor e sono desativados'}
                {exactAlarmStatus === 'denied' ? ' • Alarmes pendentes' : ''}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-on-surface-variant transition-transform duration-150 ${
              openSection === 'reminders' ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {openSection === 'reminders' && (
          <div className="space-y-4 border-t border-outline-variant/30 p-4">
        {!nativeFileService.isNative() && (
          <div
            role="note"
            className="rounded-lg bg-tint-slate/70 px-3.5 py-2.5 text-xs leading-relaxed text-on-surface-variant"
          >
            <p className="font-semibold text-on-surface">
              Lembretes em segundo plano na versão Web
            </p>
            <p className="mt-0.5">
              Os alertas automáticos no sistema operacional funcionam no
              aplicativo Android. Na versão web, seus horários continuam salvos
              localmente e incluídos no backup.
            </p>
          </div>
        )}

        {loading ? (
          <div className="h-20 animate-pulse rounded-lg bg-surface-container" />
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-container p-3">
              <label className="flex min-h-[44px] items-center gap-2.5 text-sm font-medium text-on-surface">
                <input
                  type="checkbox"
                  checked={Boolean(prefs.mood_reminder_enabled)}
                  onChange={(e) =>
                    setPrefs((p) => ({
                      ...p,
                      mood_reminder_enabled: e.target.checked ? 1 : 0,
                    }))
                  }
                  className="h-4 w-4 rounded accent-primary"
                />
                <span>Lembrete de humor</span>
              </label>

              <input
                type="time"
                value={prefs.mood_reminder_time}
                onChange={(e) =>
                  setPrefs((p) => ({
                    ...p,
                    mood_reminder_time: e.target.value,
                  }))
                }
                aria-label="Horário do lembrete de humor"
                className="min-h-[44px] rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-xs font-tabular text-on-surface"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-container p-3">
              <label className="flex min-h-[44px] items-center gap-2.5 text-sm font-medium text-on-surface">
                <input
                  type="checkbox"
                  checked={Boolean(prefs.sleep_reminder_enabled)}
                  onChange={(e) =>
                    setPrefs((p) => ({
                      ...p,
                      sleep_reminder_enabled: e.target.checked ? 1 : 0,
                    }))
                  }
                  className="h-4 w-4 rounded accent-primary"
                />
                <span>Lembrete de sono</span>
              </label>

              <input
                type="time"
                value={prefs.sleep_reminder_time}
                onChange={(e) =>
                  setPrefs((p) => ({
                    ...p,
                    sleep_reminder_time: e.target.value,
                  }))
                }
                aria-label="Horário do lembrete de sono"
                className="min-h-[44px] rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-xs font-tabular text-on-surface"
              />
            </div>
          </div>
        )}

        {exactAlarmStatus === 'denied' && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-tint-coral p-3 text-xs text-coral"
          >
            <p className="leading-relaxed">
              No Android 14+, ative a permissão de <strong>Alarmes e lembretes exatos</strong> para que os avisos de medicamentos e consultas toquem no horário exato.
            </p>
            <button
              type="button"
              onClick={async () => {
                suppressAutoLockTemporarily(60_000);
                const updated = await notificationService.openExactAlarmSettings();
                setExactAlarmStatus(updated);
              }}
              className="min-h-[40px] rounded-full bg-coral px-3.5 py-1.5 text-xs font-semibold text-coral-foreground"
            >
              Permitir alarmes exatos
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={savingPrefs}
            onClick={() => void handleSavePrefs()}
            className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-container disabled:opacity-60"
          >
            {savingPrefs ? 'Salvando...' : 'Salvar lembretes'}
          </button>

          <button
            type="button"
            onClick={() => void handleSendTest()}
            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full bg-surface-container px-4 py-2.5 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Testar notificação</span>
          </button>
        </div>
          </div>
        )}
      </section>

      {/* Resumo para consulta */}
      <section
        aria-label="Resumo para consulta"
        className="flex items-center justify-between gap-3 rounded-xl bg-surface-container-low p-4 shadow-soft"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-tint-slate text-tertiary">
            <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-on-surface">
              Resumo para consulta
            </h2>
            <p className="text-xs text-on-surface-variant">
              Gere e compartilhe um panorama em PDF com seus registros recentes.
            </p>
          </div>
        </div>

        <Link
          to="/configuracoes/resumo-consulta"
          className="inline-flex min-h-[48px] shrink-0 items-center rounded-full bg-tertiary px-4 py-2 text-xs font-semibold text-tertiary-foreground"
        >
          Abrir resumo
        </Link>
      </section>

      {/* Backup e restauração (seção expansível) */}
      <section
        aria-label="Backup e restauração"
        className="overflow-hidden rounded-xl bg-surface-container-low shadow-soft"
      >
        <button
          type="button"
          onClick={() => toggleSection('backup')}
          aria-expanded={openSection === 'backup'}
          className="flex min-h-[60px] w-full items-center justify-between gap-3 p-4 text-left"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-tint-sage text-primary">
              <Download className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-on-surface">
                Backup e restauração local
              </h2>
              <p className="truncate text-xs text-on-surface-variant">
                Exportar JSON ou AES-256 e restaurar backups locais
              </p>
            </div>
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-on-surface-variant transition-transform duration-150 ${
              openSection === 'backup' ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {openSection === 'backup' && (
          <div className="space-y-3 border-t border-outline-variant/30 p-4">
        <p className="text-xs leading-relaxed text-on-surface-variant">
          Exporte seus perfis, registros e anexos em JSON ou proteja o arquivo
          com criptografia AES-256 por senha. Aceita restauração de backups v1,
          v2 e criptografados.
        </p>

        <div>
          <label
            htmlFor="backup-export-password"
            className="flex items-center gap-1.5 text-xs font-semibold text-on-surface"
          >
            <KeyRound className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>Senha para criptografar backup (opcional, mín. 6 chars)</span>
          </label>
          <input
            id="backup-export-password"
            type="password"
            value={backupPassword}
            onChange={(e) => setBackupPassword(e.target.value)}
            placeholder="Deixe vazio para JSON padrão"
            className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-xs text-on-surface placeholder:text-on-surface-variant"
          />
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportBackup()}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-container disabled:opacity-60"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>
              {exporting
                ? 'Exportando...'
                : backupPassword.trim()
                  ? 'Exportar backup criptografado'
                  : 'Exportar backup JSON'}
            </span>
          </button>

          <button
            type="button"
            disabled={importing}
            onClick={() => {
              suppressAutoLockTemporarily(90_000);
              fileInputRef.current?.click();
            }}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-surface-container px-4 py-2.5 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high disabled:opacity-60"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>{importing ? 'Restaurando...' : 'Restaurar backup'}</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleFileSelected(e)}
            className="hidden"
          />
        </div>
          </div>
        )}
      </section>

      {/* Limpeza total */}
      <section
        aria-label="Limpeza de dados locais"
        className="space-y-3 rounded-xl bg-surface-container-low p-4 shadow-soft"
      >
        <h2 className="text-sm font-semibold text-coral">
          Limpar dados do aplicativo
        </h2>
        <p className="text-xs leading-relaxed text-on-surface-variant">
          Remove permanentemente os registros e anexos armazenados localmente
          neste dispositivo. Recomenda-se exportar um backup antes.
        </p>
        <button
          type="button"
          onClick={() => setResetConfirmOpen(true)}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-tint-coral px-4 py-2.5 text-xs font-semibold text-coral transition-colors hover:bg-coral hover:text-coral-foreground"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          <span>Limpar todos os dados</span>
        </button>
      </section>

      {/* Modal de senha para backup criptografado */}
      <Modal
        open={Boolean(encryptedPrompt)}
        onClose={() => setEncryptedPrompt(null)}
        preventClose={decrypting}
        panelClassName="max-w-sm"
        ariaLabelledBy="decrypt-backup-title"
      >
        {encryptedPrompt && (
          <form
            onSubmit={(e) => void handleUnlockEncryptedBackup(e)}
            className="space-y-4"
          >
            <div>
              <h2
                id="decrypt-backup-title"
                className="font-display text-lg text-on-surface"
              >
                Backup protegido por senha
              </h2>
              <p className="mt-1 text-xs text-on-surface-variant">
                Digite a senha usada ao exportar{' '}
                <strong className="text-on-surface">
                  {encryptedPrompt.fileName}
                </strong>
                .
              </p>
            </div>

            {decryptError && (
              <p
                role="alert"
                className="rounded-lg bg-tint-coral p-2.5 text-xs font-semibold text-coral"
              >
                {decryptError}
              </p>
            )}

            <div>
              <label
                htmlFor="backup-decrypt-password"
                className="block text-xs font-semibold text-on-surface"
              >
                Senha do backup
              </label>
              <input
                id="backup-decrypt-password"
                type="password"
                value={decryptPassword}
                onChange={(e) => setDecryptPassword(e.target.value)}
                required
                className="mt-1 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-low px-3.5 text-sm text-on-surface"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={decrypting}
                onClick={() => setEncryptedPrompt(null)}
                className="min-h-[44px] rounded-full bg-surface-container px-4 py-2 text-sm font-semibold text-on-surface"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={decrypting}
                className="min-h-[44px] rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
              >
                {decrypting ? 'Validando...' : 'Desbloquear'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal de confirmação de restauração de backup */}
      <Modal
        open={Boolean(pendingImport) && !encryptedPrompt}
        onClose={() => setPendingImport(null)}
        preventClose={importing}
        panelClassName="max-w-md"
        ariaLabelledBy="restore-backup-title"
      >
        {pendingImport && (
          <div className="space-y-4">
            <div>
              <h2
                id="restore-backup-title"
                className="font-display text-lg text-on-surface"
              >
                Restaurar backup?
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-on-surface-variant">
                Os dados locais atuais serão substituídos pelo arquivo{' '}
                <strong className="text-on-surface">
                  {pendingImport.fileName}
                </strong>
                {pendingImport.wasEncrypted ? ' (descriptografado)' : ''}. Esta
                ação não pode ser desfeita.
              </p>
            </div>

            <div className="space-y-1 rounded-lg bg-surface-container p-3 text-xs text-on-surface-variant font-tabular">
              <p>
                Versão do backup:{' '}
                <strong className="text-on-surface">
                  v{pendingImport.inspection.schemaVersion}
                </strong>
              </p>
              {pendingImport.inspection.exportedAt && (
                <p>
                  Exportado em:{' '}
                  <strong className="text-on-surface">
                    {format(
                      parseISO(pendingImport.inspection.exportedAt),
                      "dd/MM/yyyy 'às' HH:mm",
                      { locale: ptBR }
                    )}
                  </strong>
                </p>
              )}
              <p>
                Conteúdo:{' '}
                <strong className="text-on-surface">
                  {pendingImport.inspection.profilesCount} perfil(is) •{' '}
                  {pendingImport.inspection.recordsCount} registros •{' '}
                  {pendingImport.inspection.filesCount} anexo(s)
                </strong>
              </p>
              {pendingImport.inspection.warnings.map((warning) => (
                <p key={warning} role="alert" className="text-coral">
                  {warning}
                </p>
              ))}
            </div>

            <div className="space-y-2 rounded-lg bg-surface-container-low p-3 text-xs text-on-surface-variant">
              <p className="font-semibold text-on-surface">
                Segurança e bloqueio por PIN
              </p>
              <p>
                Por padrão, o PIN e as configurações de bloqueio atuais deste
                aparelho serão mantidos.
              </p>
              {pendingImport.inspection.backupHasPin && (
                <label className="flex min-h-[40px] items-start gap-2.5 pt-1 text-xs font-medium text-on-surface">
                  <input
                    type="checkbox"
                    checked={pendingImport.restoreSecuritySettings}
                    onChange={(e) =>
                      setPendingImport((prev) =>
                        prev
                          ? {
                              ...prev,
                              restoreSecuritySettings: e.target.checked,
                            }
                          : null
                      )
                    }
                    className="mt-0.5 h-4 w-4 rounded accent-primary"
                  />
                  <span>
                    Substituir meu bloqueio atual pelo PIN salvo neste backup
                    (o aplicativo será bloqueado após restaurar)
                  </span>
                </label>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={importing}
                onClick={() => setPendingImport(null)}
                className="min-h-[44px] rounded-full bg-surface-container px-4 py-2 text-sm font-semibold text-on-surface"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={() => void handleConfirmImport()}
                className="min-h-[44px] rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
              >
                {importing ? 'Restaurando...' : 'Confirmar restauração'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal de confirmação de limpeza total */}
      <Modal
        open={resetConfirmOpen && !encryptedPrompt && !pendingImport}
        onClose={() => setResetConfirmOpen(false)}
        preventClose={resetting}
        panelClassName="max-w-sm"
        ariaLabelledBy="reset-data-title"
      >
        <div>
          <h2
            id="reset-data-title"
            className="font-display text-lg text-on-surface"
          >
            Limpar todos os dados?
          </h2>
          <p className="mt-1.5 text-sm text-on-surface-variant">
            Essa ação apaga consultas, medicamentos, exames, anexos, humor,
            sono, diário, medidas físicas, PIN e cancela lembretes locais.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              disabled={resetting}
              onClick={() => setResetConfirmOpen(false)}
              className="min-h-[44px] rounded-full bg-surface-container px-4 py-2 text-sm font-semibold text-on-surface"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={resetting}
              onClick={() => void handleConfirmResetAll()}
              className="min-h-[44px] rounded-full bg-coral px-4 py-2 text-sm font-semibold text-coral-foreground disabled:opacity-60"
            >
              {resetting ? 'Limpando...' : 'Confirmar limpeza'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
