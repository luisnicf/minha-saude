import initSqlJs, { type Database as SqlJsDatabase, type SqlValue } from 'sql.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PROFILE_ID, MIGRATIONS } from '../../core/database/migrations';

let sqlInstance: Awaited<ReturnType<typeof initSqlJs>> | null = null;
let testSqlDb: SqlJsDatabase;
let txActive = false;

const mockAttachments = new Map<
  string,
  { buffer: ArrayBuffer; type: string; name: string }
>();

function sanitize(params: unknown[]): SqlValue[] {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p as SqlValue;
  });
}

async function initDatabase(options?: {
  initialBytes?: Uint8Array;
  maxMigrationVersion?: number;
}) {
  if (!sqlInstance) {
    sqlInstance = await initSqlJs({
      locateFile: () => 'node_modules/sql.js/dist/sql-wasm.wasm',
    });
  }
  if (testSqlDb) {
    testSqlDb.close();
  }
  testSqlDb = options?.initialBytes
    ? new sqlInstance.Database(options.initialBytes)
    : new sqlInstance.Database();
  txActive = false;
  testSqlDb.exec('PRAGMA foreign_keys = ON;');

  if (!options?.initialBytes) {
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

function applyPendingMigrations() {
  const stmt = testSqlDb.prepare('SELECT version FROM schema_migrations;');
  const applied = new Set<number>();
  while (stmt.step()) {
    applied.add(Number(stmt.getAsObject().version));
  }
  stmt.free();

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    testSqlDb.exec('BEGIN TRANSACTION;');
    for (const sql of migration.statements) {
      testSqlDb.exec(sql);
    }
    testSqlDb.run(
      'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?);',
      [migration.version, migration.name, new Date().toISOString()]
    );
    testSqlDb.exec('COMMIT;');
  }
}

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => false,
  },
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
        query: <T = Record<string, unknown>>(
          sql: string,
          params?: unknown[]
        ) => Promise<T[]>;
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

