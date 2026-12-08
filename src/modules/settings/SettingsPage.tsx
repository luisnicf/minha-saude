import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sun,
  MoonStar,
  Bell,
  Download,
  Upload,
  FileSpreadsheet,
  ChevronRight,
  Trash2,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useTheme } from '../../shared/theme/ThemeProvider';
import { db } from '../../core/database/connection';
import { generateId, nowIso } from '../../shared/utils/id';
import { notificationService } from '../../core/notifications/notificationService';
import { backupService } from './backupService';

interface PrefRow {
  id: string;
  type: string;
  enabled: number;
  preferred_time: string | null;
}

export const SettingsPage: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const [moodReminderEnabled, setMoodReminderEnabled] = useState(false);
  const [moodReminderTime, setMoodReminderTime] = useState('20:00');
  const [sleepReminderEnabled, setSleepReminderEnabled] = useState(false);
  const [sleepReminderTime, setSleepReminderTime] = useState('08:30');

  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingRestoreJson, setPendingRestoreJson] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  useEffect(() => {
    async function loadPreferences() {
      const rows = await db.query<PrefRow>(
        'SELECT * FROM notification_preferences WHERE deleted_at IS NULL;'
      );
      for (const row of rows) {
        if (row.type === 'daily_mood') {
          setMoodReminderEnabled(Number(row.enabled) === 1);
          if (row.preferred_time) setMoodReminderTime(row.preferred_time);
        } else if (row.type === 'daily_sleep') {
          setSleepReminderEnabled(Number(row.enabled) === 1);
          if (row.preferred_time) setSleepReminderTime(row.preferred_time);
        }
      }
    }
    loadPreferences();
  }, []);

  const persistPreference = async (
    type: 'daily_mood' | 'daily_sleep',
    enabled: boolean,
    time: string
  ) => {
    const now = nowIso();
    const existing = await db.query<PrefRow>(
      'SELECT id FROM notification_preferences WHERE type = ? LIMIT 1;',
      [type]
    );

    if (existing[0]) {
      await db.run(
        `UPDATE notification_preferences SET
          enabled = ?,
          preferred_time = ?,
          deleted_at = NULL,
          updated_at = ?
        WHERE id = ?;`,
        [enabled ? 1 : 0, time, now, existing[0].id]
      );
    } else {
      await db.run(
        `INSERT INTO notification_preferences (
          id, type, enabled, preferred_time, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?);`,
        [generateId(), type, enabled ? 1 : 0, time, now, now]
      );
    }

    await notificationService.scheduleDailyCheckIn(
      type === 'daily_mood' ? 'mood' : 'sleep',
      enabled,
      time
    );
  };

  const handleToggleMoodReminder = async (enabled: boolean) => {
    setMoodReminderEnabled(enabled);
    await persistPreference('daily_mood', enabled, moodReminderTime);
  };

  const handleMoodTimeChange = async (time: string) => {
    setMoodReminderTime(time);
    await persistPreference('daily_mood', moodReminderEnabled, time);
  };

  const handleToggleSleepReminder = async (enabled: boolean) => {
    setSleepReminderEnabled(enabled);
    await persistPreference('daily_sleep', enabled, sleepReminderTime);
  };

  const handleSleepTimeChange = async (time: string) => {
    setSleepReminderTime(time);
    await persistPreference('daily_sleep', sleepReminderEnabled, time);
  };

  const handleTestNotification = async () => {
    const sent = await notificationService.sendTestNotification();
    if (sent) {
      setStatusBanner({
        type: 'success',
        text: 'Notificação de teste enviada! Ela aparecerá em 2 segundos.',
      });
    } else {
      setStatusBanner({
        type: 'error',
        text: 'As notificações nativas funcionam no app Android instalado (ou ative as permissões do sistema).',
      });
    }
  };

  const handleExportBackup = async () => {
    setBusy(true);
    setStatusBanner(null);
    try {
      const jsonStr = await backupService.exportAllData();
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const dateTag = new Date().toISOString().slice(0, 10);

      const link = document.createElement('a');
      link.href = url;
      link.download = `minha-saude-backup-${dateTag}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setStatusBanner({
        type: 'success',
        text: 'Backup completo exportado com sucesso (registros e anexos incluídos).',
      });
    } catch (error) {
      console.error(error);
      setStatusBanner({
        type: 'error',
        text: 'Não foi possível gerar o arquivo de backup.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      setPendingRestoreJson(text);
    } catch {
      setStatusBanner({
        type: 'error',
        text: 'Falha ao ler o arquivo selecionado.',
      });
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestoreJson) return;
    setBusy(true);
    setStatusBanner(null);
    try {
      const result = await backupService.importAllData(pendingRestoreJson);
      setPendingRestoreJson(null);
      setStatusBanner({
        type: 'success',
        text: `Backup restaurado! ${result.recordsCount} registro(s) e ${result.filesCount} anexo(s) recuperados.`,
      });
    } catch (error) {
      console.error(error);
      setPendingRestoreJson(null);
      setStatusBanner({
        type: 'error',
        text: 'Arquivo inválido. Selecione um backup gerado pelo Minha Saúde.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmClearAll = async () => {
    setBusy(true);
    try {
      await backupService.clearAllData();
      setConfirmClearAll(false);
      setStatusBanner({
        type: 'success',
        text: 'Todos os dados locais foram apagados deste aparelho.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Configurações
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Privacidade offline, lembretes e backup dos dados
        </p>
      </header>

      {statusBanner && (
        <div
          className={`flex items-start gap-2.5 rounded-2xl p-3.5 text-xs font-medium ${
            statusBanner.type === 'success'
              ? 'bg-sage-50 text-sage-600 dark:bg-sage-600/20 dark:text-sage-100'
              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-200'
          }`}
        >
          {statusBanner.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{statusBanner.text}</span>
        </div>
      )}

      {/* Atalho para Resumo de Consulta */}
      <Link
        to="/configuracoes/resumo-consulta"
        className="flex items-center justify-between rounded-card bg-petrol-700 p-4 text-white shadow-sm transition active:scale-[0.99]"
      >
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-white/15 p-2.5">
            <FileSpreadsheet className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-bold">Resumo para Consulta Médica</p>
            <p className="text-xs text-petrol-100/90">
              Gere um relatório clínico para copiar ou salvar em PDF
            </p>
          </div>
        </div>
        <ChevronRight className="h-5 w-5 text-petrol-100" />
      </Link>

      {/* Aparência */}
      <section className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Aparência
        </h2>
        <div className="mt-3 flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Tema {theme === 'light' ? 'Claro' : 'Escuro'}
            </p>
            <p className="text-xs text-slate-500">
              Alternar contraste visual da interface
            </p>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="flex items-center gap-2 rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {theme === 'light' ? (
              <>
                <MoonStar className="h-4 w-4" /> Modo escuro
              </>
            ) : (
              <>
                <Sun className="h-4 w-4" /> Modo claro
              </>
            )}
          </button>
        </div>
      </section>

      {/* Lembretes Diários */}
      <section className="space-y-3 rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <Bell className="h-3.5 w-3.5" /> Lembretes Diários (Android)
          </h2>
          <button
            type="button"
            onClick={handleTestNotification}
            className="text-xs font-semibold text-petrol-700 dark:text-petrol-100"
          >
            Testar alerta
          </button>
        </div>

        <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
          <div>
            <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
              Check-in de Humor
            </p>
            <p className="text-[11px] text-slate-500">Lembrete diário suave</p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="time"
              value={moodReminderTime}
              onChange={(e) => handleMoodTimeChange(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-800 dark:bg-slate-900"
            />
            <input
              type="checkbox"
              checked={moodReminderEnabled}
              onChange={(e) => handleToggleMoodReminder(e.target.checked)}
              className="h-5 w-5 accent-petrol-700"
            />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
          <div>
            <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
              Registro de Sono
            </p>
            <p className="text-[11px] text-slate-500">Lembrete matinal</p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="time"
              value={sleepReminderTime}
              onChange={(e) => handleSleepTimeChange(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-800 dark:bg-slate-900"
            />
            <input
              type="checkbox"
              checked={sleepReminderEnabled}
              onChange={(e) => handleToggleSleepReminder(e.target.checked)}
              className="h-5 w-5 accent-petrol-700"
            />
          </div>
        </div>
      </section>

      {/* Backup e Restauração */}
      <section className="space-y-3 rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-petrol-700 dark:text-petrol-100" />
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Backup e Restauração Local
          </h2>
        </div>

        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Seus dados ficam armazenados exclusivamente neste aparelho, sem envio para
          servidores externos. Exporte backups periódicos para não perder seu histórico
          ao trocar de celular.
        </p>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={handleExportBackup}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-petrol-700 py-3 text-xs font-semibold text-white transition hover:bg-petrol-800 disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Exportar JSON
          </button>

          <input
            ref={restoreInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleRestoreFileSelected}
            className="hidden"
          />

          <button
            type="button"
            disabled={busy}
            onClick={() => restoreInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 py-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 disabled:opacity-50 dark:bg-slate-800 dark:text-slate-200"
          >
            <Upload className="h-4 w-4" /> Restaurar JSON
          </button>
        </div>
      </section>

      {/* Limpeza Segura */}
      <section className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
        <button
          type="button"
          onClick={() => setConfirmClearAll(true)}
          className="flex w-full items-center justify-between text-left text-xs font-semibold text-rose-600 dark:text-rose-400"
        >
          <span className="flex items-center gap-2">
            <Trash2 className="h-4 w-4" /> Apagar todos os dados locais
          </span>
          <ChevronRight className="h-4 w-4" />
        </button>
      </section>

      {/* Modal confirmar restauração */}
      {pendingRestoreJson && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-900">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Restaurar backup?
            </h3>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Os dados atuais deste aparelho serão substituídos pelo conteúdo do arquivo
              de backup selecionado.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingRestoreJson(null)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmRestore}
                className="rounded-xl bg-petrol-700 px-4 py-2 text-xs font-semibold text-white hover:bg-petrol-800"
              >
                Restaurar agora
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal confirmar limpeza */}
      {confirmClearAll && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-900">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Apagar tudo?
            </h3>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Todos os registros, medicamentos, exames e anexos salvos neste aparelho
              serão removidos permanentemente.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmClearAll}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Apagar tudo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};