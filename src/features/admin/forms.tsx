"use client";

import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  archiveQuiz, importQuestions, publishQuiz, saveCategory, saveQuestion, saveQuiz, saveQuizQuestions,
  type ActionState,
} from "./actions";
import { validateQuestionCsv, buildQuestionCsvTemplate, QUESTION_CSV_HEADER, type CsvRowError } from "@/lib/csv.mjs";

function Msg({ state }: { state: ActionState }) {
  if (state?.error) return <div className="alert error" role="alert">{state.error}</div>;
  if (state?.message) return <div className="alert success" role="status">{state.message}</div>;
  return null;
}

export type CategoryOption = { id: string; name: string; is_active?: boolean };

export function CategoryForm({ category }: { category?: { id: string; name: string; description: string | null; is_active: boolean } }) {
  const [state, action, pending] = useActionState(saveCategory, undefined);
  return (
    <form action={action}>
      <Msg state={state} />
      {category && <input type="hidden" name="id" value={category.id} />}
      <div className="form-field"><label htmlFor={`cn-${category?.id ?? "new"}`}>Name</label><input id={`cn-${category?.id ?? "new"}`} name="name" defaultValue={category?.name} required maxLength={80} /></div>
      <div className="form-field"><label htmlFor={`cd-${category?.id ?? "new"}`}>Description (optional)</label><input id={`cd-${category?.id ?? "new"}`} name="description" defaultValue={category?.description ?? ""} maxLength={500} /></div>
      <div className="form-field"><label><input type="checkbox" name="is_active" defaultChecked={category?.is_active ?? true} style={{ width: "auto", minHeight: 0, marginRight: 8 }} />Active (available for new questions)</label></div>
      <button className="primary-button" type="submit" disabled={pending}>{pending ? "Saving…" : category ? "Update" : "Add category"}</button>
    </form>
  );
}

export type QuestionDraft = {
  id?: string; category_id?: string; prompt?: string; options?: string[]; correct_index?: number; explanation?: string;
  difficulty?: string; source_reference?: string | null; source_published_on?: string | null; event_date?: string | null; verification_status?: string;
};

export function QuestionForm({ categories, question }: { categories: CategoryOption[]; question?: QuestionDraft }) {
  const [state, action, pending] = useActionState(saveQuestion, undefined);
  const [correct, setCorrect] = useState(question?.correct_index ?? 0);
  const o = question?.options ?? ["", "", "", ""];
  return (
    <form action={action}>
      <Msg state={state} />
      {question?.id && <input type="hidden" name="id" value={question.id} />}
      {question?.verification_status === "verified" && (
        <div className="alert warning" role="status">This question is verified. Saving changes will reset it to draft and it will need verification again.</div>
      )}
      <div className="form-field">
        <label htmlFor="category_id">Category</label>
        <select id="category_id" name="category_id" defaultValue={question?.category_id ?? ""} required>
          <option value="" disabled>Select a category</option>
          {categories.filter((c) => c.is_active !== false || c.id === question?.category_id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <div className="form-field"><label htmlFor="prompt">Question</label><textarea id="prompt" name="prompt" defaultValue={question?.prompt} required maxLength={1000} /></div>
      <fieldset className="form-field">
        <legend>Options (select the correct one)</legend>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="row" style={{ marginBottom: 8, flexWrap: "nowrap" }}>
            <input type="radio" name="correct_index" value={i} checked={correct === i} onChange={() => setCorrect(i)} aria-label={`Option ${"ABCD"[i]} is correct`} style={{ width: 22, minHeight: 22 }} />
            <label htmlFor={`option_${i}`} style={{ minWidth: 20 }}>{"ABCD"[i]}</label>
            <input id={`option_${i}`} name={`option_${i}`} defaultValue={o[i]} required maxLength={300} />
          </div>
        ))}
      </fieldset>
      <div className="form-field"><label htmlFor="explanation">Explanation</label><textarea id="explanation" name="explanation" defaultValue={question?.explanation} required maxLength={2000} /></div>
      <div className="grid cols-2">
        <div className="form-field">
          <label htmlFor="difficulty">Difficulty</label>
          <select id="difficulty" name="difficulty" defaultValue={question?.difficulty ?? "easy"}><option>easy</option><option>medium</option><option>hard</option></select>
        </div>
        <div className="form-field">
          <label htmlFor="source_reference">Source link (https)</label>
          <input id="source_reference" name="source_reference" type="url" defaultValue={question?.source_reference ?? ""} placeholder="https://…" />
          <span className="help">Required before the question can be verified.</span>
        </div>
        <div className="form-field"><label htmlFor="event_date">Event date (time-sensitive facts)</label><input id="event_date" name="event_date" type="date" defaultValue={question?.event_date ?? ""} /></div>
        <div className="form-field"><label htmlFor="source_published_on">Source published on</label><input id="source_published_on" name="source_published_on" type="date" defaultValue={question?.source_published_on ?? ""} /></div>
      </div>
      <button className="primary-button" type="submit" disabled={pending}>{pending ? "Saving…" : question?.id ? "Save changes" : "Create draft"}</button>
    </form>
  );
}

