import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv, validateQuestionCsv, buildQuestionCsvTemplate, QUESTION_CSV_HEADER } from "../../src/lib/csv.mjs";

const H = QUESTION_CSV_HEADER.join(",");
const cats = ["General Knowledge", "Indian History"];
const good = 'General Knowledge,"Which is, in fact, a prime?",4,6,7,8,C,Seven has no divisors other than 1 and itself.,https://example.org/p,easy';

test("parseCsv handles quotes, commas, escaped quotes, CRLF and newlines in fields", () => {
  const rows = parseCsv('a,"b,c","d ""q"""\r\n"line1\nline2",x,y\r\n');
  assert.deepEqual(rows, [["a", "b,c", 'd "q"'], ["line1\nline2", "x", "y"]]);
  assert.throws(() => parseCsv('a,"unterminated'));
});

test("valid file is accepted and normalised", () => {
  const r = validateQuestionCsv(`${H}\n${good}\n`, cats);
  assert.equal(r.ok, true);
  assert.equal(r.rows[0].correctIndex, 2);
  assert.equal(r.rows[0].difficulty, "easy");
  assert.deepEqual(r.rows[0].options, ["4", "6", "7", "8"]);
});

test("numeric correct option 1-4 accepted", () => {
  const r = validateQuestionCsv(`${H}\n${good.replace(",C,", ",4,")}\n`, cats);
  assert.equal(r.rows[0].correctIndex, 3);
});

test("bad header rejects the whole file", () => {
  const r = validateQuestionCsv(`category,question\n${good}`, cats);
  assert.equal(r.ok, false);
  assert.equal(r.errors[0].field, "header");
});

test("row-level errors are reported with spreadsheet row numbers, and nothing is partially accepted", () => {
  const bad = [
    good,
    'Unknown Cat,Q?,a,b,c,d,A,Because,https://x.org,easy',
    'Indian History,Q?,a,a,c,d,A,Because,https://x.org,easy',
    'Indian History,Q?,a,b,c,d,E,Because,http://x.org,extreme',
    'Indian History,Q?,a,b,c,d,A,,,medium',
    'Indian History,only,three',
  ].join("\n");
  const r = validateQuestionCsv(`${H}\n${bad}\n`, cats);
  assert.equal(r.ok, false);
  assert.deepEqual(r.rows, []);
  const byRow = (n) => r.errors.filter((e) => e.row === n).map((e) => e.field);
  assert.deepEqual(byRow(2), []);
  assert.deepEqual(byRow(3), ["category"]);
  assert.deepEqual(byRow(4), ["options"]);
  assert.deepEqual(byRow(5).sort(), ["correct_option", "difficulty", "source_url"]);
  assert.deepEqual(byRow(6), ["explanation"]);
  assert.deepEqual(byRow(7), ["row"]);
});

test("row limit enforced", () => {
  const many = Array.from({ length: 251 }, () => good).join("\n");
  const r = validateQuestionCsv(`${H}\n${many}`, cats);
  assert.equal(r.ok, false);
  assert.match(r.errors[0].message, /250/);
});

test("role/status columns are not accepted (strict header)", () => {
  const r = validateQuestionCsv(`${H},verification_status\n${good},verified`, cats);
  assert.equal(r.ok, false);
});

test("downloadable template has the exact header and its example rows pass validation", () => {
  const text = buildQuestionCsvTemplate("General Knowledge");
  assert.ok(text.startsWith("\uFEFF"));
  assert.equal(parseCsv(text)[0].join(","), QUESTION_CSV_HEADER.join(","));
  const result = validateQuestionCsv(text, ["General Knowledge"]);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.rows.length, 2);
});
