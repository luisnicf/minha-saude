import { describe, expect, it } from 'vitest';
import { MIGRATIONS, DEFAULT_PROFILE_ID } from '../../core/database/migrations';
import { sortAppointmentsTopologically } from './backupService';

describe('backupService helpers & migrations schema', () => {
  it('ordena consultas colocando pais antes de retornos vinculados', () => {
    const unordered = [
      { id: 'c2', parent_appointment_id: 'c1', title: 'Retorno 2' },
      { id: 'c1', parent_appointment_id: 'root', title: 'Retorno 1' },
      { id: 'root', parent_appointment_id: null, title: 'Consulta inicial' },
      { id: 'avulsa', parent_appointment_id: null, title: 'Avulsa' },
    ];

    const sorted = sortAppointmentsTopologically(unordered);
    const ids = sorted.map((r) => r.id);

    expect(ids.indexOf('root')).toBeLessThan(ids.indexOf('c1'));
    expect(ids.indexOf('c1')).toBeLessThan(ids.indexOf('c2'));
    expect(ids).toHaveLength(4);
  });

  it('evita loop infinito se houver referência cíclica anômala', () => {
    const cyclic = [
      { id: 'a', parent_appointment_id: 'b' },
      { id: 'b', parent_appointment_id: 'a' },
    ];

    const sorted = sortAppointmentsTopologically(cyclic);
    expect(sorted).toHaveLength(2);
  });

  it('mantém migrações v1 a v6 válidas com perfil padrão, notification_preferences, ficha clínica e documentos', () => {
    expect(MIGRATIONS.map((m) => m.version)).toEqual([1, 2, 3, 4, 5, 6]);
    const allSql = MIGRATIONS.flatMap((m) => m.statements).join('\n');
    expect(allSql).toContain('CREATE TABLE IF NOT EXISTS notification_preferences');
    expect(allSql).toContain('CREATE TABLE IF NOT EXISTS clinical_profiles');
    expect(allSql).toContain('CREATE TABLE IF NOT EXISTS clinical_conditions');
    expect(allSql).toContain('CREATE TABLE IF NOT EXISTS clinical_allergies');
    expect(allSql).toContain('CREATE TABLE IF NOT EXISTS vaccines');
    expect(allSql).toContain('CREATE TABLE IF NOT EXISTS health_plans');
    expect(allSql).toContain('CREATE TABLE IF NOT EXISTS menstrual_cycles');
    expect(allSql).toContain('CREATE TABLE IF NOT EXISTS specialized_records');
    expect(allSql).toContain(DEFAULT_PROFILE_ID);
  });
});
