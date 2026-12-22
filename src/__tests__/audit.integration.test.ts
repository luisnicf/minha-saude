import initSqlJs, { type Database as SqlJsDatabase, type SqlValue } from 'sql.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PROFILE_ID, MIGRATIONS } from '../core/database/migrations';

// --- Estado em memória para simular SQLite real (sql.js), IndexedDB anexos e plugins nativos ---
let sqlInstance: Awaited<ReturnType<typeof initSqlJs>> | null = null;
let testSqlDb: SqlJsDatabase;
let txActive = false;
let isNativeMock = false;

interface PendingNotif {
  id: number;
  title?: string;
  body?: string;
  schedule?: Record<string, unknown>;
  extra?: Record<string, unknown>;
}

let pendingNotifs: PendingNotif[] = [];
let permissionState: 'granted' | 'denied' = 'granted';
const mockAttachments = new Map<string, { buffer: ArrayBuffer; type: string; name: string }>();

function sanitize(params: unknown[]): SqlValue[] {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p as SqlValue;
  });
}

async function resetInMemorySqlite(initialBytes?: Uint8Array) {
  if (!sqlInstance) {
    sqlInstance = await initSqlJs({
      locateFile: () => 'node_modules/sql.js/dist/sql-wasm.wasm',
    });
  }
  if (testSqlDb) {
    testSqlDb.close();
  }
  testSqlDb = initialBytes
    ? new sqlInstance.Database(initialBytes)
    : new sqlInstance.Database();
  txActive = false;
  testSqlDb.exec('PRAGMA foreign_keys = ON;');

  if (!initialBytes) {
    testSqlDb.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);
    for (const migration of MIGRATIONS) {
      testSqlDb.exec('BEGIN TRANSACTION;');
      for (const stmt of migration.statements) {
        testSqlDb.exec(stmt);
      }
      testSqlDb.run(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?);',
        [migration.version, migration.name, new Date().toISOString()]
      );
      testSqlDb.exec('COMMIT;');
    }
  }
}

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => isNativeMock,
  },
}));

vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    checkPermissions: vi.fn(async () => ({ display: permissionState })),
    requestPermissions: vi.fn(async () => ({ display: permissionState })),
    getPending: vi.fn(async () => ({ notifications: [...pendingNotifs] })),
    schedule: vi.fn(async ({ notifications }: { notifications: PendingNotif[] }) => {
      for (const n of notifications) {
        pendingNotifs = pendingNotifs.filter((existing) => existing.id !== n.id);
        pendingNotifs.push(n);
      }
      return { notifications };
    }),
    cancel: vi.fn(async ({ notifications }: { notifications: Array<{ id: number }> }) => {
      const ids = new Set(notifications.map((n) => n.id));
      pendingNotifs = pendingNotifs.filter((n) => !ids.has(n.id));
    }),
  },
}));

vi.mock('../core/database/connection', () => ({
  db: {
    initialize: async () => undefined,
    query: async <T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> => {
      const stmt = testSqlDb.prepare(sql);
      const clean = sanitize(params);
      if (clean.length > 0) stmt.bind(clean);
      const rows: T[] = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T);
      }
      stmt.free();
      return rows;
    },
    readSnapshot: async <T>(
      work: (tx: {
        query: <R = Record<string, unknown>>(
          sql: string,
          params?: unknown[]
        ) => Promise<R[]>;
      }) => Promise<T>
    ): Promise<T> =>
      work({
        query: async <R = Record<string, unknown>>(
          sql: string,
          params: unknown[] = []
        ): Promise<R[]> => {
          const stmt = testSqlDb.prepare(sql);
          const clean = sanitize(params);
          if (clean.length > 0) stmt.bind(clean);
          const rows: R[] = [];
          while (stmt.step()) rows.push(stmt.getAsObject() as R);
          stmt.free();
          return rows;
        },
      }),
    run: async (sql: string, params: unknown[] = []): Promise<void> => {
      testSqlDb.run(sql, sanitize(params));
    },
    transaction: async (
      work: (tx: {
        query: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;
        run: (sql: string, params?: unknown[]) => Promise<void>;
        exec: (sql: string) => Promise<void>;
      }) => Promise<void>
    ): Promise<void> => {
      testSqlDb.exec('BEGIN TRANSACTION;');
      txActive = true;
      const tx = {
        query: async <T = Record<string, unknown>>(
          sql: string,
          params: unknown[] = []
        ): Promise<T[]> => {
          const stmt = testSqlDb.prepare(sql);
          const clean = sanitize(params);
          if (clean.length > 0) stmt.bind(clean);
          const rows: T[] = [];
          while (stmt.step()) {
            rows.push(stmt.getAsObject() as T);
          }
          stmt.free();
          return rows;
        },
        run: async (sql: string, params: unknown[] = []): Promise<void> => {
          testSqlDb.run(sql, sanitize(params));
        },
        exec: async (sql: string): Promise<void> => {
          testSqlDb.exec(sql);
        },
      };
      try {
        await work(tx);
        testSqlDb.exec('COMMIT;');
        txActive = false;
      } catch (err) {
        if (txActive) {
          testSqlDb.exec('ROLLBACK;');
          txActive = false;
        }
        throw err;
      }
    },
    execInTransaction: async (sql: string): Promise<void> => {
      testSqlDb.exec(sql);
    },
  },
}));

