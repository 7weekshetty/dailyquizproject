"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { saveAnswer, submitAttempt } from "@/features/attempts/actions";
import type { AttemptContent } from "@/types";

type SaveState = "idle" | "saving" | "saved" | "retrying";

/**
 * The timer here is DISPLAY ONLY. The deadline comes from the database and the offset between the
 * server clock and this device's clock is measured once at load, so changing the device clock mid-quiz
 * cannot extend time; every save/finalize is checked against database time anyway.
 */
export function QuizPlayer({ content }: { content: AttemptContent }) {
  const router = useRouter();
  const { attempt, questions } = content;
  const [answers, setAnswers] = useState<Record<string, number>>(content.answers);
  const [index, setIndex] = useState(0);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [remaining, setRemaining] = useState<number>(() => Math.max(0, new Date(attempt.deadline_at).getTime() - new Date(attempt.server_now).getTime()));
  const [announce, setAnnounce] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pending = useRef<Map<string, number | null>>(new Map());
  const finishing = useRef(false);

  // Offset between server and device clocks, measured once when the page loaded.
  const offset = useRef(new Date(attempt.server_now).getTime() - Date.now());
  const deadline = useMemo(() => new Date(attempt.deadline_at).getTime(), [attempt.deadline_at]);

  const goToResults = useCallback(() => {
    router.replace(`/results/${attempt.attempt_id}`);
    router.refresh();
  }, [router, attempt.attempt_id]);

  const flush = useCallback(async () => {
    for (const [qid, sel] of [...pending.current.entries()]) {
      const r = await saveAnswer(attempt.attempt_id, qid, sel);
      if (r.saved) {
        if (pending.current.get(qid) === sel) pending.current.delete(qid);
      } else if (r.reason) {
        goToResults();
        return false;
      } else {
        return false;
      }
    }
    return true;
  }, [attempt.attempt_id, goToResults]);

  const finish = useCallback(async () => {
    if (finishing.current) return;
    finishing.current = true;
    setSubmitting(true);
    await flush().catch(() => false);
    const res = await submitAttempt(attempt.attempt_id);
    if (res.ok) {
      goToResults();
    } else {
      finishing.current = false;
      setSubmitting(false);
      setError(res.error ?? "Could not submit. Check your connection and try again.");
    }
  }, [attempt.attempt_id, flush, goToResults]);

  // Countdown (display) + auto-submit when time is up.
  useEffect(() => {
    const tick = () => {
      const left = Math.max(0, deadline - (Date.now() + offset.current));
      setRemaining(left);
      if (left <= 0) void finish();
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [deadline, finish]);

  // Warn before leaving mid-attempt: the server timer keeps running if the tab closes.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (finishing.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  // Coarse screen-reader announcements only (never every second).
  const secs = Math.ceil(remaining / 1000);
  useEffect(() => {
    if (secs === 240 || secs === 180 || secs === 120 || secs === 60) setAnnounce(`${secs / 60} minute${secs === 60 ? "" : "s"} remaining`);
    else if (secs === 30 || secs === 10) setAnnounce(`${secs} seconds remaining`);
  }, [secs]);

  // Retry unsaved selections in the background so a flaky connection never silently drops an answer.
  useEffect(() => {
    const id = window.setInterval(async () => {
      if (pending.current.size === 0) return;
      setSaveState("retrying");
      const ok = await flush().catch(() => false);
      if (ok) setSaveState("saved");
    }, 3000);
    return () => window.clearInterval(id);
  }, [flush]);

  const select = async (qid: string, option: number) => {
    const next = answers[qid] === option ? null : option; // tap again to clear
    setAnswers((a) => {
      const copy = { ...a };
      if (next === null) delete copy[qid];
      else copy[qid] = next;
      return copy;
    });
    pending.current.set(qid, next);
    setSaveState("saving");
    const ok = await flush().catch(() => false);
    setSaveState(ok ? "saved" : "retrying");
  };

  const q = questions[index];

  // Keyboard: A-D / 1-4 choose, arrows or N/P move between questions.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || dialogRef.current?.open || submitting) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) return;
      const k = e.key.toLowerCase();
      const opt = "abcd".indexOf(k) >= 0 ? "abcd".indexOf(k) : "1234".indexOf(k);
      if (opt >= 0 && opt < questions[index].options.length) { e.preventDefault(); void select(questions[index].id, opt); }
      else if (k === "arrowright" || k === "n") setIndex((i) => Math.min(questions.length - 1, i + 1));
      else if (k === "arrowleft" || k === "p") setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const answeredCount = Object.keys(answers).length;
  const mm = String(Math.floor(secs / 60)).padStart(2, "0");
  const ss = String(secs % 60).padStart(2, "0");

  return (
    <div>
      <div className="quiz-bar">
        <div>
          <div className="small muted">Question {index + 1} of {questions.length} · {answeredCount} answered</div>
          <div className="progress" role="progressbar" aria-label="Questions answered" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={answeredCount} style={{ width: 160, marginTop: 6 }}>
            <span style={{ width: `${(answeredCount / questions.length) * 100}%` }} />
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div className={`timer ${secs <= 10 ? "low" : secs <= 60 ? "warn" : ""}`} aria-hidden="true">{mm}:{ss}</div>
          <div className="small muted" aria-live="polite">
            {saveState === "saving" && "Saving…"}
            {saveState === "saved" && "All answers saved"}
            {saveState === "retrying" && "Not saved yet, retrying…"}
          </div>
        </div>
      </div>
      <div className="sr-only" role="status" aria-live="polite">{announce}</div>

      {error && <div className="alert error" role="alert">{error}</div>}

      <div className="panel">
        <p className="small muted">{q.category}</p>
        <h2 id="question-heading" className="question-prompt">{q.prompt}</h2>
        <div role="radiogroup" aria-labelledby="question-heading" className="options">
          {q.options.map((text, i) => {
            const checked = answers[q.id] === i;
            return (
              <button key={i} type="button" role="radio" aria-checked={checked} className="option" onClick={() => select(q.id, i)} disabled={submitting}>
                <span className="letter" aria-hidden="true">{"ABCD"[i]}</span>
                <span>{text}</span>
              </button>
            );
          })}
        </div>
        <p className="small muted kbd-hint">Tip: press A–D to answer, ← → to move between questions.</p>
        <div className="row between quiz-actions">
          <button className="secondary-button" type="button" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0}>Previous</button>
          {index < questions.length - 1 ? (
            <button className="primary-button" type="button" onClick={() => setIndex((i) => i + 1)}>Next</button>
          ) : (
            <button className="primary-button" type="button" onClick={() => dialogRef.current?.showModal()} disabled={submitting}>Review &amp; submit</button>
          )}
        </div>
      </div>

      <nav aria-label="Question navigator" className="panel" style={{ marginTop: 16 }}>
        <div className="palette">
          {questions.map((qq, i) => (
            <button key={qq.id} type="button" className={answers[qq.id] !== undefined ? "answered" : ""} aria-current={i === index ? "step" : undefined} aria-label={`Question ${i + 1}, ${answers[qq.id] !== undefined ? "answered" : "not answered"}`} onClick={() => setIndex(i)}>
              {i + 1}
            </button>
          ))}
        </div>
        <div className="row between" style={{ marginTop: 16 }}>
          <span className="small muted">Gold = answered</span>
          <button className="secondary-button" type="button" onClick={() => dialogRef.current?.showModal()} disabled={submitting}>Submit quiz</button>
        </div>
      </nav>

      <dialog ref={dialogRef} aria-labelledby="submit-title">
        <h2 id="submit-title">Submit your quiz?</h2>
        <p><strong>{answeredCount}</strong> answered, <strong>{questions.length - answeredCount}</strong> unanswered.</p>
        <p className="muted small">Submitting is final. Your attempt cannot be restarted, and unanswered questions score 0.</p>
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button className="secondary-button" type="button" onClick={() => dialogRef.current?.close()}>Keep working</button>
          <button className="primary-button" type="button" disabled={submitting} onClick={() => { dialogRef.current?.close(); void finish(); }}>
            {submitting ? "Submitting…" : "Submit now"}
          </button>
        </div>
      </dialog>
    </div>
  );
}
