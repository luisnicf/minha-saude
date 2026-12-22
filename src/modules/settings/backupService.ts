import { db } from '../../core/database/connection';
import { DEFAULT_PROFILE_ID } from '../../core/database/migrations';
import { notificationService } from '../../core/notifications/notificationService';
import { rescheduleAllNotifications } from '../../core/notifications/notificationSync';
import {
  appLockService,
  createRecoveryPinSettingsRows,
  isValidSixDigitPin,
  SECURITY_SETTING_KEYS,
} from '../../core/security/appLockService';
import {
  decryptBackupPayload,
  encryptBackupPayload,
  isEncryptedBackupEnvelope,
} from '../../core/security/backupCrypto';
import { safeDeletePhysicalAttachments } from '../../core/storage/attachmentCleanupQueue';
import { attachmentStorage } from '../../core/storage/attachmentStorage';
import { nativeFileService } from '../../core/storage/nativeFileService';
import { generateId } from '../../shared/utils/id';

const PROFILE_TABLES = ['profiles', 'profile_modules'] as const;

const DOMAIN_TABLES = [
  'doctors',
  'locations',
  'appointments',
  'mood_entries',
  'sleep_entries',
  'medications',
  'medication_logs',
  'journal_entries',
  'weight_entries',
  'blood_pressure_entries',
  'heart_rate_entries',
  'exams',
  'attachments',
] as const;

const CLINICAL_TABLES = [
  'clinical_profiles',
  'clinical_conditions',
  'clinical_condition_history',
  'medical_history_events',
  'clinical_allergies',
  'family_history_entries',
  'clinical_notes',
] as const;

const PHASE2_TABLES = [
  'vaccines',
  'health_plans',
  'menstrual_cycles',
  'specialized_records',
] as const;

const SYSTEM_TABLES = ['notification_preferences', 'app_settings'] as const;

export const CURRENT_BACKUP_SCHEMA_VERSION = 6;

const BACKUP_TABLES_V3 = [
  ...PROFILE_TABLES,
  ...DOMAIN_TABLES,
  ...CLINICAL_TABLES,
  ...SYSTEM_TABLES,
] as const;

const BACKUP_TABLES_V4 = BACKUP_TABLES_V3;

const BACKUP_TABLES_V5 = [
  ...PROFILE_TABLES,
  ...DOMAIN_TABLES,
  ...CLINICAL_TABLES,
  ...PHASE2_TABLES,
  ...SYSTEM_TABLES,
] as const;

const BACKUP_TABLES_V2 = [
  ...PROFILE_TABLES,
  ...DOMAIN_TABLES,
  ...SYSTEM_TABLES,
] as const;

const BACKUP_TABLES_V1 = [...DOMAIN_TABLES, ...SYSTEM_TABLES] as const;

type TableNameV5 = (typeof BACKUP_TABLES_V5)[number];

const SECURITY_KEY_SET = new Set<string>(SECURITY_SETTING_KEYS);

const SOFT_DELETABLE_TABLES = new Set<string>([
  'profiles',
  'doctors',
  'locations',
  'appointments',
  'mood_entries',
  'sleep_entries',
  'medications',
  'medication_logs',
  'journal_entries',
  'weight_entries',
  'blood_pressure_entries',
  'heart_rate_entries',
  'exams',
  'attachments',
  'clinical_conditions',
  'medical_history_events',
  'clinical_allergies',
  'family_history_entries',
  'clinical_notes',
  'vaccines',
  'health_plans',
  'menstrual_cycles',
  'specialized_records',
]);

const INTERNAL_EPHEMERAL_SETTINGS = new Set<string>([
  'pending_attachment_deletions',
]);

interface AttachmentBlobBackup {
  mimeType: string;
  base64: string;
}

export interface BackupPayload {
  app: 'Minha Saude';
  schemaVersion: number;
  exportedAt: string;
  tables: Record<string, Record<string, unknown>[]>;
  attachmentBlobs: Record<string, AttachmentBlobBackup>;
}

export interface BackupInspectionResult {
  schemaVersion: number;
  exportedAt: string | null;
  profilesCount: number;
  recordsCount: number;
  filesCount: number;
  backupHasPin: boolean;
  warnings: string[];
}

export interface ImportBackupOptions {
  restoreSecuritySettings?: boolean;
  signal?: AbortSignal;
}

interface ValidatedBackupData {
  schemaVersion: number;
  exportedAt: string | null;
  normalizedTables: Record<TableNameV5, Record<string, unknown>[]>;
  validBlobs: Record<string, AttachmentBlobBackup>;
  attachmentMeta: Map<string, string>;
  backupHasPin: boolean;
  totalRecords: number;
  warnings: string[];
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 8192;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToFile(
  base64: string,
  fileName: string,
  mimeType: string
): File {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], fileName, { type: mimeType });
}

/**
 * Ordena consultas garantindo que consultas-pai sejam inseridas antes de retornos
 * vinculados via parent_appointment_id.
 */
