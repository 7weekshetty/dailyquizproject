export const QUESTION_CSV_HEADER: string[];
export const MAX_QUESTION_ROWS: number;
export const MAX_INVITE_ROWS: number;
export function parseCsv(text: string): string[][];
export interface CsvRowError { row: number; field: string; message: string }
export interface ParsedQuestionRow {
  category: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  sourceUrl: string | null;
  difficulty: string;
}
export function validateQuestionCsv(
  text: string,
  activeCategories: string[],
): { ok: boolean; errors: CsvRowError[]; rows: ParsedQuestionRow[] };

/** Downloadable starter CSV (BOM + exact header + two valid example rows). */
export function buildQuestionCsvTemplate(categoryName?: string): string;
