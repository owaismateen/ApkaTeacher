import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type {
  AccessibilityMode,
  BoardQuestion,
  MasteryRecord,
  StudentProfile,
  StudySession,
} from "@/types";

export interface Database {
  public: {
    Tables: {
      students: {
        Row: {
          id: string;
          name: string;
          board: string;
          grade: string;
          accessibility_mode: AccessibilityMode;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          board: string;
          grade: string;
          accessibility_mode?: AccessibilityMode;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          board?: string;
          grade?: string;
          accessibility_mode?: AccessibilityMode;
          created_at?: string;
        };
        Relationships: [];
      };
      study_sessions: {
        Row: {
          id: string;
          student_id: string;
          subject: string;
          topic_title: string;
          explanation_urdu: string;
          explanation_english: string;
          board_questions: BoardQuestion[];
          created_at: string;
        };
        Insert: {
          id?: string;
          student_id: string;
          subject: string;
          topic_title: string;
          explanation_urdu: string;
          explanation_english: string;
          board_questions?: BoardQuestion[];
          created_at?: string;
        };
        Update: {
          id?: string;
          student_id?: string;
          subject?: string;
          topic_title?: string;
          explanation_urdu?: string;
          explanation_english?: string;
          board_questions?: BoardQuestion[];
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "study_sessions_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      mastery_tracker: {
        Row: {
          id: string;
          student_id: string;
          subject: string;
          topic_name: string;
          mastery_score: number;
          weak_concepts: string[];
          revision_notes: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          student_id: string;
          subject: string;
          topic_name: string;
          mastery_score?: number;
          weak_concepts?: string[];
          revision_notes?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          student_id?: string;
          subject?: string;
          topic_name?: string;
          mastery_score?: number;
          weak_concepts?: string[];
          revision_notes?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "mastery_tracker_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

let cachedClient: SupabaseClient<Database> | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export function getSupabaseClient(): SupabaseClient<Database> {
  if (cachedClient) {
    return cachedClient;
  }

  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!rawUrl || !anonKey) {
    throw new Error(
      "Supabase environment variables NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are required."
    );
  }

  let normalizedUrl = rawUrl.trim();
  try {
    normalizedUrl = new URL(normalizedUrl).origin;
  } catch {
    normalizedUrl = normalizedUrl.replace(/\/rest\/v1\/?$/i, "").replace(/\/+$/, "");
  }

  cachedClient = createClient<Database>(normalizedUrl, anonKey.trim(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return cachedClient;
}

export async function ensureStudentRecordExists(
  studentId: string,
  defaults?: {
    name?: string;
    board?: string;
    grade?: string;
    accessibility_mode?: AccessibilityMode;
  }
): Promise<void> {
  const cleanId = studentId.trim();
  if (!cleanId) {
    throw new Error("studentId is required.");
  }

  const supabase = getSupabaseClient();
  const { data: existing, error: selectError } = await supabase
    .from("students")
    .select("id")
    .eq("id", cleanId)
    .maybeSingle();

  if (selectError) {
    throw new Error(`Failed to verify student: ${selectError.message}`);
  }

  if (existing) {
    return;
  }

  const { error: upsertError } = await supabase
    .from("students")
    .upsert(
      {
        id: cleanId,
        name: defaults?.name?.trim() || "Student",
        board: defaults?.board?.trim() || "General",
        grade: defaults?.grade?.trim() || "General",
        accessibility_mode: defaults?.accessibility_mode || "standard",
      },
      { onConflict: "id", ignoreDuplicates: true }
    );

  if (upsertError) {
    throw new Error(`Failed to ensure student record: ${upsertError.message}`);
  }
}

export async function upsertMasteryRecord(params: {
  studentId: string;
  subject: string;
  topicName: string;
  masteryScore: number;
  weakConcepts: string[];
  revisionNotes: string;
  onlyIfMissing?: boolean;
  mergeWeakConcepts?: boolean;
}): Promise<MasteryRecord | null> {
  await ensureStudentRecordExists(params.studentId);
  const supabase = getSupabaseClient();
  const normalizedScore = Math.max(0, Math.min(100, Math.round(params.masteryScore)));

  const { data: existing, error: selectError } = await supabase
    .from("mastery_tracker")
    .select("*")
    .eq("student_id", params.studentId)
    .eq("subject", params.subject)
    .eq("topic_name", params.topicName)
    .maybeSingle();

  if (selectError) {
    throw new Error(`Failed to query mastery_tracker: ${selectError.message}`);
  }

  if (existing && params.onlyIfMissing) {
    return existing;
  }

  if (existing) {
    const incomingWeak = params.weakConcepts.map((c) => c.trim()).filter(Boolean);
    const mergedWeak = params.mergeWeakConcepts
      ? Array.from(new Set([...(existing.weak_concepts ?? []), ...incomingWeak]))
      : Array.from(new Set(incomingWeak));
    const { data: updated, error: updateError } = await supabase
      .from("mastery_tracker")
      .update({
        mastery_score: normalizedScore,
        weak_concepts: mergedWeak,
        revision_notes: params.revisionNotes,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id)
      .select("*")
      .single();

    if (updateError) {
      throw new Error(`Failed to update mastery_tracker: ${updateError.message}`);
    }

    return updated;
  }

  const { data: inserted, error: insertError } = await supabase
    .from("mastery_tracker")
    .insert({
      student_id: params.studentId,
      subject: params.subject,
      topic_name: params.topicName,
      mastery_score: normalizedScore,
      weak_concepts: params.weakConcepts.map((c) => c.trim()).filter(Boolean),
      revision_notes: params.revisionNotes,
      updated_at: new Date().toISOString(),
    })
    .select("*")
    .single();

  if (insertError) {
    throw new Error(`Failed to insert mastery_tracker: ${insertError.message}`);
  }

  return inserted;
}

export async function insertStudySessionRecord(params: {
  studentId: string;
  subject: string;
  topicTitle: string;
  explanationUrdu: string;
  explanationEnglish: string;
  boardQuestions: BoardQuestion[];
}): Promise<StudySession> {
  await ensureStudentRecordExists(params.studentId);
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("study_sessions")
    .insert({
      student_id: params.studentId,
      subject: params.subject,
      topic_title: params.topicTitle,
      explanation_urdu: params.explanationUrdu,
      explanation_english: params.explanationEnglish,
      board_questions: params.boardQuestions,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(`Failed to insert study_sessions: ${error?.message ?? "Unknown error"}`);
  }

  return data;
}

export async function fetchStudentProfile(
  studentId: string
): Promise<StudentProfile | null> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("students")
    .select("*")
    .eq("id", studentId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch student: ${error.message}`);
  }

  return data;
}
