import initSqlJs, { type Database as SqlJsDatabase } from 'sql.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PROFILE_ID, MIGRATIONS } from '../../core/database/migrations';

let testSqlDb: SqlJsDatabase;
const mockFiles = new Map<string, { buffer: ArrayBuffer; type: string; name: string }>();

vi.mock('../../core/database/connection', () => {
  const queryImpl = async <T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<T[]> => {
    const stmt = testSqlDb.prepare(sql);
    if (params.length > 0) {
      stmt.bind(params as (string | number | null | Uint8Array)[]);
    }
    const rows: T[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as T);
    }
    stmt.free();
    return rows;
  };

  const runImpl = async (sql: string, params: unknown[] = []): Promise<void> => {
    testSqlDb.run(sql, params as (string | number | null | Uint8Array)[]);
  };

  const execImpl = async (sql: string): Promise<void> => {
    testSqlDb.exec(sql);
  };

  return {
    db: {
      initialize: async () => undefined,
      query: queryImpl,
      readSnapshot: async <T>(
        work: (tx: { query: typeof queryImpl }) => Promise<T>
      ): Promise<T> => work({ query: queryImpl }),
      run: runImpl,
      transaction: async (
        work: (tx: {
          query: typeof queryImpl;
          run: typeof runImpl;
          exec: typeof execImpl;
        }) => Promise<void>
      ) => {
        testSqlDb.exec('BEGIN TRANSACTION;');
        try {
          await work({ query: queryImpl, run: runImpl, exec: execImpl });
          testSqlDb.exec('COMMIT;');
        } catch (err) {
          try {
            testSqlDb.exec('ROLLBACK;');
          } catch {
            // ignore
          }
          throw err;
        }
      },
    },
  };
});

vi.mock('../../core/storage/attachmentStorage', () => ({
  attachmentStorage: {
    saveFile: async (key: string, file: File) => {
      const buffer = await file.arrayBuffer();
      mockFiles.set(key, {
        buffer,
        type: file.type || 'application/octet-stream',
        name: file.name,
      });
    },
    getFileBlob: async (key: string, fallbackMime = 'application/octet-stream') => {
      const rec = mockFiles.get(key);
      if (!rec) return null;
      return new Blob([rec.buffer], { type: rec.type || fallbackMime });
    },
    deleteFile: async (key: string) => {
      mockFiles.delete(key);
    },
  },
}));

