CREATE TABLE IF NOT EXISTS students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  board TEXT NOT NULL,
  grade TEXT NOT NULL,
  accessibility_mode TEXT NOT NULL DEFAULT 'standard',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS study_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  topic_title TEXT NOT NULL,
  explanation_urdu TEXT NOT NULL,
  explanation_english TEXT NOT NULL,
  board_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mastery_tracker (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  topic_name TEXT NOT NULL,
  mastery_score INT NOT NULL DEFAULT 0,
  weak_concepts TEXT[] NOT NULL DEFAULT '{}',
  revision_notes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT mastery_tracker_student_subject_topic_key UNIQUE (student_id, subject, topic_name)
);

CREATE INDEX IF NOT EXISTS idx_study_sessions_student_created
  ON study_sessions (student_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_mastery_tracker_student_updated
  ON mastery_tracker (student_id, updated_at DESC);
