import { db } from '../../core/database/connection';

/**
 * Tabelas com coluna `profile_id` e `deleted_at` cujos registros individuais
 * podem ser validados por esta camada. Lista fechada (whitelist) para evitar
 * qualquer interpolação de nome de tabela vindo de fora.
 */
const PROFILE_SCOPED_TABLES = new Set([
  'appointments',
  'doctors',
  'locations',
  'medications',
  'mood_entries',
  'sleep_entries',
  'journal_entries',
  'weight_entries',
  'blood_pressure_entries',
  'heart_rate_entries',
]);

export class RecordNotFoundForProfileError extends Error {
  constructor() {
    super('Registro não encontrado para o perfil ativo.');
    this.name = 'RecordNotFoundForProfileError';
  }
}

/**
 * Garante, no nível do repositório, que o registro existe, não está excluído
 * logicamente e pertence ao perfil informado. Nunca confia somente no ID.
 */
export async function assertRecordOwnedByProfile(
  table: string,
  id: string,
  profileId: string
): Promise<void> {
  if (!PROFILE_SCOPED_TABLES.has(table)) {
    throw new Error(`Tabela não permitida para validação de perfil: ${table}`);
  }
  if (!id || !profileId) {
    throw new RecordNotFoundForProfileError();
  }
  const rows = await db.query<{ id: string }>(
    `SELECT id FROM ${table} WHERE id = ? AND profile_id = ? AND deleted_at IS NULL LIMIT 1;`,
    [id, profileId]
  );
  if (!rows[0]) {
    throw new RecordNotFoundForProfileError();
  }
}

/** Valida referência opcional (ex.: médico, local, consulta de origem). */
export async function assertOptionalRecordOwnedByProfile(
  table: string,
  id: string | null | undefined,
  profileId: string
): Promise<void> {
  if (!id) return;
  await assertRecordOwnedByProfile(table, id, profileId);
}