vi.mock('../core/storage/attachmentStorage', () => ({
  attachmentStorage: {
    saveFile: async (storageKey: string, file: File) => {
      const buffer = await file.arrayBuffer();
      mockAttachments.set(storageKey, {
        buffer,
        type: file.type || 'application/octet-stream',
        name: file.name,
      });
    },
    getFileBlob: async (storageKey: string, fallbackMime = 'application/octet-stream') => {
      const rec = mockAttachments.get(storageKey);
      if (!rec) return null;
      return new Blob([rec.buffer], { type: rec.type || fallbackMime });
    },
    deleteFile: async (storageKey: string) => {
      mockAttachments.delete(storageKey);
    },
  },
  formatFileSize: (bytes: number) => `${bytes} B`,
}));

// Importa módulos reais sob teste após registrar mocks de fronteira
import { db } from '../core/database/connection';
import { notificationService } from '../core/notifications/notificationService';
import { rescheduleAllNotifications } from '../core/notifications/notificationSync';
import { appLockService } from '../core/security/appLockService';
import { appointmentsRepository } from '../modules/appointments/repository';
import { examsRepository } from '../modules/exams/repository';
import { journalRepository } from '../modules/journal/repository';
import { medicationsRepository } from '../modules/medications/repository';
import { moodRepository } from '../modules/mood/repository';
import { physicalRepository } from '../modules/physical/repository';
import { profilesRepository } from '../modules/profile/repository';
import { backupService } from '../modules/settings/backupService';
import { sleepRepository } from '../modules/sleep/repository';

