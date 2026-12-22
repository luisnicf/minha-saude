import initSqlJs, { type Database as SqlJsDatabase, type SqlValue } from 'sql.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PROFILE_ID, MIGRATIONS } from '../../core/database/migrations';

let sqlInstance: Awaited<ReturnType<typeof initSqlJs>> | null = null;
let testSqlDb: SqlJsDatabase;
let txActive = false;

const mockAttachments = new Map<
  string,
  { bytes: Uint8Array; type: string; name: string }
>();

const mockControls = vi.hoisted(() => ({
  failNextTransaction: false,
  getFileError: null as Error | null,
  saveAttempts: 0,
  saveFailureAt: 0,
  afterSave: null as (() => void) | null,
  afterTransactionRun: null as ((sql: string) => void) | null,
  afterTransactionCommit: null as (() => void) | null,
  rescheduleAllNotifications: vi.fn(async () => undefined),
}));

function sanitize(params: unknown[]): SqlValue[] {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p as SqlValue;
  });
}

async function initTestDb() {
  if (!sqlInstance) {
    sqlInstance = await initSqlJs({
      locateFile: () => 'node_modules/sql.js/dist/sql-wasm.wasm',
    });
  }
  if (testSqlDb) testSqlDb.close();
  testSqlDb = new sqlInstance.Database();
  txActive = false;
  mockAttachments.clear();

  testSqlDb.exec('PRAGMA foreign_keys = ON;');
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

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => false },
}));

vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    checkPermissions: vi.fn(async () => ({ display: 'granted' })),
    requestPermissions: vi.fn(async () => ({ display: 'granted' })),
    getPending: vi.fn(async () => ({ notifications: [] })),
    schedule: vi.fn(async () => ({ notifications: [] })),
    cancel: vi.fn(async () => undefined),
  },
}));

vi.mock('../../core/storage/attachmentStorage', () => ({
  attachmentStorage: {
    saveFile: async (storageKey: string, file: File) => {
      mockControls.saveAttempts += 1;
      if (mockControls.saveAttempts === mockControls.saveFailureAt) {
        throw new Error('Injected attachment write failure');
      }
      const buf = new Uint8Array(await file.arrayBuffer());
      mockAttachments.set(storageKey, {
        bytes: buf,
        type: file.type || 'application/octet-stream',
        name: file.name,
      });
      mockControls.afterSave?.();
    },
    getFileBlob: async (storageKey: string, mimeType?: string) => {
      if (mockControls.getFileError) throw mockControls.getFileError;
      const entry = mockAttachments.get(storageKey);
      if (!entry) return null;
      const copy = new Uint8Array(entry.bytes.byteLength);
      copy.set(entry.bytes);
      return new Blob([copy.buffer], {
        type: mimeType || entry.type,
      });
    },
    deleteFile: async (storageKey: string) => {
      mockAttachments.delete(storageKey);
    },
  },
}));

vi.mock('../../core/notifications/notificationSync', () => ({
  rescheduleAllNotifications: () =>
    mockControls.rescheduleAllNotifications(),
}));

vi.mock('../../core/database/connection', () => ({
  db: {
    initialize: async () => undefined,
    query: async <T = Record<string, unknown>>(
      sql: string,
      params: unknown[] = []
    ): Promise<T[]> => {
      const stmt = testSqlDb.prepare(sql);
      const clean = sanitize(params);
      if (clean.length > 0) stmt.bind(clean);
      const rows: T[] = [];
      while (stmt.step()) rows.push(stmt.getAsObject() as T);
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
        query: <T = Record<string, unknown>>(
          sql: string,
          params?: unknown[]
        ) => Promise<T[]>;
        run: (sql: string, params?: unknown[]) => Promise<void>;
        exec: (sql: string) => Promise<void>;
      }) => Promise<void>
    ) => {
      const tx = {
        query: async <T = Record<string, unknown>>(
          sql: string,
          params: unknown[] = []
        ): Promise<T[]> => {
          const stmt = testSqlDb.prepare(sql);
          const clean = sanitize(params);
          if (clean.length > 0) stmt.bind(clean);
          const rows: T[] = [];
          while (stmt.step()) rows.push(stmt.getAsObject() as T);
          stmt.free();
          return rows;
        },
        run: async (sql: string, params: unknown[] = []) => {
          testSqlDb.run(sql, sanitize(params));
          mockControls.afterTransactionRun?.(sql);
        },
        exec: async (sql: string) => {
          testSqlDb.exec(sql);
        },
      };
      if (txActive) {
        await work(tx);
        return;
      }
      txActive = true;
      testSqlDb.exec('BEGIN TRANSACTION;');
      try {
        await work(tx);
        if (mockControls.failNextTransaction) {
          mockControls.failNextTransaction = false;
          throw new Error('Injected database transaction failure');
        }
        testSqlDb.exec('COMMIT;');
        mockControls.afterTransactionCommit?.();
      } catch (err) {
        testSqlDb.exec('ROLLBACK;');
        throw err;
      } finally {
        txActive = false;
      }
    },
  },
}));

