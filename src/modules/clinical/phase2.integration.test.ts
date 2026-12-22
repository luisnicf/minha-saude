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
import {
  computeMenstrualEstimates,
  menstrualRepository,
} from '../specialized/menstrualRepository';
import { specializedRepository } from '../specialized/specializedRepository';

describe('Fase 2 — Migração v5, Documentos (Vacinas e Plano de Saúde) e Módulos Especializados', () => {
  beforeEach(async () => {
    await initTestDb();
  });

  it('persiste vacinas e planos de saúde com isolamento estrito por perfil', async () => {
    const secondProfile = await profilesRepository.createProfile({
      name: 'Dependente Teste',
      relationship_label: 'Filho(a)',
    });

    const vaccine = await documentsRepository.createVaccine({
      profile_id: DEFAULT_PROFILE_ID,
      name: 'Influenza',
      applied_at: '2026-04-10',
      dose_number: 1,
      total_doses: 1,
      manufacturer: 'Butantan',
      location_name: 'UBS Centro',
      lot_number: 'L1234',
      next_dose_date: '2027-04-10',
    });

    const plan = await documentsRepository.createHealthPlan({
      profile_id: DEFAULT_PROFILE_ID,
      operator_name: 'Unimed',
      membership_number: '001234567890',
      plan_type: 'Nacional Apartamento',
      holder_name: 'Paciente Titular',
      support_phone: '0800 123 4567',
    });

    const primaryVaccines = await documentsRepository.listVaccines(DEFAULT_PROFILE_ID);
    const secondVaccines = await documentsRepository.listVaccines(secondProfile.id);
    expect(primaryVaccines).toHaveLength(1);
    expect(primaryVaccines[0].name).toBe('Influenza');
    expect(secondVaccines).toHaveLength(0);

    const primaryPlans = await documentsRepository.listHealthPlans(DEFAULT_PROFILE_ID);
    const secondPlans = await documentsRepository.listHealthPlans(secondProfile.id);
    expect(primaryPlans).toHaveLength(1);
    expect(primaryPlans[0].operator_name).toBe('Unimed');
    expect(secondPlans).toHaveLength(0);

    await documentsRepository.updateVaccine(vaccine.id, {
      profile_id: DEFAULT_PROFILE_ID,
      name: 'Influenza Tetravalente',
      applied_at: '2026-04-10',
    });
    const updated = await documentsRepository.listVaccines(DEFAULT_PROFILE_ID);
    expect(updated[0].name).toBe('Influenza Tetravalente');

    await documentsRepository.deleteVaccine(vaccine.id, DEFAULT_PROFILE_ID);
    await documentsRepository.deleteHealthPlan(plan.id, DEFAULT_PROFILE_ID);
    expect(await documentsRepository.listVaccines(DEFAULT_PROFILE_ID)).toHaveLength(0);
    expect(await documentsRepository.listHealthPlans(DEFAULT_PROFILE_ID)).toHaveLength(0);
  });

  it('registra ciclos menstruais e calcula estimativas informativas de ciclo e janela fértil', async () => {
    await menstrualRepository.createCycle({
      profile_id: DEFAULT_PROFILE_ID,
      start_date: '2026-01-01',
      end_date: '2026-01-05',
      flow_intensity: 'moderado',
      cramps_level: 'leve',
      physical_symptoms: ['Inchaço'],
      emotional_symptoms: ['Sensibilidade emocional'],
    });
    await menstrualRepository.createCycle({
      profile_id: DEFAULT_PROFILE_ID,
      start_date: '2026-01-29',
      end_date: '2026-02-02',
      flow_intensity: 'moderado',
    });
    await menstrualRepository.createCycle({
      profile_id: DEFAULT_PROFILE_ID,
      start_date: '2026-02-28',
      end_date: '2026-03-04',
      flow_intensity: 'intenso',
    });

    const cycles = await menstrualRepository.listCycles(DEFAULT_PROFILE_ID);
    expect(cycles).toHaveLength(3);

    const estimates = computeMenstrualEstimates(cycles);
    expect(estimates.averageCycleLength).toBe(29);
    expect(estimates.averageFlowDays).toBe(5);
    expect(estimates.cycleVariationDays).toBe(2);
    expect(estimates.nextPeriodEstimate).toBe('2026-03-29');
    expect(estimates.ovulationEstimate).toBe('2026-03-15');
    expect(estimates.fertileWindowStart).toBe('2026-03-10');
    expect(estimates.fertileWindowEnd).toBe('2026-03-16');
  });

  it('persiste, edita (preservando ID, profile_id e created_at) e exclui registros especializados com isolamento por perfil', async () => {
    const secondProfile = await profilesRepository.createProfile({
      name: 'Outro Perfil',
    });

    const rec = await specializedRepository.createRecord({
      profile_id: DEFAULT_PROFILE_ID,
      module_key: 'saude_idoso',
      record_type: 'queda',
      title: 'Escorregão leve no quintal',
      recorded_at: '2026-05-01',
      value_primary: 'Sem lesão',
      notes: 'Revisar tapetes',
    });

    // Impede edição a partir de outro perfil
    await expect(
      specializedRepository.updateRecord(rec.id, {
        profile_id: secondProfile.id,
        record_type: 'queda',
        title: 'Tentativa indevida',
        recorded_at: '2026-05-01',
      })
    ).rejects.toThrow(/não encontrado/i);

    // Edita no perfil dono preservando ID, profile_id e created_at
    await specializedRepository.updateRecord(rec.id, {
      profile_id: DEFAULT_PROFILE_ID,
      record_type: 'mobilidade',
      title: 'Escorregão leve — avaliado na fisioterapia',
      recorded_at: '2026-05-02',
      value_primary: 'Sem lesão, equilíbrio normal',
      notes: 'Tapetes removidos',
    });

    const elderList = await specializedRepository.listRecords('saude_idoso', DEFAULT_PROFILE_ID);
    const childList = await specializedRepository.listRecords('saude_infantil', DEFAULT_PROFILE_ID);
    expect(elderList).toHaveLength(1);
    expect(elderList[0].id).toBe(rec.id);
    expect(elderList[0].profile_id).toBe(DEFAULT_PROFILE_ID);
    expect(elderList[0].created_at).toBe(rec.created_at);
    expect(elderList[0].record_type).toBe('mobilidade');
    expect(elderList[0].title).toBe('Escorregão leve — avaliado na fisioterapia');
    expect(childList).toHaveLength(0);

    await specializedRepository.deleteRecord(rec.id, DEFAULT_PROFILE_ID);
    expect(
      await specializedRepository.listRecords('saude_idoso', DEFAULT_PROFILE_ID)
    ).toHaveLength(0);
  });
});
