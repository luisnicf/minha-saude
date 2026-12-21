import { db } from '../../core/database/connection';
import { appLockService } from '../../core/security/appLockService';
import { nowIso } from '../../shared/utils/id';
import { clinicalRepository } from '../clinical/repository';
import type { BiologicalSex, BloodType } from '../clinical/types';
import { profilesRepository } from '../profile/repository';
import type { OnboardingStep } from '../profile/types';
import type { DeviceOnboardingState, LocalProfileSummary } from './types';

const DEVICE_ONBOARDING_COMPLETED_KEY = 'device_onboarding_completed';
const LEGACY_DATA_DETECTED_KEY = 'legacy_data_detected';

const COUNTABLE_DOMAIN_TABLES = [
  'medications',
  'appointments',
  'exams',
  'mood_entries',
  'sleep_entries',
  'journal_entries',
  'weight_entries',
  'blood_pressure_entries',
  'heart_rate_entries',
  'clinical_conditions',
  'clinical_allergies',
  'medical_history_events',
  'family_history_entries',
  'clinical_notes',
] as const;

async function getAppSetting(key: string): Promise<string | null> {
  const rows = await db.query<{ value: string }>(
    'SELECT value FROM app_settings WHERE key = ?;',
    [key]
  );
  return rows[0]?.value ?? null;
}

