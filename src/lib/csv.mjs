// RFC 4180-style CSV parsing and question-import validation. Pure and unit-tested.
// The database re-validates everything (admin_import_questions); this gives early row-level feedback.

export const QUESTION_CSV_HEADER = [
  "category", "question", "option_a", "option_b", "option_c", "option_d",
  "correct_option", "explanation", "source_url", "difficulty",
];
export const MAX_QUESTION_ROWS = 250;
export const MAX_INVITE_ROWS = 100;
const DIFFICULTIES = new Set(["easy", "medium", "hard"]);

/**
 * Downloadable starter file for question import: the exact header plus two example rows that pass validation.
 * Starts with a UTF-8 byte-order mark so Excel opens non-English text correctly (parseCsv strips it).
 */
export function buildQuestionCsvTemplate(categoryName = "General Knowledge") {
  const esc = (v) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const rows = [
    QUESTION_CSV_HEADER,
    [categoryName, "Which gas do plants absorb for photosynthesis?", "Oxygen", "Nitrogen", "Carbon dioxide", "Hydrogen", "C",
      "Plants take in carbon dioxide and release oxygen during photosynthesis.", "https://www.britannica.com/science/photosynthesis", "easy"],
    [categoryName, "Who was the first Prime Minister of independent India?", "Sardar Patel", "Jawaharlal Nehru", "Lal Bahadur Shastri", "B. R. Ambedkar", "2",
      "Jawaharlal Nehru served as Prime Minister from 1947 to 1964.", "", "medium"],
  ];
  return "\uFEFF" + rows.map((r) => r.map(esc).join(",")).join("\r\n") + "\r\n";
}

/** Parse CSV text into an array of string arrays. Handles quotes, escaped quotes, CRLF, embedded newlines. */
export function parseCsv(text) {
  const src = text.replace(/^﻿/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += ch; i++; continue;
    }
    if (ch === '"' && field === "") { inQuotes = true; i++; continue; }
    if (ch === ",") { row.push(field); field = ""; i++; continue; }
    if (ch === "\r") { i++; continue; }
    if (ch === "\n") { row.push(field); rows.push(row); row = []; field = ""; i++; continue; }
    field += ch; i++;
  }
  if (inQuotes) throw new Error("Unterminated quoted field");
  if (field !== "" || row.length > 0) { row.push(field); rows.push(row); }
  return rows.filter((r) => !(r.length === 1 && r[0].trim() === ""));
}

function isHttpsUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !!u.hostname;
  } catch {
    return false;
  }
}

/**
 * Validate question-import CSV text. `activeCategories` is a list of active category names.
 * Returns { ok, errors: [{row, field, message}], rows: [...normalized] }. Row numbers are
 * spreadsheet-style (header = 1, first data row = 2). Nothing is partially accepted: callers
 * must reject the whole file when errors is non-empty.
 */
export function validateQuestionCsv(text, activeCategories) {
  const errors = [];
  let table;
  try {
    table = parseCsv(text);
  } catch (e) {
    return { ok: false, errors: [{ row: 0, field: "file", message: e.message }], rows: [] };
  }
  if (table.length === 0) return { ok: false, errors: [{ row: 0, field: "file", message: "File is empty" }], rows: [] };

  const header = table[0].map((h) => h.trim().toLowerCase());
  if (header.length !== QUESTION_CSV_HEADER.length || QUESTION_CSV_HEADER.some((h, i) => header[i] !== h)) {
    return {
      ok: false,
      errors: [{ row: 1, field: "header", message: `Header must be exactly: ${QUESTION_CSV_HEADER.join(",")}` }],
      rows: [],
    };
  }
  const dataRows = table.slice(1);
  if (dataRows.length === 0) return { ok: false, errors: [{ row: 0, field: "file", message: "No data rows" }], rows: [] };
  if (dataRows.length > MAX_QUESTION_ROWS) {
    return { ok: false, errors: [{ row: 0, field: "file", message: `At most ${MAX_QUESTION_ROWS} rows per import` }], rows: [] };
  }

  const catLookup = new Map(activeCategories.map((c) => [c.trim().toLowerCase(), c]));
  const rows = [];
  dataRows.forEach((cells, idx) => {
    const rowNo = idx + 2;
    const err = (field, message) => errors.push({ row: rowNo, field, message });
    if (cells.length !== QUESTION_CSV_HEADER.length) {
      err("row", `Expected ${QUESTION_CSV_HEADER.length} columns, found ${cells.length}`);
      return;
    }
    const [category, question, a, b, c, d, correct, explanation, source, difficulty] = cells.map((x) => x.trim());
    const cat = catLookup.get(category.toLowerCase());
    if (!cat) err("category", `Unknown or inactive category "${category}"`);
    if (!question) err("question", "Question is required");
    const options = [a, b, c, d];
    ["option_a", "option_b", "option_c", "option_d"].forEach((f, k) => { if (!options[k]) err(f, "Option is required"); });
    if (options.every(Boolean) && new Set(options.map((o) => o.toLowerCase())).size !== 4) err("options", "Options must be distinct");
    let correctIndex = -1;
    const upper = correct.toUpperCase();
    if (["A", "B", "C", "D"].includes(upper)) correctIndex = "ABCD".indexOf(upper);
    else if (["1", "2", "3", "4"].includes(correct)) correctIndex = Number(correct) - 1;
    else err("correct_option", "correct_option must be A-D or 1-4");
    if (!explanation) err("explanation", "Explanation is required");
    if (source && !isHttpsUrl(source)) err("source_url", "source_url must be a valid HTTPS URL");
    const diff = difficulty.toLowerCase();
    if (!DIFFICULTIES.has(diff)) err("difficulty", "difficulty must be easy, medium or hard");
    rows.push({ category: cat ?? category, question, options, correctIndex, explanation, sourceUrl: source || null, difficulty: diff });
  });
  return { ok: errors.length === 0, errors, rows: errors.length === 0 ? rows : [] };
}
