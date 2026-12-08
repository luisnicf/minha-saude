export interface Migration {
  version: number;
  name: string;
  statements: string[];
}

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
      `CREATE INDEX IF NOT EXISTS idx_exams_performed_at ON exams(performed_at);`,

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
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL UNIQUE,
        enabled INTEGER NOT NULL DEFAULT 1,
        preferred_time TEXT,
        advance_minutes INTEGER,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );`,

      `CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`,
    ],
  },
];