vi.mock('../../core/storage/attachmentStorage', () => ({
  attachmentStorage: {
    saveFile: async (storageKey: string, file: File) => {
      const buffer = await file.arrayBuffer();
      mockAttachments.set(storageKey, {
        buffer,
        type: file.type || 'application/octet-stream',
        name: file.name,
      });
    },
    getFileBlob: async (
      storageKey: string,
      fallbackMime = 'application/octet-stream'
    ) => {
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

import { appointmentsRepository } from '../appointments/repository';
import { examsRepository } from '../exams/repository';
import { journalRepository } from '../journal/repository';
import { medicationsRepository } from '../medications/repository';
import { physicalRepository } from '../physical/repository';
import { profilesRepository } from '../profile/repository';
import { backupService } from '../settings/backupService';
import {
  DEFAULT_CLINICAL_PDF_SECTIONS,
  generateClinicalSummaryPdfBlob,
} from './clinicalPdfService';
import { clinicalRepository } from './repository';
import { calculateAgeYears, calculateBmi } from './types';

describe('Fase 2 — Ficha Clínica Completa (SQLite real via sql.js)', () => {
  beforeEach(async () => {
    mockAttachments.clear();
    await initDatabase();
  });

  it('1. Migração incremental v2 -> v3 preserva dados existentes sem perda', async () => {
    await initDatabase({ maxMigrationVersion: 2 });

    // Cria dados antes da migração v3
    const medBefore = await medicationsRepository.create({
      name: 'Losartana',
      dosage: '50 mg',
      frequency: 'Diário (1x ao dia)',
      schedules: ['08:00'],
      start_date: '2026-01-01',
      is_active: true,
    });
    await physicalRepository.createWeight({
      weight_kg: 72.4,
      recorded_at: '2026-10-01T08:00:00.000Z',
    });

    // Aplica migração v3 (003_clinical_record)
    applyPendingMigrations();

    // Verifica que os dados anteriores continuam intactos e as novas tabelas funcionam
    const medsAfter = await medicationsRepository.listMedications();
    expect(medsAfter.some((m) => m.id === medBefore.id)).toBe(true);

    const savedId = await clinicalRepository.saveIdentification({
      full_name: 'Ana Carolina Souza',
      birth_date: '1990-05-15',
      blood_type: 'O+',
      height_cm: 165,
    });
    expect(savedId.full_name).toBe('Ana Carolina Souza');
    expect(calculateAgeYears('1990-05-15', new Date('2026-12-20'))).toBe(36);
    expect(calculateBmi(72.4, 165)).toBe('26,6');
  });

  it('2. CRUD completo de diagnósticos, CID opcional, arquivamento, histórico de alterações e anexos', async () => {
    const doc = await appointmentsRepository.createDoctor({
      name: 'Dra. Helena Costa',
      specialty: 'Cardiologia',
    });

    const reportFile = new File(['laudo cardiologico'], 'laudo.pdf', {
      type: 'application/pdf',
    });

    // Cria sem exigir CID
    const created = await clinicalRepository.createCondition(
      {
        name: 'Hipertensão arterial',
        category: 'Cardiovascular',
        diagnosed_at: '2024-03-10',
        doctor_id: doc.id,
        status: 'em_investigacao',
        severity: 'moderada',
        description: 'Pressão elevada em medições residenciais.',
      },
      [reportFile]
    );
    expect(created.cid_code).toBeNull();
    expect(created.doctor_name).toBe('Dra. Helena Costa');
    expect(created.attachments).toHaveLength(1);

    // Edita adicionando CID e mudando status -> grava histórico de alterações
    await clinicalRepository.updateCondition(created.id, {
      name: 'Hipertensão arterial sistêmica',
      category: 'Cardiovascular',
      diagnosed_at: '2024-03-10',
      doctor_id: doc.id,
      status: 'controlada',
      severity: 'leve',
      cid_code: 'I10',
      cid_description: 'Hipertensão essencial',
      notes: 'Controlada com medicação diária.',
    });

    // Arquiva e restaura
    await clinicalRepository.setConditionArchived(created.id, true);
    const nonArchived = await clinicalRepository.listConditions(
      DEFAULT_PROFILE_ID,
      { includeArchived: false }
    );
    expect(nonArchived).toHaveLength(0);

    await clinicalRepository.setConditionArchived(created.id, false);
    const history = await clinicalRepository.listConditionHistory(created.id);
    expect(history.length).toBeGreaterThanOrEqual(4);
    expect(
      history.some((h) => h.change_summary.includes('Controlada'))
    ).toBe(true);

    // Exclui diagnóstico e remove anexo associado
    await clinicalRepository.deleteCondition(created.id);
    const remaining = await clinicalRepository.listConditions();
    expect(remaining).toHaveLength(0);
    expect(mockAttachments.size).toBe(0);
  });

  it('3. CRUD completo de alergias, histórico médico, histórico familiar e observações clínicas', async () => {
    // Alergias (diferenciando alergia grave de reação adversa)
    const severeAllergy = await clinicalRepository.createAllergy({
      substance: 'Penicilina',
      category: 'medicamentosa',
      reaction_type: 'Anafilaxia',
      symptoms: 'Edema de glote e urticária generalizada',
      severity: 'grave',
      identified_at: '2019-06-12',
      status: 'ativa',
    });
    const adverseReaction = await clinicalRepository.createAllergy({
      substance: 'Ibuprofeno',
      category: 'reacao_adversa',
      reaction_type: 'Efeito colateral gastrointestinal',
      symptoms: 'Azia intensa',
      severity: 'leve',
      status: 'ativa',
    });
    await clinicalRepository.updateAllergy(adverseReaction.id, {
      substance: 'Ibuprofeno',
      category: 'reacao_adversa',
      reaction_type: 'Desconforto gástrico',
      severity: 'moderada',
      status: 'ativa',
    });
    const allergies = await clinicalRepository.listAllergies();
    expect(allergies).toHaveLength(2);
    // Grave deve aparecer primeiro na ordenação
    expect(allergies[0].id).toBe(severeAllergy.id);

    // Histórico médico (internação + cirurgia + anexo)
    const loc = await appointmentsRepository.createLocation({
      name: 'Hospital São Lucas',
      type: 'hospital',
    });
    const dischargeFile = new File(['alta hospitalar'], 'alta.pdf', {
      type: 'application/pdf',
    });
    const hosp = await clinicalRepository.createMedicalHistoryEvent(
      {
        event_type: 'internacao',
        title: 'Internação por apendicite',
        start_date: '2022-08-01',
        end_date: '2022-08-04',
        location_id: loc.id,
        description: 'Cirurgia laparoscópica sem intercorrências.',
        outcome: 'Alta com recuperação completa',
      },
      [dischargeFile]
    );
    await clinicalRepository.updateMedicalHistoryEvent(hosp.id, {
      event_type: 'internacao',
      title: 'Internação por apendicite aguda',
      start_date: '2022-08-01',
      end_date: '2022-08-04',
      location_id: loc.id,
      outcome: 'Recuperação completa',
    });
    const medHistory = await clinicalRepository.listMedicalHistory();
    expect(medHistory).toHaveLength(1);
    expect(medHistory[0].location_name).toBe('Hospital São Lucas');
    expect(medHistory[0].attachments).toHaveLength(1);

    // Histórico familiar
    const fam = await clinicalRepository.createFamilyHistory({
      relationship: 'Mãe',
      condition_name: 'Diabetes tipo 2',
      onset_age: 58,
      relative_status: 'vivo',
    });
    await clinicalRepository.updateFamilyHistory(fam.id, {
      relationship: 'Mãe',
      condition_name: 'Diabetes mellitus tipo 2',
      onset_age: 57,
      relative_status: 'vivo',
    });
    expect((await clinicalRepository.listFamilyHistory())[0].onset_age).toBe(57);

    // Observações clínicas com vínculo explícito opcional ao Diário (sem misturar diário pessoal!)
    const personalDiary = await journalRepository.create({
      title: 'Diário pessoal privado',
      content: 'Anotação pessoal que não deve entrar automaticamente na ficha.',
      recorded_at: '2026-12-10T10:00:00.000Z',
      tags: [],
    });
    const exam = await examsRepository.create({
      name: 'Hemograma completo',
      status: 'resultado_disponivel',
    });
    const note = await clinicalRepository.createClinicalNote({
      title: 'Orientação pós-retorno',
      recorded_at: '2026-12-15T14:30:00.000Z',
      category: 'pos_consulta',
      content: 'Manter acompanhamento semestral e repetir exames.',
      exam_id: exam.id,
      journal_entry_id: personalDiary.id,
    });
    const notes = await clinicalRepository.listClinicalNotes();
    expect(notes).toHaveLength(1);
    expect(notes[0].exam_name).toBe('Hemograma completo');
    expect(notes[0].journal_entry_title).toBe('Diário pessoal privado');

    // Exclusões limpas
    await clinicalRepository.deleteAllergy(adverseReaction.id);
    await clinicalRepository.deleteFamilyHistory(fam.id);
    await clinicalRepository.deleteClinicalNote(note.id);
    expect(await clinicalRepository.listAllergies()).toHaveLength(1);
    expect(await clinicalRepository.listFamilyHistory()).toHaveLength(0);
    expect(await clinicalRepository.listClinicalNotes()).toHaveLength(0);
  });

  it('4. Isolamento rigoroso entre perfis + integração com medicamentos e Saúde Física + persistência após reinicialização', async () => {
    const childProfile = await profilesRepository.createProfile({
      name: 'Lucas',
      relationship_label: 'Filho',
    });

    // Dados no perfil titular
    await clinicalRepository.saveIdentification({
      profile_id: DEFAULT_PROFILE_ID,
      full_name: 'Fernanda Titular',
      blood_type: 'A+',
      height_cm: 168,
      current_weight_kg: 64.5,
    });
    await clinicalRepository.createCondition({
      profile_id: DEFAULT_PROFILE_ID,
      name: 'Enxaqueca',
      status: 'ativa',
    });
    await clinicalRepository.createAllergy({
      profile_id: DEFAULT_PROFILE_ID,
      substance: 'Sulfa',
      category: 'medicamentosa',
      severity: 'grave',
      status: 'ativa',
    });
    await medicationsRepository.create({
      profile_id: DEFAULT_PROFILE_ID,
      name: 'Propranolol',
      dosage: '40 mg',
      frequency: 'Diário (1x ao dia)',
      schedules: ['08:00'],
      start_date: '2026-01-01',
      is_active: true,
    });

    // Dados no perfil do filho
    await clinicalRepository.saveIdentification({
      profile_id: childProfile.id,
      full_name: 'Lucas Silva',
      birth_date: '2018-04-20',
      blood_type: 'O+',
      height_cm: 128,
      current_weight_kg: 26.5,
    });
    await clinicalRepository.createCondition({
      profile_id: childProfile.id,
      name: 'Asma infantil',
      status: 'controlada',
    });
    await clinicalRepository.createAllergy({
      profile_id: childProfile.id,
      substance: 'Amendoim',
      category: 'alimentar',
      severity: 'grave',
      status: 'ativa',
    });

    // Simula fechamento e reabertura real do SQLite
    const persistedBytes = testSqlDb.export();
    await initDatabase({ initialBytes: persistedBytes });

    const bundlePrimary = await clinicalRepository.getClinicalRecordBundle(
      DEFAULT_PROFILE_ID
    );
    const bundleChild = await clinicalRepository.getClinicalRecordBundle(
      childProfile.id
    );

    // Nenhum vazamento entre perfis
    expect(bundlePrimary.identification?.full_name).toBe('Fernanda Titular');
    expect(bundlePrimary.latestWeight?.weight_kg).toBe(64.5);
    expect(bundlePrimary.conditions.map((c) => c.name)).toEqual(['Enxaqueca']);
    expect(bundlePrimary.allergies.map((a) => a.substance)).toEqual(['Sulfa']);
    expect(bundlePrimary.medications.map((m) => m.name)).toEqual(['Propranolol']);

    expect(bundleChild.identification?.full_name).toBe('Lucas Silva');
    expect(bundleChild.latestWeight?.weight_kg).toBe(26.5);
    expect(bundleChild.conditions.map((c) => c.name)).toEqual(['Asma infantil']);
    expect(bundleChild.allergies.map((a) => a.substance)).toEqual(['Amendoim']);
    expect(bundleChild.medications).toHaveLength(0);
  });

  it('5. Backup v3 exporta e restaura Ficha Clínica + anexos clínicos integralmente', async () => {
    await clinicalRepository.saveIdentification({
      full_name: 'João Backup',
      blood_type: 'B-',
      height_cm: 178,
    });
    await clinicalRepository.createCondition(
      {
        name: 'Asma brônquica',
        status: 'controlada',
        cid_code: 'J45',
      },
      [new File(['espirometria ok'], 'espiro.pdf', { type: 'application/pdf' })]
    );
    await clinicalRepository.createAllergy({
      substance: 'Dipirona',
      category: 'medicamentosa',
      severity: 'grave',
      status: 'ativa',
    });

    const exportedJson = await backupService.exportAllData();
    expect(JSON.parse(exportedJson).schemaVersion).toBe(6);

    await backupService.clearAllData();
    expect(await clinicalRepository.getIdentification()).toBeNull();
    expect(await clinicalRepository.listConditions()).toHaveLength(0);

    await backupService.importAllData(exportedJson);
    const restored = await clinicalRepository.getClinicalRecordBundle();
    expect(restored.identification?.full_name).toBe('João Backup');
    expect(restored.conditions).toHaveLength(1);
    expect(restored.conditions[0].cid_code).toBe('J45');
    expect(restored.conditions[0].attachments).toHaveLength(1);
    expect(restored.allergies[0].substance).toBe('Dipirona');
  });

  it('6. Geração de PDF Resumo Clínico do Paciente com paginação, acentuação PT-BR e seleção de seções', async () => {
    await clinicalRepository.saveIdentification({
      full_name: 'João Antônio da Conceição',
      social_name: 'João Conceição',
      birth_date: '1982-11-03',
      biological_sex: 'masculino',
      blood_type: 'AB+',
      height_cm: 176,
      current_weight_kg: 81.2,
      occupation: 'Engenheiro civil',
      emergency_contact_name: 'Clara Conceição',
      emergency_contact_phone: '(11) 99999-1234',
      emergency_contact_relation: 'Esposa',
    });

    // Conteúdo extenso para forçar paginação multipágina sem cortes
    for (let i = 1; i <= 10; i += 1) {
      await clinicalRepository.createCondition({
        name: `Condição clínica número ${i} — Acompanhamento`,
        category: 'Cardiovascular',
        status: 'ativa',
        severity: 'moderada',
        description:
          'Descrição clínica detalhada com acentuação em português: avaliação periódica, pressão arterial, evolução satisfatória e orientações específicas para consulta médica.',
      });
    }
    await clinicalRepository.createAllergy({
      substance: 'Contraste iodado',
      category: 'medicamentosa',
      severity: 'grave',
      status: 'ativa',
      symptoms: 'Urticária intensa e broncoespasmo',
    });
    await clinicalRepository.createMedicalHistoryEvent({
      event_type: 'cirurgia',
      title: 'Colecistectomia videolaparoscópica',
      start_date: '2021-05-14',
      facility_name: 'Hospital Santa Clara',
      outcome: 'Alta sem intercorrências',
    });
    await clinicalRepository.createFamilyHistory({
      relationship: 'Pai',
      condition_name: 'Hipertensão arterial',
      onset_age: 52,
      relative_status: 'vivo',
    });
    await clinicalRepository.createClinicalNote({
      title: 'Resumo de orientação médica',
      recorded_at: '2026-12-18T11:00:00.000Z',
      category: 'orientacao',
      content:
        'Manter atividade física regular, revisão laboratorial semestral e levar este resumo clínico atualizado.',
    });

    const bundle = await clinicalRepository.getClinicalRecordBundle();

    // PDF completo (multipágina)
    const fullPdf = await generateClinicalSummaryPdfBlob(
      bundle,
      DEFAULT_CLINICAL_PDF_SECTIONS
    );
    expect(fullPdf.fileName).toMatch(/^resumo-clinico-.*\.pdf$/);
    expect(fullPdf.pageCount).toBeGreaterThanOrEqual(2);
    expect(fullPdf.blob.size).toBeGreaterThan(2000);

    const headerBytes = new Uint8Array(
      await fullPdf.blob.slice(0, 5).arrayBuffer()
    );
    const pdfMagic = String.fromCharCode(...headerBytes);
    expect(pdfMagic).toBe('%PDF-');

    // PDF parcial (apenas identificação + alergias)
    const partialPdf = await generateClinicalSummaryPdfBlob(bundle, {
      identification: true,
      conditions: false,
      allergies: true,
      medications: false,
      medicalHistory: false,
      familyHistory: false,
      clinicalNotes: false,
    });
    expect(partialPdf.pageCount).toBe(1);
    expect(partialPdf.blob.size).toBeLessThan(fullPdf.blob.size);
  });
});