export function sortAppointmentsTopologically(
  rows: Record<string, unknown>[]
): Record<string, unknown>[] {
  const byId = new Map<string, Record<string, unknown>>();
  for (const row of rows) {
    if (typeof row.id === 'string') {
      byId.set(row.id, row);
    }
  }

  const visited = new Set<string>();
  const visiting = new Set<string>();
  const ordered: Record<string, unknown>[] = [];

  function visit(row: Record<string, unknown>) {
    const id = typeof row.id === 'string' ? row.id : '';
    if (id && visited.has(id)) return;
    if (id && visiting.has(id)) {
      // Evita loop em ciclos anômalos; PRAGMA defer_foreign_keys resolve no commit
      return;
    }

    if (id) visiting.add(id);
    const parentId =
      typeof row.parent_appointment_id === 'string'
        ? row.parent_appointment_id
        : null;
    if (parentId && parentId !== id && byId.has(parentId)) {
      visit(byId.get(parentId)!);
    }
    if (id) {
      visiting.delete(id);
      visited.add(id);
    }
    ordered.push(row);
  }

  for (const row of rows) {
    visit(row);
  }

  return ordered;
}

async function validateAndNormalizeBackup(
  rawJson: string,
  signal?: AbortSignal
): Promise<ValidatedBackupData> {
  throwIfRestoreAborted(signal);
  let parsed: Partial<BackupPayload>;
  try {
    parsed = JSON.parse(rawJson) as Partial<BackupPayload>;
  } catch {
    throw new Error('O arquivo não contém JSON válido.');
  }

  const version = parsed.schemaVersion;
  throwIfRestoreAborted(signal);
  if (
    parsed.app !== 'Minha Saude' ||
    (version !== 1 &&
      version !== 2 &&
      version !== 3 &&
      version !== 4 &&
      version !== 5 &&
      version !== 6) ||
    !parsed.tables ||
    typeof parsed.tables !== 'object' ||
    Array.isArray(parsed.tables)
  ) {
    throw new Error('Arquivo de backup inválido ou incompatível.');
  }

  const expectedTables =
    version === 6 || version === 5
      ? BACKUP_TABLES_V5
      : version === 4
        ? BACKUP_TABLES_V4
        : version === 3
          ? BACKUP_TABLES_V3
          : version === 2
            ? BACKUP_TABLES_V2
            : BACKUP_TABLES_V1;
  const normalizedTables = {} as Record<
    TableNameV5,
    Record<string, unknown>[]
  >;

  for (const table of BACKUP_TABLES_V5) {
    normalizedTables[table] = [];
  }

  for (const table of expectedTables) {
    const rows = parsed.tables[table];
    if (!Array.isArray(rows)) {
      throw new Error(`Backup incompleto: tabela ${table} ausente.`);
    }
    normalizedTables[table] = rows.map((row) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        throw new Error(`Registro inválido na tabela ${table}.`);
      }
      return { ...(row as Record<string, unknown>) };
    });
  }

  const now = new Date().toISOString();

  // Retrocompatibilidade com schemaVersion 1 ou backup sem perfis
  if (version === 1 || normalizedTables.profiles.length === 0) {
    normalizedTables.profiles = [
      {
        id: DEFAULT_PROFILE_ID,
        name: 'Meu perfil',
        relationship_label: 'Titular',
        avatar_accent: 'sage',
        is_primary: 1,
        onboarding_status: 'pending',
        onboarding_step: null,
        onboarding_completed_at: null,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      },
    ];
    if (version === 1) {
      normalizedTables.profile_modules = [];
    }
  }

  // Normaliza colunas de onboarding em perfis vindos de backups v1/v2/v3
  const identifiedProfileIds = new Set<string>();
  for (const cp of normalizedTables.clinical_profiles) {
    const pid = typeof cp.profile_id === 'string' ? cp.profile_id : '';
    const hasIdField =
      (typeof cp.full_name === 'string' && cp.full_name.trim().length > 0) ||
      (typeof cp.social_name === 'string' && cp.social_name.trim().length > 0) ||
      (typeof cp.birth_date === 'string' && cp.birth_date.trim().length > 0);
    if (pid && hasIdField) {
      identifiedProfileIds.add(pid);
    }
  }

  normalizedTables.profiles = normalizedTables.profiles.map((row) => {
    const pid = String(row.id ?? '');
    const existingStatus = row.onboarding_status;
    if (
      existingStatus === 'pending' ||
      existingStatus === 'partial' ||
      existingStatus === 'completed'
    ) {
      return {
        ...row,
        onboarding_step: row.onboarding_step ?? null,
        onboarding_completed_at: row.onboarding_completed_at ?? null,
      };
    }

    if (identifiedProfileIds.has(pid)) {
      return {
        ...row,
        onboarding_status: 'completed',
        onboarding_step: null,
        onboarding_completed_at: row.updated_at ?? row.created_at ?? now,
      };
    }

    if (Number(row.is_primary) === 0) {
      return {
        ...row,
        onboarding_status: 'partial',
        onboarding_step: 'identificacao',
        onboarding_completed_at: null,
      };
    }

    return {
      ...row,
      onboarding_status: 'pending',
      onboarding_step: null,
      onboarding_completed_at: null,
    };
  });

  // Garante metadados de onboarding consistentes em app_settings para backups v1/v2/v3
  const hasDeviceOnboardingFlag = normalizedTables.app_settings.some(
    (row) => row.key === 'device_onboarding_completed'
  );
  if (!hasDeviceOnboardingFlag) {
    const hasCompletedProfile = normalizedTables.profiles.some(
      (p) => !p.deleted_at && p.onboarding_status === 'completed'
    );
    if (hasCompletedProfile) {
      normalizedTables.app_settings.push({
        key: 'device_onboarding_completed',
        value: '1',
        updated_at: now,
      });
    } else {
      const hasAnyDomainData =
        normalizedTables.profiles.some(
          (p) =>
            !p.deleted_at &&
            (String(p.id) !== DEFAULT_PROFILE_ID ||
              String(p.name ?? '').trim() !== 'Meu perfil')
        ) ||
        [...DOMAIN_TABLES, ...CLINICAL_TABLES, ...PHASE2_TABLES].some((t) =>
          normalizedTables[t].some((r) => !r.deleted_at)
        );
      if (
        hasAnyDomainData &&
        !normalizedTables.app_settings.some(
          (row) => row.key === 'legacy_data_detected'
        )
      ) {
        normalizedTables.app_settings.push({
          key: 'legacy_data_detected',
          value: '1',
          updated_at: now,
        });
      }
    }
  }

  const activeProfileFallback =
    normalizedTables.profiles.find((p) => !p.deleted_at) ??
    normalizedTables.profiles[0];
  const fallbackProfileId = String(
    activeProfileFallback?.id ?? DEFAULT_PROFILE_ID
  );

  for (const domainTable of [
    ...DOMAIN_TABLES,
    ...CLINICAL_TABLES,
    ...PHASE2_TABLES,
  ]) {
    normalizedTables[domainTable] = normalizedTables[domainTable].map(
      (row) => ({
        ...row,
        profile_id: row.profile_id ?? fallbackProfileId,
      })
    );
  }

  // Garante existência da linha singleton notification_preferences (id = 1)
  if (normalizedTables.notification_preferences.length === 0) {
    normalizedTables.notification_preferences = [
      {
        id: 1,
        mood_reminder_enabled: 0,
        mood_reminder_time: '20:00',
        sleep_reminder_enabled: 0,
        sleep_reminder_time: '22:30',
        updated_at: now,
      },
    ];
  }

  // Ordena consultas respeitando parent_appointment_id
  normalizedTables.appointments = sortAppointmentsTopologically(
    normalizedTables.appointments
  );

  const blobs = parsed.attachmentBlobs ?? {};
  if (typeof blobs !== 'object' || Array.isArray(blobs)) {
    throw new Error('Lista de anexos inválida.');
  }

  const validBlobs: Record<string, AttachmentBlobBackup> = {};
  for (const [storageKey, value] of Object.entries(blobs)) {
    if (
      !storageKey ||
      !value ||
      typeof value.base64 !== 'string' ||
      typeof value.mimeType !== 'string' ||
      !/^[A-Za-z0-9+/]*={0,2}$/.test(value.base64) ||
      value.base64.length % 4 !== 0
    ) {
      throw new Error('Um dos anexos do backup está inválido.');
    }
    validBlobs[storageKey] = value;
  }

  // Valida nomes de colunas contra o esquema instalado
  for (const table of BACKUP_TABLES_V5) {
    throwIfRestoreAborted(signal);
    const columns = await db.query<{ name: string }>(
      `PRAGMA table_info(${table});`
    );
    if (columns.length === 0) {
      throw new Error(`Tabela local não encontrada: ${table}.`);
    }
    const allowed = new Set(columns.map((column) => column.name));
    for (const row of normalizedTables[table]) {
      const keys = Object.keys(row);
      if (keys.length === 0 || keys.some((key) => !allowed.has(key))) {
        throw new Error(`Estrutura incompatível na tabela ${table}.`);
      }
    }
  }

  const attachmentMeta = new Map<string, string>();
  for (const row of normalizedTables.attachments) {
    const filePath =
      typeof row.file_path === 'string' ? row.file_path.trim() : '';
    const entityType =
      typeof row.entity_type === 'string' ? row.entity_type.trim() : '';
    const entityId =
      typeof row.entity_id === 'string' ? row.entity_id.trim() : '';
    if (!filePath || !entityType || !entityId) {
      throw new Error(
        'Backup inconsistente: existe um registro de anexo sem vínculo ou caminho válido.'
      );
    }
    attachmentMeta.set(filePath, String(row.file_name ?? 'anexo'));
  }

  const missingAttachmentBlobs = normalizedTables.attachments.filter((row) => {
    if (row.deleted_at) return false;
    const filePath = typeof row.file_path === 'string' ? row.file_path.trim() : '';
    return filePath.length > 0 && !Object.hasOwn(validBlobs, filePath);
  });
  if (missingAttachmentBlobs.length > 0 && version === CURRENT_BACKUP_SCHEMA_VERSION) {
    throw new Error(
      `Backup inconsistente: ${missingAttachmentBlobs.length} anexo(s) ativo(s) não possuem arquivo correspondente.`
    );
  }

  for (const storageKey of Object.keys(validBlobs)) {
    if (!attachmentMeta.has(storageKey)) {
      throw new Error('O backup contém um anexo sem registro correspondente.');
    }
  }

  const backupHasPin = normalizedTables.app_settings.some(
    (row) => row.key === 'security_pin_hash' && Boolean(row.value)
  );

  let totalRecords = 0;
  for (const table of BACKUP_TABLES_V5) {
    totalRecords += normalizedTables[table].length;
  }

  const warnings =
    missingAttachmentBlobs.length > 0
      ? [
          `Backup legado v${version}: ${missingAttachmentBlobs.length} anexo(s) possuem metadados, mas não incluem o arquivo. Esses anexos serão restaurados sem o conteúdo binário.`,
        ]
      : [];

  return {
    schemaVersion: version,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : null,
    normalizedTables,
    validBlobs,
    attachmentMeta,
    backupHasPin,
    totalRecords,
    warnings,
  };
}

function throwIfRestoreAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new Error(
      'A restauração foi interrompida ao atingir o limite de segurança. Verifique o estado dos dados antes de tentar novamente.'
    );
  }
}

function remapBackupAttachmentPaths(
  tables: Record<TableNameV5, Record<string, unknown>[]>,
  blobs: Record<string, AttachmentBlobBackup>,
  attachmentMeta: Map<string, string>
): Map<string, File> {
  const pathMap = new Map<string, string>();
  for (const originalPath of attachmentMeta.keys()) {
    pathMap.set(originalPath, `backup_restore/${generateId()}`);
  }

  tables.attachments = tables.attachments.map((row) => {
    const originalPath = String(row.file_path);
    const restoredPath = pathMap.get(originalPath);
    if (!restoredPath) {
      throw new Error('Backup inconsistente: caminho de anexo não validado.');
    }
    return { ...row, file_path: restoredPath };
  });

  const files = new Map<string, File>();
  for (const [originalPath, fileData] of Object.entries(blobs)) {
    const restoredPath = pathMap.get(originalPath);
    if (!restoredPath) {
      throw new Error('O backup contém um anexo sem registro correspondente.');
    }
    files.set(
      restoredPath,
      base64ToFile(
        fileData.base64,
        attachmentMeta.get(originalPath) ?? 'anexo',
        fileData.mimeType || 'application/octet-stream'
      )
    );
  }
  return files;
}

