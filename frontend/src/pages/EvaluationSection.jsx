import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../services/api.js";
import { ROUTES } from "../utils/constants.js";

const SCORE_FIELDS = [
  { key: "innovation_score", label: "Innovation", max: 20, color: "bg-purple-500" },
  { key: "technical_score", label: "Technical", max: 20, color: "bg-blue-500" },
  { key: "impact_score", label: "Impact", max: 20, color: "bg-green-500" },
  { key: "feasibility_score", label: "Feasibility", max: 20, color: "bg-yellow-500" },
  { key: "presentation_score", label: "Presentation", max: 20, color: "bg-pink-500" },
];

const IN_PROGRESS_STATUSES = ["QUEUED", "PREPARING_ARTIFACT", "RUNNING_CHECKS", "AGGREGATING_RESULTS", "EVALUATING", "SUBMITTED"];
const COMPLETED_STATUSES = ["COMPLETED", "EVALUATED"];
const FAILED_STATUSES = ["FAILED", "TIMEOUT", "EVALUATION_FAILED"];

function StatusBadge({ status }) {
  const map = {
    EVALUATED: "bg-green-100 text-green-700",
    COMPLETED: "bg-green-100 text-green-700",
    EVALUATION_FAILED: "bg-red-100 text-red-700",
    FAILED: "bg-red-100 text-red-700",
    TIMEOUT: "bg-red-100 text-red-700",
    EVALUATING: "bg-yellow-100 text-yellow-700",
    RUNNING_CHECKS: "bg-yellow-100 text-yellow-700",
    PREPARING_ARTIFACT: "bg-yellow-100 text-yellow-700",
    AGGREGATING_RESULTS: "bg-yellow-100 text-yellow-700",
    QUEUED: "bg-purple-100 text-purple-700",
    SUBMITTED: "bg-blue-100 text-blue-700",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${map[status] || "bg-slate-100 text-slate-600"}`}>
      {status?.replaceAll("_", " ")}
    </span>
  );
}

function ScoreInput({ label, color, value, onChange }) {
  return (
    <label className="block">
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs font-medium text-slate-600">{label}</span>
        <span className="text-xs text-slate-400">/ 20</span>
      </div>
      <input
        type="number"
        min="0"
        max="20"
        step="0.5"
        value={value ?? ""}
        onChange={onChange}
        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
      />
      {value != null && value !== "" && (
        <div className="mt-1 w-full bg-slate-100 rounded-full h-1.5">
          <div className={`${color} h-1.5 rounded-full`} style={{ width: `${Math.min((Number(value) / 20) * 100, 100)}%` }} />
        </div>
      )}
    </label>
  );
}

function EvaluationCard({ row, draft, onUpdate, onSave, onReRun, saving, reRunning }) {
  let details = null;
  if (row.details_json) {
    try { details = JSON.parse(row.details_json); } catch { /**/ }
  }

  const autoScored = row.functionality_raw != null || row.code_quality_raw != null || details?.criteria != null || row.total_score != null;
  const autoBaseScore = details?.total_score != null ? Number(details.total_score) : null;
  const enteredManualScores = SCORE_FIELDS.map((f) => draft?.[f.key]).filter((v) => v != null && v !== "");
  const manualPct = enteredManualScores.length > 0
    ? (enteredManualScores.reduce((sum, v) => sum + Number(v), 0) / (enteredManualScores.length * 20)) * 100
    : null;
  const previewScore = manualPct != null
    ? (autoBaseScore != null ? (autoBaseScore * 0.5 + manualPct * 0.5) : manualPct)
    : (autoBaseScore != null ? autoBaseScore : row.total_score);

  return (
    <article className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      {/* Card header */}
      <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-semibold text-slate-900">{row.team_name}</h2>
            <StatusBadge status={row.submission_status} />
            {details?.detected_language && (
              <span className="text-[11px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full font-medium">
                {details.detected_language}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {row.problem_id} · <span className="font-mono">{row.submission_id}</span>
            {row.problem_title ? ` · ${row.problem_title}` : ""}
          </p>
          <p className="text-xs text-slate-400 mt-0.5">{row.hackathon_name}</p>
        </div>
        <div className="text-right flex flex-col items-end gap-2">
          <div>
            {row.total_score != null ? (
              <>
                <p className="text-2xl font-bold text-indigo-700">{Number(row.total_score).toFixed(1)}<span className="text-sm text-slate-400">/100</span></p>
                <p className="text-xs text-slate-400">Total score</p>
              </>
            ) : (
              <p className="text-sm text-slate-400 italic">Not evaluated</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Link
              to={`${ROUTES.EVALUATION_REPORT}?id=${row.submission_id}`}
              className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 rounded-lg font-medium transition-colors"
            >
              📊 Full Report →
            </Link>
            <button
              type="button"
              onClick={onReRun}
              disabled={reRunning}
              className="text-xs bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-2.5 py-1 rounded-lg font-medium transition-colors disabled:opacity-50"
            >
              {reRunning ? "Running..." : "🔄 Re-run Auto"}
            </button>
          </div>
        </div>
      </div>

      {/* Auto-scored section */}
      {autoScored && (
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-100">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Automated Rubric Evaluation</span>
            <span className="text-xs bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full font-medium">Python Engine v2.0.0</span>
          </div>

          {details?.criteria ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {Object.entries(details.criteria).map(([cid, crit]) => (
                  <div key={cid} className="bg-white p-2.5 rounded-lg border border-slate-200">
                    <p className="text-slate-500 truncate font-medium text-[11px]">{crit.name}</p>
                    <div className="flex items-center justify-between mt-1">
                      <span className="font-bold text-indigo-700">
                        {crit.awarded_points != null ? Number(crit.awarded_points).toFixed(1) : 0} / {crit.max_points}
                      </span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                        crit.execution_status === "PASS" ? "bg-green-100 text-green-700" :
                        crit.execution_status === "FAIL" ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"
                      }`}>{crit.execution_status}</span>
                    </div>
                  </div>
                ))}
              </div>
              {row.feedback && (
                <div className="text-xs text-slate-600 bg-white p-2.5 rounded-lg border border-slate-200">
                  <span className="font-semibold text-slate-700">Engine Feedback: </span>{row.feedback}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              {row.functionality_raw != null && (
                <div>
                  <p className="text-slate-500">⚡ Functional Score</p>
                  <p className="font-bold text-green-700 mt-0.5">{Number(row.functionality_raw).toFixed(1)}% raw</p>
                </div>
              )}
              {row.code_quality_raw != null && (
                <div>
                  <p className="text-slate-500">🔍 Code Quality Score</p>
                  <p className="font-bold text-blue-700 mt-0.5">{Number(row.code_quality_raw).toFixed(1)}% raw</p>
                </div>
              )}
              <div className="col-span-2">
                <p className="text-slate-500">Feedback</p>
                <p className="text-slate-700 mt-0.5 leading-relaxed">{row.feedback || "Evaluated by automated pipeline."}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Manual scoring / Organizer review */}
      <div className="px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
            Organizer Judge Scoring (0–20 each · Blends 50% Auto + 50% Judge out of 100)
          </p>
          {previewScore != null && (
            <span className="text-xs font-semibold bg-indigo-50 text-indigo-700 px-2.5 py-0.5 rounded-full">
              {manualPct != null && autoBaseScore != null
                ? `Preview: ${Number(previewScore).toFixed(1)} / 100 (Auto ${autoBaseScore.toFixed(1)} + Judge ${manualPct.toFixed(1)})`
                : `Final Score: ${Number(previewScore).toFixed(1)} / 100`}
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {SCORE_FIELDS.map((f) => (
            <ScoreInput
              key={f.key}
              label={f.label}
              color={f.color}
              value={draft?.[f.key] ?? ""}
              onChange={(e) => onUpdate(f.key, e.target.value === "" ? null : Number(e.target.value))}
            />
          ))}
        </div>

        <textarea
          placeholder="Published feedback for the team..."
          value={draft?.feedback || ""}
          onChange={(e) => onUpdate("feedback", e.target.value)}
          className="mt-4 w-full rounded-lg border border-slate-200 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 min-h-16"
        />
        <textarea
          placeholder="Private judge notes (never visible to students)..."
          value={draft?.private_notes || ""}
          onChange={(e) => onUpdate("private_notes", e.target.value)}
          className="mt-2 w-full rounded-lg border border-slate-200 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 min-h-12 bg-amber-50/50"
        />
        <button
          onClick={onSave}
          disabled={saving}
          className="mt-4 bg-indigo-600 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors disabled:opacity-50"
        >
          {saving ? "Saving..." : "💾 Save Evaluation"}
        </button>
      </div>
    </article>
  );
}

function EvaluationSection() {
  const [searchParams, setSearchParams] = useSearchParams();
  const hackathonFilterParam = searchParams.get("hackathon_id") || "ALL";

  const [rows, setRows] = useState([]);
  const [hackathons, setHackathons] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [saving, setSaving] = useState({});
  const [reRunning, setReRunning] = useState({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [data, hackList] = await Promise.all([
        api.getOrganizerWorkflowEvaluations(),
        api.getHackathons().catch(() => []),
      ]);
      const list = Array.isArray(data) ? data : [];
      setRows(list);
      setHackathons(Array.isArray(hackList) ? hackList : []);
      setDrafts((prev) => {
        const next = { ...prev };
        for (const row of list) {
          if (!next[row.id]) {
            next[row.id] = {
              innovation_score: row.innovation_score ?? null,
              technical_score: row.technical_score ?? null,
              impact_score: row.impact_score ?? null,
              feasibility_score: row.feasibility_score ?? null,
              presentation_score: row.presentation_score ?? null,
              feedback: row.feedback || "",
              private_notes: row.private_notes || "",
            };
          }
        }
        return next;
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const update = (submissionId, field, value) =>
    setDrafts((prev) => ({
      ...prev,
      [submissionId]: { ...prev[submissionId], [field]: value },
    }));

  const evaluate = async (submissionId) => {
    setSaving((s) => ({ ...s, [submissionId]: true }));
    try {
      await api.evaluateWorkflowSubmission(submissionId, drafts[submissionId] || {});
      setMessage("✅ Evaluation saved successfully.");
      setError("");
      setDrafts((prev) => {
        const copy = { ...prev };
        delete copy[submissionId];
        return copy;
      });
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving((s) => ({ ...s, [submissionId]: false }));
    }
  };

  const handleReRun = async (row) => {
    setReRunning((r) => ({ ...r, [row.id]: true }));
    setError("");
    try {
      await api.reEvaluateSubmission(row.submission_id || row.id);
      setMessage(`🔄 Re-evaluation queued for ${row.team_name} (${row.submission_id}).`);
      await load();
    } catch (e) {
      setError(e.message || "Re-evaluation failed.");
    } finally {
      setReRunning((r) => ({ ...r, [row.id]: false }));
    }
  };

  const filtered = rows.filter((r) => {
    const matchesHackathon = hackathonFilterParam === "ALL" || String(r.hackathon_id) === String(hackathonFilterParam);
    const q = search.toLowerCase();
    const matchesSearch = !q
      || r.team_name?.toLowerCase().includes(q)
      || r.submission_id?.toLowerCase().includes(q)
      || r.hackathon_name?.toLowerCase().includes(q);
    let matchesFilter = true;
    if (filter === "EVALUATED") matchesFilter = COMPLETED_STATUSES.includes(r.submission_status);
    else if (filter === "IN_PROGRESS") matchesFilter = IN_PROGRESS_STATUSES.includes(r.submission_status);
    else if (filter === "FAILED") matchesFilter = FAILED_STATUSES.includes(r.submission_status);
    return matchesHackathon && matchesSearch && matchesFilter;
  });

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-7xl mx-auto px-4 py-10">
        {/* Page header */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Evaluation Dashboard</h1>
            <p className="text-sm text-slate-500 mt-1">
              Review auto-scored 7-criterion results, inspect full reports, and record judge notes
            </p>
          </div>
          <Link
            to={ROUTES.DASHBOARD}
            className="text-xs bg-white border border-slate-200 text-slate-700 px-3.5 py-2 rounded-lg hover:bg-slate-100 font-medium transition-colors"
          >
            ← Back to Dashboard
          </Link>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3 mb-6">
          <input
            type="text"
            placeholder="Search team, submission ID, or hackathon..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 min-w-48 bg-white rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
          />
          {hackathons.length > 0 && (
            <select
              value={hackathonFilterParam}
              onChange={(e) => {
                const val = e.target.value;
                if (val === "ALL") setSearchParams({}, { replace: true });
                else setSearchParams({ hackathon_id: val }, { replace: true });
              }}
              className="bg-white rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-400"
            >
              <option value="ALL">All Hackathons</option>
              {hackathons.map((h) => (
                <option key={h.id} value={String(h.id)}>
                  {h.name} ({h.contest_id})
                </option>
              ))}
            </select>
          )}
          {[
            { id: "ALL", label: "ALL" },
            { id: "EVALUATED", label: "COMPLETED / EVALUATED" },
            { id: "IN_PROGRESS", label: "IN PROGRESS" },
            { id: "FAILED", label: "FAILED" },
          ].map((s) => (
            <button
              key={s.id}
              onClick={() => setFilter(s.id)}
              className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                filter === s.id
                  ? "bg-indigo-600 text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* Alerts */}
        {message && (
          <div className="mb-4 bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-xl text-sm flex items-center justify-between">
            <span>{message}</span>
            <button onClick={() => setMessage("")} className="text-green-500 hover:text-green-700">✕</button>
          </div>
        )}
        {error && (
          <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => setError("")} className="text-red-500 hover:text-red-700">✕</button>
          </div>
        )}

        {/* Content */}
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-slate-400">
            Loading evaluations...
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center text-slate-400">
            <p className="font-medium text-slate-600">No submissions match the current filter.</p>
            {hackathonFilterParam !== "ALL" && (
              <button
                onClick={() => setSearchParams({}, { replace: true })}
                className="mt-3 text-xs text-indigo-600 hover:underline font-medium"
              >
                Show all hackathons →
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {filtered.map((row) => (
              <EvaluationCard
                key={row.id}
                row={row}
                draft={drafts[row.id]}
                onUpdate={(field, value) => update(row.id, field, value)}
                onSave={() => evaluate(row.id)}
                onReRun={() => handleReRun(row)}
                saving={saving[row.id]}
                reRunning={reRunning[row.id]}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default EvaluationSection;
