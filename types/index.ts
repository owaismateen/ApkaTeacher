export type AccessibilityMode = "standard" | "dyslexia" | "low-vision" | "voice";

export type StudyLevel =
  | "University (BS / MS)"
  | "College / Inter (Class 11-12)"
  | "School / Matric (Class 9-10)"
  | "Entry Tests (MDCAT / ECAT / NET / CSS / IELTS)"
  | "Self-Study / Independent Learner";

export type ExamFocus =
  | "Concept Mastery and Deep Understanding"
  | "University Exams and Assignments"
  | "Entry Test Prep (MCQs and Speed Concepts)"
  | "Pakistani Boards (BISE / FBISE)"
  | "O / A Levels";

export interface StudentProfile {
  id: string;
  name: string;
  board: ExamFocus | string;
  grade: StudyLevel | string;
  accessibility_mode: AccessibilityMode;
  created_at: string;
}

export interface GroundCitation {
  title: string;
  uri: string;
}

export interface BoardQuestion {
  type: "short" | "long" | "mcq" | "analytical";
  marks: number;
  question: string;
  questionUrdu?: string;
  answer: string;
  boardReference?: string;
  sourceUrls?: GroundCitation[];
}

export interface DiagramBreakdownItem {
  label: string;
  roleUrdu: string;
  roleEnglish: string;
}

export interface StudySession {
  id: string;
  student_id: string;
  subject: string;
  topic_title: string;
  explanation_urdu: string;
  explanation_english: string;
  board_questions: BoardQuestion[];
  created_at: string;
}

export interface MasteryRecord {
  id: string;
  student_id: string;
  subject: string;
  topic_name: string;
  mastery_score: number;
  weak_concepts: string[];
  revision_notes: string;
  updated_at: string;
}

export interface ScanLessonResult {
  sessionId: string;
  subject: string;
  topicTitle: string;
  explanationUrdu: string;
  explanationUrduChunks: string[];
  explanationRomanUrdu: string;
  explanationEnglish: string;
  keyTerms: string[];
  diagramBreakdown: DiagramBreakdownItem[];
  boardQuestions: BoardQuestion[];
  citations: GroundCitation[];
  createdAt: string;
}

export interface VivaHistoryItem {
  role: "user" | "model";
  text: string;
  textUrdu?: string;
  textEnglish?: string;
  transcript?: string;
  toolExecuted?: boolean;
  updatedMastery?: MasteryRecord | null;
  timestamp: string;
}

export interface VivaAgentResponse {
  transcript: string;
  replyUrdu: string;
  replyRomanUrdu: string;
  replyEnglish: string;
  questionNumber: number;
  isRoundComplete: boolean;
  toolExecuted: boolean;
  updatedMastery: MasteryRecord | null;
}

export interface MasteryDashboardResponse {
  student: StudentProfile | null;
  mastery: MasteryRecord[];
  sessions: StudySession[];
  overallReadiness: number;
}