describe('Auditoria Independente — Fluxos Completos com SQLite Real (sql.js)', () => {
  beforeEach(async () => {
    isNativeMock = false;
    permissionState = 'granted';
    pendingNotifs = [];
    mockAttachments.clear();
    await resetInMemorySqlite();
  });

  afterEach(() => {
    if (testSqlDb) {
      testSqlDb.close();
    }
  });

  it('1. Persistência após reinicialização + isolamento multi-perfil + CRUD completo', async () => {
    const profile2 = await profilesRepository.createProfile({
      name: 'Maria Dependente',
      relationship_label: 'Mãe',
      avatar_accent: 'coral',
    });

    // Dados no perfil titular
    const doc1 = await appointmentsRepository.createDoctor({
      name: 'Dra. Ana',
      specialty: 'Cardiologia',
      profile_id: DEFAULT_PROFILE_ID,
    });
    const loc1 = await appointmentsRepository.createLocation({
      name: 'Clínica Vida',
      type: 'clinica',
      profile_id: DEFAULT_PROFILE_ID,
    });
    const apptParent = await appointmentsRepository.createAppointment({
      title: 'Avaliação inicial',
      doctor_id: doc1.id,
      location_id: loc1.id,
      date_time: '2026-12-25T14:00:00.000Z',
      status: 'realizada',
      profile_id: DEFAULT_PROFILE_ID,
    });
    const apptChild = await appointmentsRepository.createAppointment({
      title: 'Retorno cardiologia',
      doctor_id: doc1.id,
      location_id: loc1.id,
      date_time: '2027-01-15T10:00:00.000Z',
      parent_appointment_id: apptParent.id,
      reminder_minutes: 60,
      status: 'agendada',
      profile_id: DEFAULT_PROFILE_ID,
    });

    // Saúde física: criar e editar
    const w = await physicalRepository.createWeight({
      weight_kg: 74.5,
      waist_cm: 82,
      other_measurements: { hip_cm: 98, chest_cm: 94, arm_cm: 31 },
      recorded_at: '2026-12-18T08:00:00.000Z',
      notes: 'Em jejum',
      profile_id: DEFAULT_PROFILE_ID,
    });
    await physicalRepository.updateWeight(w.id, {
      weight_kg: 73.8,
      waist_cm: 81.5,
      other_measurements: { hip_cm: 97, chest_cm: 94, arm_cm: 31 },
      recorded_at: '2026-12-18T08:00:00.000Z',
      notes: 'Atualizado após balança calibrada',
    });

    const bp = await physicalRepository.createBloodPressure({
      systolic: 122,
      diastolic: 78,
      recorded_at: '2026-12-18T09:00:00.000Z',
      notes: 'Repouso',
      profile_id: DEFAULT_PROFILE_ID,
    });
    await physicalRepository.updateBloodPressure(bp.id, {
      systolic: 118,
      diastolic: 76,
      recorded_at: '2026-12-18T09:00:00.000Z',
      notes: 'Segunda aferição',
    });

    // Dados no perfil 2
    await physicalRepository.createWeight({
      weight_kg: 62.0,
      recorded_at: '2026-12-18T08:00:00.000Z',
      profile_id: profile2.id,
    });

    // Simula reinicialização completa exportando bytes do SQLite e reabrindo
    const persistedBytes = testSqlDb.export();
    await resetInMemorySqlite(persistedBytes);

    const p1Weights = await physicalRepository.listWeights(DEFAULT_PROFILE_ID);
    const p2Weights = await physicalRepository.listWeights(profile2.id);
    const p1Bps = await physicalRepository.listBloodPressures(DEFAULT_PROFILE_ID);
    const p1Appts = await appointmentsRepository.listAppointments(DEFAULT_PROFILE_ID);
    const p2Appts = await appointmentsRepository.listAppointments(profile2.id);

    expect(p1Weights).toHaveLength(1);
    expect(p1Weights[0].weight_kg).toBe(73.8);
    expect(p1Weights[0].measurementsParsed.hip_cm).toBe(97);
    expect(p1Weights[0].notes).toBe('Atualizado após balança calibrada');
    expect(p2Weights).toHaveLength(1);
    expect(p2Weights[0].weight_kg).toBe(62.0);
    expect(p1Bps[0].systolic).toBe(118);
    expect(p1Appts).toHaveLength(2);
    expect(p1Appts.find((a) => a.id === apptChild.id)?.parent_title).toBe('Avaliação inicial');
    expect(p2Appts).toHaveLength(0);
  });

  it('2. Segurança do PIN: migração transparente de SHA-256 legado -> PBKDF2, bloqueio progressivo e exigência de PIN atual', async () => {
    // Injeta hash SHA-256 legado diretamente no banco
    const salt = 'legacy-salt-001';
    const encoder = new TextEncoder();
    const digest = await crypto.subtle.digest('SHA-256', encoder.encode(`${salt}:654321`));
    const legacyHex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');

    await db.run(
      `INSERT INTO app_settings (key, value, updated_at) VALUES ('security_pin_salt', ?, ?), ('security_pin_hash', ?, ?);`,
      [salt, new Date().toISOString(), legacyHex, new Date().toISOString()]
    );

    // Verifica PIN legado -> deve autenticar e fazer upgrade automático para PBKDF2
    const legacyRes = await appLockService.verifyPinDetailed('654321');
    expect(legacyRes.ok).toBe(true);

    const upgradedRows = await db.query<{ value: string }>(
      `SELECT value FROM app_settings WHERE key = 'security_pin_hash';`
    );
    expect(upgradedRows[0].value.startsWith('pbkdf2$100000$')).toBe(true);

    // Alterar ou desativar PIN sem PIN atual deve falhar
    await expect(appLockService.setPin('111111')).rejects.toThrow(/senha atual/i);
    await expect(appLockService.clearPin()).rejects.toThrow(/senha atual/i);

    // 5 tentativas incorretas devem ativar bloqueio progressivo de 30s
    for (let i = 0; i < 4; i++) {
      const fail = await appLockService.verifyPinDetailed('000000');
      expect(fail.ok).toBe(false);
      expect(fail.lockoutSeconds).toBeUndefined();
    }
    const fifthFail = await appLockService.verifyPinDetailed('000000');
    expect(fifthFail.ok).toBe(false);
    expect(fifthFail.lockoutSeconds).toBe(30);

    // Mesmo o PIN correto é bloqueado durante o cooldown (e resiste a reload do SQLite)
    const persistedBytes = testSqlDb.export();
    await resetInMemorySqlite(persistedBytes);
    const duringLockout = await appLockService.verifyPinDetailed('654321');
    expect(duringLockout.ok).toBe(false);
    expect((duringLockout.lockoutSeconds ?? 0)).toBeGreaterThan(0);
  });

  it('3. Backup completo + criptografado AES-GCM + anexos + consultas vinculadas + preservação do PIN atual + rollback em falha', async () => {
    await appLockService.setPin('123456');

    const doc = await appointmentsRepository.createDoctor({ name: 'Dr. Carlos', specialty: 'Clínico' });
    const loc = await appointmentsRepository.createLocation({ name: 'Lab Central', type: 'laboratorio' });
    const appt1 = await appointmentsRepository.createAppointment({
      title: 'Consulta 1',
      doctor_id: doc.id,
      location_id: loc.id,
      date_time: '2026-12-22T10:00:00.000Z',
      status: 'realizada',
    });
    const appt2 = await appointmentsRepository.createAppointment({
      title: 'Retorno 1',
      doctor_id: doc.id,
      location_id: loc.id,
      date_time: '2027-01-20T15:00:00.000Z',
      parent_appointment_id: appt1.id,
      reminder_minutes: 30,
      status: 'agendada',
    });
    const mood = await moodRepository.create({
      recorded_at: '2026-12-19T10:00:00.000Z',
      mood: 'bem',
      energy: 4,
      anxiety: 2,
      irritability: 1,
      thoughts: 'normais',
      impulsivity: 1,
      events: 'Caminhada no parque',
      tags: ['rotina'],
    });
    await sleepRepository.create({
      sleep_start: '2026-12-18T23:00:00.000Z',
      sleep_end: '2026-12-19T07:00:00.000Z',
      duration_minutes: 480,
      quality: 4,
      awakenings_count: 1,
      wake_feeling: 'Descansado(a)',
    });
    await journalRepository.create({
      title: 'Dúvidas consulta',
      content: 'Perguntar sobre vitamina D',
      recorded_at: '2026-12-19T12:00:00.000Z',
      tags: ['consulta'],
      mood_entry_id: mood.id,
    });
    const fakePdf = new File([new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52])], 'hemograma.pdf', {
      type: 'application/pdf',
    });
    await examsRepository.create(
      {
        name: 'Hemograma completo',
        category: 'Laboratorial (Sangue / Urina)',
        doctor_id: doc.id,
        location_id: loc.id,
        appointment_id: appt1.id,
        status: 'resultado_disponivel',
      },
      [fakePdf]
    );

    // Exporta backup criptografado e backup simples
    const encryptedJson = await backupService.exportAllData({ password: 'minha-senha-segura' });
    expect(backupService.isEncryptedBackup(encryptedJson)).toBe(true);
    await expect(backupService.decryptBackup(encryptedJson, 'errada')).rejects.toThrow();

    const decryptedJson = await backupService.decryptBackup(encryptedJson, 'minha-senha-segura');
    // Força ordem inversa nas consultas (filho antes do pai) para validar integridade de FK
    const parsed = JSON.parse(decryptedJson) as {
      tables: { appointments: Array<Record<string, unknown>> };
    };
    parsed.tables.appointments = [
      parsed.tables.appointments.find((a) => a.id === appt2.id)!,
      parsed.tables.appointments.find((a) => a.id === appt1.id)!,
    ];
    const reversedApptBackup = JSON.stringify(parsed);

    // Limpa tudo e define OUTRO PIN local (999999)
    await backupService.clearAllData();
    await appLockService.setPin('999999');

    // Restaura backup preservando PIN atual (restoreSecuritySettings = false)
    const restoreRes = await backupService.importAllData(reversedApptBackup, {
      restoreSecuritySettings: false,
    });
    expect(restoreRes.recordsCount).toBeGreaterThan(5);
    expect(restoreRes.filesCount).toBe(1);

    // PIN atual (999999) foi preservado e PIN do backup (123456) NÃO sobrescreveu
    expect(await appLockService.verifyPin('999999')).toBe(true);
    expect(await appLockService.verifyPin('123456')).toBe(false);

    // Todos os relacionamentos e anexos foram restaurados
    const restoredExams = await examsRepository.listExams();
    expect(restoredExams).toHaveLength(1);
    expect(restoredExams[0].attachments).toHaveLength(1);
    expect(restoredExams[0].appointment_title).toBe('Consulta 1');
    const restoredBlob = await mockAttachments.get(restoredExams[0].attachments[0].file_path);
    expect(restoredBlob).toBeTruthy();

    // Testa rollback em falha de transação (FK inválida para doctor_id inexistente)
    const broken = JSON.parse(reversedApptBackup) as {
      tables: { appointments: Array<Record<string, unknown>> };
    };
    broken.tables.appointments[0].doctor_id = 'doctor-inexistente-999';
    await expect(backupService.importAllData(JSON.stringify(broken))).rejects.toThrow();

    // Estado anterior deve estar intacto após rollback
    const afterFailedImport = await examsRepository.listExams();
    expect(afterFailedImport).toHaveLength(1);
    expect(mockAttachments.has(afterFailedImport[0].attachments[0].file_path)).toBe(true);
  });

  it('4. Restauração de backup v1 legado (sem tabela profiles) cria perfil titular e vincula registros', async () => {
    const now = '2026-06-01T12:00:00.000Z';
    const v1Payload = {
      app: 'Minha Saude',
      schemaVersion: 1,
      exportedAt: now,
      tables: {
        doctors: [],
        locations: [],
        appointments: [],
        mood_entries: [
          {
            id: 'm-v1',
            recorded_at: now,
            mood: 'bem',
            energy: 3,
            anxiety: 2,
            irritability: 1,
            thoughts: 'normais',
            impulsivity: 1,
            events: null,
            notes: 'Registro v1',
            tags: null,
            created_at: now,
            updated_at: now,
            deleted_at: null,
          },
        ],
        sleep_entries: [],
        medications: [],
        medication_logs: [],
        journal_entries: [],
        weight_entries: [],
        blood_pressure_entries: [],
        heart_rate_entries: [],
        exams: [],
        attachments: [],
        notification_preferences: [],
        app_settings: [],
      },
      attachmentBlobs: {},
    };

    const res = await backupService.importAllData(JSON.stringify(v1Payload));
    expect(res.recordsCount).toBeGreaterThanOrEqual(2);

    const moods = await moodRepository.listEntries(undefined, DEFAULT_PROFILE_ID);
    expect(moods).toHaveLength(1);
    expect(moods[0].notes).toBe('Registro v1');

    // notification_preferences singleton deve existir mesmo quando v1 veio vazio
    const prefs = await db.query<{ id: number }>('SELECT id FROM notification_preferences WHERE id = 1;');
    expect(prefs).toHaveLength(1);
  });

  it('5. clearAllData() recria notification_preferences(id=1), cancela notificações nativas e limpa PIN e anexos', async () => {
    isNativeMock = true;
    await appLockService.setPin('123456');
    await medicationsRepository.create({
      name: 'Losartana',
      dosage: '50 mg',
      frequency: 'Diário (1x ao dia)',
      schedules: ['08:00'],
      start_date: '2026-01-01',
      is_active: true,
    });
    expect(pendingNotifs.length).toBeGreaterThan(0);

    await backupService.clearAllData();

    expect(pendingNotifs).toHaveLength(0);
    expect((await appLockService.getSettings()).hasPin).toBe(false);
    const prefs = await db.query<{ id: number; mood_reminder_time: string }>(
      'SELECT id, mood_reminder_time FROM notification_preferences WHERE id = 1;'
    );
    expect(prefs).toHaveLength(1);
    expect(prefs[0].mood_reminder_time).toBe('20:00');
  });

  it('6. Notificações: consultas, medicamentos contínuos, data de término, SOS, pausar/reativar e permissões revogadas', async () => {
    isNativeMock = true;

    // Consulta futura com lembrete -> agenda 1 notificação
    const futureDate = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
    const appt = await appointmentsRepository.createAppointment({
      title: 'Oftalmologia',
      date_time: futureDate,
      reminder_minutes: 60,
      status: 'agendada',
    });
    expect(pendingNotifs.filter((n) => n.extra?.appointmentId === appt.id)).toHaveLength(1);

    // Alterar horário -> substitui sem duplicar
    const newDate = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();
    await appointmentsRepository.updateAppointment(appt.id, {
      title: 'Oftalmologia',
      date_time: newDate,
      reminder_minutes: 30,
      status: 'agendada',
    });
    expect(pendingNotifs.filter((n) => n.extra?.appointmentId === appt.id)).toHaveLength(1);

    // Marcar como realizada -> cancela notificação
    await appointmentsRepository.updateStatus(appt.id, 'realizada');
    expect(pendingNotifs.filter((n) => n.extra?.appointmentId === appt.id)).toHaveLength(0);

    // Medicamento SOS -> NÃO agenda notificação, NÃO entra em getTodayDoses, mas logSosDose funciona
    const sosMed = await medicationsRepository.create({
      name: 'Dipirona',
      dosage: '500 mg',
      frequency: 'Se necessário (SOS)',
      schedules: ['08:00'], // mesmo se alguém enviar horário, deve ignorar
      start_date: '2026-01-01',
      is_active: true,
    });
    expect(sosMed.schedulesList).toEqual([]);
    expect(pendingNotifs.filter((n) => n.extra?.medicationId === sosMed.id)).toHaveLength(0);
    expect(await medicationsRepository.getTodayDoses()).toHaveLength(0);

    await medicationsRepository.logSosDose({
      medication: sosMed,
      taken_at: new Date().toISOString(),
      notes: 'Cefaleia',
    });
    const logs = await medicationsRepository.listLogs();
    expect(logs).toHaveLength(1);
    expect(logs[0].notes).toBe('[SOS] Cefaleia');

    // Medicamento encerrado (end_date no passado) -> ZERO notificações
    const endedMed = await medicationsRepository.create({
      name: 'Amoxicilina',
      dosage: '500 mg',
      frequency: 'A cada 8 horas (3x ao dia)',
      schedules: ['07:00', '15:00', '23:00'],
      start_date: '2025-01-01',
      end_date: '2025-01-07',
      is_active: true,
    });
    expect(pendingNotifs.filter((n) => n.extra?.medicationId === endedMed.id)).toHaveLength(0);

    // Medicamento contínuo -> agenda 2 notificações; pausar cancela; reativar reagenda
    const activeMed = await medicationsRepository.create({
      name: 'Metformina',
      dosage: '850 mg',
      frequency: 'A cada 12 horas (2x ao dia)',
      schedules: ['08:00', '20:00'],
      start_date: '2026-01-01',
      is_active: true,
    });
    expect(pendingNotifs.filter((n) => n.extra?.medicationId === activeMed.id)).toHaveLength(2);

    await medicationsRepository.toggleActive(activeMed.id, false);
    expect(pendingNotifs.filter((n) => n.extra?.medicationId === activeMed.id)).toHaveLength(0);

    await medicationsRepository.toggleActive(activeMed.id, true);
    expect(pendingNotifs.filter((n) => n.extra?.medicationId === activeMed.id)).toHaveLength(2);

    // Permissão revogada -> não falha nem agenda
    permissionState = 'denied';
    await medicationsRepository.toggleActive(activeMed.id, false);
    await medicationsRepository.toggleActive(activeMed.id, true);
    expect(pendingNotifs.filter((n) => n.extra?.medicationId === activeMed.id)).toHaveLength(0);
  });

  // --- TESTES DE AUDITORIA RIGOROSA QUE EXPÕEM FALHAS REAIS ENCONTRADAS NO CÓDIGO ATUAL ---
  it('7. [AUDITORIA DE SEGURANÇA] Backup NÃO criptografado NÃO deveria vazar hash/salt do PIN', async () => {
    await appLockService.setPin('123456');
    const plainBackup = await backupService.exportAllData();
    expect(plainBackup).not.toContain('security_pin_hash');
    expect(plainBackup).not.toContain('security_pin_salt');
  });

  it('8. [AUDITORIA DE NOTIFICAÇÕES] Perfil excluído NÃO deveria manter/reagendar notificações', async () => {
    isNativeMock = true;
    const childProfile = await profilesRepository.createProfile({ name: 'Filho' });
    const childMed = await medicationsRepository.create({
      name: 'Vitamina C',
      dosage: '10 gotas',
      frequency: 'Diário (1x ao dia)',
      schedules: ['09:00'],
      start_date: '2026-01-01',
      is_active: true,
      profile_id: childProfile.id,
    });
    expect(pendingNotifs.filter((n) => n.extra?.medicationId === childMed.id)).toHaveLength(1);

    await profilesRepository.deleteProfile(childProfile.id);
    await rescheduleAllNotifications();

    expect(pendingNotifs.filter((n) => n.extra?.medicationId === childMed.id)).toHaveLength(0);
  });

  it('9. [AUDITORIA DE NOTIFICAÇÕES] Reabrir o app (rescheduleAllNotifications) NÃO deveria apagar snooze ativo de 15 min', async () => {
    isNativeMock = true;
    const med = await medicationsRepository.create({
      name: 'Levotiroxina',
      dosage: '50 mcg',
      frequency: 'Diário (1x ao dia)',
      schedules: ['07:00'],
      start_date: '2026-01-01',
      is_active: true,
    });
    await notificationService.snoozeMedicationReminder(
      { id: med.id, name: med.name, dosage: med.dosage },
      15
    );
    expect(pendingNotifs.some((n) => n.extra?.type === 'medication_snooze')).toBe(true);

    // Simula reinício/reabertura do App.tsx
    await rescheduleAllNotifications();
    expect(pendingNotifs.some((n) => n.extra?.type === 'medication_snooze')).toBe(true);
  });

  it('10. Multi-perfil inclui nome do perfil no título da notificação e respeita cota global de alarmes (< 500)', async () => {
    isNativeMock = true;
    const mother = await profilesRepository.createProfile({ name: 'Dona Maria' });
    await medicationsRepository.create({
      name: 'Losartana',
      dosage: '50 mg',
      frequency: 'Diário (1x ao dia)',
      schedules: ['08:00'],
      start_date: '2026-01-01',
      is_active: true,
      profile_id: mother.id,
    });

    // Cria 10 medicamentos finitos com 4 horários/dia (potencial 600 alarmes > limite 500 do Android)
    const futureEnd = new Date(Date.now() + 25 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    for (let i = 0; i < 10; i += 1) {
      await medicationsRepository.create({
        name: `Antibiotico ${i + 1}`,
        dosage: '500 mg',
        frequency: 'A cada 6 horas (4x ao dia)',
        schedules: ['06:00', '12:00', '18:00', '23:30'],
        start_date: '2026-01-01',
        end_date: futureEnd,
        is_active: true,
        profile_id: DEFAULT_PROFILE_ID,
      });
    }

    await rescheduleAllNotifications();

    // Deve incluir o nome do perfil no título quando há múltiplos perfis ativos
    const motherNotif = pendingNotifs.find((n) =>
      String(n.title ?? '').includes('Losartana')
    );
    expect(motherNotif?.title).toContain('[Dona Maria]');

    // Cota global segura (GLOBAL_ALARM_BUDGET = 400) impede estourar os 500 alarmes do Android
    expect(pendingNotifs.length).toBeLessThanOrEqual(400);
    expect(pendingNotifs.length).toBeGreaterThan(0);
  });

  it('11. Backup criptografado preserva opção de restaurar PIN enquanto backup sem senha omite chaves de segurança', async () => {
    await appLockService.setPin('654321');
    const plainJson = await backupService.exportAllData();
    const plainInspected = await backupService.inspectBackupFile(plainJson);
    expect(plainInspected.backupHasPin).toBe(false);

    const encryptedEnvelope = await backupService.exportAllData({
      password: 'MinhaSenhaForte123!',
    });
    expect(backupService.isEncryptedBackup(encryptedEnvelope)).toBe(true);
    const decrypted = await backupService.decryptBackup(
      encryptedEnvelope,
      'MinhaSenhaForte123!'
    );
    const encryptedInspected = await backupService.inspectBackupFile(decrypted);
    expect(encryptedInspected.backupHasPin).toBe(true);
  });
});