async function removeStagedRestoreFiles(
  storageKeys: string[],
  originalError: unknown
): Promise<never> {
  try {
    const cleanup = await safeDeletePhysicalAttachments(storageKeys);
    if (cleanup.failed.length > 0) {
      throw new Error(
        `Não foi possível remover todos os arquivos temporários: ${cleanup.failed.join(', ')}`
      );
    }
  } catch (cleanupError) {
    throw new AggregateError(
      [originalError, cleanupError],
      'A restauração falhou e a limpeza dos arquivos temporários também apresentou erro.'
    );
  }
  throw originalError;
}

async function cleanupObsoleteAttachments(storageKeys: string[]): Promise<void> {
  try {
    const cleanup = await safeDeletePhysicalAttachments(storageKeys);
    if (cleanup.failed.length > 0) {
      console.error(
        'Anexos obsoletos permaneceram na fila de limpeza recuperável:',
        cleanup.failed
      );
    }
  } catch (error) {
    console.error('Não foi possível concluir a limpeza de anexos obsoletos:', error);
  }
}

async function tryRescheduleRestoredNotifications(): Promise<boolean> {
  try {
    await rescheduleAllNotifications();
    return true;
  } catch (error) {
    console.error('O backup foi restaurado, mas o reagendamento de notificações falhou:', error);
    return false;
  }
}

