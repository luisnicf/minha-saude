import initSqlJs, { type Database as SqlJsDatabase, type SqlValue } from 'sql.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PROFILE_ID, MIGRATIONS } from '../../core/database/migrations';

let sqlInstance: Awaited<ReturnType<typeof initSqlJs>> | null = null;
let testSqlDb: SqlJsDatabase;
let txActive = false;

let failNextAttachmentDelete = false;
let failNextSqlTransaction = false;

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

async function initDatabase() {
  if (!sqlInstance) {
    sqlInstance = await initSqlJs({
      locateFile: () => 'node_modules/sql.js/dist/sql-wasm.wasm',
    });
  }
  if (testSqlDb) {
    testSqlDb.close();
  }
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

vi.mock('../../core/database/connection', () => {
  const queryImpl = async <T = Record<string, unknown>>(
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
    ): Promise<void> => {
      if (failNextSqlTransaction) {
        failNextSqlTransaction = false;
        throw new Error('Falha simulada na transação SQLite');
      }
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
  };
});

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
      if (failNextAttachmentDelete) {
        failNextAttachmentDelete = false;
        throw new Error('Erro simulado de I/O ao apagar anexo');
      }
      mockAttachments.delete(storageKey);
    },
  },
  formatFileSize: (bytes: number) => `${bytes} B`,
}));

import {
  flushPendingAttachmentDeletions,
  getPendingAttachmentDeletions,
  safeDeletePhysicalAttachments,
} from '../../core/storage/attachmentCleanupQueue';
import { appointmentsRepository } from '../appointments/repository';
import { examsRepository } from '../exams/repository';
import { journalRepository } from '../journal/repository';
import { medicationsRepository } from '../medications/repository';
import { profilesRepository } from '../profile/repository';
import { backupService } from '../settings/backupService';
import { documentsRepository } from './documentsRepository';
import {
  DEFAULT_CLINICAL_PDF_SECTIONS,
  generateClinicalSummaryPdfBlob,
} from './clinicalPdfService';
import {
  classifyMedicationClinicalGroup,
  getLastCompletedAppointment,
  getNextScheduledAppointment,
  isMedicationCurrentlyInUse,
  sortAppointmentsNewestFirst,
} from './helpers';
import { clinicalRepository } from './repository';