export function ImportForm({ categoryNames }: { categoryNames: string[] }) {
  const router = useRouter();
  const [errors, setErrors] = useState<CsvRowError[]>([]);
  const [rows, setRows] = useState<ReturnType<typeof validateQuestionCsv>["rows"]>([]);
  const [fileName, setFileName] = useState("");
  const [status, setStatus] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const downloadTemplate = () => {
    const blob = new Blob([buildQuestionCsvTemplate(categoryNames[0])], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "dailyquiz-question-import-template.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const onFile = async (file: File | undefined) => {
    setStatus(null); setErrors([]); setRows([]);
    if (!file) return;
    setFileName(file.name);
    if (file.size > 1_000_000) { setStatus({ kind: "error", text: "File is too large (max 1 MB)." }); return; }
    const result = validateQuestionCsv(await file.text(), categoryNames);
    setErrors(result.errors);
    setRows(result.rows);
  };

  const submit = async () => {
    setBusy(true); setStatus(null);
    const res = await importQuestions(rows.map((r) => ({ category: r.category, question: r.question, options: r.options, correct_index: r.correctIndex, explanation: r.explanation, source_url: r.sourceUrl, difficulty: r.difficulty })));
    setBusy(false);
    if (res.ok) {
      setStatus({ kind: "success", text: `Imported ${res.inserted} draft question${res.inserted === 1 ? "" : "s"}. They must be submitted and verified before use.` });
      setRows([]); if (input.current) input.current.value = "";
      router.refresh();
    } else if (res.errors?.length) {
      setErrors(res.errors); setRows([]);
    } else setStatus({ kind: "error", text: res.error ?? "Import failed." });
  };

  return (
    <div className="stack">
      <div className="panel">
        <div className="row between" style={{ marginBottom: 12 }}>
          <p style={{ margin: 0 }}>Start from the template, then upload your CSV (max 250 rows).</p>
          <button className="secondary-button" type="button" onClick={downloadTemplate}>Download CSV template</button>
        </div>
        <p className="small muted">The template has the required header and two example rows. Replace or delete the examples before importing, or they will be imported as draft questions too.</p>
        <p>The file must have exactly this header:</p>
        <pre className="small" style={{ overflowX: "auto", background: "var(--surface-2)", padding: 12, borderRadius: 6 }}>{QUESTION_CSV_HEADER.join(",")}</pre>
        <p className="small muted">Category must match an active category exactly: {categoryNames.join(", ")}. difficulty is easy, medium or hard. source_url is optional but must be an https:// link (a source is required before a question can be verified).</p>
        <p className="small muted">correct_option is A–D or 1–4. Rows are imported as unverified drafts. The whole file is rejected if any row is invalid.</p>
        <div className="form-field">
          <label htmlFor="csv">CSV file</label>
          <input id="csv" ref={input} type="file" accept=".csv,text/csv" onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
      </div>
      {status && <div className={`alert ${status.kind}`} role={status.kind === "error" ? "alert" : "status"}>{status.text}</div>}
      {errors.length > 0 && (
        <div className="panel" role="alert">
          <h2>{fileName}: {errors.length} problem{errors.length === 1 ? "" : "s"} found. Nothing was imported.</h2>
          <div className="table-wrap"><table className="data-table"><thead><tr><th>Row</th><th>Field</th><th>Problem</th></tr></thead>
            <tbody>{errors.slice(0, 200).map((e, i) => <tr key={i}><td>{e.row || "—"}</td><td>{e.field}</td><td>{e.message}</td></tr>)}</tbody></table></div>
        </div>
      )}
      {rows.length > 0 && errors.length === 0 && (
        <div className="panel"><p><strong>{rows.length}</strong> valid row{rows.length === 1 ? "" : "s"} ready to import.</p>
          <button className="primary-button" onClick={submit} disabled={busy}>{busy ? "Importing…" : `Import ${rows.length} questions`}</button></div>
      )}
    </div>
  );
}

export function QuizMetaForm({ quiz, locked }: { quiz?: { id: string; title: string; description: string | null; quiz_date: string }; locked?: boolean }) {
  const [state, action, pending] = useActionState(saveQuiz, undefined);
  return (
    <form action={action}>
      <Msg state={state} />
      {quiz && <input type="hidden" name="id" value={quiz.id} />}
      <fieldset disabled={locked} style={{ border: 0, padding: 0, margin: 0 }}>
        <div className="form-field"><label htmlFor="title">Title</label><input id="title" name="title" defaultValue={quiz?.title} required maxLength={120} /></div>
        <div className="form-field"><label htmlFor="description">Description (optional)</label><textarea id="description" name="description" defaultValue={quiz?.description ?? ""} maxLength={1000} /></div>
        <div className="form-field">
          <label htmlFor="quiz_date">Quiz date (IST)</label>
          <input id="quiz_date" name="quiz_date" type="date" defaultValue={quiz?.quiz_date} required />
          <span className="help">Opens 6:00 AM IST on this date and closes at midnight IST.</span>
        </div>
        {!locked && <button className="primary-button" type="submit" disabled={pending}>{pending ? "Saving…" : quiz ? "Save details" : "Create draft quiz"}</button>}
      </fieldset>
    </form>
  );
}

export type PickQuestion = { id: string; prompt: string; category_name?: string; category?: string };

export function QuizQuestionPicker({ quizId, initial, available, locked }: { quizId: string; initial: PickQuestion[]; available: PickQuestion[]; locked: boolean }) {
  const [items, setItems] = useState<PickQuestion[]>(initial);
  const [state, setState] = useState<ActionState>();
  const [busy, setBusy] = useState(false);
  const move = (i: number, d: number) => setItems((a) => { const n = [...a]; const j = i + d; if (j < 0 || j >= n.length) return a; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const ids = new Set(items.map((x) => x.id));
  const save = async () => { setBusy(true); setState(await saveQuizQuestions(quizId, items.map((x) => x.id))); setBusy(false); };

  return (
    <div className="grid cols-2">
      <section className="panel" aria-labelledby="sel-h">
        <h2 id="sel-h">In this quiz ({items.length}/10)</h2>
        {items.length === 0 && <p className="muted">No questions selected yet.</p>}
        <ol style={{ paddingLeft: 20 }}>
          {items.map((q, i) => (
            <li key={q.id} style={{ marginBottom: 10 }}>
              <div>{q.prompt}</div>
              {!locked && (
                <div className="row">
                  <button type="button" className="secondary-button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move question ${i + 1} up`}>↑</button>
                  <button type="button" className="secondary-button" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label={`Move question ${i + 1} down`}>↓</button>
                  <button type="button" className="link-button" onClick={() => setItems((a) => a.filter((x) => x.id !== q.id))}>Remove</button>
                </div>
              )}
            </li>
          ))}
        </ol>
        {!locked && <button type="button" className="primary-button" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save questions"}</button>}
        <div style={{ marginTop: 12 }}><Msg state={state} /></div>
      </section>
      {!locked && (
        <section className="panel" aria-labelledby="av-h">
          <h2 id="av-h">Verified questions</h2>
          {available.length === 0 && <p className="muted">No verified questions available. Verify some first.</p>}
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {available.map((q) => (
              <li key={q.id} style={{ marginBottom: 10 }}>
                <div>{q.prompt}</div>
                <div className="small muted">{q.category_name}</div>
                <button type="button" className="secondary-button" disabled={ids.has(q.id) || items.length >= 10} onClick={() => setItems((a) => [...a, q])}>{ids.has(q.id) ? "Added" : "Add"}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function PublishControls({ quizId, status, ready }: { quizId: string; status: string; ready: boolean }) {
  const [pub, pubAction, pubPending] = useActionState(publishQuiz, undefined);
  const [arc, arcAction, arcPending] = useActionState(archiveQuiz, undefined);
  return (
    <div className="stack">
      <Msg state={pub} /><Msg state={arc} />
      <div className="row">
        {status === "draft" && (
          <form action={pubAction}><input type="hidden" name="id" value={quizId} />
            <button className="primary-button" type="submit" disabled={!ready || pubPending}>{pubPending ? "Publishing…" : "Publish quiz"}</button></form>
        )}
        {status !== "archived" && (
          <form action={arcAction}><input type="hidden" name="id" value={quizId} />
            <button className="danger-button" type="submit" disabled={arcPending} onClick={(e) => { if (!confirm("Archive this quiz? Existing attempts and results are kept.")) e.preventDefault(); }}>Archive</button></form>
        )}
      </div>
    </div>
  );
}