import { documentsRepository } from '../clinical/documentsRepository';
import { appointmentsRepository } from '../appointments/repository';
import { medicationsRepository } from '../medications/repository';
import { profilesRepository } from '../profile/repository';
import { menstrualRepository } from '../specialized/menstrualRepository';
import { specializedRepository } from '../specialized/specializedRepository';
import { attachmentStorage } from '../../core/storage/attachmentStorage';
import { db } from '../../core/database/connection';
import {
  backupService,
  CURRENT_BACKUP_SCHEMA_VERSION,
  type BackupPayload,
} from './backupService';

function buildLegacyBackupFixture(
  schemaVersion: 1 | 2 | 3 | 4,
  now = '2026-06-01T12:00:00.000Z'
): string {
  const baseDomain: Record<string, Record<string, unknown>[]> = {
    doctors: [],
    locations: [],
    appointments: [],
    mood_entries: [],
    sleep_entries: [],
    medications: [],
    medication_logs: [],
    journal_entries: [
      {
        id: `journal-v${schemaVersion}`,
        ...(schemaVersion >= 2 ? { profile_id: DEFAULT_PROFILE_ID } : {}),
        title: `Nota legado v${schemaVersion}`,
        content: 'Conteúdo preservado de backup anterior',
        recorded_at: now,
        tags: null,
        mood_entry_id: null,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      },
    ],
    weight_entries: [],
    blood_pressure_entries: [],
    heart_rate_entries: [],
    exams: [],
    attachments: [],
    notification_preferences: [
      {
        id: 1,
        mood_reminder_enabled: 0,
        mood_reminder_time: '20:00',
        sleep_reminder_enabled: 0,
        sleep_reminder_time: '22:30',
        updated_at: now,
      },
    ],
    app_settings: [
      {
        key: 'active_profile_id',
        value: DEFAULT_PROFILE_ID,
        updated_at: now,
      },
    ],
  };

  if (schemaVersion >= 2) {
    baseDomain.profiles = [
      {
        id: DEFAULT_PROFILE_ID,
        name: `Titular v${schemaVersion}`,
        relationship_label: 'Titular',
        avatar_accent: 'sage',
        is_primary: 1,
        ...(schemaVersion === 4
          ? {
              onboarding_status: 'completed',
              onboarding_step: null,
              onboarding_completed_at: now,
            }
          : {}),
        created_at: now,
        updated_at: now,
        deleted_at: null,
      },
    ];
    baseDomain.profile_modules = [];
  }

  if (schemaVersion >= 3) {
    baseDomain.clinical_profiles = [];
    baseDomain.clinical_conditions = [];
    baseDomain.clinical_condition_history = [];
    baseDomain.medical_history_events = [];
    baseDomain.clinical_allergies = [];
    baseDomain.family_history_entries = [];
    baseDomain.clinical_notes = [];
  }

  const payload: BackupPayload = {
    app: 'Minha Saude',
    schemaVersion,
    exportedAt: now,
    tables: baseDomain,
    attachmentBlobs: {},
  };
  return JSON.stringify(payload);
}

