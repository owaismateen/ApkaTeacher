export type AccessibilityMode = "standard" | "dyslexia" | "low-vision" | "voice";

export type TeacherEmotion =
  | "encouraging"
  | "excited"
  | "empathetic"
  | "curious"
  | "calm";

export type TtsPlaybackSpeed = 0.85 | 1 | 1.15;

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

export interface QuestionSource {
  label: string;
  type: "uploaded_document" | "verified_web" | "ai_exam_model";
  url?: string;
  reference_detail?: string;
}

export interface BoardQuestion {
  type: "short" | "long" | "mcq" | "analytical";
  marks: number;
  question: string;
  questionUrdu?: string;
  options?: string[];
  answer: string;
  boardReference?: string;
  source?: QuestionSource;
  sourceUrls?: GroundCitation[];
}

export interface DiagramBreakdownItem {
  label: string;
  roleUrdu: string;
  roleEnglish: string;
}

export interface DetailedChapterSection {
  heading: string;
  key_points_urdu: string[];
  key_points_english: string[];
  important_formula_or_rule?: string;
  source_reference: string;
}

export interface DeepChapterSummary {
  isDeepChapter: boolean;
  chapter_overview_urdu: string;
  chapter_overview_english: string;
  detailed_sections: DetailedChapterSection[];
  high_yield_takeaways: string[];
  audio_recap_urdu: string;
}

export interface StudyWebsiteResource {
  title: string;
  url: string;
  domain: string;
  why_useful: string;
  isFallbackSearch?: boolean;
}

export interface CommunityDiscussionResource {
  title: string;
  url: string;
  platform: string;
  summary: string;
  isFallbackSearch?: boolean;
}

export interface YoutubeVideoResource {
  title: string;
  channel_or_source: string;
  url: string;
  timestamp_or_focus_guide: string[];
  hasVerifiedTimestamps?: boolean;
  isFallbackSearch?: boolean;
}

export interface ExternalResourcesBundle {
  study_websites: StudyWebsiteResource[];
  community_discussions: CommunityDiscussionResource[];
  youtube_videos: YoutubeVideoResource[];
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
  deepChapter?: DeepChapterSummary | null;
  externalResources?: ExternalResourcesBundle | null;
  createdAt: string;
}

export interface VivaHistoryItem {
  role: "user" | "model";
  text: string;
  textUrdu?: string;
  textEnglish?: string;
  transcript?: string;
  emotion?: TeacherEmotion;
  toolExecuted?: boolean;
  updatedMastery?: MasteryRecord | null;
  timestamp: string;
}

export interface VivaAgentResponse {
  transcript: string;
  replyUrdu: string;
  replyRomanUrdu: string;
  replyEnglish: string;
  emotion: TeacherEmotion;
  questionNumber: number;
  isRoundComplete: boolean;
  toolExecuted: boolean;
  updatedMastery: MasteryRecord | null;
}

export interface AskTeacherMessage {
  role: "user" | "model";
  text: string;
  textUrdu?: string;
  textRomanUrdu?: string;
  textEnglish?: string;
  transcript?: string;
  emotion?: TeacherEmotion;
  sourceLabel?: string;
  sourceUrl?: string;
  followUpSuggestions?: string[];
  timestamp: string;
}

export interface AskTeacherResponse {
  transcript?: string;
  reply_urdu: string;
  reply_roman_urdu: string;
  reply_english: string;
  emotion: TeacherEmotion;
  source_label: string;
  source_url?: string;
  follow_up_suggestions: string[];
}

export interface MasteryDashboardResponse {
  student: StudentProfile | null;
  mastery: MasteryRecord[];
  sessions: StudySession[];
  overallReadiness: number;
}

export interface WorkMistake {
  step_or_line: string;
  student_wrote: string;
  why_it_is_wrong_urdu: string;
  why_it_is_wrong_english: string;
  guided_hint_urdu: string;
  corrected_step: string;
}

export type WorkVerdict = "correct" | "partially_correct" | "needs_fix";

export interface CheckWorkResult {
  sessionId?: string;
  subject: string;
  topic_title: string;
  verdict: WorkVerdict;
  accuracy_score: number;
  what_you_did_right: string[];
  mistakes_found: WorkMistake[];
  summary_urdu: string;
  summary_roman_urdu: string;
  summary_english: string;
  weak_concepts: string[];
  quick_revision_tip: string;
  dbUpdated: boolean;
  updatedMastery?: MasteryRecord | null;
}