vi.mock('../../core/notifications/notificationService', () => ({
  notificationService: {
    scheduleMedicationReminders: vi.fn().mockResolvedValue(undefined),
    cancelMedicationReminders: vi.fn().mockResolvedValue(undefined),
    scheduleAppointmentReminder: vi.fn().mockResolvedValue(undefined),
    cancelAppointmentReminder: vi.fn().mockResolvedValue(undefined),
    scheduleDailyCheckIn: vi.fn().mockResolvedValue(undefined),
    cancelAllScheduledNotifications: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('../../core/notifications/notificationSync', () => ({
  rescheduleAllNotifications: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../../core/storage/nativeFileService', () => ({
  nativeFileService: {
    isNative: () => false,
    cleanupExportCache: vi.fn().mockResolvedValue(undefined),
    exportTextFile: vi.fn().mockResolvedValue({ mode: 'web-download' }),
    exportBinaryFile: vi.fn().mockResolvedValue({ mode: 'web-download' }),
  },
}));

const { appLockService } = await import('../../core/security/appLockService');
const { profilesRepository } = await import('../profile/repository');
const { clinicalRepository } = await import('../clinical/repository');
const { physicalRepository } = await import('../physical/repository');
const { medicationsRepository } = await import('../medications/repository');
const { appointmentsRepository } = await import('../appointments/repository');
const { backupService } = await import('../settings/backupService');
const { onboardingService } = await import('./onboardingService');
const { profilePhotoService } = await import('../profile/profilePhotoService');

let sqlJsPromise: ReturnType<typeof initSqlJs> | null = null;

async function initDatabase(options?: { maxMigrationVersion?: number }) {
  if (!sqlJsPromise) {
    sqlJsPromise = initSqlJs();
  }
  const SQL = await sqlJsPromise;
  testSqlDb = new SQL.Database();
  testSqlDb.exec('PRAGMA foreign_keys = ON;');
  testSqlDb.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const maxVersion = options?.maxMigrationVersion ?? 999;
  for (const migration of MIGRATIONS) {
    if (migration.version > maxVersion) continue;
    for (const stmt of migration.statements) {
      testSqlDb.exec(stmt);
    }
    testSqlDb.run(
      'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?);',
      [migration.version, migration.name, new Date().toISOString()]
    );
  }
}

function applyPendingMigrations() {
  const stmt = testSqlDb.prepare('SELECT version FROM schema_migrations;');
  const applied = new Set<number>();
  while (stmt.step()) {
    applied.add(Number(stmt.getAsObject().version));
  }
  stmt.free();

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    for (const sql of migration.statements) {
      testSqlDb.exec(sql);
    }
    testSqlDb.run(
      'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?);',
      [migration.version, migration.name, new Date().toISOString()]
    );
  }
}

describe('Reestruturação — Prontuário Pessoal Individualizado, Migração v4 e Recuperação Segura', () => {
  beforeEach(async () => {
    mockFiles.clear();
    await initDatabase();
    await appLockService.resetFailedAttempts();
  });

  it('1. Instalação limpa exige boas-vindas, impede conclusão sem PIN obrigatório e conclui fluxo A -> B -> C', async () => {
    const initial = await onboardingService.getDeviceOnboardingState();
    expect(initial.mode).toBe('welcome');
    expect(initial.needsOnboarding).toBe(true);
    expect(initial.hasPin).toBe(false);
    expect(initial.legacyDataDetected).toBe(false);

    // Etapa A: Identificação + peso inicial em weight_entries
    await onboardingService.saveStepIdentification(DEFAULT_PROFILE_ID, {
      full_name: 'Ana Beatriz Ferreira',
      social_name: 'Bia Ferreira',
      birth_date: '1991-06-15',
      biological_sex: 'feminino',
      blood_type: 'O+',
      height_cm: 165,
      initial_weight_kg: 62.4,
    });

    // Recarrega antes da Etapa C: deve retomar wizard sem liberar o dashboard
    const midState = await onboardingService.getDeviceOnboardingState();
    expect(midState.mode).toBe('resume_wizard');
    expect(midState.needsOnboarding).toBe(true);
    expect(midState.resumeStep).toBe('clinica');
    expect(midState.primaryProfile.name).toBe('Bia Ferreira');

    const weights = await physicalRepository.listWeights(DEFAULT_PROFILE_ID);
    expect(weights).toHaveLength(1);
    expect(weights[0].weight_kg).toBe(62.4);

    // Etapa B: informações clínicas + contato de emergência
    await clinicalRepository.createAllergy({
      profile_id: DEFAULT_PROFILE_ID,
      substance: 'Penicilina',
      category: 'medicamentosa',
      severity: 'grave',
      status: 'ativa',
    });
    await clinicalRepository.createCondition({
      profile_id: DEFAULT_PROFILE_ID,
      name: 'Rinite alérgica',
      status: 'controlada',
    });
    await onboardingService.saveStepClinicalProgress(DEFAULT_PROFILE_ID, {
      name: 'Carlos Ferreira',
      relation: 'Irmão',
      phone: '11999990000',
    });

    // Tentar concluir sem PIN obrigatório deve ser rejeitado
    await expect(
      onboardingService.completeOnboardingWithMandatoryPin(DEFAULT_PROFILE_ID)
    ).rejects.toThrow(/obrigatório configurar um PIN de 6 dígitos/i);

    // Etapa C: PIN obrigatório de 6 dígitos
    await appLockService.setPin('246810');
    await onboardingService.completeOnboardingWithMandatoryPin(DEFAULT_PROFILE_ID);

    const ready = await onboardingService.getDeviceOnboardingState();
    expect(ready.mode).toBe('ready');
    expect(ready.needsOnboarding).toBe(false);
    expect(ready.hasPin).toBe(true);
    expect(ready.primaryStatus).toBe('completed');
  });

  it('2. Salvamento parcial das informações clínicas com PIN obrigatório libera app mantendo status partial até conclusão posterior', async () => {
    await onboardingService.saveStepIdentification(
      DEFAULT_PROFILE_ID,
      {
        full_name: 'João Pedro Lima',
        birth_date: '1988-03-10',
        biological_sex: 'nao_informado',
        blood_type: 'desconhecido',
      },
      'seguranca'
    );

    await appLockService.setPin('135790');
    await onboardingService.completeOnboardingWithMandatoryPin(
      DEFAULT_PROFILE_ID,
      { clinicalSavedPartially: true }
    );

    const afterPartial = await onboardingService.getDeviceOnboardingState();
    expect(afterPartial.mode).toBe('ready');
    expect(afterPartial.needsOnboarding).toBe(false);
    expect(afterPartial.primaryStatus).toBe('partial');

    await onboardingService.markProfileCompleted(DEFAULT_PROFILE_ID);
    const afterComplete = await onboardingService.getDeviceOnboardingState();
    expect(afterComplete.primaryStatus).toBe('completed');
  });

  it('3. Migração v3 -> v4 de usuário existente SEM clinical_profiles preserva 100% dos IDs e registros e ativa legacy_migration', async () => {
    await initDatabase({ maxMigrationVersion: 3 });

    // Simula usuário existente antes da v4 com dados reais e perfil dependente
    await dbUpdateProfileNameRaw(DEFAULT_PROFILE_ID, 'Lucas Legado');
    testSqlDb.run(
      `INSERT INTO profiles (id, name, relationship_label, avatar_accent, is_primary, created_at, updated_at, deleted_at)
       VALUES ('profile-dep-legacy', 'Sofia Filha', 'Filha', 'lavender', 0, '2026-01-10T00:00:00.000Z', '2026-01-10T00:00:00.000Z', NULL);`
    );

    const med = await medicationsRepository.create({
      profile_id: DEFAULT_PROFILE_ID,
      name: 'Losartana',
      dosage: '50 mg',
      frequency: 'Diário (1x ao dia)',
      schedules: ['08:00'],
      start_date: '2025-05-01',
      is_active: true,
    });
    const appt = await appointmentsRepository.createAppointment({
      profile_id: DEFAULT_PROFILE_ID,
      title: 'Retorno cardiologia',
      date_time: '2026-02-10T14:00:00.000Z',
      status: 'realizada',
    });
    await physicalRepository.createWeight({
      profile_id: DEFAULT_PROFILE_ID,
      weight_kg: 79.5,
      recorded_at: '2026-02-01T08:00:00.000Z',
    });

    // Aplica migração v4 incremental
    applyPendingMigrations();

    const state = await onboardingService.getDeviceOnboardingState();
    expect(state.mode).toBe('legacy_migration');
    expect(state.legacyDataDetected).toBe(true);
    expect(state.needsOnboarding).toBe(true);
    expect(state.primaryProfile.id).toBe(DEFAULT_PROFILE_ID);
    expect(state.primaryProfile.name).toBe('Lucas Legado');

    const profiles = await profilesRepository.listProfiles();
    const dep = profiles.find((p) => p.id === 'profile-dep-legacy');
    expect(dep?.onboarding_status).toBe('partial');

    // Conclui prontuário inicial sobre o mesmo DEFAULT_PROFILE_ID
    await onboardingService.saveStepIdentification(DEFAULT_PROFILE_ID, {
      full_name: 'Lucas Legado Silva',
      birth_date: '1985-11-20',
    });
    await appLockService.setPin('654321');
    await onboardingService.completeOnboardingWithMandatoryPin(DEFAULT_PROFILE_ID);

    // Confirma integridade total de todos os dados e identificadores anteriores
    const medsAfter = await medicationsRepository.listMedications(DEFAULT_PROFILE_ID);
    const apptsAfter = await appointmentsRepository.listAppointments(DEFAULT_PROFILE_ID);
    const weightsAfter = await physicalRepository.listWeights(DEFAULT_PROFILE_ID);

    expect(medsAfter.map((m) => m.id)).toContain(med.id);
    expect(apptsAfter.map((a) => a.id)).toContain(appt.id);
    expect(weightsAfter).toHaveLength(1);
    expect(weightsAfter[0].weight_kg).toBe(79.5);

    const finalState = await onboardingService.getDeviceOnboardingState();
    expect(finalState.mode).toBe('ready');
    expect(finalState.legacyDataDetected).toBe(false);
  });

  it('4. Migração v3 -> v4 de usuário que JÁ tinha clinical_profiles preenchido marca completed e só pede PIN se ausente', async () => {
    await initDatabase({ maxMigrationVersion: 3 });

    testSqlDb.run(
      `INSERT INTO clinical_profiles (profile_id, full_name, birth_date, created_at, updated_at)
       VALUES (?, 'Helena Já Cadastrada', '1979-04-02', '2026-02-01T00:00:00.000Z', '2026-02-01T00:00:00.000Z');`,
      [DEFAULT_PROFILE_ID]
    );

    applyPendingMigrations();

    // Sem PIN -> modo pin_only (não obriga recadastrar identificação)
    const stateNoPin = await onboardingService.getDeviceOnboardingState();
    expect(stateNoPin.mode).toBe('pin_only');
    expect(stateNoPin.primaryStatus).toBe('completed');
    expect(stateNoPin.deviceOnboardingCompleted).toBe(true);

    // Ao definir o PIN -> pronto imediatamente
    await appLockService.setPin('112233');
    const stateWithPin = await onboardingService.getDeviceOnboardingState();
    expect(stateWithPin.mode).toBe('ready');
    expect(stateWithPin.needsOnboarding).toBe(false);
  });

  it('5. Isolamento rigoroso entre múltiplos perfis durante identificação e cadastro clínico', async () => {
    await onboardingService.saveStepIdentification(DEFAULT_PROFILE_ID, {
      full_name: 'Titular Principal',
      birth_date: '1980-01-01',
    });
    await clinicalRepository.createAllergy({
      profile_id: DEFAULT_PROFILE_ID,
      substance: 'Dipirona',
      category: 'medicamentosa',
      severity: 'grave',
      status: 'ativa',
    });

    const dependent = await profilesRepository.createProfile({
      name: 'Dependente Inicial',
      relationship_label: 'Filho',
    });

    await onboardingService.saveStepIdentification(dependent.id, {
      full_name: 'Pedro Dependente',
      birth_date: '2016-09-12',
    });
    await clinicalRepository.createAllergy({
      profile_id: dependent.id,
      substance: 'Amendoim',
      category: 'alimentar',
      severity: 'moderada',
      status: 'ativa',
    });

    const profiles = await profilesRepository.listProfiles();
    expect(profiles.find((p) => p.id === DEFAULT_PROFILE_ID)?.name).toBe(
      'Titular Principal'
    );
    expect(profiles.find((p) => p.id === dependent.id)?.name).toBe(
      'Pedro Dependente'
    );

    const titularAllergies = await clinicalRepository.listAllergies(DEFAULT_PROFILE_ID);
    const depAllergies = await clinicalRepository.listAllergies(dependent.id);
    expect(titularAllergies.map((a) => a.substance)).toEqual(['Dipirona']);
    expect(depAllergies.map((a) => a.substance)).toEqual(['Amendoim']);
  });

  it('6. Recuperação segura de acesso: impede bypass de PIN/AES-GCM, substitui dados bloqueados e permite wipe total', async () => {
    // Configura prontuário A + PIN 111222 e exporta backup criptografado AES-GCM
    await onboardingService.saveStepIdentification(DEFAULT_PROFILE_ID, {
      full_name: 'Paciente Backup Seguro',
      birth_date: '1990-07-07',
    });
    await clinicalRepository.createCondition({
      profile_id: DEFAULT_PROFILE_ID,
      name: 'Asma leve',
      status: 'controlada',
    });
    await appLockService.setPin('111222');
    await onboardingService.completeOnboardingWithMandatoryPin(DEFAULT_PROFILE_ID);

    const encryptedBackup = await backupService.exportAllData({
      password: 'Senha-Forte-AES-256!',
    });

    // Não permite redefinir ou limpar PIN sem o PIN atual
    await expect(appLockService.setPin('999888')).rejects.toThrow(/senha atual/i);
    await expect(appLockService.clearPin()).rejects.toThrow(/senha atual/i);

    // Simula dado sensível adicional bloqueado no dispositivo que NÃO estava no backup
    await clinicalRepository.createCondition({
      profile_id: DEFAULT_PROFILE_ID,
      name: 'Registro Bloqueado Local Exclusivo',
      status: 'ativa',
    });

    // Não permite passar backup criptografado diretamente sem descriptografar com a senha
    await expect(
      backupService.recoverAccessWithBackup(encryptedBackup, '999888')
    ).rejects.toThrow(/criptografado/i);

    // Senha incorreta no AES-GCM falha sem alterar o banco local
    await expect(
      backupService.decryptBackup(encryptedBackup, 'senha-errada')
    ).rejects.toThrow();

    // Descriptografa com senha legítima e recupera acesso com novo PIN 999888
    const plainBackup = await backupService.decryptBackup(
      encryptedBackup,
      'Senha-Forte-AES-256!'
    );
    await backupService.recoverAccessWithBackup(plainBackup, '999888');

    // PIN antigo rejeitado; novo PIN aceito
    expect(await appLockService.verifyPin('111222')).toBe(false);
    expect(await appLockService.verifyPin('999888')).toBe(true);

    // Dado bloqueado exclusivo do dispositivo anterior foi substituído (zero vazamento)
    const conditionsAfter = await clinicalRepository.listConditions(DEFAULT_PROFILE_ID);
    expect(conditionsAfter.map((c) => c.name)).toEqual(['Asma leve']);

    // Opção B de recuperação: wipe completo (clearAllData) devolve dispositivo ao modo welcome
    await backupService.clearAllData();
    const afterWipe = await onboardingService.getDeviceOnboardingState();
    expect(afterWipe.mode).toBe('welcome');
    expect(afterWipe.hasPin).toBe(false);
    expect(await clinicalRepository.listConditions(DEFAULT_PROFILE_ID)).toEqual([]);
  });

  it('7. Compatibilidade retroativa: restauração de backup v3 (sem colunas de onboarding) normaliza status corretamente', async () => {
    const v3Backup = JSON.stringify({
      app: 'Minha Saude',
      schemaVersion: 3,
      exportedAt: '2026-05-01T10:00:00.000Z',
      tables: {
        profiles: [
          {
            id: DEFAULT_PROFILE_ID,
            name: 'Paciente V3',
            relationship_label: 'Titular',
            avatar_accent: 'sage',
            is_primary: 1,
            created_at: '2026-01-01T00:00:00.000Z',
            updated_at: '2026-05-01T00:00:00.000Z',
            deleted_at: null,
          },
        ],
        profile_modules: [],
        doctors: [],
        locations: [],
        appointments: [],
        mood_entries: [],
        sleep_entries: [],
        medications: [],
        medication_logs: [],
        journal_entries: [],
        weight_entries: [],
        blood_pressure_entries: [],
        heart_rate_entries: [],
        exams: [],
        attachments: [],
        clinical_profiles: [
          {
            profile_id: DEFAULT_PROFILE_ID,
            full_name: 'Paciente Restaurado V3',
            social_name: null,
            birth_date: '1992-08-22',
            biological_sex: 'masculino',
            blood_type: 'A+',
            height_cm: 178,
            occupation: null,
            emergency_contact_name: null,
            emergency_contact_phone: null,
            emergency_contact_relation: null,
            general_notes: null,
            created_at: '2026-01-01T00:00:00.000Z',
            updated_at: '2026-05-01T00:00:00.000Z',
          },
        ],
        clinical_conditions: [],
        clinical_condition_history: [],
        medical_history_events: [],
        clinical_allergies: [],
        family_history_entries: [],
        clinical_notes: [],
        notification_preferences: [
          {
            id: 1,
            mood_reminder_enabled: 0,
            mood_reminder_time: '20:00',
            sleep_reminder_enabled: 0,
            sleep_reminder_time: '22:30',
            updated_at: '2026-05-01T00:00:00.000Z',
          },
        ],
        app_settings: [],
      },
      attachmentBlobs: {},
    });

    await backupService.importAllData(v3Backup);
    const state = await onboardingService.getDeviceOnboardingState();
    expect(state.primaryStatus).toBe('completed');
    expect(state.deviceOnboardingCompleted).toBe(true);
    // Sem PIN no dispositivo/backup -> exige apenas definir o PIN obrigatório
    expect(state.mode).toBe('pin_only');
  });

  it('8. Foto de perfil offline: importar, substituir, remover, isolar por perfil e preservar no backup', async () => {
    const dependent = await profilesRepository.createProfile({
      name: 'Dependente Foto',
      relationship_label: 'Filho',
    });

    const photo1 = new File([new Uint8Array([1, 2, 3, 4])], 'foto1.jpg', {
      type: 'image/jpeg',
    });
    const photo2 = new File([new Uint8Array([5, 6, 7, 8, 9])], 'foto2.jpg', {
      type: 'image/jpeg',
    });

    await profilePhotoService.savePhoto(DEFAULT_PROFILE_ID, photo1);
    const saved1 = await profilePhotoService.getPhotoBlob(DEFAULT_PROFILE_ID);
    expect(saved1).not.toBeNull();
    expect(saved1?.size).toBe(4);

    // Isolamento rigoroso: dependente não herda foto do titular
    expect(await profilePhotoService.getPhotoBlob(dependent.id)).toBeNull();

    // Substituir foto substitui registro e remove o arquivo anterior
    await profilePhotoService.savePhoto(DEFAULT_PROFILE_ID, photo2);
    const saved2 = await profilePhotoService.getPhotoBlob(DEFAULT_PROFILE_ID);
    expect(saved2?.size).toBe(5);

    // Backup e restauração preservam a foto local do paciente
    const exported = await backupService.exportAllData();
    await backupService.clearAllData();
    expect(await profilePhotoService.getPhotoBlob(DEFAULT_PROFILE_ID)).toBeNull();

    await backupService.importAllData(exported);
    const restoredPhoto = await profilePhotoService.getPhotoBlob(DEFAULT_PROFILE_ID);
    expect(restoredPhoto).not.toBeNull();
    expect(restoredPhoto?.size).toBe(5);

    // Remover foto
    await profilePhotoService.removePhoto(DEFAULT_PROFILE_ID);
    expect(await profilePhotoService.getPhotoBlob(DEFAULT_PROFILE_ID)).toBeNull();
  });
});

async function dbUpdateProfileNameRaw(profileId: string, name: string) {
  testSqlDb.run('UPDATE profiles SET name = ? WHERE id = ?;', [name, profileId]);
}
