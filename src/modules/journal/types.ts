export interface JournalEntry {
  id: string;
  title: string;
  content: string;
  recorded_at: string;
  tags?: string | null;
  tagsList: string[];
  mood_entry_id?: string | null;
  mood_label?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}