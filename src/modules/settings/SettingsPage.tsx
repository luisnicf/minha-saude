import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  Moon,
  Send,
  Shield,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { db } from '../../core/database/connection';
import { notificationService } from '../../core/notifications/notificationService';
import { useAppLock } from '../../core/security/appLockProvider';
import { isValidSixDigitPin } from '../../core/security/appLockService';
import { useTheme } from '../../shared/theme/ThemeProvider';
import { nowIso } from '../../shared/utils/id';
import { useProfile } from '../profile/ProfileProvider';
import { backupService } from './backupService';

interface NotificationPrefs {
  mood_reminder_enabled: number;
  mood_reminder_time: string;
  sleep_reminder_enabled: number;
  sleep_reminder_time: string;
}

export function SettingsPage() {
  const { theme, toggleTheme } = useTheme();
  const { refreshProfiles } = useProfile();
  const {
    settings: lockSettings,
    configurePin,
    disablePin,
    toggleBiometric,
    updateAutoLockSeconds,
    lockNow,
  } = useAppLock();
  const isDark = theme === 'dark';

  const [prefs, setPrefs] = useState<NotificationPrefs>({
    mood_reminder_enabled: 0,
    mood_reminder_time: '20:00',
    sleep_reminder_enabled: 0,
    sleep_reminder_time: '22:30',
  });
  const [pinInput, setPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [savingPin, setSavingPin] = useState(false);

  const [loading, setLoading] = useState(true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadPrefs = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await db.query<NotificationPrefs>(
        'SELECT mood_reminder_enabled, mood_reminder_time, sleep_reminder_enabled, sleep_reminder_time FROM notification_preferences WHERE id = 1;'
      );
      if (rows[0]) {
        setPrefs({
          mood_reminder_enabled: Number(rows[0].mood_reminder_enabled ?? 0),
          mood_reminder_time: rows[0].mood_reminder_time || '20:00',
          sleep_reminder_enabled: Number(rows[0].sleep_reminder_enabled ?? 0),
          sleep_reminder_time: rows[0].sleep_reminder_time || '22:30',
        });
      }
    } catch (error) {
      console.error('Erro ao carregar preferências:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPrefs();
  }, [loadPrefs]);

  async function handleSavePrefs() {
    setSavingPrefs(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      await db.run(
        `UPDATE notification_preferences
         SET mood_reminder_enabled = ?, mood_reminder_time = ?,
             sleep_reminder_enabled = ?, sleep_reminder_time = ?,
             updated_at = ?
         WHERE id = 1;`,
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

    if (!isValidSixDigitPin(pinInput)) {
      setErrorMessage('Digite um PIN com exatamente 6 números.');
      return;
    }
    if (pinInput !== confirmPinInput) {
      setErrorMessage('A confirmação do PIN não coincide.');
      return;
    }

    setSavingPin(true);
    try {
      await configurePin(pinInput);
      setPinInput('');
      setConfirmPinInput('');
      setStatusMessage('PIN de 6 dígitos configurado.');
    } catch (error) {
      console.error('Erro ao configurar PIN:', error);
      setErrorMessage('Não foi possível salvar o PIN.');
    } finally {
      setSavingPin(false);
    }
  }

  async function handleRemovePin() {
    setStatusMessage(null);
    setErrorMessage(null);
    setSavingPin(true);
    try {
      await disablePin();
      setStatusMessage('Bloqueio por PIN desativado.');
    } catch (error) {
      console.error('Erro ao desativar PIN:', error);
      setErrorMessage('Não foi possível desativar o PIN.');
    } finally {
      setSavingPin(false);
    }
  }

  async function handleSendTest() {
    setStatusMessage(null);
    setErrorMessage(null);
    const ok = await notificationService.sendTestNotification();
    if (ok) {
      setStatusMessage('Notificação de teste agendada para 2 segundos no aparelho.');
    } else {
      setStatusMessage(
        'Notificações nativas disponíveis no aplicativo Android (ou verifique permissão do sistema).'
      );
    }
  }

  async function handleExportBackup() {
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const jsonStr = await backupService.exportAllData();
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `minha-saude-backup-${stamp}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMessage('Backup JSON (v2) exportado com sucesso.');
    } catch (error) {
      console.error('Erro ao exportar backup:', error);
      setErrorMessage('Falha ao exportar o backup.');
    }
  }

  async function handleFileSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setImporting(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const text = await file.text();
      const res = await backupService.importAllData(text);
      await Promise.all([loadPrefs(), refreshProfiles()]);
      setStatusMessage(
        `Backup restaurado: ${res.recordsCount} registros e ${res.filesCount} anexos.`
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
      await Promise.all([loadPrefs(), refreshProfiles()]);
      setStatusMessage('Todos os registros locais foram removidos.');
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
        <p className="text-sm text-on-surface-variant">
          Tema, segurança por PIN, lembretes diários, backup local e resumo para consulta.
        </p>
      </header>

      {statusMessage && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl bg-tint-sage p-4 text-xs font-semibold text-success shadow-soft"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl bg-tint-coral p-4 text-xs font-semibold text-coral shadow-soft"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Aparência */}
      <section
        aria-label="Tema e aparência"
        className="flex items-center justify-between gap-3 rounded-xl bg-surface-container-low p-4 shadow-soft"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-tint-lavender text-secondary">
            {isDark ? (
              <Moon className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Sun className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div>
            <h2 className="text-sm font-semibold text-on-surface">Tema</h2>
            <p className="text-xs text-on-surface-variant">
              {isDark ? 'Modo escuro ativo' : 'Modo claro ativo'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          className="min-h-[48px] rounded-full bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high"
        >
          Alternar tema
        </button>
      </section>

      {/* Segurança: PIN de 6 dígitos e biometria */}
      <section
        aria-label="Segurança e bloqueio local"
        className="space-y-4 rounded-xl bg-surface-container-low p-4 shadow-soft"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-tint-sage text-primary">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-on-surface">
                Bloqueio local (PIN de 6 dígitos)
              </h2>
              <p className="text-xs text-on-surface-variant">
                {lockSettings.hasPin
                  ? 'PIN ativo neste aparelho'
                  : 'Nenhum PIN configurado'}
              </p>
            </div>
          </div>

          {lockSettings.hasPin && (
            <button
              type="button"
              onClick={lockNow}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-surface-container px-3.5 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container-high"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bloquear agora</span>
            </button>
          )}
        </div>

        <form onSubmit={(e) => void handleSavePin(e)} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-pin"
                className="block text-xs font-semibold text-on-surface"
              >
                {lockSettings.hasPin ? 'Novo PIN (6 dígitos)' : 'Criar PIN (6 dígitos)'}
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
                Confirmar PIN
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
              {savingPin ? 'Salvando...' : 'Salvar PIN'}
            </button>

            {lockSettings.hasPin && (
              <button
                type="button"
                disabled={savingPin}
                onClick={() => void handleRemovePin()}
                className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-tint-coral px-4 py-2.5 text-xs font-semibold text-coral"
              >
                Desativar PIN
              </button>
            )}
          </div>
        </form>

        {lockSettings.hasPin && (
          <div className="space-y-3 border-t border-outline-variant/40 pt-3">
            <label className="flex min-h-[44px] items-center justify-between gap-3 rounded-lg bg-surface-container px-3.5 py-2 text-xs font-semibold text-on-surface">
              <span>Permitir desbloqueio biométrico (quando disponível)</span>
              <input
                type="checkbox"
                checked={lockSettings.biometricEnabled}
                onChange={(e) => void toggleBiometric(e.target.checked)}
                className="h-4 w-4 rounded accent-primary"
              />
            </label>

            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="settings-autolock"
                className="text-xs font-semibold text-on-surface"
              >
                Bloquear ao voltar do segundo plano:
              </label>
              <select
                id="settings-autolock"
                value={lockSettings.autoLockSeconds}
                onChange={(e) =>
                  void updateAutoLockSeconds(Number(e.target.value))
                }
                className="min-h-[44px] rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 py-1.5 text-xs font-semibold text-on-surface"
              >
                <option value={0}>Imediatamente</option>
                <option value={30}>Após 30 segundos</option>
                <option value={60}>Após 1 minuto</option>
                <option value={300}>Após 5 minutos</option>
              </select>
            </div>
          </div>
        )}
      </section>

      {/* Lembretes diários */}
      <section
        aria-label="Lembretes diários"
        className="space-y-4 rounded-xl bg-surface-container-low p-4 shadow-soft"
      >
        <div className="flex items-center gap-2.5">
          <Bell className="h-5 w-5 text-tertiary" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-on-surface">
              Lembretes diários
            </h2>
            <p className="text-xs text-on-surface-variant">
              Check-ins opcionais de humor e sono no dispositivo.
            </p>
          </div>
        </div>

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
                  setPrefs((p) => ({ ...p, mood_reminder_time: e.target.value }))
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
                  setPrefs((p) => ({ ...p, sleep_reminder_time: e.target.value }))
                }
                aria-label="Horário do lembrete de sono"
                className="min-h-[44px] rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-xs font-tabular text-on-surface"
              />
            </div>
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
              Gere um panorama imprimível ou em PDF com seus registros recentes.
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

      {/* Backup e restauração */}
      <section
        aria-label="Backup e restauração"
        className="space-y-3 rounded-xl bg-surface-container-low p-4 shadow-soft"
      >
        <h2 className="text-sm font-semibold text-on-surface">
          Backup e restauração local
        </h2>
        <p className="text-xs leading-relaxed text-on-surface-variant">
          Exporte seus perfis, registros e anexos em arquivo JSON ou restaure um backup anterior (v1 ou v2).
        </p>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-container"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Exportar backup JSON</span>
          </button>

          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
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
          Remove permanentemente os registros e anexos armazenados localmente neste dispositivo. Recomenda-se exportar um backup antes.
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

      {resetConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-data-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-5"
        >
          <div className="w-full max-w-sm rounded-xl bg-surface-container-lowest p-5 shadow-soft-elevated">
            <h2 id="reset-data-title" className="font-display text-lg text-on-surface">
              Limpar todos os dados?
            </h2>
            <p className="mt-1.5 text-sm text-on-surface-variant">
              Essa ação apaga consultas, medicamentos, exames, anexos, humor, sono, diário e medidas físicas locais.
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
        </div>
      )}
    </div>
  );
} 