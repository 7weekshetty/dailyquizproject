export const POINTS_PER_CORRECT: number;
export const QUESTIONS_PER_QUIZ: number;
export const MAX_SCORE: number;
export function scoreAttempt(
  key: Record<string, number>,
  answers: Record<string, number | null | undefined>,
): { correct: number; incorrect: number; unanswered: number; score: number };
export function competitionRank<T>(rows: T[], sameRank: (a: T, b: T) => boolean): (T & { rank: number })[];
export interface DailyRow { id: string; score: number; timeTaken: number; finalizedAt: number | string }
export interface AggregateRow { id: string; points: number; correct: number; lastFinalizedAt: number | string }
export function dailyComparator(a: DailyRow, b: DailyRow): number;
export function aggregateComparator(a: AggregateRow, b: AggregateRow): number;
export function rankDaily<T extends DailyRow>(rows: T[]): (T & { rank: number })[];
export function rankAggregate<T extends AggregateRow>(rows: T[]): (T & { rank: number })[];
export function computeStreaks(dates: string[], today: string): { current: number; longest: number };
