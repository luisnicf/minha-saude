import initSqlJs, { type Database as SqlJsDatabase, type SqlValue } from 'sql.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PROFILE_ID, MIGRATIONS } from '../core/database/migrations';

let sqlInstance: Awaited<ReturnType<typeof initSqlJs>> | null = null;
let testSqlDb: SqlJsDatabase;
let txActive = false;
/** Injeção de falhas de escrita para simular erros de persistência. */
let failRunWhen: ((sql: string, params: unknown[]) => boolean) | null = null;

function sanitize(params: unknown[]): SqlValue[] {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p as SqlValue;
  });
}

async function resetDb() {
  if (!sqlInstance) {
    sqlInstance = await initSqlJs({
      locateFile: () => 'node_modules/sql.js/dist/sql-wasm.wasm',
    });
  }
  if (testSqlDb) testSqlDb.close();
  testSqlDb = new sqlInstance.Database();
  txActive = false;
  failRunWhen = null;
  testSqlDb.exec('PRAGMA foreign_keys = ON;');
  testSqlDb.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL);'
  );
  for (const migration of MIGRATIONS) {
    testSqlDb.exec('BEGIN TRANSACTION;');
    for (const stmt of migration.statements) testSqlDb.exec(stmt);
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
    checkPermissions: vi.fn(async () => ({ display: 'denied' })),
    requestPermissions: vi.fn(async () => ({ display: 'denied' })),
    getPending: vi.fn(async () => ({ notifications: [] })),
    schedule: vi.fn(async () => ({ notifications: [] })),
    cancel: vi.fn(async () => undefined),
  },
}));