export const backupService = {
  isEncryptedBackup(rawJson: string): boolean {
    return isEncryptedBackupEnvelope(rawJson);
  },

  async decryptBackup(rawJson: string, password: string): Promise<string> {
    return decryptBackupPayload(rawJson, password);
  },

  async exportAllData(options?: { password?: string }): Promise<string> {
    const trimmedPassword = options?.password?.trim();
    const isEncrypted = Boolean(trimmedPassword);

    const tables = await db.readSnapshot(async (tx) => {
      const snapshot = {} as Record<TableNameV5, Record<string, unknown>[]>;
      for (const table of BACKUP_TABLES_V5) {
        const sql =
          table === 'medications' ||
          table === 'doctors' ||
          table === 'locations'
            ? `SELECT * FROM ${table};`
            : SOFT_DELETABLE_TABLES.has(table)
              ? `SELECT * FROM ${table} WHERE deleted_at IS NULL;`
              : `SELECT * FROM ${table};`;
        snapshot[table] = await tx.query<Record<string, unknown>>(sql);
      }
      return snapshot;
    });

    // Preserva integridade referencial após excluir registros com soft-delete:
    // filtra filhos em cascata cujos pais foram excluídos e nulifica FKs opcionais
    // que apontavam para registros soft-deleted (equivalente a ON DELETE SET NULL).
    const activeProfileIds = new Set(tables.profiles.map((r) => String(r.id)));
    tables.profile_modules = tables.profile_modules.filter((r) =>
      activeProfileIds.has(String(r.profile_id))
    );
    tables.clinical_profiles = tables.clinical_profiles.filter((r) =>
      activeProfileIds.has(String(r.profile_id))
    );

    for (const scopedTable of [
      ...DOMAIN_TABLES,
      'clinical_conditions',
      'medical_history_events',
      'clinical_allergies',
      'family_history_entries',
      'clinical_notes',
      ...PHASE2_TABLES,
    ] as const) {
      tables[scopedTable] = tables[scopedTable].filter((r) =>
        activeProfileIds.has(String(r.profile_id))
      );
    }

    const doctorReferenceKeys = new Set(
      [...tables.appointments, ...tables.medications, ...tables.exams]
        .filter((row) => typeof row.doctor_id === 'string')
        .map((row) => `${row.profile_id}:${row.doctor_id}`)
    );
    const locationReferenceKeys = new Set(
      [...tables.appointments, ...tables.exams]
        .filter((row) => typeof row.location_id === 'string')
        .map((row) => `${row.profile_id}:${row.location_id}`)
    );
    tables.doctors = tables.doctors.filter(
      (row) =>
        !row.deleted_at ||
        doctorReferenceKeys.has(`${row.profile_id}:${row.id}`)
    );
    tables.locations = tables.locations.filter(
      (row) =>
        !row.deleted_at ||
        locationReferenceKeys.has(`${row.profile_id}:${row.id}`)
    );
    const doctorProfileKeys = new Set(
      tables.doctors.map((row) => `${row.profile_id}:${row.id}`)
    );
    const locationProfileKeys = new Set(
      tables.locations.map((row) => `${row.profile_id}:${row.id}`)
    );
    const activeDoctorIds = new Set(
      tables.doctors
        .filter((row) => !row.deleted_at)
        .map((row) => String(row.id))
    );
    const activeLocationIds = new Set(
      tables.locations
        .filter((row) => !row.deleted_at)
        .map((row) => String(row.id))
    );
    const activeAppointmentIds = new Set(
      tables.appointments.map((r) => String(r.id))
    );
    const activeMoodIds = new Set(tables.mood_entries.map((r) => String(r.id)));
    const medicationsWithHistory = new Set(
      tables.medication_logs.map((row) => String(row.medication_id))
    );
    tables.medications = tables.medications.filter(
      (row) =>
        !row.deleted_at || medicationsWithHistory.has(String(row.id))
    );
    const exportedMedicationProfiles = new Map(
      tables.medications.map((row) => [
        String(row.id),
        String(row.profile_id),
      ])
    );
    const activeExamIds = new Set(tables.exams.map((r) => String(r.id)));
    const activeJournalIds = new Set(
      tables.journal_entries.map((r) => String(r.id))
    );
    const activeConditionIds = new Set(
      tables.clinical_conditions.map((r) => String(r.id))
    );

    const keepIfActive = (val: unknown, validSet: Set<string>): unknown =>
      typeof val === 'string' && validSet.has(val) ? val : null;
    const keepIfSameProfile = (
      val: unknown,
      profileId: unknown,
      validSet: Set<string>
    ): unknown =>
      typeof val === 'string' &&
      validSet.has(`${profileId}:${val}`)
        ? val
        : null;

    tables.appointments = tables.appointments.map((r) => ({
      ...r,
      doctor_id: keepIfSameProfile(r.doctor_id, r.profile_id, doctorProfileKeys),
      location_id: keepIfSameProfile(
        r.location_id,
        r.profile_id,
        locationProfileKeys
      ),
      parent_appointment_id: keepIfActive(
        r.parent_appointment_id,
        activeAppointmentIds
      ),
    }));
    tables.medications = tables.medications.map((r) => ({
      ...r,
      doctor_id: keepIfSameProfile(r.doctor_id, r.profile_id, doctorProfileKeys),
    }));
    tables.medication_logs = tables.medication_logs.filter(
      (r) =>
        exportedMedicationProfiles.get(String(r.medication_id)) ===
        String(r.profile_id)
    );
    tables.journal_entries = tables.journal_entries.map((r) => ({
      ...r,
      mood_entry_id: keepIfActive(r.mood_entry_id, activeMoodIds),
    }));
    tables.exams = tables.exams.map((r) => ({
      ...r,
      doctor_id: keepIfSameProfile(r.doctor_id, r.profile_id, doctorProfileKeys),
      location_id: keepIfSameProfile(
        r.location_id,
        r.profile_id,
        locationProfileKeys
      ),
      appointment_id: keepIfActive(r.appointment_id, activeAppointmentIds),
    }));
    tables.clinical_conditions = tables.clinical_conditions.map((r) => ({
      ...r,
      doctor_id: keepIfActive(r.doctor_id, activeDoctorIds),
    }));
    tables.clinical_condition_history =
      tables.clinical_condition_history.filter(
        (r) =>
          activeProfileIds.has(String(r.profile_id)) &&
          activeConditionIds.has(String(r.condition_id))
      );
    tables.medical_history_events = tables.medical_history_events.map((r) => ({
      ...r,
      location_id: keepIfActive(r.location_id, activeLocationIds),
      doctor_id: keepIfActive(r.doctor_id, activeDoctorIds),
    }));
    tables.clinical_notes = tables.clinical_notes.map((r) => ({
      ...r,
      doctor_id: keepIfActive(r.doctor_id, activeDoctorIds),
      appointment_id: keepIfActive(r.appointment_id, activeAppointmentIds),
      exam_id: keepIfActive(r.exam_id, activeExamIds),
      journal_entry_id: keepIfActive(r.journal_entry_id, activeJournalIds),
    }));

    // Validação defensiva de anexos: evita exportar referências órfãs para
    // entidades conhecidas que tenham sido removidas, preservando tipos opcionais/futuros.
    const activeEntityIdsByType: Record<string, Set<string>> = {
      exam: activeExamIds,
      clinical_condition: activeConditionIds,
      medical_history: new Set(
        tables.medical_history_events.map((r) => String(r.id))
      ),
      clinical_note: new Set(tables.clinical_notes.map((r) => String(r.id))),
      vaccine: new Set(tables.vaccines.map((r) => String(r.id))),
      health_plan: new Set(tables.health_plans.map((r) => String(r.id))),
    };
    tables.attachments = tables.attachments.filter((att) => {
      const entityType = String(att.entity_type ?? '');
      const entityId = String(att.entity_id ?? '');
      const filePath = String(att.file_path ?? '');
      if (!entityType || !entityId || !filePath) return false;
      const knownSet = activeEntityIdsByType[entityType];
      if (!knownSet) return true;
      return knownSet.has(entityId);
    });

    // Remove configurações internas efêmeras e nunca vaza hash/salt/estado de bloqueio
    // do PIN em backups não criptografados
    tables.app_settings = tables.app_settings.filter((row) => {
      const key = String(row.key ?? '');
      if (INTERNAL_EPHEMERAL_SETTINGS.has(key)) return false;
      if (!isEncrypted && SECURITY_KEY_SET.has(key)) return false;
      return true;
    });

    const attachmentBlobs: Record<string, AttachmentBlobBackup> = {};
    const attachmentRows = tables.attachments ?? [];

    for (const row of attachmentRows) {
      if (row.deleted_at) continue;
      const storageKey = String(row.file_path ?? '');
      const mimeType = String(row.mime_type ?? 'application/octet-stream');
      if (!storageKey) continue;

      const blob = await attachmentStorage.getFileBlob(storageKey, mimeType);
      if (!blob) {
        throw new Error(
          `Não foi possível gerar o backup: o arquivo do anexo "${String(row.file_name ?? storageKey)}" não foi encontrado no armazenamento local.`
        );
      }
      const buffer = await blob.arrayBuffer();
      attachmentBlobs[storageKey] = {
        mimeType,
        base64: arrayBufferToBase64(buffer),
      };
    }

    const payload: BackupPayload = {
      app: 'Minha Saude',
      schemaVersion: CURRENT_BACKUP_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      tables,
      attachmentBlobs,
    };

    const json = JSON.stringify(payload, null, 2);
    if (trimmedPassword) {
      return encryptBackupPayload(json, trimmedPassword);
    }
    return json;
  },

  async inspectBackupFile(rawJson: string): Promise<BackupInspectionResult> {
    const validated = await validateAndNormalizeBackup(rawJson);
    return {
      schemaVersion: validated.schemaVersion,
      exportedAt: validated.exportedAt,
      profilesCount: validated.normalizedTables.profiles.filter(
        (p) => !p.deleted_at
      ).length,
      recordsCount: validated.totalRecords,
      filesCount: Object.keys(validated.validBlobs).length,
      backupHasPin: validated.backupHasPin,
      warnings: validated.warnings,
    };
  },

  async importAllData(
    rawJson: string,
    options: ImportBackupOptions = {}
  ): Promise<{
    recordsCount: number;
    filesCount: number;
    notificationsRescheduled: boolean;
  }> {
    const restoreSecuritySettings = options.restoreSecuritySettings === true;
    const validated = await validateAndNormalizeBackup(rawJson, options.signal);
    throwIfRestoreAborted(options.signal);
    const { normalizedTables, validBlobs, attachmentMeta } = validated;

    const tablesToWrite: Record<TableNameV5, Record<string, unknown>[]> = {
      ...normalizedTables,
      app_settings: [...normalizedTables.app_settings],
    };

    const validProfileIds = new Set(
      tablesToWrite.profiles
        .filter((p) => !p.deleted_at)
        .map((p) => String(p.id))
    );
    const firstValidProfileId =
      Array.from(validProfileIds)[0] ?? DEFAULT_PROFILE_ID;
    tablesToWrite.app_settings = tablesToWrite.app_settings.map((row) =>
      row.key === 'active_profile_id' &&
      !validProfileIds.has(String(row.value ?? ''))
        ? { ...row, value: firstValidProfileId }
        : row
    );

    const stagedFiles = remapBackupAttachmentPaths(
      tablesToWrite,
      validBlobs,
      attachmentMeta
    );
    const stagedPaths = Array.from(stagedFiles.keys());
    try {
      for (const [storageKey, file] of stagedFiles) {
        throwIfRestoreAborted(options.signal);
        await attachmentStorage.saveFile(storageKey, file);
        throwIfRestoreAborted(options.signal);
      }
    } catch (error) {
      return removeStagedRestoreFiles(stagedPaths, error);
    }

    let recordsCount = 0;
    let obsoleteAttachmentPaths: string[] = [];
    try {
      await db.transaction(async (tx) => {
        throwIfRestoreAborted(options.signal);
        // Adia validação de FKs até o COMMIT, protegendo autorreferências
        // (ex.: appointments.parent_appointment_id) sem desativar integridade.
        await tx.exec('PRAGMA defer_foreign_keys = ON;');
        obsoleteAttachmentPaths = (
          await tx.query<{ file_path: string }>(
            'SELECT file_path FROM attachments;'
          )
        )
          .map((attachment) => attachment.file_path)
          .filter(Boolean);

        // Preserva as configurações locais de segurança salvo autorização explícita.
        const currentSecurityRows = restoreSecuritySettings
          ? []
          : await tx.query<Record<string, unknown>>(
              `SELECT key, value, updated_at FROM app_settings
               WHERE key IN (${SECURITY_SETTING_KEYS.map(() => '?').join(', ')});`,
              [...SECURITY_SETTING_KEYS]
            );
        const backupNonSecuritySettings = normalizedTables.app_settings.filter(
          (row) => !SECURITY_KEY_SET.has(String(row.key ?? ''))
        );
        tablesToWrite.app_settings = restoreSecuritySettings
          ? normalizedTables.app_settings
          : [...backupNonSecuritySettings, ...currentSecurityRows];
        tablesToWrite.app_settings = tablesToWrite.app_settings.map((row) =>
          row.key === 'active_profile_id' &&
          !validProfileIds.has(String(row.value ?? ''))
            ? { ...row, value: firstValidProfileId }
            : row
        );

        for (const table of [...BACKUP_TABLES_V5].reverse()) {
          await tx.run(`DELETE FROM ${table};`);
        }

        for (const table of BACKUP_TABLES_V5) {
          for (const row of tablesToWrite[table]) {
            throwIfRestoreAborted(options.signal);
            const columns = Object.keys(row);
            const placeholders = columns.map(() => '?').join(', ');
            const values = columns.map((column) => row[column]);
            await tx.run(
              `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders});`,
              values
            );
            recordsCount += 1;
          }
        }
        throwIfRestoreAborted(options.signal);
      });
    } catch (error) {
      return removeStagedRestoreFiles(stagedPaths, error);
    }

    await cleanupObsoleteAttachments(obsoleteAttachmentPaths);
    const notificationsRescheduled = await tryRescheduleRestoredNotifications();
    return {
      recordsCount,
      filesCount: stagedFiles.size,
      notificationsRescheduled,
    };
  },

  /**
   * Procedimento seguro de recuperação de acesso a partir de um backup já validado
   * (e obrigatoriamente descriptografado com a senha AES-GCM, caso criptografado).
   * Substitui integralmente todos os dados bloqueados do dispositivo e grava um
   * novo PIN de 6 dígitos (PBKDF2) de forma atômica, sem nunca expor dados antigos.
   */
  async recoverAccessWithBackup(
    plainBackupJson: string,
    newPin: string,
    options: { signal?: AbortSignal } = {}
  ): Promise<{
    recordsCount: number;
    filesCount: number;
    notificationsRescheduled: boolean;
  }> {
    if (isEncryptedBackupEnvelope(plainBackupJson)) {
      throw new Error(
        'Backup criptografado: informe a senha de criptografia antes de recuperar o acesso.'
      );
    }
    if (!isValidSixDigitPin(newPin)) {
      throw new Error('A nova senha deve conter exatamente 6 dígitos numéricos.');
    }

    const validated = await validateAndNormalizeBackup(
      plainBackupJson,
      options.signal
    );
    throwIfRestoreAborted(options.signal);
    const { normalizedTables, validBlobs, attachmentMeta } = validated;
    const now = new Date().toISOString();

    const newSecurityRows = await createRecoveryPinSettingsRows(newPin, now);
    const backupNonSecuritySettings = normalizedTables.app_settings.filter(
      (row) => !SECURITY_KEY_SET.has(String(row.key ?? ''))
    );

    const tablesToWrite: Record<TableNameV5, Record<string, unknown>[]> = {
      ...normalizedTables,
      app_settings: [...backupNonSecuritySettings, ...newSecurityRows],
    };

    const validProfileIds = new Set(
      tablesToWrite.profiles
        .filter((p) => !p.deleted_at)
        .map((p) => String(p.id))
    );
    const firstValidProfileId =
      Array.from(validProfileIds)[0] ?? DEFAULT_PROFILE_ID;
    tablesToWrite.app_settings = tablesToWrite.app_settings.map((row) =>
      row.key === 'active_profile_id' &&
      !validProfileIds.has(String(row.value ?? ''))
        ? { ...row, value: firstValidProfileId }
        : row
    );

    const stagedFiles = remapBackupAttachmentPaths(
      tablesToWrite,
      validBlobs,
      attachmentMeta
    );
    const stagedPaths = Array.from(stagedFiles.keys());
    try {
      for (const [storageKey, file] of stagedFiles) {
        throwIfRestoreAborted(options.signal);
        await attachmentStorage.saveFile(storageKey, file);
        throwIfRestoreAborted(options.signal);
      }
    } catch (error) {
      return removeStagedRestoreFiles(stagedPaths, error);
    }

    let recordsCount = 0;
    let obsoleteAttachmentPaths: string[] = [];
    try {
      await db.transaction(async (tx) => {
        throwIfRestoreAborted(options.signal);
        await tx.exec('PRAGMA defer_foreign_keys = ON;');
        obsoleteAttachmentPaths = (
          await tx.query<{ file_path: string }>(
            'SELECT file_path FROM attachments;'
          )
        )
          .map((attachment) => attachment.file_path)
          .filter(Boolean);

        for (const table of [...BACKUP_TABLES_V5].reverse()) {
          await tx.run(`DELETE FROM ${table};`);
        }

        for (const table of BACKUP_TABLES_V5) {
          for (const row of tablesToWrite[table]) {
            throwIfRestoreAborted(options.signal);
            const columns = Object.keys(row);
            const placeholders = columns.map(() => '?').join(', ');
            const values = columns.map((column) => row[column]);
            await tx.run(
              `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders});`,
              values
            );
            recordsCount += 1;
          }
        }
        throwIfRestoreAborted(options.signal);
      });
    } catch (error) {
      return removeStagedRestoreFiles(stagedPaths, error);
    }

    await cleanupObsoleteAttachments(obsoleteAttachmentPaths);
    try {
      await appLockService.resetFailedAttempts();
    } catch (error) {
      console.error(
        'O backup foi restaurado, mas não foi possível limpar as tentativas de PIN:',
        error
      );
    }
    try {
      await nativeFileService.cleanupExportCache();
    } catch (error) {
      console.error(
        'O backup foi restaurado, mas não foi possível limpar o cache de exportação:',
        error
      );
    }
    const notificationsRescheduled = await tryRescheduleRestoredNotifications();
    return {
      recordsCount,
      filesCount: stagedFiles.size,
      notificationsRescheduled,
    };
  },

  async clearAllData(): Promise<void> {
    let obsoleteAttachmentPaths: string[] = [];
    const reverseOrder = [...BACKUP_TABLES_V5].reverse();
    await db.transaction(async (tx) => {
      obsoleteAttachmentPaths = (
        await tx.query<{ file_path: string }>(
          'SELECT file_path FROM attachments;'
        )
      )
        .map((attachment) => attachment.file_path)
        .filter(Boolean);

      for (const table of reverseOrder) {
        await tx.run(`DELETE FROM ${table};`);
      }

      const now = new Date().toISOString();
      await tx.run(
        `INSERT OR IGNORE INTO profiles (
          id, name, relationship_label, avatar_accent, is_primary,
          onboarding_status, onboarding_step, onboarding_completed_at,
          created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, 1, 'pending', NULL, NULL, ?, ?, NULL);`,
        [DEFAULT_PROFILE_ID, 'Meu perfil', 'Titular', 'sage', now, now]
      );

      // Recria o registro singleton obrigatório de preferências de notificação
      await tx.run(
        `INSERT OR REPLACE INTO notification_preferences (
          id, mood_reminder_enabled, mood_reminder_time, sleep_reminder_enabled, sleep_reminder_time, updated_at
        ) VALUES (1, 0, '20:00', 0, '22:30', ?);`,
        [now]
      );
    });

    // Só remove os binários locais, cache temporário e cancela notificações após a transação confirmar
    await cleanupObsoleteAttachments(obsoleteAttachmentPaths);

    await appLockService.resetFailedAttempts();
    await nativeFileService.cleanupExportCache();
    await notificationService.cancelAllScheduledNotifications();
  },
};
