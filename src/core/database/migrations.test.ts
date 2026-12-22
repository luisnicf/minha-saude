import initSqlJs, { type Database as SqlJsDatabase } from 'sql.js';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE_ID, MIGRATIONS } from './migrations';

let testDb: SqlJsDatabase;
let sqlPromise: ReturnType<typeof initSqlJs> | null = null;

function runMigrationStatements(version: number): void {
  const migration = MIGRATIONS.find((entry) => entry.version === version);
  if (!migration) throw new Error(`Migration ${version} não encontrada.`);
  for (const statement of migration.statements) testDb.exec(statement);
}

function insertMedication(id: string, name: string, dosage: string, frequency: string): void {
  testDb.run(
    `INSERT INTO medications (
      id, profile_id, name, dosage, frequency, schedules, start_date,
      created_at, updated_at, deleted_at
    ) VALUES (?, ?, ?, ?, ?, '[]', '2026-01-01', '2026-01-01', '2026-01-01', ?);`,
    [id, DEFAULT_PROFILE_ID, name, dosage, frequency, '2026-01-02']
  );
}

function insertDose(id: string, medicationId: string): void {
  testDb.run(
    `INSERT INTO medication_logs (
      id, profile_id, medication_id, scheduled_for, status, created_at, updated_at
    ) VALUES (?, ?, ?, '2026-01-01T08:00:00', 'tomado', '2026-01-01', '2026-01-01');`,
    [id, DEFAULT_PROFILE_ID, medicationId]
  );
}

function querySnapshots(id: string): Record<string, unknown> {
  const statement = testDb.prepare(
    `SELECT medication_name_snapshot, medication_dosage_snapshot,
            medication_frequency_snapshot
     FROM medication_logs WHERE id = ?;`
  );
  statement.bind([id]);
  if (!statement.step()) {
    statement.free();
    throw new Error(`Dose ${id} não encontrada.`);
  }
  const row = statement.getAsObject();
  statement.free();
  return row;
}

beforeEach(async () => {
  sqlPromise ??= initSqlJs();
  const SQL = await sqlPromise;
  testDb?.close();
  testDb = new SQL.Database();
  testDb.exec('PRAGMA foreign_keys = ON;');
  testDb.exec(`
    CREATE TABLE schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);
  for (const migration of MIGRATIONS.filter((entry) => entry.version < 6)) {
    runMigrationStatements(migration.version);
    testDb.run(
      'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?);',
      [migration.version, migration.name, '2026-01-01']
    );
  }
});

describe('Migration v6 — snapshots históricos de doses', () => {
  it('não infere snapshots históricos da prescrição atual, mesmo após edição e soft-delete', () => {
    insertMedication('med-soft-deleted', 'Medicamento antigo', '10 mg', 'Diário');
    insertDose('dose-old', 'med-soft-deleted');
    testDb.run(
      `UPDATE medications
       SET name = 'Medicamento atual', dosage = '20 mg', frequency = 'A cada 12 horas'
       WHERE id = 'med-soft-deleted';`
    );

    runMigrationStatements(6);

    expect(querySnapshots('dose-old')).toEqual({
      medication_name_snapshot: null,
      medication_dosage_snapshot: null,
      medication_frequency_snapshot: null,
    });
  });

  it('mantém snapshots ausentes como nulos quando o dado histórico não existe', () => {
    insertMedication('med-incomplete', 'Nome disponível', '', '');
    insertDose('dose-incomplete', 'med-incomplete');
    runMigrationStatements(6);

    expect(querySnapshots('dose-incomplete')).toEqual({
      medication_name_snapshot: null,
      medication_dosage_snapshot: null,
      medication_frequency_snapshot: null,
    });
  });
});