vi.mock('../core/database/connection', () => {
  const query = async <T = Record<string, unknown>>(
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
  const run = async (sql: string, params: unknown[] = []): Promise<void> => {
    if (failRunWhen?.(sql, params)) {
      throw new Error('Falha de escrita injetada pelo teste');
    }
    testSqlDb.run(sql, sanitize(params));
  };
  return {
    db: {
      initialize: async () => undefined,
      query,
      run,
      transaction: async (
        work: (tx: {
          query: typeof query;
          run: typeof run;
          exec: (sql: string) => Promise<void>;
        }) => Promise<void>
      ): Promise<void> => {
        const tx = {
          query,
          run,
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
      execInTransaction: async (sql: string) => {
        testSqlDb.exec(sql);
      },
    },
  };
});

import { db } from '../core/database/connection';
import {
  PBKDF2_MAX_ITERATIONS,
  PBKDF2_MIN_ITERATIONS,
  appLockService,
  derivePbkdf2Hash,
  parseStoredPbkdf2Hash,
} from '../core/security/appLockService';
import {
  BACKUP_PBKDF2_MAX_ITERATIONS,
  BACKUP_PBKDF2_MIN_ITERATIONS,
  decryptBackupPayload,
  encryptBackupPayload,
} from '../core/security/backupCrypto';
import { appointmentsRepository } from '../modules/appointments/repository';
import { journalRepository } from '../modules/journal/repository';
import { medicationsRepository } from '../modules/medications/repository';
import { moodRepository } from '../modules/mood/repository';
import { physicalRepository } from '../modules/physical/repository';
import { profilesRepository } from '../modules/profile/repository';
import { sleepRepository } from '../modules/sleep/repository';
import { RecordNotFoundForProfileError } from '../shared/utils/profileScope';

const A = DEFAULT_PROFILE_ID;
let B = '';

async function rowOf(table: string, id: string) {
  const rows = await db.query<Record<string, unknown>>(
    `SELECT * FROM ${table} WHERE id = ?;`,
    [id]
  );
  return rows[0];
}

const moodPayload = (mood: 'bem' = 'bem') => ({
  recorded_at: '2026-05-01T10:00:00.000Z',
  mood,
  energy: 3,
  anxiety: 1,
  irritability: 1,
  thoughts: 'normais' as const,
  impulsivity: 1,
  tags: [] as string[],
});

interface Case {
  name: string;
  table: string;
  column: string;
  create: (profile: string) => Promise<string>;
  get: (id: string, profile?: string) => Promise<unknown>;
  update: (id: string, profile?: string) => Promise<unknown>;
  remove: (id: string, profile?: string) => Promise<unknown>;
}

const cases: Case[] = [
  {
    name: 'humor',
    table: 'mood_entries',
    column: 'notes',
    create: async (p) =>
      (await moodRepository.create({ ...moodPayload(), notes: 'original', profile_id: p })).id,
    get: (id, p) => moodRepository.getById(id, p),
    update: (id, p) =>
      moodRepository.update(id, { ...moodPayload(), notes: 'ADULTERADO' }, p),
    remove: (id, p) => moodRepository.delete(id, p),
  },
  {
    name: 'sono',
    table: 'sleep_entries',
    column: 'notes',
    create: async (p) =>
      (
        await sleepRepository.create({
          sleep_start: '2026-05-01T22:00:00.000Z',
          sleep_end: '2026-05-02T06:00:00.000Z',
          duration_minutes: 480,
          quality: 4,
          awakenings_count: 0,
          notes: 'original',
          profile_id: p,
        })
      ).id,
    get: (id, p) => sleepRepository.getById(id, p),
    update: (id, p) =>
      sleepRepository.update(
        id,
        {
          sleep_start: '2026-05-01T22:00:00.000Z',
          sleep_end: '2026-05-02T06:00:00.000Z',
          duration_minutes: 480,
          quality: 4,
          awakenings_count: 0,
          notes: 'ADULTERADO',
        },
        p
      ),
    remove: (id, p) => sleepRepository.delete(id, p),
  },
  {
    name: 'diário',
    table: 'journal_entries',
    column: 'content',
    create: async (p) =>
      (
        await journalRepository.create({
          title: 'Dia',
          content: 'original',
          recorded_at: '2026-05-01T10:00:00.000Z',
          tags: [],
          profile_id: p,
        })
      ).id,
    get: (id, p) => journalRepository.getById(id, p),
    update: (id, p) =>
      journalRepository.update(
        id,
        {
          title: 'Dia',
          content: 'ADULTERADO',
          recorded_at: '2026-05-01T10:00:00.000Z',
          tags: [],
        },
        p
      ),
    remove: (id, p) => journalRepository.delete(id, p),
  },
  {
    name: 'peso',
    table: 'weight_entries',
    column: 'notes',
    create: async (p) =>
      (
        await physicalRepository.createWeight({
          weight_kg: 70,
          recorded_at: '2026-05-01T10:00:00.000Z',
          notes: 'original',
          profile_id: p,
        })
      ).id,
    get: (id, p) => physicalRepository.getWeightById(id, p),
    update: (id, p) =>
      physicalRepository.updateWeight(
        id,
        { weight_kg: 99, recorded_at: '2026-05-01T10:00:00.000Z', notes: 'ADULTERADO' },
        p
      ),
    remove: (id, p) => physicalRepository.deleteWeight(id, p),
  },
  {
    name: 'pressão arterial',
    table: 'blood_pressure_entries',
    column: 'notes',
    create: async (p) =>
      (
        await physicalRepository.createBloodPressure({
          systolic: 120,
          diastolic: 80,
          recorded_at: '2026-05-01T10:00:00.000Z',
          notes: 'original',
          profile_id: p,
        })
      ).id,
    get: (id, p) => physicalRepository.getBloodPressureById(id, p),
    update: (id, p) =>
      physicalRepository.updateBloodPressure(
        id,
        { systolic: 200, diastolic: 120, recorded_at: '2026-05-01T10:00:00.000Z', notes: 'ADULTERADO' },
        p
      ),
    remove: (id, p) => physicalRepository.deleteBloodPressure(id, p),
  },
  {
    name: 'frequência cardíaca',
    table: 'heart_rate_entries',
    column: 'notes',
    create: async (p) =>
      (
        await physicalRepository.createHeartRate({
          bpm: 70,
          recorded_at: '2026-05-01T10:00:00.000Z',
          notes: 'original',
          profile_id: p,
        })
      ).id,
    get: (id, p) => physicalRepository.getHeartRateById(id, p),
    update: (id, p) =>
      physicalRepository.updateHeartRate(
        id,
        { bpm: 190, recorded_at: '2026-05-01T10:00:00.000Z', notes: 'ADULTERADO' },
        p
      ),
    remove: (id, p) => physicalRepository.deleteHeartRate(id, p),
  },
  {
    name: 'medicamentos',
    table: 'medications',
    column: 'notes',
    create: async (p) =>
      (
        await medicationsRepository.create({
          name: 'Losartana',
          dosage: '50 mg',
          frequency: '1x ao dia',
          schedules: ['08:00'],
          start_date: '2026-05-01',
          is_active: true,
          notes: 'original',
          profile_id: p,
        })
      ).id,
    get: (id, p) => medicationsRepository.getById(id, p),
    update: (id, p) =>
      medicationsRepository.update(
        id,
        {
          name: 'Losartana',
          dosage: '500 mg',
          frequency: '1x ao dia',
          schedules: ['08:00'],
          start_date: '2026-05-01',
          is_active: true,
          notes: 'ADULTERADO',
        },
        p
      ),
    remove: (id, p) => medicationsRepository.delete(id, p),
  },
  {
    name: 'consultas',
    table: 'appointments',
    column: 'notes',
    create: async (p) =>
      (
        await appointmentsRepository.createAppointment({
          title: 'Cardiologia',
          date_time: '2026-12-25T14:00:00.000Z',
          notes: 'original',
          profile_id: p,
        })
      ).id,
    get: (id, p) => appointmentsRepository.getAppointmentById(id, p),
    update: (id, p) =>
      appointmentsRepository.updateAppointment(
        id,
        {
          title: 'Cardiologia',
          date_time: '2026-12-25T14:00:00.000Z',
          status: 'agendada',
          notes: 'ADULTERADO',
        },
        p
      ),
    remove: (id, p) => appointmentsRepository.deleteAppointment(id, p),
  },
];

describe('Fase 4.1 — Isolamento entre perfis nos repositórios (A1)', () => {
  beforeEach(async () => {
    await resetDb();
    const second = await profilesRepository.createProfile({ name: 'Perfil B' });
    B = second.id;
    await profilesRepository.setActiveProfileId(A);
  });

  afterEach(() => {
    testSqlDb?.close();
  });

  for (const c of cases) {
    describe(c.name, () => {
      it('perfil B não lê, não edita e não exclui registro do perfil A', async () => {
        const id = await c.create(A);

        expect(await c.get(id, A)).toBeTruthy();
        expect(await c.get(id, B)).toBeNull();

        await expect(c.update(id, B)).rejects.toBeInstanceOf(
          RecordNotFoundForProfileError
        );
        await expect(c.remove(id, B)).rejects.toBeInstanceOf(
          RecordNotFoundForProfileError
        );

        const row = await rowOf(c.table, id);
        expect(row.profile_id).toBe(A);
        expect(row[c.column]).toBe('original');
        expect(row.deleted_at ?? null).toBeNull();
      });

      it('a validação ocorre no repositório mesmo sem informar o perfil (usa o perfil ativo)', async () => {
        const id = await c.create(A);
        await profilesRepository.setActiveProfileId(B);

        expect(await c.get(id)).toBeNull();
        await expect(c.update(id)).rejects.toBeInstanceOf(RecordNotFoundForProfileError);
        await expect(c.remove(id)).rejects.toBeInstanceOf(RecordNotFoundForProfileError);
        expect((await rowOf(c.table, id))[c.column]).toBe('original');

        await profilesRepository.setActiveProfileId(A);
        expect(await c.get(id)).toBeTruthy();
      });

      it('registro excluído não é retornado nem pode ser editado/excluído novamente', async () => {
        const id = await c.create(A);
        await c.remove(id, A);

        expect(await c.get(id, A)).toBeNull();
        expect((await rowOf(c.table, id)).deleted_at).toBeTruthy(); // soft delete preservado
        await expect(c.update(id, A)).rejects.toBeInstanceOf(RecordNotFoundForProfileError);
        await expect(c.remove(id, A)).rejects.toBeInstanceOf(RecordNotFoundForProfileError);
      });

      it('troca de perfil durante operação assíncrona não provoca gravação cruzada', async () => {
        const idA = await c.create(A);
        const idB = await c.create(B);

        // A operação do formulário captura o perfil A; o perfil ativo muda no meio.
        const pending = c.update(idA, A);
        await profilesRepository.setActiveProfileId(B);
        await pending;

        expect((await rowOf(c.table, idA))[c.column]).toBe('ADULTERADO'); // pertence ao A, editado como A
        expect((await rowOf(c.table, idB))[c.column]).toBe('original'); // B intacto
        expect((await rowOf(c.table, idA)).profile_id).toBe(A);

        // O formulário antigo (perfil A) não consegue tocar no registro do B.
        await expect(c.update(idB, A)).rejects.toBeInstanceOf(RecordNotFoundForProfileError);
        expect((await rowOf(c.table, idB))[c.column]).toBe('original');
      });

      it('criação com perfil explícito pertence ao perfil correto mesmo com outro ativo', async () => {
        await profilesRepository.setActiveProfileId(B);
        const id = await c.create(A);
        expect((await rowOf(c.table, id)).profile_id).toBe(A);
      });
    });
  }

  it('medicamentos: registrar dose de medicamento de outro perfil é rejeitado (sem log gravado)', async () => {
    const med = await medicationsRepository.create({
      name: 'Insulina',
      dosage: '10 UI',
      frequency: '1x ao dia',
      schedules: ['07:00'],
      start_date: '2026-05-01',
      is_active: true,
      profile_id: A,
    });

    await expect(
      medicationsRepository.logDose({
        medication: med,
        scheduled_for: '2026-05-02T07:00:00.000Z',
        status: 'tomado',
        profile_id: B,
      })
    ).rejects.toBeInstanceOf(RecordNotFoundForProfileError);
    await expect(
      medicationsRepository.logSosDose({
        medication: med,
        taken_at: '2026-05-02T07:00:00.000Z',
        profile_id: B,
      })
    ).rejects.toBeInstanceOf(RecordNotFoundForProfileError);

    const logs = await db.query('SELECT id FROM medication_logs;');
    expect(logs).toHaveLength(0);

    await medicationsRepository.logDose({
      medication: med,
      scheduled_for: '2026-05-02T07:00:00.000Z',
      status: 'tomado',
      profile_id: A,
    });
    expect(await db.query('SELECT id FROM medication_logs;')).toHaveLength(1);
  });

  it('consultas: médico, local e atendimento de origem de outro perfil não podem ser vinculados', async () => {
    const doctorA = await appointmentsRepository.createDoctor({ name: 'Dra. A', profile_id: A });
    const locationA = await appointmentsRepository.createLocation({
      name: 'Clínica A',
      type: 'clinica',
      profile_id: A,
    });
    const parentA = await appointmentsRepository.createAppointment({
      title: 'Origem A',
      date_time: '2026-12-01T10:00:00.000Z',
      profile_id: A,
    });

    await expect(
      appointmentsRepository.createAppointment({
        title: 'Cruzada',
        doctor_id: doctorA.id,
        date_time: '2026-12-02T10:00:00.000Z',
        profile_id: B,
      })
    ).rejects.toBeInstanceOf(RecordNotFoundForProfileError);
    await expect(
      appointmentsRepository.createAppointment({
        title: 'Cruzada',
        location_id: locationA.id,
        date_time: '2026-12-02T10:00:00.000Z',
        profile_id: B,
      })
    ).rejects.toBeInstanceOf(RecordNotFoundForProfileError);
    await expect(
      appointmentsRepository.createAppointment({
        title: 'Cruzada',
        parent_appointment_id: parentA.id,
        date_time: '2026-12-02T10:00:00.000Z',
        profile_id: B,
      })
    ).rejects.toBeInstanceOf(RecordNotFoundForProfileError);

    expect(
      (await db.query('SELECT id FROM appointments WHERE profile_id = ?;', [B]))
    ).toHaveLength(0);
  });

  it('cadastros (médicos/locais) e status de consulta também são isolados por perfil', async () => {
    const doctorA = await appointmentsRepository.createDoctor({ name: 'Dra. A', profile_id: A });
    const locationA = await appointmentsRepository.createLocation({
      name: 'Local A',
      type: 'clinica',
      profile_id: A,
    });
    const apptA = await appointmentsRepository.createAppointment({
      title: 'Consulta A',
      date_time: '2026-12-02T10:00:00.000Z',
      profile_id: A,
    });

    await expect(
      appointmentsRepository.updateDoctor(doctorA.id, { name: 'Hack' }, B)
    ).rejects.toBeInstanceOf(RecordNotFoundForProfileError);
    await expect(appointmentsRepository.deleteDoctor(doctorA.id, B)).rejects.toBeInstanceOf(
      RecordNotFoundForProfileError
    );
    await expect(
      appointmentsRepository.updateLocation(locationA.id, { name: 'Hack', type: 'clinica' }, B)
    ).rejects.toBeInstanceOf(RecordNotFoundForProfileError);
    await expect(appointmentsRepository.deleteLocation(locationA.id, B)).rejects.toBeInstanceOf(
      RecordNotFoundForProfileError
    );
    await expect(
      appointmentsRepository.updateStatus(apptA.id, 'cancelada', B)
    ).rejects.toBeInstanceOf(RecordNotFoundForProfileError);
    await expect(appointmentsRepository.softDeleteAppointment(apptA.id, B)).rejects.toBeInstanceOf(
      RecordNotFoundForProfileError
    );

    expect((await rowOf('doctors', doctorA.id)).name).toBe('Dra. A');
    expect((await rowOf('locations', locationA.id)).name).toBe('Local A');
    expect((await rowOf('appointments', apptA.id)).status).toBe('agendada');
    expect((await rowOf('appointments', apptA.id)).deleted_at ?? null).toBeNull();
  });

  it('medicamentos: alternar ativo de outro perfil é rejeitado', async () => {
    const med = await medicationsRepository.create({
      name: 'X',
      dosage: '1',
      frequency: '1x ao dia',
      schedules: ['08:00'],
      start_date: '2026-05-01',
      is_active: true,
      profile_id: A,
    });

    await expect(medicationsRepository.toggleActive(med.id, false, B)).rejects.toBeInstanceOf(
      RecordNotFoundForProfileError
    );
    expect((await rowOf('medications', med.id)).is_active).toBe(1);
  });

  it('medicamentos: create e update rejeitam dados de domínio inválidos', async () => {
    const invalidMedication = {
      name: '',
      dosage: '1 comprimido',
      frequency: '1x ao dia',
      schedules: ['08:00'],
      start_date: '2026-05-01',
      is_active: true,
      profile_id: A,
    };
    await expect(
      medicationsRepository.create(invalidMedication)
    ).rejects.toThrow('Informe o nome do medicamento.');

    const medication = await medicationsRepository.create({
      ...invalidMedication,
      name: 'Losartana',
    });
    await expect(
      medicationsRepository.update(
        medication.id,
        {
          name: 'Losartana',
          dosage: '1 comprimido',
          frequency: '1x ao dia',
          schedules: ['25:00'],
          start_date: '2026-05-01',
          is_active: true,
        },
        A
      )
    ).rejects.toThrow('Informe horários válidos no formato HH:MM.');
    expect((await medicationsRepository.getById(medication.id, A))?.name).toBe(
      'Losartana'
    );
  });

  it('diário rejeita humor de outro perfil na criação e na edição', async () => {
    const mood = await moodRepository.create({
      recorded_at: '2026-05-01T10:00:00.000Z',
      mood: 'bem',
      energy: 3,
      anxiety: 1,
      irritability: 1,
      thoughts: 'normais',
      impulsivity: 1,
      tags: [],
      profile_id: A,
    });

    await expect(
      journalRepository.create({
        title: 'Perfil B',
        content: 'Registro do perfil B',
        recorded_at: '2026-05-01T10:00:00.000Z',
        tags: [],
        mood_entry_id: mood.id,
        profile_id: B,
      })
    ).rejects.toBeInstanceOf(RecordNotFoundForProfileError);

    const journal = await journalRepository.create({
      title: 'Perfil B',
      content: 'Registro do perfil B',
      recorded_at: '2026-05-01T10:00:00.000Z',
      tags: [],
      profile_id: B,
    });
    await expect(
      journalRepository.update(
        journal.id,
        {
          title: 'Perfil B',
          content: 'Registro do perfil B',
          recorded_at: '2026-05-01T10:00:00.000Z',
          tags: [],
          mood_entry_id: mood.id,
        },
        B
      )
    ).rejects.toBeInstanceOf(RecordNotFoundForProfileError);
    expect((await rowOf('journal_entries', journal.id)).mood_entry_id).toBeNull();
  });

  it('diário não exibe humor vinculado de outro perfil', async () => {
    const mood = await moodRepository.create({
      recorded_at: '2026-05-01T10:00:00.000Z',
      mood: 'bem',
      energy: 3,
      anxiety: 1,
      irritability: 1,
      thoughts: 'normais',
      impulsivity: 1,
      tags: [],
      profile_id: A,
    });
    const journal = await journalRepository.create({
      title: 'Perfil B',
      content: 'Registro do perfil B',
      recorded_at: '2026-05-01T10:00:00.000Z',
      tags: [],
      profile_id: B,
    });
    await db.run(
      'UPDATE journal_entries SET mood_entry_id = ? WHERE id = ?;',
      [mood.id, journal.id]
    );

    expect((await journalRepository.listEntries(B))[0].mood_label).toBeNull();
    expect((await journalRepository.getById(journal.id, B))?.mood_label).toBeNull();
  });

  it('medicamentos não exibe médico de outro perfil', async () => {
    const doctor = await appointmentsRepository.createDoctor({
      name: 'Médico do perfil A',
      profile_id: A,
    });
    const medication = await medicationsRepository.create({
      name: 'Medicamento do perfil B',
      dosage: '1 comprimido',
      frequency: '1x ao dia',
      schedules: ['08:00'],
      start_date: '2026-05-01',
      is_active: true,
      profile_id: B,
    });
    await db.run('UPDATE medications SET doctor_id = ? WHERE id = ?;', [
      doctor.id,
      medication.id,
    ]);

    expect((await medicationsRepository.listMedications(B))[0].doctor_name).toBeNull();
    expect((await medicationsRepository.getById(medication.id, B))?.doctor_name).toBeNull();
  });

  it('medicamentos preserva o nome do profissional excluído no histórico', async () => {
    const doctor = await appointmentsRepository.createDoctor({
      name: 'Profissional histórico',
      profile_id: B,
    });
    const medication = await medicationsRepository.create({
      name: 'Medicamento com profissional',
      dosage: '10 mg',
      frequency: '1x ao dia',
      schedules: ['08:00'],
      start_date: '2026-05-01',
      doctor_id: doctor.id,
      is_active: true,
      profile_id: B,
    });
    await appointmentsRepository.deleteDoctor(doctor.id, B);

    expect(await appointmentsRepository.listDoctors(B)).toHaveLength(0);
    expect(await medicationsRepository.listMedications(B)).toMatchObject([
      {
        id: medication.id,
        doctor_id: doctor.id,
        doctor_name: 'Profissional histórico',
      },
    ]);
  });

  it('histórico não exibe medicamento pertencente a outro perfil', async () => {
    const medication = await medicationsRepository.create({
      name: 'Medicamento do perfil A',
      dosage: '1 comprimido',
      frequency: '1x ao dia',
      schedules: ['08:00'],
      start_date: '2026-05-01',
      is_active: true,
      profile_id: A,
    });

    await medicationsRepository.logDose({
      medication,
      scheduled_for: '2026-05-02T08:00:00.000Z',
      status: 'tomado',
      profile_id: A,
    });
    await db.run(
      `INSERT INTO medication_logs (
        id, profile_id, medication_id, scheduled_for, taken_at, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        'cross-profile-medication-log',
        B,
        medication.id,
        '2026-05-02T08:00:00.000Z',
        '2026-05-02T08:00:00.000Z',
        'tomado',
        '2026-05-02T08:00:00.000Z',
        '2026-05-02T08:00:00.000Z',
      ]
    );

    expect(await medicationsRepository.listLogs(20, A)).toHaveLength(1);
    expect(await medicationsRepository.listLogs(20, B)).toHaveLength(0);
  });

  it('histórico de doses conserva o snapshot após edição e exclusão lógica do medicamento', async () => {
    const medication = await medicationsRepository.create({
      name: 'Medicamento original',
      dosage: '10 mg',
      frequency: '1x ao dia',
      schedules: ['08:00'],
      start_date: '2026-05-01',
      is_active: true,
      profile_id: A,
    });
    await medicationsRepository.logDose({
      medication,
      scheduled_for: '2026-05-02T08:00:00.000Z',
      status: 'tomado',
      profile_id: A,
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
      A
    );
    await medicationsRepository.delete(medication.id, A);

    expect(await medicationsRepository.listMedications(A)).toHaveLength(0);
    expect(await medicationsRepository.listLogs(20, A)).toMatchObject([
      {
        medication_id: medication.id,
        medication_name: 'Medicamento original',
        medication_dosage: '10 mg',
        medication_frequency: '1x ao dia',
      },
    ]);
  });

  it('dose excluída durante a atualização não tem seu status alterado', async () => {
    const medication = await medicationsRepository.create({
      name: 'Medicamento do perfil A',
      dosage: '1 comprimido',
      frequency: '1x ao dia',
      schedules: ['08:00'],
      start_date: '2026-05-01',
      is_active: true,
      profile_id: A,
    });
    await medicationsRepository.logDose({
      medication,
      scheduled_for: '2026-05-02T08:00:00.000Z',
      status: 'adiado',
      profile_id: A,
    });
    const [log] = await db.query<{ id: string }>(
      'SELECT id FROM medication_logs WHERE medication_id = ?;',
      [medication.id]
    );

    failRunWhen = (sql, params) => {
      if (sql.includes('UPDATE medication_logs SET') && typeof params[4] === 'string') {
        testSqlDb.run(
          'UPDATE medication_logs SET deleted_at = ? WHERE id = ?;',
          ['2026-05-02T09:00:00.000Z', params[4]]
        );
      }
      return false;
    };
    try {
      await medicationsRepository.logDose({
        medication,
        scheduled_for: '2026-05-02T08:00:00.000Z',
        status: 'tomado',
        profile_id: A,
      });
    } finally {
      failRunWhen = null;
    }

    const deletedLog = await rowOf('medication_logs', log.id);
    expect(deletedLog.status).toBe('adiado');
    expect(deletedLog.deleted_at).toBeTruthy();
  });

  it('consultas não exibem médicos, locais ou consultas de origem de outro perfil', async () => {
    const doctor = await appointmentsRepository.createDoctor({
      name: 'Médico do perfil A',
      profile_id: A,
    });
    const location = await appointmentsRepository.createLocation({
      name: 'Local do perfil A',
      type: 'clinica',
      profile_id: A,
    });
    const parent = await appointmentsRepository.createAppointment({
      title: 'Consulta de origem do perfil A',
      date_time: '2099-12-24T10:00:00.000Z',
      profile_id: A,
    });
    const appointment = await appointmentsRepository.createAppointment({
      title: 'Consulta do perfil B',
      date_time: '2099-12-25T10:00:00.000Z',
      profile_id: B,
    });
    await db.run(
      `UPDATE appointments
       SET doctor_id = ?, location_id = ?, parent_appointment_id = ?
       WHERE id = ?;`,
      [doctor.id, location.id, parent.id, appointment.id]
    );

    const listed = (await appointmentsRepository.listAppointments(B))[0];
    expect(listed).toMatchObject({
      id: appointment.id,
      doctor_name: null,
      location_name: null,
      parent_title: null,
    });
    expect(
      await appointmentsRepository.getAppointmentById(appointment.id, B)
    ).toMatchObject({
      doctor_name: null,
      location_name: null,
      parent_title: null,
    });
    expect(await appointmentsRepository.getNextAppointment(B)).toMatchObject({
      id: appointment.id,
      doctor_name: null,
      location_name: null,
    });
  });

  it('consultas preservam nomes históricos de médicos e locais excluídos', async () => {
    const doctor = await appointmentsRepository.createDoctor({
      name: 'Médico excluído',
      profile_id: B,
    });
    const location = await appointmentsRepository.createLocation({
      name: 'Local excluído',
      type: 'clinica',
      profile_id: B,
    });
    const parent = await appointmentsRepository.createAppointment({
      title: 'Consulta de origem excluída',
      date_time: '2020-12-24T10:00:00.000Z',
      status: 'realizada',
      profile_id: B,
    });
    const appointment = await appointmentsRepository.createAppointment({
      title: 'Consulta do perfil B',
      doctor_id: doctor.id,
      location_id: location.id,
      parent_appointment_id: parent.id,
      date_time: '2099-12-25T10:00:00.000Z',
      profile_id: B,
    });
    await db.run('UPDATE doctors SET deleted_at = ? WHERE id = ?;', [
      '2026-05-02T09:00:00.000Z',
      doctor.id,
    ]);
    await db.run('UPDATE locations SET deleted_at = ? WHERE id = ?;', [
      '2026-05-02T09:00:00.000Z',
      location.id,
    ]);
    await db.run('UPDATE appointments SET deleted_at = ? WHERE id = ?;', [
      '2026-05-02T09:00:00.000Z',
      parent.id,
    ]);

    const listed = (await appointmentsRepository.listAppointments(B)).find(
      (item) => item.id === appointment.id
    );
    expect(listed).toMatchObject({
      doctor_name: 'Médico excluído',
      location_name: 'Local excluído',
      parent_title: null,
    });
    expect(
      await appointmentsRepository.getAppointmentById(appointment.id, B)
    ).toMatchObject({
      doctor_name: 'Médico excluído',
      location_name: 'Local excluído',
      parent_title: null,
    });
    expect(await appointmentsRepository.getNextAppointment(B)).toMatchObject({
      id: appointment.id,
      doctor_name: 'Médico excluído',
      location_name: 'Local excluído',
    });
  });
});

describe('Fase 4.1 — Formulários usam o perfil ativo do contexto', () => {
  it('os seis formulários leem useProfile() e repassam activeProfileId ao repositório', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const forms = [
      'appointments/AppointmentFormPage.tsx',
      'medications/MedicationFormPage.tsx',
      'mood/MoodFormPage.tsx',
      'sleep/SleepFormPage.tsx',
      'journal/JournalFormPage.tsx',
      'physical/PhysicalFormPage.tsx',
    ];
    for (const rel of forms) {
      const src = readFileSync(resolve(process.cwd(), 'src/modules', rel), 'utf-8');
      expect(src, rel).toContain('useProfile()');
      expect(src, rel).toContain('profile_id: activeProfileId');
      expect(src, rel).toMatch(/activeProfileId\)/);
      // Sem chamadas de leitura/edição por ID sem perfil.
      expect(src, rel).not.toMatch(/Repository\.(getById|get\w+ById|getAppointmentById)\(id\)/);
      expect(src, rel).not.toMatch(/Repository\.update\w*\(id, payload\)/);
    }
  });

  it('o formulário do diário limpa e revalida o humor ao trocar de perfil', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const src = readFileSync(
      resolve(process.cwd(), 'src/modules/journal/JournalFormPage.tsx'),
      'utf-8'
    );

    expect(src).toContain("setMoodEntryId('')");
    expect(src).toContain('moodOptionsProfileId === activeProfileId');
    expect(src).toContain(
      'moods.some((moodEntry) => moodEntry.id === existing.mood_entry_id)'
    );
  });
});

const PIN_HASH_KEY = 'security_pin_hash';
const PIN_SALT_KEY = 'security_pin_salt';

async function setting(key: string): Promise<string | null> {
  const rows = await db.query<{ value: string }>(
    'SELECT value FROM app_settings WHERE key = ?;',
    [key]
  );
  return rows[0]?.value ?? null;
}

describe('Fase 4.1 — Credenciais: setPin/clearPin atômicos e limites PBKDF2 (A6)', () => {
  beforeEach(async () => {
    await resetDb();
  });
  afterEach(() => {
    testSqlDb?.close();
  });

  it('setPin grava salt e hash juntos e a senha passa a ser aceita', async () => {
    await appLockService.setPin('123456');
    expect(await setting(PIN_SALT_KEY)).toBeTruthy();
    expect(await setting(PIN_HASH_KEY)).toMatch(/^pbkdf2\$100000\$[0-9a-f]{64}$/);
    expect((await appLockService.verifyPinDetailed('123456')).ok).toBe(true);
  });

  it('setPin: falha ao gravar o hash faz rollback e NÃO deixa salt sem hash (primeira senha)', async () => {
    failRunWhen = (sql, params) =>
      sql.includes('INSERT INTO app_settings') && params[0] === PIN_HASH_KEY;

    await expect(appLockService.setPin('123456')).rejects.toThrow('Falha de escrita');

    failRunWhen = null;
    expect(await setting(PIN_SALT_KEY)).toBeNull();
    expect(await setting(PIN_HASH_KEY)).toBeNull();
    expect((await appLockService.getSettings()).hasPin).toBe(false);
  });

  it('setPin: falha na troca de senha preserva salt+hash anteriores e a senha antiga continua válida', async () => {
    await appLockService.setPin('123456');
    const saltBefore = await setting(PIN_SALT_KEY);
    const hashBefore = await setting(PIN_HASH_KEY);

    failRunWhen = (sql, params) =>
      sql.includes('INSERT INTO app_settings') && params[0] === PIN_HASH_KEY;
    await expect(appLockService.setPin('654321', '123456')).rejects.toThrow('Falha de escrita');
    failRunWhen = null;

    expect(await setting(PIN_SALT_KEY)).toBe(saltBefore);
    expect(await setting(PIN_HASH_KEY)).toBe(hashBefore);
    expect((await appLockService.verifyPinDetailed('123456')).ok).toBe(true);
    expect((await appLockService.verifyPinDetailed('654321')).ok).toBe(false);
  });

  it('setPin: troca bem-sucedida atualiza o par e zera o bloqueio progressivo', async () => {
    await appLockService.setPin('123456');
    await appLockService.verifyPinDetailed('000000'); // 1 falha registrada
    expect(await setting('security_pin_failed_attempts')).toBe('1');

    await appLockService.setPin('654321', '123456');
    expect(await setting('security_pin_failed_attempts')).toBeNull();
    expect((await appLockService.verifyPinDetailed('654321')).ok).toBe(true);
  });

  it('clearPin: falha no meio da operação faz rollback (nada é apagado parcialmente)', async () => {
    await appLockService.setPin('123456');
    await appLockService.setBiometricEnabled(false).catch(() => undefined);
    const saltBefore = await setting(PIN_SALT_KEY);
    const hashBefore = await setting(PIN_HASH_KEY);

    // Falha ao apagar o salt (2º comando da transação, depois do hash).
    failRunWhen = (sql, params) =>
      sql.startsWith('DELETE FROM app_settings') && params[0] === PIN_SALT_KEY;
    await expect(appLockService.clearPin('123456')).rejects.toThrow('Falha de escrita');
    failRunWhen = null;

    expect(await setting(PIN_HASH_KEY)).toBe(hashBefore);
    expect(await setting(PIN_SALT_KEY)).toBe(saltBefore);
    expect((await appLockService.verifyPinDetailed('123456')).ok).toBe(true);
  });

  it('clearPin: sucesso remove hash e salt juntos e desativa a biometria', async () => {
    await appLockService.setPin('123456');
    await appLockService.clearPin('123456');
    expect(await setting(PIN_HASH_KEY)).toBeNull();
    expect(await setting(PIN_SALT_KEY)).toBeNull();
    expect(await setting('security_biometric_enabled')).toBe('0');
    expect((await appLockService.getSettings()).hasPin).toBe(false);
  });

  it('clearPin exige a senha atual correta e não apaga nada quando incorreta', async () => {
    await appLockService.setPin('123456');
    await expect(appLockService.clearPin('000000')).rejects.toThrow(/senha atual/i);
    expect(await setting(PIN_HASH_KEY)).toBeTruthy();
    expect(await setting(PIN_SALT_KEY)).toBeTruthy();
  });

  it('compatibilidade: credencial PBKDF2 existente (100.000 iterações) continua válida', async () => {
    const salt = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
    const hash = await derivePbkdf2Hash('135790', salt, 100_000);
    await db.run('INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?);', [PIN_SALT_KEY, salt, 'x']);
    await db.run('INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?);', [PIN_HASH_KEY, hash, 'x']);

    expect((await appLockService.verifyPinDetailed('135790')).ok).toBe(true);
    expect((await appLockService.verifyPinDetailed('000000')).ok).toBe(false);
  });

  it('parseStoredPbkdf2Hash: aceita o formato legítimo e rejeita parâmetros inválidos', () => {
    const digest = 'a'.repeat(64);
    expect(parseStoredPbkdf2Hash(`pbkdf2$100000$${digest}`)).toEqual({
      iterations: 100_000,
      digest,
    });
    expect(parseStoredPbkdf2Hash(`pbkdf2$${PBKDF2_MAX_ITERATIONS}$${digest}`)).not.toBeNull();

    const invalid = [
      `pbkdf2$-100000$${digest}`, // negativo
      `pbkdf2$0$${digest}`, // zero
      `pbkdf2$$${digest}`, // nulo/vazio
      `pbkdf2$NaN$${digest}`,
      `pbkdf2$1e9$${digest}`,
      `pbkdf2$100000.5$${digest}`,
      `pbkdf2$${PBKDF2_MIN_ITERATIONS - 1}$${digest}`, // abaixo do piso
      `pbkdf2$${PBKDF2_MAX_ITERATIONS + 1}$${digest}`, // acima do teto
      `pbkdf2$2000000000$${digest}`, // DoS
      `pbkdf2$100000$zz`, // digest malformado
      `pbkdf2$100000`, // faltando campo
      `pbkdf2$100000$${digest}$extra`,
    ];
    for (const value of invalid) {
      expect(parseStoredPbkdf2Hash(value), value).toBeNull();
    }
  });

  it('hash armazenado com iterações abusivas é rejeitado imediatamente (sem negação de serviço)', async () => {
    await db.run('INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?);', [PIN_SALT_KEY, 'salt', 'x']);
    await db.run('INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?);', [
      PIN_HASH_KEY,
      `pbkdf2$2000000000$${'a'.repeat(64)}`,
      'x',
    ]);

    const started = Date.now();
    const result = await appLockService.verifyPinDetailed('123456');
    expect(result.ok).toBe(false);
    expect(Date.now() - started).toBeLessThan(1_000);
    // Credencial inválida continua contando como "tem senha": app permanece protegido.
    expect((await appLockService.getSettings()).hasPin).toBe(true);
  });

  it('derivePbkdf2Hash rejeita iterações inválidas', async () => {
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, 50_000, 5_000_000, 1.5]) {
      await expect(derivePbkdf2Hash('123456', 'salt', bad)).rejects.toThrow();
    }
  });

  it('backup criptografado: iterações adulteradas são rejeitadas; backup legítimo continua restaurável', async () => {
    const encrypted = await encryptBackupPayload('{"ok":true}', 'senha-backup');
    expect(await decryptBackupPayload(encrypted, 'senha-backup')).toBe('{"ok":true}');

    const envelope = JSON.parse(encrypted) as Record<string, unknown>;
    for (const bad of [
      1_000_000_000,
      -5,
      0,
      100.5,
      'muitas',
      BACKUP_PBKDF2_MIN_ITERATIONS - 1,
      BACKUP_PBKDF2_MAX_ITERATIONS + 1,
    ]) {
      const tampered = JSON.stringify({ ...envelope, iterations: bad });
      const started = Date.now();
      await expect(decryptBackupPayload(tampered, 'senha-backup')).rejects.toThrow(
        /incompat/i
      );
      expect(Date.now() - started).toBeLessThan(1_000);
    }

    for (const acceptedIterations of [
      BACKUP_PBKDF2_MIN_ITERATIONS,
      BACKUP_PBKDF2_MIN_ITERATIONS + 1,
    ]) {
      const tampered = JSON.stringify({
        ...envelope,
        iterations: acceptedIterations,
      });
      await expect(
        decryptBackupPayload(tampered, 'senha-backup')
      ).rejects.toThrow(/Senha incorreta|corrompido/i);
    }

    // Envelope antigo sem o campo "iterations": usa o padrão (senha errada → erro de senha, não de formato).
    const legacy = { ...envelope };
    delete legacy.iterations;
    expect(await decryptBackupPayload(JSON.stringify(legacy), 'senha-backup')).toBe(
      '{"ok":true}'
    );
  });
});
