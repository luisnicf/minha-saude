import initSqlJs, { type Database as SqlJsDatabase, type SqlValue } from 'sql.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PROFILE_ID, MIGRATIONS } from '../../core/database/migrations';

let sqlInstance: Awaited<ReturnType<typeof initSqlJs>> | null = null;
let testSqlDb: SqlJsDatabase;
let txActive = false;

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

vi.mock('../../core/database/connection', () => {
  const queryImpl = async <T = Record<string, unknown>>(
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
    };

  return {
    db: {
    initialize: async () => undefined,
    query: queryImpl,
    readSnapshot: async <T>(
      work: (tx: { query: typeof queryImpl }) => Promise<T>
    ): Promise<T> => work({ query: queryImpl }),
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
  };
});

import { profilesRepository } from '../profile/repository';
import { documentsRepository } from './documentsRepository';
import { getNextScheduledVaccineDose } from './helpers';
import { clinicalRepository } from './repository';
import { generateClinicalSummaryPdfBlob } from './clinicalPdfService';
import { menstrualRepository } from '../specialized/menstrualRepository';
import { specializedRepository } from '../specialized/specializedRepository';

describe('Fase 3.2 — Integração entre módulos (Prontuário, PDF, Vacinas futuras e Especializados)', () => {
  beforeEach(async () => {
    await initTestDb();
  });

  it('integra vacinas, planos de saúde, ciclos e registros especializados ao ClinicalRecordBundle com isolamento por perfil', async () => {
    const otherProfile = await profilesRepository.createProfile({
      name: 'Outro Familiar',
    });

    await profilesRepository.setModuleEnabled(
      DEFAULT_PROFILE_ID,
      'saude_mulher',
      true
    );
    await profilesRepository.setModuleEnabled(
      DEFAULT_PROFILE_ID,
      'saude_idoso',
      true
    );

    const vac = await documentsRepository.createVaccine({
      profile_id: DEFAULT_PROFILE_ID,
      name: 'Febre Amarela',
      applied_at: '2026-03-01',
      dose_number: 1,
      total_doses: 1,
      next_dose_date: '2027-03-01',
    });

    const deletedVac = await documentsRepository.createVaccine({
      profile_id: DEFAULT_PROFILE_ID,
      name: 'Vacina Removida',
      applied_at: '2026-01-01',
    });
    await documentsRepository.deleteVaccine(deletedVac.id, DEFAULT_PROFILE_ID);

    await documentsRepository.createHealthPlan({
      profile_id: DEFAULT_PROFILE_ID,
      operator_name: 'Bradesco Saúde',
      membership_number: '555444333',
      plan_type: 'Nacional',
    });

    await menstrualRepository.createCycle({
      profile_id: DEFAULT_PROFILE_ID,
      start_date: '2026-04-01',
      end_date: '2026-04-05',
      flow_intensity: 'moderado',
    });

    await specializedRepository.createRecord({
      profile_id: DEFAULT_PROFILE_ID,
      module_key: 'saude_idoso',
      record_type: 'cuidador',
      title: 'Cuidadora Maria',
      recorded_at: '2026-04-10',
      value_primary: '(11) 99999-0000',
    });

    const primaryBundle =
      await clinicalRepository.getClinicalRecordBundle(DEFAULT_PROFILE_ID);
    const otherBundle =
      await clinicalRepository.getClinicalRecordBundle(otherProfile.id);

    expect(primaryBundle.vaccines).toHaveLength(1);
    expect(primaryBundle.vaccines?.[0].id).toBe(vac.id);
    expect(primaryBundle.healthPlans).toHaveLength(1);
    expect(primaryBundle.menstrualCycles).toHaveLength(1);
    expect(primaryBundle.specializedRecords).toHaveLength(1);
    expect(primaryBundle.enabledModuleKeys).toContain('saude_mulher');
    expect(primaryBundle.lastUpdatedAt).not.toBeNull();

    // Isolamento rigoroso: outro perfil não recebe nenhum registro do titular
    expect(otherBundle.vaccines).toHaveLength(0);
    expect(otherBundle.healthPlans).toHaveLength(0);
    expect(otherBundle.menstrualCycles).toHaveLength(0);
    expect(otherBundle.specializedRecords).toHaveLength(0);

    // PDF gera corretamente tanto com dados completos quanto sem dados da Fase 2
    const fullPdf = await generateClinicalSummaryPdfBlob(primaryBundle);
    expect(fullPdf.blob.size).toBeGreaterThan(0);
    expect(fullPdf.pageCount).toBeGreaterThanOrEqual(1);

    const emptyPdf = await generateClinicalSummaryPdfBlob(otherBundle);
    expect(emptyPdf.blob.size).toBeGreaterThan(0);
    expect(emptyPdf.pageCount).toBeGreaterThanOrEqual(1);
  });

  it('seleciona apenas a próxima dose de vacina futura mais próxima e ignora datas passadas ou excluídas', async () => {
    const past = await documentsRepository.createVaccine({
      profile_id: DEFAULT_PROFILE_ID,
      name: 'Vacina Passada',
      applied_at: '2025-01-01',
      next_dose_date: '2026-01-10',
    });
    const farFuture = await documentsRepository.createVaccine({
      profile_id: DEFAULT_PROFILE_ID,
      name: 'Vacina Distante',
      applied_at: '2026-05-01',
      next_dose_date: '2027-08-15',
    });
    const nearFuture = await documentsRepository.createVaccine({
      profile_id: DEFAULT_PROFILE_ID,
      name: 'Hepatite B',
      applied_at: '2026-05-01',
      dose_number: 1,
      total_doses: 3,
      next_dose_date: '2026-07-01',
    });

    const selected = getNextScheduledVaccineDose(
      [past, farFuture, nearFuture],
      '2026-06-01'
    );
    expect(selected?.id).toBe(nearFuture.id);

    // Sem doses futuras -> retorna null
    expect(getNextScheduledVaccineDose([past], '2026-06-01')).toBeNull();
    expect(getNextScheduledVaccineDose([], '2026-06-01')).toBeNull();
  });
});