describe('backupService v6 — Exportação, Restauração, Retrocompatibilidade e Criptografia', () => {
  beforeEach(async () => {
    await initTestDb();
    mockControls.failNextTransaction = false;
    mockControls.getFileError = null;
    mockControls.saveAttempts = 0;
    mockControls.saveFailureAt = 0;
    mockControls.afterSave = null;
    mockControls.afterTransactionRun = null;
    mockControls.afterTransactionCommit = null;
    mockControls.rescheduleAllNotifications.mockReset();
    mockControls.rescheduleAllNotifications.mockResolvedValue(undefined);
  });

  it('exporta e restaura backup v6 preservando IDs, perfis, campos opcionais e anexos das 4 novas tabelas', async () => {
    const childProfile = await profilesRepository.createProfile({
      name: 'Lucas Dependente',
      relationship_label: 'Filho',
    });

    const vacFile = new File(['comprovante-vacina-pdf'], 'carteira-vacina.pdf', {
      type: 'application/pdf',
    });
    const planFile = new File(['carteirinha-qr-png'], 'carteirinha-qr.png', {
      type: 'image/png',
    });

    const createdVac = await documentsRepository.createVaccine(
      {
        profile_id: childProfile.id,
        name: 'Tríplice Viral',
        applied_at: '2026-03-15',
        dose_number: 1,
        total_doses: 2,
        manufacturer: 'Bio-Manguinhos',
        location_name: 'UBS Jardim',
        lot_number: 'TV-998',
        next_dose_date: '2026-06-15',
        notes: 'Sem reação adversa',
      },
      [vacFile]
    );

    const createdPlan = await documentsRepository.createHealthPlan(
      {
        profile_id: DEFAULT_PROFILE_ID,
        operator_name: 'Amil',
        membership_number: '9988776655',
        plan_type: 'Apartamento Nacional',
        holder_name: 'Titular Principal',
        dependents: 'Lucas Dependente',
        contracted_at: '2024-01-10',
        valid_until: '2028-01-10',
        support_phone: '0800 706 2363',
        notes: 'Atendimento 24h',
      },
      [planFile]
    );

    const createdCycle = await menstrualRepository.createCycle({
      profile_id: DEFAULT_PROFILE_ID,
      start_date: '2026-04-01',
      end_date: '2026-04-05',
      flow_intensity: 'moderado',
      cramps_level: 'leve',
      physical_symptoms: ['Inchaço', 'Dor de cabeça'],
      emotional_symptoms: ['Sensibilidade emocional'],
      mood_changes: 'Leve irritabilidade no dia 1',
      notes: 'Ciclo regular',
    });

    const createdSpec = await specializedRepository.createRecord({
      profile_id: childProfile.id,
      module_key: 'saude_infantil',
      record_type: 'desenvolvimento',
      title: 'Primeiros passos',
      recorded_at: '2026-04-20',
      value_primary: '11 meses',
      notes: 'Acompanhado na consulta pediátrica',
    });

    const exportedJson = await backupService.exportAllData();
    const parsed = JSON.parse(exportedJson) as BackupPayload;
    expect(parsed.schemaVersion).toBe(CURRENT_BACKUP_SCHEMA_VERSION);
    expect(parsed.schemaVersion).toBe(6);
    expect(parsed.tables.vaccines).toHaveLength(1);
    expect(parsed.tables.health_plans).toHaveLength(1);
    expect(parsed.tables.menstrual_cycles).toHaveLength(1);
    expect(parsed.tables.specialized_records).toHaveLength(1);
    expect(Object.keys(parsed.attachmentBlobs)).toHaveLength(2);

    const inspection = await backupService.inspectBackupFile(exportedJson);
    expect(inspection.schemaVersion).toBe(6);
    expect(inspection.profilesCount).toBe(2);
    expect(inspection.filesCount).toBe(2);

    // Limpa banco local e restaura a partir do backup v6
    await backupService.clearAllData();
    expect(await documentsRepository.listVaccines(childProfile.id)).toHaveLength(0);
    expect(await documentsRepository.listHealthPlans(DEFAULT_PROFILE_ID)).toHaveLength(0);
    expect(await menstrualRepository.listCycles(DEFAULT_PROFILE_ID)).toHaveLength(0);
    expect(
      await specializedRepository.listRecords('saude_infantil', childProfile.id)
    ).toHaveLength(0);

    await backupService.importAllData(exportedJson);

    // Restaura uma segunda vez para garantir ausência de duplicação
    await backupService.importAllData(exportedJson);

    const restoredVacs = await documentsRepository.listVaccines(childProfile.id);
    expect(restoredVacs).toHaveLength(1);
    expect(restoredVacs[0].id).toBe(createdVac.id);
    expect(restoredVacs[0].profile_id).toBe(childProfile.id);
    expect(restoredVacs[0].manufacturer).toBe('Bio-Manguinhos');
    expect(restoredVacs[0].lot_number).toBe('TV-998');
    expect(restoredVacs[0].next_dose_date).toBe('2026-06-15');
    expect(restoredVacs[0].attachments).toHaveLength(1);
    expect(restoredVacs[0].attachments[0].file_name).toBe('carteira-vacina.pdf');

    const restoredPlans = await documentsRepository.listHealthPlans(DEFAULT_PROFILE_ID);
    expect(restoredPlans).toHaveLength(1);
    expect(restoredPlans[0].id).toBe(createdPlan.id);
    expect(restoredPlans[0].membership_number).toBe('9988776655');
    expect(restoredPlans[0].support_phone).toBe('0800 706 2363');
    expect(restoredPlans[0].attachments).toHaveLength(1);
    expect(restoredPlans[0].attachments[0].file_name).toBe('carteirinha-qr.png');

    const restoredCycles = await menstrualRepository.listCycles(DEFAULT_PROFILE_ID);
    expect(restoredCycles).toHaveLength(1);
    expect(restoredCycles[0].id).toBe(createdCycle.id);
    expect(restoredCycles[0].physical_symptoms).toEqual(['Inchaço', 'Dor de cabeça']);
    expect(restoredCycles[0].emotional_symptoms).toEqual(['Sensibilidade emocional']);
    expect(restoredCycles[0].mood_changes).toBe('Leve irritabilidade no dia 1');

    const restoredSpec = await specializedRepository.listRecords(
      'saude_infantil',
      childProfile.id
    );
    expect(restoredSpec).toHaveLength(1);
    expect(restoredSpec[0].id).toBe(createdSpec.id);
    expect(restoredSpec[0].value_primary).toBe('11 meses');

    // Confirma isolamento por perfil após restauração
    expect(await documentsRepository.listVaccines(DEFAULT_PROFILE_ID)).toHaveLength(0);
    expect(await documentsRepository.listHealthPlans(childProfile.id)).toHaveLength(0);
  });

  it('exporta/restaura snapshots de dose mesmo após exclusão lógica do medicamento', async () => {
    const medication = await medicationsRepository.create({
      name: 'Medicamento histórico',
      dosage: '10 mg',
      frequency: '1x ao dia',
      schedules: ['08:00'],
      start_date: '2026-05-01',
      is_active: true,
      profile_id: DEFAULT_PROFILE_ID,
    });
    await medicationsRepository.logDose({
      medication,
      scheduled_for: '2026-05-02T08:00:00.000Z',
      status: 'tomado',
      profile_id: DEFAULT_PROFILE_ID,
    });
    await medicationsRepository.update(
      medication.id,
      {
        name: 'Medicamento atualizado',
        dosage: '20 mg',
        frequency: '2x ao dia',
        schedules: ['08:00', '20:00'],
        start_date: '2026-05-01',
        is_active: true,
      },
      DEFAULT_PROFILE_ID
    );
    await medicationsRepository.delete(medication.id, DEFAULT_PROFILE_ID);

    const payload = JSON.parse(
      await backupService.exportAllData()
    ) as BackupPayload;
    expect(payload.tables.medications).toContainEqual(
      expect.objectContaining({
        id: medication.id,
        deleted_at: expect.any(String),
      })
    );
    expect(payload.tables.medication_logs).toContainEqual(
      expect.objectContaining({
        medication_id: medication.id,
        medication_name_snapshot: 'Medicamento histórico',
        medication_dosage_snapshot: '10 mg',
        medication_frequency_snapshot: '1x ao dia',
      })
    );

    await backupService.clearAllData();
    await backupService.importAllData(JSON.stringify(payload));
    expect(await medicationsRepository.listMedications(DEFAULT_PROFILE_ID)).toHaveLength(0);
    expect(await medicationsRepository.listLogs(20, DEFAULT_PROFILE_ID)).toMatchObject([
      {
        medication_id: medication.id,
        medication_name: 'Medicamento histórico',
        medication_dosage: '10 mg',
        medication_frequency: '1x ao dia',
      },
    ]);
  });

  it('importa backup v5 sem inventar snapshots históricos ausentes', async () => {
    const medication = await medicationsRepository.create({
      name: 'Medicamento legado',
      dosage: '5 mg',
      frequency: '1x ao dia',
      schedules: ['08:00'],
      start_date: '2026-05-01',
      is_active: true,
      profile_id: DEFAULT_PROFILE_ID,
    });
    await medicationsRepository.logDose({
      medication,
      scheduled_for: '2026-05-02T08:00:00.000Z',
      status: 'tomado',
      profile_id: DEFAULT_PROFILE_ID,
    });
    const legacy = JSON.parse(
      await backupService.exportAllData()
    ) as BackupPayload;
    legacy.schemaVersion = 5;
    for (const row of legacy.tables.medication_logs) {
      delete row.medication_name_snapshot;
      delete row.medication_dosage_snapshot;
      delete row.medication_frequency_snapshot;
    }

    await backupService.clearAllData();
    await backupService.importAllData(JSON.stringify(legacy));
    const restoredDose = await db.query<Record<string, unknown>>(
      'SELECT medication_name_snapshot, medication_dosage_snapshot, medication_frequency_snapshot FROM medication_logs WHERE medication_id = ?;',
      [medication.id]
    );
    expect(restoredDose[0]).toEqual({
      medication_name_snapshot: null,
      medication_dosage_snapshot: null,
      medication_frequency_snapshot: null,
    });
    expect(await medicationsRepository.listLogs(20, DEFAULT_PROFILE_ID)).toMatchObject([
      {
        medication_id: medication.id,
        medication_name: null,
        medication_dosage: null,
        medication_frequency: null,
      },
    ]);
  });

  it('preserva relações históricas com profissionais e locais excluídos no backup', async () => {
    const doctor = await appointmentsRepository.createDoctor({
      name: 'Profissional arquivado',
      profile_id: DEFAULT_PROFILE_ID,
    });
    const location = await appointmentsRepository.createLocation({
      name: 'Local arquivado',
      type: 'clinica',
      profile_id: DEFAULT_PROFILE_ID,
    });
    const appointment = await appointmentsRepository.createAppointment({
      title: 'Consulta histórica',
      date_time: '2026-05-02T08:00:00.000Z',
      doctor_id: doctor.id,
      location_id: location.id,
      profile_id: DEFAULT_PROFILE_ID,
    });
    await appointmentsRepository.deleteDoctor(doctor.id, DEFAULT_PROFILE_ID);
    await appointmentsRepository.deleteLocation(location.id, DEFAULT_PROFILE_ID);

    const backup = await backupService.exportAllData();
    const payload = JSON.parse(backup) as BackupPayload;
    expect(payload.tables.doctors).toContainEqual(
      expect.objectContaining({ id: doctor.id, deleted_at: expect.any(String) })
    );
    expect(payload.tables.locations).toContainEqual(
      expect.objectContaining({ id: location.id, deleted_at: expect.any(String) })
    );
    expect(payload.tables.appointments).toContainEqual(
      expect.objectContaining({
        id: appointment.id,
        doctor_id: doctor.id,
        location_id: location.id,
      })
    );

    await backupService.clearAllData();
    await backupService.importAllData(backup);
    expect(await appointmentsRepository.listDoctors(DEFAULT_PROFILE_ID)).toHaveLength(0);
    expect(await appointmentsRepository.listLocations(DEFAULT_PROFILE_ID)).toHaveLength(0);
    expect(await appointmentsRepository.getAppointmentById(appointment.id, DEFAULT_PROFILE_ID))
      .toMatchObject({
        doctor_name: 'Profissional arquivado',
        location_name: 'Local arquivado',
      });
  });

  it('mantém retrocompatibilidade com backups v4, v3, v2 e v1 sem as tabelas novas', async () => {
    for (const version of [4, 3, 2, 1] as const) {
      const legacyJson = buildLegacyBackupFixture(version);
      const inspection = await backupService.inspectBackupFile(legacyJson);
      expect(inspection.schemaVersion).toBe(version);

      await backupService.importAllData(legacyJson);

      expect(await documentsRepository.listVaccines(DEFAULT_PROFILE_ID)).toHaveLength(0);
      expect(await documentsRepository.listHealthPlans(DEFAULT_PROFILE_ID)).toHaveLength(0);
      expect(await menstrualRepository.listCycles(DEFAULT_PROFILE_ID)).toHaveLength(0);
      expect(
        await specializedRepository.listRecords('saude_idoso', DEFAULT_PROFILE_ID)
      ).toHaveLength(0);
    }
  });

  it('exporta e restaura backup v5 criptografado AES-GCM 256-bit com proteção de senha', async () => {
    await documentsRepository.createVaccine({
      profile_id: DEFAULT_PROFILE_ID,
      name: 'Hepatite B',
      applied_at: '2026-02-01',
    });

    const encrypted = await backupService.exportAllData({
      password: 'MinhaSenhaForte#2026',
    });
    expect(backupService.isEncryptedBackup(encrypted)).toBe(true);

    await expect(
      backupService.decryptBackup(encrypted, 'SenhaErrada')
    ).rejects.toThrow();

    const decrypted = await backupService.decryptBackup(
      encrypted,
      'MinhaSenhaForte#2026'
    );
    await backupService.clearAllData();
    await backupService.importAllData(decrypted);

    const restored = await documentsRepository.listVaccines(DEFAULT_PROFILE_ID);
    expect(restored).toHaveLength(1);
    expect(restored[0].name).toBe('Hepatite B');
  });

  it('rejeita arquivos inválidos ou incompletos sem corromper os dados locais existentes', async () => {
    await documentsRepository.createHealthPlan({
      profile_id: DEFAULT_PROFILE_ID,
      operator_name: 'SulAmérica',
      membership_number: '11223344',
    });

    await expect(backupService.importAllData('{json-quebrado')).rejects.toThrow();

    // Backup v5 sem tabela obrigatória "vaccines"
    const incompleteV5 = JSON.parse(buildLegacyBackupFixture(4)) as BackupPayload;
    incompleteV5.schemaVersion = 5;
    await expect(
      backupService.importAllData(JSON.stringify(incompleteV5))
    ).rejects.toThrow(/vaccines/i);

    // Confirma que os dados existentes permanecem intactos
    const existingPlans = await documentsRepository.listHealthPlans(DEFAULT_PROFILE_ID);
    expect(existingPlans).toHaveLength(1);
    expect(existingPlans[0].operator_name).toBe('SulAmérica');
  });

  it('filtra anexos órfãos de entidades conhecidas removidas na exportação e rejeita blobs órfãos na importação', async () => {
    const now = '2026-06-01T12:00:00.000Z';
    // Insere um anexo órfão apontando para uma vacina inexistente
    testSqlDb.run(
      `INSERT INTO attachments (
        id, profile_id, entity_type, entity_id, file_name, mime_type,
        file_path, file_size, created_at, updated_at
      ) VALUES (?, ?, 'vaccine', 'vacina-inexistente', 'orfao.pdf', 'application/pdf', 'vaccine/orfao.pdf', 12, ?, ?);`,
      ['att-orphan-1', DEFAULT_PROFILE_ID, now, now]
    );
    // Insere um anexo de tipo opcional/futuro que deve ser preservado
    testSqlDb.run(
      `INSERT INTO attachments (
        id, profile_id, entity_type, entity_id, file_name, mime_type,
        file_path, file_size, created_at, updated_at
      ) VALUES (?, ?, 'custom_document', 'doc-1', 'valido.pdf', 'application/pdf', 'custom/valido.pdf', 12, ?, ?);`,
      ['att-custom-1', DEFAULT_PROFILE_ID, now, now]
    );
    await attachmentStorage.saveFile(
      'custom/valido.pdf',
      new File(['conteúdo válido'], 'valido.pdf', {
        type: 'application/pdf',
      })
    );

    const exported = JSON.parse(
      await backupService.exportAllData()
    ) as BackupPayload;
    const exportedIds = exported.tables.attachments.map((a) => a.id);
    expect(exportedIds).not.toContain('att-orphan-1');
    expect(exportedIds).toContain('att-custom-1');

    // Rejeita backup com blob órfão sem registro correspondente
    exported.attachmentBlobs['chave/inexistente.pdf'] = {
      mimeType: 'application/pdf',
      base64: btoa('dados'),
    };
    await expect(
      backupService.importAllData(JSON.stringify(exported))
    ).rejects.toThrow(/sem registro correspondente/i);
  });

  it('não exporta backup válido quando um anexo ativo não pode ser lido', async () => {
    await documentsRepository.createVaccine(
      {
        profile_id: DEFAULT_PROFILE_ID,
        name: 'Vacina com anexo indisponível',
        applied_at: '2026-06-01',
      },
      [new File(['conteúdo'], 'vacina.pdf', { type: 'application/pdf' })]
    );
    mockControls.getFileError = new Error('IndexedDB read failure');

    await expect(backupService.exportAllData()).rejects.toThrow(
      'IndexedDB read failure'
    );
  });

  it('rejeita metadados de anexos sem blob em backup v5', async () => {
    await documentsRepository.createVaccine(
      {
        profile_id: DEFAULT_PROFILE_ID,
        name: 'Vacina sem blob no backup',
        applied_at: '2026-06-01',
      },
      [new File(['conteúdo'], 'vacina.pdf', { type: 'application/pdf' })]
    );
    const exported = JSON.parse(
      await backupService.exportAllData()
    ) as BackupPayload;
    delete exported.attachmentBlobs[
      String(exported.tables.attachments[0].file_path)
    ];

    await expect(
      backupService.inspectBackupFile(JSON.stringify(exported))
    ).rejects.toThrow(/anexo\(s\) ativo\(s\).*arquivo correspondente/i);
  });

  it('sinaliza anexos sem blob em backups legados e preserva a compatibilidade', async () => {
    const legacy = JSON.parse(
      buildLegacyBackupFixture(4)
    ) as BackupPayload;
    legacy.tables.attachments = [
      {
        id: 'legacy-attachment',
        profile_id: DEFAULT_PROFILE_ID,
        entity_type: 'custom_document',
        entity_id: 'legacy-document',
        file_name: 'documento-antigo.pdf',
        mime_type: 'application/pdf',
        file_path: 'legacy/documento-antigo.pdf',
        file_size: 12,
        created_at: '2026-06-01T12:00:00.000Z',
        updated_at: '2026-06-01T12:00:00.000Z',
        deleted_at: null,
      },
    ];

    const inspection = await backupService.inspectBackupFile(
      JSON.stringify(legacy)
    );
    expect(inspection.warnings).toHaveLength(1);
    expect(inspection.warnings[0]).toMatch(/Backup legado v4/);
    await expect(
      backupService.importAllData(JSON.stringify(legacy))
    ).resolves.toMatchObject({ filesCount: 0 });
  });

  it('remapeia caminhos coincidentes e não desfaz restore por falha de notificação', async () => {
    await documentsRepository.createVaccine(
      {
        profile_id: DEFAULT_PROFILE_ID,
        name: 'Vacina antes do restore',
        applied_at: '2026-06-01',
      },
      [new File(['bytes antigos'], 'vacina.pdf', { type: 'application/pdf' })]
    );
    const original = (await documentsRepository.listVaccines(DEFAULT_PROFILE_ID))[0];
    const originalPath = original.attachments[0].file_path;
    const exported = JSON.parse(
      await backupService.exportAllData()
    ) as BackupPayload;
    exported.tables.vaccines[0].name = 'Vacina restaurada';
    exported.attachmentBlobs[originalPath].base64 = btoa('bytes novos');

    mockControls.rescheduleAllNotifications.mockRejectedValueOnce(
      new Error('Notification scheduling failure')
    );
    const result = await backupService.importAllData(JSON.stringify(exported));

    expect(result.notificationsRescheduled).toBe(false);
    const restored = (await documentsRepository.listVaccines(DEFAULT_PROFILE_ID))[0];
    expect(restored.name).toBe('Vacina restaurada');
    expect(restored.attachments[0].file_path).not.toBe(originalPath);
    expect(mockAttachments.has(originalPath)).toBe(false);
    const restoredBytes = mockAttachments.get(
      restored.attachments[0].file_path
    )?.bytes;
    expect(new TextDecoder().decode(restoredBytes)).toBe('bytes novos');
  });

  it('preserva banco e anexos anteriores quando a transação do restore falha', async () => {
    await documentsRepository.createVaccine(
      {
        profile_id: DEFAULT_PROFILE_ID,
        name: 'Vacina anterior',
        applied_at: '2026-06-01',
      },
      [new File(['bytes antigos'], 'vacina.pdf', { type: 'application/pdf' })]
    );
    const original = (await documentsRepository.listVaccines(DEFAULT_PROFILE_ID))[0];
    const originalPath = original.attachments[0].file_path;
    const exported = JSON.parse(
      await backupService.exportAllData()
    ) as BackupPayload;
    exported.tables.vaccines[0].name = 'Vacina que não deve ser restaurada';
    exported.attachmentBlobs[originalPath].base64 = btoa('bytes novos');
    mockControls.failNextTransaction = true;

    await expect(
      backupService.importAllData(JSON.stringify(exported))
    ).rejects.toThrow('Injected database transaction failure');

    const stillOriginal = (await documentsRepository.listVaccines(DEFAULT_PROFILE_ID))[0];
    expect(stillOriginal.name).toBe('Vacina anterior');
    expect(stillOriginal.attachments[0].file_path).toBe(originalPath);
    expect(mockAttachments.size).toBe(1);
    expect(
      new TextDecoder().decode(mockAttachments.get(originalPath)?.bytes)
    ).toBe('bytes antigos');
  });

  it('remove arquivos temporários escritos parcialmente quando o staging falha', async () => {
    for (const [index, name] of ['arquivo-a.pdf', 'arquivo-b.pdf'].entries()) {
      await documentsRepository.createVaccine(
        {
          profile_id: DEFAULT_PROFILE_ID,
          name: `Vacina ${index}`,
          applied_at: '2026-06-01',
        },
        [new File([`conteúdo ${index}`], name, { type: 'application/pdf' })]
      );
    }
    const exported = await backupService.exportAllData();
    mockControls.saveAttempts = 0;
    mockControls.saveFailureAt = 2;

    await expect(backupService.importAllData(exported)).rejects.toThrow(
      'Injected attachment write failure'
    );
    expect(
      await documentsRepository.listVaccines(DEFAULT_PROFILE_ID)
    ).toHaveLength(2);
  });

  it('aborta o staging no timeout e limpa os anexos temporários sem tocar no banco', async () => {
    await documentsRepository.createVaccine(
      {
        profile_id: DEFAULT_PROFILE_ID,
        name: 'Vacina antes do timeout',
        applied_at: '2026-06-01',
      },
      [new File(['arquivo original'], 'original.pdf', { type: 'application/pdf' })]
    );
    const original = (await documentsRepository.listVaccines(DEFAULT_PROFILE_ID))[0];
    const originalPath = original.attachments[0].file_path;
    const exported = JSON.parse(
      await backupService.exportAllData()
    ) as BackupPayload;
    exported.tables.vaccines[0].name = 'Não deve ser restaurada';

    const controller = new AbortController();
    mockControls.afterSave = () => controller.abort();

    await expect(
      backupService.importAllData(JSON.stringify(exported), {
        signal: controller.signal,
      })
    ).rejects.toThrow(/interrompida/i);

    expect(
      (await documentsRepository.listVaccines(DEFAULT_PROFILE_ID))[0].name
    ).toBe('Vacina antes do timeout');
    expect([...mockAttachments.keys()]).toEqual([originalPath]);
  });

  it('faz rollback quando o timeout ocorre durante a transação', async () => {
    await documentsRepository.createVaccine({
      profile_id: DEFAULT_PROFILE_ID,
      name: 'Vacina antes da transação',
      applied_at: '2026-06-01',
    });
    const exported = JSON.parse(
      await backupService.exportAllData()
    ) as BackupPayload;
    exported.tables.vaccines[0].name = 'Não deve ser restaurada';

    const controller = new AbortController();
    mockControls.afterTransactionRun = (sql) => {
      if (sql.startsWith('DELETE FROM')) controller.abort();
    };

    await expect(
      backupService.importAllData(JSON.stringify(exported), {
        signal: controller.signal,
      })
    ).rejects.toThrow(/interrompida/i);

    expect(
      (await documentsRepository.listVaccines(DEFAULT_PROFILE_ID))[0].name
    ).toBe('Vacina antes da transação');
  });

  it('não reporta cancelamento quando o sinal expira depois do commit', async () => {
    await documentsRepository.createVaccine({
      profile_id: DEFAULT_PROFILE_ID,
      name: 'Vacina original',
      applied_at: '2026-06-01',
    });
    const exported = JSON.parse(
      await backupService.exportAllData()
    ) as BackupPayload;
    exported.tables.vaccines[0].name = 'Vacina restaurada';

    const controller = new AbortController();
    mockControls.afterTransactionCommit = () => controller.abort();

    await expect(
      backupService.importAllData(JSON.stringify(exported), {
        signal: controller.signal,
      })
    ).resolves.toMatchObject({ recordsCount: expect.any(Number) });

    expect(controller.signal.aborted).toBe(true);
    expect(
      (await documentsRepository.listVaccines(DEFAULT_PROFILE_ID))[0].name
    ).toBe('Vacina restaurada');
    expect(mockAttachments.size).toBe(0);
  });

  it('preserva o estado anterior quando a transação de recuperação de acesso falha', async () => {
    await documentsRepository.createVaccine(
      {
        profile_id: DEFAULT_PROFILE_ID,
        name: 'Vacina local preservada',
        applied_at: '2026-06-01',
      },
      [new File(['arquivo atual'], 'vacina.pdf', { type: 'application/pdf' })]
    );
    const exported = await backupService.exportAllData();

    await documentsRepository.createVaccine({
      profile_id: DEFAULT_PROFILE_ID,
      name: 'Registro local adicional',
      applied_at: '2026-06-02',
    });
    mockControls.failNextTransaction = true;

    await expect(
      backupService.recoverAccessWithBackup(exported, '123456')
    ).rejects.toThrow('Injected database transaction failure');

    const localVaccines = await documentsRepository.listVaccines(
      DEFAULT_PROFILE_ID
    );
    expect(localVaccines.map((vaccine) => vaccine.name)).toEqual([
      'Registro local adicional',
      'Vacina local preservada',
    ]);
    expect(mockAttachments.size).toBe(1);
    expect(
      [...mockAttachments.keys()].every((key) => !key.startsWith('backup_restore/'))
    ).toBe(true);
  });

  it('mantém a recuperação concluída mesmo se o reagendamento de notificações falhar', async () => {
    await documentsRepository.createVaccine({
      profile_id: DEFAULT_PROFILE_ID,
      name: 'Vacina do backup de recuperação',
      applied_at: '2026-06-01',
    });
    const exported = await backupService.exportAllData();

    mockControls.rescheduleAllNotifications.mockRejectedValueOnce(
      new Error('Notification scheduling failure')
    );
    const result = await backupService.recoverAccessWithBackup(
      exported,
      '123456'
    );

    expect(result.notificationsRescheduled).toBe(false);
    expect(
      (await documentsRepository.listVaccines(DEFAULT_PROFILE_ID)).map(
        (vaccine) => vaccine.name
      )
    ).toEqual(['Vacina do backup de recuperação']);
    const pinRows = await db.query<{ value: string }>(
      `SELECT value FROM app_settings WHERE key = 'security_pin_hash';`
    );
    expect(pinRows[0]?.value).toMatch(/^pbkdf2\$100000\$/);
  });
});
