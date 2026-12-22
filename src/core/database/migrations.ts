export interface Migration {
  version: number;
  name: string;
  statements: string[];
}

export const DEFAULT_PROFILE_ID = 'profile-default-primary';

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: '001_initial_schema',
    statements: [
      `CREATE TABLE IF NOT EXISTS doctors (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        specialty TEXT,
        phone TEXT,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_doctors_name ON doctors(name);`,

      `CREATE TABLE IF NOT EXISTS locations (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'clinica',
        address TEXT,
        phone TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_locations_name ON locations(name);`,

      `CREATE TABLE IF NOT EXISTS appointments (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        doctor_id TEXT REFERENCES doctors(id) ON DELETE SET NULL,
        location_id TEXT REFERENCES locations(id) ON DELETE SET NULL,
        date_time TEXT NOT NULL,
        reason TEXT,
        notes TEXT,
        preparation TEXT,
        status TEXT NOT NULL DEFAULT 'agendada',
        parent_appointment_id TEXT REFERENCES appointments(id) ON DELETE SET NULL,
        reminder_minutes INTEGER,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_appointments_date_time ON appointments(date_time);`,
      `CREATE INDEX IF NOT EXISTS idx_appointments_status ON appointments(status);`,

      `CREATE TABLE IF NOT EXISTS mood_entries (
        id TEXT PRIMARY KEY,
        recorded_at TEXT NOT NULL,
        mood TEXT NOT NULL,
        energy INTEGER NOT NULL,
        anxiety INTEGER NOT NULL,
        irritability INTEGER NOT NULL,
        thoughts TEXT NOT NULL,
        impulsivity INTEGER NOT NULL,
        events TEXT,
        notes TEXT,
        tags TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_mood_recorded_at ON mood_entries(recorded_at);`,

      `CREATE TABLE IF NOT EXISTS sleep_entries (
        id TEXT PRIMARY KEY,
        sleep_start TEXT NOT NULL,
        sleep_end TEXT NOT NULL,
        duration_minutes INTEGER NOT NULL,
        quality INTEGER NOT NULL,
        awakenings_count INTEGER NOT NULL DEFAULT 0,
        wake_feeling TEXT,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_sleep_end ON sleep_entries(sleep_end);`,

      `CREATE TABLE IF NOT EXISTS medications (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        presentation TEXT,
        dosage TEXT NOT NULL,
        route TEXT,
        frequency TEXT NOT NULL,
        schedules TEXT NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT,
        doctor_id TEXT REFERENCES doctors(id) ON DELETE SET NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_medications_active ON medications(is_active);`,

      `CREATE TABLE IF NOT EXISTS medication_logs (
        id TEXT PRIMARY KEY,
        medication_id TEXT NOT NULL REFERENCES medications(id) ON DELETE CASCADE,
        scheduled_for TEXT NOT NULL,
        taken_at TEXT,
        status TEXT NOT NULL,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_med_logs_med_date ON medication_logs(medication_id, scheduled_for);`,

      `CREATE TABLE IF NOT EXISTS journal_entries (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        recorded_at TEXT NOT NULL,
        tags TEXT,
        mood_entry_id TEXT REFERENCES mood_entries(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_journal_recorded_at ON journal_entries(recorded_at);`,

      `CREATE TABLE IF NOT EXISTS weight_entries (
        id TEXT PRIMARY KEY,
        weight_kg REAL NOT NULL,
        waist_cm REAL,
        other_measurements TEXT,
        recorded_at TEXT NOT NULL,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_weight_recorded_at ON weight_entries(recorded_at);`,

      `CREATE TABLE IF NOT EXISTS blood_pressure_entries (
        id TEXT PRIMARY KEY,
        systolic INTEGER NOT NULL,
        diastolic INTEGER NOT NULL,
        recorded_at TEXT NOT NULL,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_bp_recorded_at ON blood_pressure_entries(recorded_at);`,

      `CREATE TABLE IF NOT EXISTS heart_rate_entries (
        id TEXT PRIMARY KEY,
        bpm INTEGER NOT NULL,
        recorded_at TEXT NOT NULL,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_hr_recorded_at ON heart_rate_entries(recorded_at);`,

      `CREATE TABLE IF NOT EXISTS exams (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT,
        requested_at TEXT,
        performed_at TEXT,
        location_id TEXT REFERENCES locations(id) ON DELETE SET NULL,
        doctor_id TEXT REFERENCES doctors(id) ON DELETE SET NULL,
        appointment_id TEXT REFERENCES appointments(id) ON DELETE SET NULL,
        status TEXT NOT NULL DEFAULT 'solicitado',
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_exams_name ON exams(name);`,
      `CREATE INDEX IF NOT EXISTS idx_exams_status ON exams(status);`,

      `CREATE TABLE IF NOT EXISTS attachments (
        id TEXT PRIMARY KEY,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        file_name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        file_path TEXT NOT NULL,
        file_size INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_attachments_entity ON attachments(entity_type, entity_id);`,

      `CREATE TABLE IF NOT EXISTS notification_preferences (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        mood_reminder_enabled INTEGER NOT NULL DEFAULT 0,
        mood_reminder_time TEXT NOT NULL DEFAULT '20:00',
        sleep_reminder_enabled INTEGER NOT NULL DEFAULT 0,
        sleep_reminder_time TEXT NOT NULL DEFAULT '22:30',
        updated_at TEXT NOT NULL
      );`,
      `INSERT OR IGNORE INTO notification_preferences (
        id, mood_reminder_enabled, mood_reminder_time, sleep_reminder_enabled, sleep_reminder_time, updated_at
      ) VALUES (1, 0, '20:00', 0, '22:30', '2026-01-01T00:00:00.000Z');`,

      `CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`,
    ],
  },
  {
    version: 2,
    name: '002_profiles_and_modules',
    statements: [
      `CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        relationship_label TEXT,
        avatar_accent TEXT NOT NULL DEFAULT 'sage',
        is_primary INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_profiles_primary ON profiles(is_primary);`,

      `INSERT OR IGNORE INTO profiles (
        id, name, relationship_label, avatar_accent, is_primary, created_at, updated_at, deleted_at
      ) VALUES (
        '${DEFAULT_PROFILE_ID}',
        'Meu perfil',
        'Titular',
        'sage',
        1,
        '2026-01-01T00:00:00.000Z',
        '2026-01-01T00:00:00.000Z',
        NULL
      );`,

      `CREATE TABLE IF NOT EXISTS profile_modules (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        module_key TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL,
        UNIQUE(profile_id, module_key)
      );`,
      `CREATE INDEX IF NOT EXISTS idx_profile_modules_profile ON profile_modules(profile_id);`,

      `ALTER TABLE doctors ADD COLUMN profile_id TEXT REFERENCES profiles(id) ON DELETE CASCADE;`,
      `UPDATE doctors SET profile_id = '${DEFAULT_PROFILE_ID}' WHERE profile_id IS NULL;`,
      `CREATE INDEX IF NOT EXISTS idx_doctors_profile_id ON doctors(profile_id);`,

      `ALTER TABLE locations ADD COLUMN profile_id TEXT REFERENCES profiles(id) ON DELETE CASCADE;`,
      `UPDATE locations SET profile_id = '${DEFAULT_PROFILE_ID}' WHERE profile_id IS NULL;`,
      `CREATE INDEX IF NOT EXISTS idx_locations_profile_id ON locations(profile_id);`,

      `ALTER TABLE appointments ADD COLUMN profile_id TEXT REFERENCES profiles(id) ON DELETE CASCADE;`,
      `UPDATE appointments SET profile_id = '${DEFAULT_PROFILE_ID}' WHERE profile_id IS NULL;`,
      `CREATE INDEX IF NOT EXISTS idx_appointments_profile_id ON appointments(profile_id);`,

      `ALTER TABLE mood_entries ADD COLUMN profile_id TEXT REFERENCES profiles(id) ON DELETE CASCADE;`,
      `UPDATE mood_entries SET profile_id = '${DEFAULT_PROFILE_ID}' WHERE profile_id IS NULL;`,
      `CREATE INDEX IF NOT EXISTS idx_mood_entries_profile_id ON mood_entries(profile_id);`,

      `ALTER TABLE sleep_entries ADD COLUMN profile_id TEXT REFERENCES profiles(id) ON DELETE CASCADE;`,
      `UPDATE sleep_entries SET profile_id = '${DEFAULT_PROFILE_ID}' WHERE profile_id IS NULL;`,
      `CREATE INDEX IF NOT EXISTS idx_sleep_entries_profile_id ON sleep_entries(profile_id);`,

      `ALTER TABLE medications ADD COLUMN profile_id TEXT REFERENCES profiles(id) ON DELETE CASCADE;`,
      `UPDATE medications SET profile_id = '${DEFAULT_PROFILE_ID}' WHERE profile_id IS NULL;`,
      `CREATE INDEX IF NOT EXISTS idx_medications_profile_id ON medications(profile_id);`,

      `ALTER TABLE medication_logs ADD COLUMN profile_id TEXT REFERENCES profiles(id) ON DELETE CASCADE;`,
      `UPDATE medication_logs SET profile_id = '${DEFAULT_PROFILE_ID}' WHERE profile_id IS NULL;`,
      `CREATE INDEX IF NOT EXISTS idx_medication_logs_profile_id ON medication_logs(profile_id);`,

      `ALTER TABLE journal_entries ADD COLUMN profile_id TEXT REFERENCES profiles(id) ON DELETE CASCADE;`,
      `UPDATE journal_entries SET profile_id = '${DEFAULT_PROFILE_ID}' WHERE profile_id IS NULL;`,
      `CREATE INDEX IF NOT EXISTS idx_journal_entries_profile_id ON journal_entries(profile_id);`,

      `ALTER TABLE weight_entries ADD COLUMN profile_id TEXT REFERENCES profiles(id) ON DELETE CASCADE;`,
      `UPDATE weight_entries SET profile_id = '${DEFAULT_PROFILE_ID}' WHERE profile_id IS NULL;`,
      `CREATE INDEX IF NOT EXISTS idx_weight_entries_profile_id ON weight_entries(profile_id);`,

      `ALTER TABLE blood_pressure_entries ADD COLUMN profile_id TEXT REFERENCES profiles(id) ON DELETE CASCADE;`,
      `UPDATE blood_pressure_entries SET profile_id = '${DEFAULT_PROFILE_ID}' WHERE profile_id IS NULL;`,
      `CREATE INDEX IF NOT EXISTS idx_blood_pressure_entries_profile_id ON blood_pressure_entries(profile_id);`,

      `ALTER TABLE heart_rate_entries ADD COLUMN profile_id TEXT REFERENCES profiles(id) ON DELETE CASCADE;`,
      `UPDATE heart_rate_entries SET profile_id = '${DEFAULT_PROFILE_ID}' WHERE profile_id IS NULL;`,
      `CREATE INDEX IF NOT EXISTS idx_heart_rate_entries_profile_id ON heart_rate_entries(profile_id);`,

      `ALTER TABLE exams ADD COLUMN profile_id TEXT REFERENCES profiles(id) ON DELETE CASCADE;`,
      `UPDATE exams SET profile_id = '${DEFAULT_PROFILE_ID}' WHERE profile_id IS NULL;`,
      `CREATE INDEX IF NOT EXISTS idx_exams_profile_id ON exams(profile_id);`,

      `ALTER TABLE attachments ADD COLUMN profile_id TEXT REFERENCES profiles(id) ON DELETE CASCADE;`,
      `UPDATE attachments SET profile_id = '${DEFAULT_PROFILE_ID}' WHERE profile_id IS NULL;`,
      `CREATE INDEX IF NOT EXISTS idx_attachments_profile_id ON attachments(profile_id);`,
    ],
  },
  {
    version: 3,
    name: '003_clinical_record',
    statements: [
      `CREATE TABLE IF NOT EXISTS clinical_profiles (
        profile_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
        full_name TEXT,
        social_name TEXT,
        birth_date TEXT,
        biological_sex TEXT,
        blood_type TEXT,
        height_cm REAL,
        occupation TEXT,
        emergency_contact_name TEXT,
        emergency_contact_phone TEXT,
        emergency_contact_relation TEXT,
        general_notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`,

      `CREATE TABLE IF NOT EXISTS clinical_conditions (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        category TEXT,
        diagnosed_at TEXT,
        doctor_id TEXT REFERENCES doctors(id) ON DELETE SET NULL,
        status TEXT NOT NULL DEFAULT 'ativa',
        severity TEXT,
        cid_code TEXT,
        cid_description TEXT,
        description TEXT,
        notes TEXT,
        archived_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_clinical_conditions_profile ON clinical_conditions(profile_id);`,
      `CREATE INDEX IF NOT EXISTS idx_clinical_conditions_status ON clinical_conditions(status);`,

      `CREATE TABLE IF NOT EXISTS clinical_condition_history (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        condition_id TEXT NOT NULL REFERENCES clinical_conditions(id) ON DELETE CASCADE,
        change_summary TEXT NOT NULL,
        previous_status TEXT,
        new_status TEXT,
        recorded_at TEXT NOT NULL
      );`,
      `CREATE INDEX IF NOT EXISTS idx_condition_history_condition ON clinical_condition_history(condition_id);`,
      `CREATE INDEX IF NOT EXISTS idx_condition_history_profile ON clinical_condition_history(profile_id);`,

      `CREATE TABLE IF NOT EXISTS medical_history_events (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        event_type TEXT NOT NULL,
        title TEXT NOT NULL,
        start_date TEXT,
        end_date TEXT,
        location_id TEXT REFERENCES locations(id) ON DELETE SET NULL,
        facility_name TEXT,
        doctor_id TEXT REFERENCES doctors(id) ON DELETE SET NULL,
        doctor_name_free TEXT,
        description TEXT,
        outcome TEXT,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_medical_history_profile ON medical_history_events(profile_id);`,
      `CREATE INDEX IF NOT EXISTS idx_medical_history_type ON medical_history_events(event_type);`,

      `CREATE TABLE IF NOT EXISTS clinical_allergies (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        substance TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'medicamentosa',
        reaction_type TEXT,
        symptoms TEXT,
        severity TEXT NOT NULL DEFAULT 'moderada',
        identified_at TEXT,
        status TEXT NOT NULL DEFAULT 'ativa',
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_clinical_allergies_profile ON clinical_allergies(profile_id);`,
      `CREATE INDEX IF NOT EXISTS idx_clinical_allergies_severity ON clinical_allergies(severity);`,

      `CREATE TABLE IF NOT EXISTS family_history_entries (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        relationship TEXT NOT NULL,
        condition_name TEXT NOT NULL,
        onset_age INTEGER,
        relative_status TEXT,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_family_history_profile ON family_history_entries(profile_id);`,

      `CREATE TABLE IF NOT EXISTS clinical_notes (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        recorded_at TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'geral',
        content TEXT NOT NULL,
        doctor_id TEXT REFERENCES doctors(id) ON DELETE SET NULL,
        appointment_id TEXT REFERENCES appointments(id) ON DELETE SET NULL,
        exam_id TEXT REFERENCES exams(id) ON DELETE SET NULL,
        journal_entry_id TEXT REFERENCES journal_entries(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_clinical_notes_profile ON clinical_notes(profile_id);`,
      `CREATE INDEX IF NOT EXISTS idx_clinical_notes_recorded_at ON clinical_notes(recorded_at);`,
    ],
  },
  {
    version: 4,
    name: '004_patient_onboarding_state',
    statements: [
      `ALTER TABLE profiles ADD COLUMN onboarding_status TEXT NOT NULL DEFAULT 'pending';`,
      `ALTER TABLE profiles ADD COLUMN onboarding_step TEXT;`,
      `ALTER TABLE profiles ADD COLUMN onboarding_completed_at TEXT;`,

      `UPDATE profiles
       SET
         onboarding_status = 'completed',
         onboarding_step = NULL,
         onboarding_completed_at = COALESCE(updated_at, created_at)
       WHERE deleted_at IS NULL
         AND EXISTS (
           SELECT 1 FROM clinical_profiles cp
           WHERE cp.profile_id = profiles.id
             AND (
               COALESCE(TRIM(cp.full_name), '') <> ''
               OR COALESCE(TRIM(cp.social_name), '') <> ''
               OR COALESCE(TRIM(cp.birth_date), '') <> ''
             )
         );`,

      `UPDATE profiles
       SET
         onboarding_status = 'partial',
         onboarding_step = 'identificacao'
       WHERE deleted_at IS NULL
         AND is_primary = 0
         AND onboarding_status = 'pending';`,

      `INSERT OR REPLACE INTO app_settings (key, value, updated_at)
       SELECT
         'device_onboarding_completed',
         '1',
         (SELECT COALESCE(MAX(updated_at), '2026-01-01T00:00:00.000Z') FROM profiles WHERE deleted_at IS NULL)
       WHERE EXISTS (
         SELECT 1 FROM profiles
         WHERE deleted_at IS NULL AND onboarding_status = 'completed'
       );`,

      `INSERT OR REPLACE INTO app_settings (key, value, updated_at)
       SELECT 'legacy_data_detected', '1', '2026-01-01T00:00:00.000Z'
       WHERE NOT EXISTS (
         SELECT 1 FROM app_settings
         WHERE key = 'device_onboarding_completed' AND value = '1'
       )
       AND (
         EXISTS (
           SELECT 1 FROM profiles
           WHERE deleted_at IS NULL
             AND (id <> '${DEFAULT_PROFILE_ID}' OR TRIM(name) <> 'Meu perfil')
         )
         OR EXISTS (SELECT 1 FROM medications WHERE deleted_at IS NULL)
         OR EXISTS (SELECT 1 FROM appointments WHERE deleted_at IS NULL)
         OR EXISTS (SELECT 1 FROM exams WHERE deleted_at IS NULL)
         OR EXISTS (SELECT 1 FROM mood_entries WHERE deleted_at IS NULL)
         OR EXISTS (SELECT 1 FROM sleep_entries WHERE deleted_at IS NULL)
         OR EXISTS (SELECT 1 FROM journal_entries WHERE deleted_at IS NULL)
         OR EXISTS (SELECT 1 FROM weight_entries WHERE deleted_at IS NULL)
         OR EXISTS (SELECT 1 FROM blood_pressure_entries WHERE deleted_at IS NULL)
         OR EXISTS (SELECT 1 FROM heart_rate_entries WHERE deleted_at IS NULL)
         OR EXISTS (SELECT 1 FROM doctors WHERE deleted_at IS NULL)
         OR EXISTS (SELECT 1 FROM locations WHERE deleted_at IS NULL)
         OR EXISTS (SELECT 1 FROM clinical_conditions WHERE deleted_at IS NULL)
         OR EXISTS (SELECT 1 FROM clinical_allergies WHERE deleted_at IS NULL)
         OR EXISTS (SELECT 1 FROM medical_history_events WHERE deleted_at IS NULL)
         OR EXISTS (SELECT 1 FROM family_history_entries WHERE deleted_at IS NULL)
         OR EXISTS (SELECT 1 FROM clinical_notes WHERE deleted_at IS NULL)
         OR EXISTS (
           SELECT 1 FROM app_settings
           WHERE key = 'security_pin_hash' AND COALESCE(TRIM(value), '') <> ''
         )
       );`,
    ],
  },
  {
    version: 5,
    name: '005_phase2_documents_and_specialized',
    statements: [
      `CREATE TABLE IF NOT EXISTS vaccines (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL,
        dose_number INTEGER,
        total_doses INTEGER,
        manufacturer TEXT,
        location_name TEXT,
        lot_number TEXT,
        next_dose_date TEXT,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_vaccines_profile ON vaccines(profile_id);`,
      `CREATE INDEX IF NOT EXISTS idx_vaccines_applied_at ON vaccines(applied_at);`,

      `CREATE TABLE IF NOT EXISTS health_plans (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        operator_name TEXT NOT NULL,
        membership_number TEXT NOT NULL,
        plan_type TEXT,
        holder_name TEXT,
        dependents TEXT,
        contracted_at TEXT,
        valid_until TEXT,
        support_phone TEXT,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_health_plans_profile ON health_plans(profile_id);`,

      `CREATE TABLE IF NOT EXISTS menstrual_cycles (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        start_date TEXT NOT NULL,
        end_date TEXT,
        flow_intensity TEXT,
        cramps_level TEXT,
        physical_symptoms TEXT,
        emotional_symptoms TEXT,
        mood_changes TEXT,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_menstrual_cycles_profile ON menstrual_cycles(profile_id);`,
      `CREATE INDEX IF NOT EXISTS idx_menstrual_cycles_start ON menstrual_cycles(start_date);`,

      `CREATE TABLE IF NOT EXISTS specialized_records (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        module_key TEXT NOT NULL,
        record_type TEXT NOT NULL,
        title TEXT NOT NULL,
        recorded_at TEXT NOT NULL,
        value_primary TEXT,
        value_secondary TEXT,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_specialized_records_profile_mod ON specialized_records(profile_id, module_key);`,
      `CREATE INDEX IF NOT EXISTS idx_specialized_records_recorded_at ON specialized_records(recorded_at);`,
    ],
  },
  {
    version: 6,
    name: '006_medication_log_prescription_snapshots',
    statements: [
      `ALTER TABLE medication_logs ADD COLUMN medication_name_snapshot TEXT;`,
      `ALTER TABLE medication_logs ADD COLUMN medication_dosage_snapshot TEXT;`,
      `ALTER TABLE medication_logs ADD COLUMN medication_frequency_snapshot TEXT;`,
    ],
  },
];