describe('Fase 2.2 — Testes de Regressão P1 e P2 da Ficha Clínica', () => {
  beforeEach(async () => {
    mockAttachments.clear();
    failNextAttachmentDelete = false;
    failNextSqlTransaction = false;
    await initDatabase();
  });

  it('P1-1: última consulta realizada seleciona a mais recente entre múltiplos anos e ignora canceladas, não comparecidas e futuras', async () => {
    await appointmentsRepository.createAppointment({
      title: 'Consulta 2022',
      date_time: '2022-03-10T10:00:00.000Z',
      status: 'realizada',
    });
    await appointmentsRepository.createAppointment({
      title: 'Consulta 2025 Realizada',
      date_time: '2025-11-20T14:00:00.000Z',
      status: 'realizada',
    });
    await appointmentsRepository.createAppointment({
      title: 'Consulta 2026 Cancelada',
      date_time: '2026-06-15T09:00:00.000Z',
      status: 'cancelada',
    });
    await appointmentsRepository.createAppointment({
      title: 'Consulta 2026 Falta',
      date_time: '2026-08-15T09:00:00.000Z',
      status: 'nao_compareceu',
    });
    await appointmentsRepository.createAppointment({
      title: 'Consulta Futura 2027',
      date_time: '2027-02-01T11:00:00.000Z',
      status: 'agendada',
    });

    const descList = await appointmentsRepository.listAppointments(
      DEFAULT_PROFILE_ID,
      { order: 'desc' }
    );
    expect(descList[0].title).toBe('Consulta Futura 2027');
    expect(descList[descList.length - 1].title).toBe('Consulta 2022');

    const nowMs = new Date('2026-12-20T12:00:00.000Z').getTime();
    const lastCompleted = getLastCompletedAppointment(descList, nowMs);
    expect(lastCompleted?.title).toBe('Consulta 2025 Realizada');

    const nextScheduled = getNextScheduledAppointment(descList, nowMs);
    expect(nextScheduled?.title).toBe('Consulta Futura 2027');

    // Quando só existem canceladas/futuras, não deve falsamente reportar consulta realizada
    const onlyCancelledAndFuture = descList.filter(
      (a) => a.status !== 'realizada'
    );
    expect(getLastCompletedAppointment(onlyCancelledAndFuture, nowMs)).toBeNull();
    expect(sortAppointmentsNewestFirst(descList)[0].title).toBe(
      'Consulta Futura 2027'
    );
  });

  it('P1-2: função compartilhada isMedicationCurrentlyInUse e PDF excluem medicamentos encerrados, pausados e inativos', async () => {
    const refDate = '2026-12-20';
    expect(
      isMedicationCurrentlyInUse({ is_active: true, end_date: null }, refDate)
    ).toBe(true);
    expect(
      isMedicationCurrentlyInUse(
        { is_active: true, end_date: '2027-01-10' },
        refDate
      )
    ).toBe(true);
    expect(
      isMedicationCurrentlyInUse(
        { is_active: true, end_date: '2026-11-01' },
        refDate
      )
    ).toBe(false);
    expect(
      classifyMedicationClinicalGroup(
        { is_active: true, end_date: '2026-11-01' },
        refDate
      )
    ).toBe('encerrado');
    expect(
      classifyMedicationClinicalGroup(
        { is_active: false, end_date: null },
        refDate
      )
    ).toBe('suspenso');
    expect(
      isMedicationCurrentlyInUse(
        { is_active: false, end_date: '2027-01-10' },
        refDate
      )
    ).toBe(false);
    expect(
      isMedicationCurrentlyInUse(
        { is_active: true, end_date: null, deleted_at: '2026-12-01T00:00:00Z' },
        refDate
      )
    ).toBe(false);

    // Persiste cenário real e verifica contagem no PDF
    await medicationsRepository.create({
      name: 'Levotiroxina',
      dosage: '50 mcg',
      frequency: 'Diário (1x ao dia)',
      schedules: ['07:00'],
      start_date: '2025-01-01',
      end_date: null,
      is_active: true,
    });
    await medicationsRepository.create({
      name: 'Amoxicilina (encerrada)',
      dosage: '500 mg',
      frequency: 'A cada 8 horas (3x ao dia)',
      schedules: ['08:00', '16:00', '00:00'],
      start_date: '2025-05-01',
      end_date: '2025-05-10',
      is_active: true,
    });
    await medicationsRepository.create({
      name: 'Vitamina D (pausada)',
      dosage: '2000 UI',
      frequency: 'Diário (1x ao dia)',
      schedules: ['08:00'],
      start_date: '2026-01-01',
      is_active: false,
    });

    const bundle = await clinicalRepository.getClinicalRecordBundle();
    const pdf = await generateClinicalSummaryPdfBlob(
      bundle,
      DEFAULT_CLINICAL_PDF_SECTIONS
    );
    expect(pdf.activeMedicationsCount).toBe(1);
  });

  it('P1-4: rejeita associação cross-profile em FKs e impede setConditionArchived em condição de outro perfil', async () => {
    const profileB = await profilesRepository.createProfile({ name: 'Perfil B' });

    const docA = await appointmentsRepository.createDoctor({
      name: 'Dr. Perfil A',
      profile_id: DEFAULT_PROFILE_ID,
    });
    const locA = await appointmentsRepository.createLocation({
      name: 'Hospital A',
      type: 'hospital',
      profile_id: DEFAULT_PROFILE_ID,
    });
    const examA = await examsRepository.create({
      name: 'Exame A',
      status: 'resultado_disponivel',
      profile_id: DEFAULT_PROFILE_ID,
    });
    const diaryA = await journalRepository.create({
      title: 'Diário A',
      content: 'Conteúdo privado A',
      recorded_at: '2026-12-01T10:00:00.000Z',
      tags: [],
      profile_id: DEFAULT_PROFILE_ID,
    });
    const condA = await clinicalRepository.createCondition({
      profile_id: DEFAULT_PROFILE_ID,
      name: 'Condição exclusiva do Perfil A',
      status: 'ativa',
      doctor_id: docA.id,
    });

    // Tenta arquivar condição de A passando profileB -> deve rejeitar sem tocar em A nem gravar histórico em B
    await expect(
      clinicalRepository.setConditionArchived(condA.id, true, profileB.id)
    ).rejects.toThrow();
    const condAReloaded = await clinicalRepository.listConditions(
      DEFAULT_PROFILE_ID
    );
    expect(condAReloaded[0].archived_at).toBeNull();
    const historyInB = await clinicalRepository.listConditionHistory(
      condA.id,
      profileB.id
    );
    expect(historyInB).toHaveLength(0);

    // Tenta vincular médico do Perfil A em condição do Perfil B -> rejeita
    await expect(
      clinicalRepository.createCondition({
        profile_id: profileB.id,
        name: 'Condição B',
        status: 'ativa',
        doctor_id: docA.id,
      })
    ).rejects.toThrow();

    // Tenta vincular local do Perfil A em histórico médico do Perfil B -> rejeita
    await expect(
      clinicalRepository.createMedicalHistoryEvent({
        profile_id: profileB.id,
        event_type: 'internacao',
        title: 'Internação B',
        location_id: locA.id,
      })
    ).rejects.toThrow();

    // Tenta vincular exame ou diário do Perfil A em observação clínica do Perfil B -> rejeita
    await expect(
      clinicalRepository.createClinicalNote({
        profile_id: profileB.id,
        title: 'Nota B',
        recorded_at: '2026-12-10T10:00:00.000Z',
        category: 'geral',
        content: 'Teste',
        exam_id: examA.id,
      })
    ).rejects.toThrow();

    await expect(
      clinicalRepository.createClinicalNote({
        profile_id: profileB.id,
        title: 'Nota B2',
        recorded_at: '2026-12-10T10:00:00.000Z',
        category: 'geral',
        content: 'Teste',
        journal_entry_id: diaryA.id,
      })
    ).rejects.toThrow();

    // Perfil B continua limpo
    expect(await clinicalRepository.listConditions(profileB.id)).toHaveLength(0);
    expect(
      await clinicalRepository.listMedicalHistory(profileB.id)
    ).toHaveLength(0);
    expect(
      await clinicalRepository.listClinicalNotes(profileB.id)
    ).toHaveLength(0);
  });

  it('P1-5: compensação de anexos em falha de SQLite e fila recuperável em falha de exclusão física', async () => {
    // 1) Falha na transação SQLite durante criação -> compensa e remove binário gravado (zero órfãos)
    failNextSqlTransaction = true;
    await expect(
      clinicalRepository.createCondition(
        {
          name: 'Diagnóstico que falha no SQLite',
          status: 'ativa',
        },
        [new File(['pdf temporario'], 'orphan.pdf', { type: 'application/pdf' })]
      )
    ).rejects.toThrow('Falha simulada');

    expect(mockAttachments.size).toBe(0);
    expect(await clinicalRepository.listConditions()).toHaveLength(0);

    // 2) Criação bem-sucedida seguida de falha na exclusão física -> SQLite mantém exclusão lógica e enfileira retry
    const cond = await clinicalRepository.createCondition(
      { name: 'Condição com anexo', status: 'ativa' },
      [new File(['laudo real'], 'laudo-real.pdf', { type: 'application/pdf' })]
    );
    expect(mockAttachments.size).toBe(1);
    const savedPath = cond.attachments[0].file_path;

    // Garante que safeDeletePhysicalAttachments nunca apaga arquivo ainda referenciado por registro ativo
    await safeDeletePhysicalAttachments([savedPath]);
    expect(mockAttachments.has(savedPath)).toBe(true);

    // Agora exclui a condição com erro simulado no storage físico
    failNextAttachmentDelete = true;
    await clinicalRepository.deleteCondition(cond.id);

    // Exclusão lógica no SQLite foi preservada e o caminho entrou na fila pendente
    expect(await clinicalRepository.listConditions()).toHaveLength(0);
    const pendingBefore = await getPendingAttachmentDeletions();
    expect(pendingBefore).toContain(savedPath);

    // Na próxima tentativa (ex.: reabertura do app), a fila limpa o arquivo físico e esvazia
    const flushed = await flushPendingAttachmentDeletions();
    expect(flushed.deleted).toContain(savedPath);
    expect(flushed.remaining).toHaveLength(0);
    expect(mockAttachments.has(savedPath)).toBe(false);
  });

  it('P1-6: PDF exclui diagnósticos resolvidos por padrão, separa quando solicitado e quebra cabeçalho longo sem truncar', async () => {
    await clinicalRepository.saveIdentification({
      full_name: 'Maria Eduarda Cavalcante Albuquerque de Oliveira Fernandes',
      social_name: 'Duda Cavalcante de Oliveira',
      birth_date: '1988-07-19',
      blood_type: 'AB+',
    });
    await clinicalRepository.createCondition({
      name: 'Hipotireoidismo',
      status: 'controlada',
    });
    await clinicalRepository.createCondition({
      name: 'Pneumonia bacteriana (2021)',
      status: 'resolvida',
    });

    const bundle = await clinicalRepository.getClinicalRecordBundle();

    // Por padrão: apenas ativas/controladas/em investigação (exclui resolvida)
    const pdfDefault = await generateClinicalSummaryPdfBlob(
      bundle,
      DEFAULT_CLINICAL_PDF_SECTIONS
    );
    expect(pdfDefault.activeConditionsCount).toBe(1);
    expect(pdfDefault.resolvedConditionsCount).toBe(0);
    expect(pdfDefault.headerLineCount).toBeGreaterThanOrEqual(2);

    // Com opção explícita de incluir resolvidas em subseção separada
    const pdfWithResolved = await generateClinicalSummaryPdfBlob(bundle, {
      ...DEFAULT_CLINICAL_PDF_SECTIONS,
      includeResolvedConditions: true,
    });
    expect(pdfWithResolved.activeConditionsCount).toBe(1);
    expect(pdfWithResolved.resolvedConditionsCount).toBe(1);
  });

  it('P2-1 e P2-4: backup omite registros soft-deleted mantendo FKs íntegras e rejeita birth_date futura', async () => {
    await expect(
      clinicalRepository.saveIdentification({ birth_date: '2099-01-01' })
    ).rejects.toThrow();
    await expect(
      clinicalRepository.saveIdentification({ birth_date: '2020-02-31' })
    ).rejects.toThrow();

    const doc = await appointmentsRepository.createDoctor({
      name: 'Dr. Excluído Depois',
    });
    const activeCond = await clinicalRepository.createCondition({
      name: 'Condição Ativa Mantida',
      status: 'ativa',
      doctor_id: doc.id,
    });
    const deletedCond = await clinicalRepository.createCondition({
      name: 'Diagnostico Confidencial Apagado',
      status: 'ativa',
    });
    const deletedAllergy = await clinicalRepository.createAllergy({
      substance: 'Substancia Apagada Secreta',
      category: 'outra',
      severity: 'leve',
      status: 'ativa',
    });

    // Soft-delete do médico referenciado, da condição sensível e da alergia
    await appointmentsRepository.deleteDoctor(doc.id);
    await clinicalRepository.deleteCondition(deletedCond.id);
    await clinicalRepository.deleteAllergy(deletedAllergy.id);

    const exported = await backupService.exportAllData();
    expect(exported).not.toContain('Diagnostico Confidencial Apagado');
    expect(exported).not.toContain('Substancia Apagada Secreta');
    expect(exported).not.toContain('Dr. Excluído Depois');
    expect(exported).toContain('Condição Ativa Mantida');

    // Restauração deve suceder sem erro de FK (doctor_id nulificado com segurança)
    await backupService.clearAllData();
    await backupService.importAllData(exported);

    const restoredConds = await clinicalRepository.listConditions();
    expect(restoredConds).toHaveLength(1);
    expect(restoredConds[0].id).toBe(activeCond.id);
    expect(restoredConds[0].doctor_id).toBeNull();
  });

  it('PDF clínico inclui todas as vacinas mesmo quando há mais de 20 registros', async () => {
    for (let index = 0; index < 21; index += 1) {
      const day = String(21 - index).padStart(2, '0');
      await documentsRepository.createVaccine({
        name: `Vacina completa ${index + 1}`,
        applied_at: `2026-12-${day}`,
      });
    }

    const bundle = await clinicalRepository.getClinicalRecordBundle();
    const pdf = await generateClinicalSummaryPdfBlob(
      bundle,
      DEFAULT_CLINICAL_PDF_SECTIONS
    );
    const pdfText = await pdf.blob.text();

    expect(bundle.vaccines).toHaveLength(21);
    expect(pdfText).toContain('Vacina completa 21');
  });
});