async function setAppSetting(key: string, value: string): Promise<void> {
  await db.run(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;`,
    [key, value, nowIso()]
  );
}

async function deleteAppSetting(key: string): Promise<void> {
  await db.run('DELETE FROM app_settings WHERE key = ?;', [key]);
}

export const onboardingService = {
  async getDeviceOnboardingState(): Promise<DeviceOnboardingState> {
    const [profiles, completedRaw, legacyRaw, lockSettings] = await Promise.all([
      profilesRepository.listProfiles(),
      getAppSetting(DEVICE_ONBOARDING_COMPLETED_KEY),
      getAppSetting(LEGACY_DATA_DETECTED_KEY),
      appLockService.getSettings(),
    ]);

    const primaryProfile =
      profiles.find((p) => p.is_primary) ?? profiles[0];

    const deviceOnboardingCompleted = completedRaw === '1';
    const legacyDataDetected = legacyRaw === '1';
    const hasPin = lockSettings.hasPin;

    // Regra obrigatória: só entra no prontuário quando o cadastro inicial foi concluído/iniciado E o PIN de 6 dígitos existe.
    if (deviceOnboardingCompleted && hasPin) {
      return {
        mode: 'ready',
        needsOnboarding: false,
        deviceOnboardingCompleted: true,
        legacyDataDetected,
        hasPin: true,
        primaryProfile,
        profiles,
        resumeStep: primaryProfile.onboarding_step ?? 'identificacao',
        primaryStatus: primaryProfile.onboarding_status,
      };
    }

    // Usuário já tinha identificação concluída (ex.: Fase 2 ou backup identificado sem PIN) -> exige apenas definir o PIN obrigatório.
    if (
      (deviceOnboardingCompleted ||
        primaryProfile.onboarding_status === 'completed') &&
      !hasPin
    ) {
      return {
        mode: 'pin_only',
        needsOnboarding: true,
        deviceOnboardingCompleted,
        legacyDataDetected,
        hasPin: false,
        primaryProfile,
        profiles,
        resumeStep: 'seguranca',
        primaryStatus: primaryProfile.onboarding_status,
      };
    }

    // Usuário iniciou o assistente e salvou rascunho antes de definir o PIN -> retoma na etapa pendente.
    if (
      primaryProfile.onboarding_status === 'partial' &&
      primaryProfile.onboarding_step
    ) {
      return {
        mode: 'resume_wizard',
        needsOnboarding: true,
        deviceOnboardingCompleted: false,
        legacyDataDetected,
        hasPin,
        primaryProfile,
        profiles,
        resumeStep: primaryProfile.onboarding_step,
        primaryStatus: primaryProfile.onboarding_status,
      };
    }

    // Usuário existente com registros anteriores (medicamentos, consultas, exames, etc.) sem clinical_profiles preenchido.
    if (legacyDataDetected) {
      return {
        mode: 'legacy_migration',
        needsOnboarding: true,
        deviceOnboardingCompleted: false,
        legacyDataDetected: true,
        hasPin,
        primaryProfile,
        profiles,
        resumeStep: 'identificacao',
        primaryStatus: primaryProfile.onboarding_status,
      };
    }

    // Instalação limpa (primeiro acesso no dispositivo)
    return {
      mode: 'welcome',
      needsOnboarding: true,
      deviceOnboardingCompleted: false,
      legacyDataDetected: false,
      hasPin,
      primaryProfile,
      profiles,
      resumeStep: 'identificacao',
      primaryStatus: primaryProfile.onboarding_status,
    };
  },

  /**
   * Inspeciona os perfis presentes localmente neste dispositivo para a opção
   * "Já tenho um cadastro neste dispositivo" (100% offline, sem dados em nuvem).
   */
  async inspectLocalProfiles(): Promise<LocalProfileSummary[]> {
    const profiles = await profilesRepository.listProfiles();
    const summaries: LocalProfileSummary[] = [];

    for (const profile of profiles) {
      const identification = await clinicalRepository.getIdentification(
        profile.id
      );
      const hasClinicalIdentification = Boolean(
        identification?.full_name?.trim() ||
          identification?.social_name?.trim() ||
          identification?.birth_date?.trim()
      );

      let recordsCount = 0;
      for (const table of COUNTABLE_DOMAIN_TABLES) {
        const rows = await db.query<{ total: number }>(
          `SELECT COUNT(*) AS total FROM ${table} WHERE profile_id = ? AND deleted_at IS NULL;`,
          [profile.id]
        );
        recordsCount += Number(rows[0]?.total ?? 0);
      }

      const displayName =
        identification?.social_name ||
        identification?.full_name ||
        profile.name;

      summaries.push({
        profile,
        hasClinicalIdentification,
        displayName,
        recordsCount,
      });
    }

    return summaries;
  },

  /**
   * Salva a Etapa A (Identificação) preservando o profile_id existente,
   * atualizando o nome de exibição do perfil e gravando o peso inicial em weight_entries.
   */
  async saveStepIdentification(
    profileId: string,
    data: {
      full_name: string;
      social_name?: string | null;
      birth_date?: string | null;
      biological_sex?: BiologicalSex | null;
      blood_type?: BloodType | null;
      height_cm?: number | null;
      initial_weight_kg?: number | null;
    },
    nextStep: OnboardingStep = 'clinica'
  ): Promise<void> {
    const trimmedFullName = data.full_name.trim();
    const trimmedSocialName = data.social_name?.trim() || null;
    if (!trimmedFullName && !trimmedSocialName) {
      throw new Error('Informe ao menos o nome completo ou o nome social.');
    }

    const existing = await clinicalRepository.getIdentification(profileId);
    await clinicalRepository.saveIdentification({
      profile_id: profileId,
      full_name: trimmedFullName || existing?.full_name || null,
      social_name: trimmedSocialName,
      birth_date: data.birth_date ?? existing?.birth_date ?? null,
      biological_sex: data.biological_sex ?? existing?.biological_sex ?? 'nao_informado',
      blood_type: data.blood_type ?? existing?.blood_type ?? 'desconhecido',
      height_cm:
        data.height_cm !== undefined ? data.height_cm : (existing?.height_cm ?? null),
      current_weight_kg: data.initial_weight_kg ?? null,
      occupation: existing?.occupation ?? null,
      emergency_contact_name: existing?.emergency_contact_name ?? null,
      emergency_contact_phone: existing?.emergency_contact_phone ?? null,
      emergency_contact_relation: existing?.emergency_contact_relation ?? null,
      general_notes: existing?.general_notes ?? null,
      syncProfileDisplayName: true,
    });

    await profilesRepository.updateOnboardingState(profileId, {
      status: 'partial',
      step: nextStep,
    });
  },

  /**
   * Salva o contato de emergência (Etapa B) preservando toda a identificação
   * já cadastrada na Etapa A, e avança para a Etapa C (Segurança obrigatória).
   */
  async saveStepClinicalProgress(
    profileId: string,
    emergencyContact?: {
      name?: string | null;
      phone?: string | null;
      relation?: string | null;
    }
  ): Promise<void> {
    if (emergencyContact) {
      const existing = await clinicalRepository.getIdentification(profileId);
      const hasContactInput = Boolean(
        emergencyContact.name?.trim() ||
          emergencyContact.phone?.trim() ||
          emergencyContact.relation?.trim()
      );
      if (hasContactInput || existing) {
        await clinicalRepository.saveIdentification({
          profile_id: profileId,
          full_name: existing?.full_name ?? null,
          social_name: existing?.social_name ?? null,
          birth_date: existing?.birth_date ?? null,
          biological_sex: existing?.biological_sex ?? 'nao_informado',
          blood_type: existing?.blood_type ?? 'desconhecido',
          height_cm: existing?.height_cm ?? null,
          occupation: existing?.occupation ?? null,
          emergency_contact_name:
            emergencyContact.name !== undefined
              ? emergencyContact.name?.trim() || null
              : (existing?.emergency_contact_name ?? null),
          emergency_contact_phone:
            emergencyContact.phone !== undefined
              ? emergencyContact.phone?.trim() || null
              : (existing?.emergency_contact_phone ?? null),
          emergency_contact_relation:
            emergencyContact.relation !== undefined
              ? emergencyContact.relation?.trim() || null
              : (existing?.emergency_contact_relation ?? null),
          general_notes: existing?.general_notes ?? null,
        });
      }
    }

    await profilesRepository.updateOnboardingState(profileId, {
      status: 'partial',
      step: 'seguranca',
    });
  },

  /**
   * Conclui o onboarding após confirmar que o PIN de 6 dígitos obrigatório
   * está configurado. Se o usuário optou por completar informações clínicas
   * posteriormente, mantém o perfil como 'partial' (com aviso discreto no app),
   * porém com dispositivo liberado e protegido pelo PIN.
   */
  async completeOnboardingWithMandatoryPin(
    profileId: string,
    options: { clinicalSavedPartially?: boolean } = {}
  ): Promise<void> {
    const lockSettings = await appLockService.getSettings();
    if (!lockSettings.hasPin) {
      throw new Error(
        'É obrigatório configurar um PIN de 6 dígitos antes de acessar o prontuário.'
      );
    }

    const isPartial = options.clinicalSavedPartially === true;
    await profilesRepository.updateOnboardingState(profileId, {
      status: isPartial ? 'partial' : 'completed',
      step: isPartial ? 'clinica' : null,
      completedAt: isPartial ? null : nowIso(),
    });

    await setAppSetting(DEVICE_ONBOARDING_COMPLETED_KEY, '1');
    await deleteAppSetting(LEGACY_DATA_DETECTED_KEY);
  },

  /**
   * Marca um perfil que estava em estado 'partial' como 'completed' após
   * o usuário complementar as informações clínicas posteriormente.
   */
  async markProfileCompleted(profileId: string): Promise<void> {
    await profilesRepository.updateOnboardingState(profileId, {
      status: 'completed',
      step: null,
      completedAt: nowIso(),
    });
  },
};
