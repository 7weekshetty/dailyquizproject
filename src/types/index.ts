// Shapes returned by the database RPCs (see supabase/migrations). Kept in one place so pages stay honest about the contract.

export type AttemptInfo = {
  attempt_id: string;
  quiz_id: string;
  quiz_date: string;
  status: "in_progress" | "finalized";
  finalization_type: "manual" | "timeout" | null;
  started_at: string;
  deadline_at: string;
  finalized_at: string | null;
  score: number | null;
  correct_count: number | null;
  incorrect_count: number | null;
  unanswered_count: number | null;
  time_taken_seconds: number | null;
  points_awarded: number | null;
  server_now: string;
};

export type DailyQuizState = {
  server_now: string;
  ist_date: string;
  availability: "none" | "upcoming" | "open" | "closed";
  quiz: { id: string; title: string; description: string | null; quiz_date: string; starts_at: string; ends_at: string; question_count: number; duration_seconds: number } | null;
  attempt: AttemptInfo | null;
};

export type AttemptContent = {
  attempt: AttemptInfo;
  questions: { id: string; order: number; prompt: string; category: string | null; options: string[] }[];
  answers: Record<string, number>;
};

export type Review = {
  attempt: AttemptInfo;
  quiz: { id: string; title: string; quiz_date: string; ends_at: string };
  revealed: boolean;
  questions: {
    id: string; order: number; prompt: string; category: string | null; options: string[];
    selected_option: number | null; correct_index: number; is_correct: boolean; explanation: string; source_reference: string | null;
  }[];
};

export type LeaderboardRow = { rank: number; display_name: string; points: number; correct_count: number; time_taken_seconds: number | null; is_me?: boolean };
export type Leaderboard = {
  type: "daily" | "weekly" | "alltime";
  period_start: string | null;
  period_end: string | null;
  total: number;
  rows: LeaderboardRow[];
  me: LeaderboardRow | null;
};

export type DashboardMetrics = {
  total_points: number;
  quizzes_completed: number;
  average_score: number | null;
  accuracy_percent: number | null;
  streak: { current: number; longest: number };
  daily_rank: { rank: number; points: number } | null;
  weekly_rank: { rank: number; points: number } | null;
  alltime_rank: { rank: number; points: number } | null;
  recent: { attempt_id: string; quiz_date: string; score: number; correct_count: number }[];
};

export type ActivityDay = { date: string; points: number; participated: boolean };

export type HistoryRow = {
  attempt_id: string; quiz_date: string; title: string; status: string; finalization_type: string | null; score: number | null;
  correct_count: number | null; incorrect_count: number | null; unanswered_count: number | null; points_awarded: number | null;
  time_taken_seconds: number | null; finalized_at: string | null;
};

export type CalendarDay = { date: string; attempt_id: string | null; score: number | null; state: "completed" | "in_progress" | "missed" | "available" | "upcoming" };

export type NotificationItem = { id: string; type: string; title: string; body: string; metadata: Record<string, unknown>; read_at: string | null; created_at: string };
