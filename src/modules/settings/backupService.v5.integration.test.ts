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
      const buf = new Uint8Array(await file.arrayBuffer());
      mockAttachments.set(storageKey, {
        bytes: buf,
        type: file.type || 'application/octet-stream',
        name: file.name,
      });
    },
    getFileBlob: async (storageKey: string, mimeType?: string) => {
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
        testSqlDb.exec('COMMIT;');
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
import { profilesRepository } from '../profile/repository';
import { menstrualRepository } from '../specialized/menstrualRepository';
import { specializedRepository } from '../specialized/specializedRepository';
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

describe('backupService v5 — Exportação, Restauração, Retrocompatibilidade e Criptografia', () => {
  beforeEach(async () => {
    await initTestDb();
  });

  it('exporta e restaura backup v5 preservando IDs, perfis, campos opcionais e anexos das 4 novas tabelas', async () => {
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
    expect(parsed.schemaVersion).toBe(5);
    expect(parsed.tables.vaccines).toHaveLength(1);
    expect(parsed.tables.health_plans).toHaveLength(1);
    expect(parsed.tables.menstrual_cycles).toHaveLength(1);
    expect(parsed.tables.specialized_records).toHaveLength(1);
    expect(Object.keys(parsed.attachmentBlobs)).toHaveLength(2);

    const inspection = await backupService.inspectBackupFile(exportedJson);
    expect(inspection.schemaVersion).toBe(5);
    expect(inspection.profilesCount).toBe(2);
    expect(inspection.filesCount).toBe(2);

    // Limpa banco local e restaura a partir do backup v5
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
});
