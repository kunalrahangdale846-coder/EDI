import { useState, useEffect, useRef, useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../services/api.js";
import { useAuth } from "../hooks/useAuth.js";
import { ROLES, ROUTES } from "../utils/constants.js";

const PYTHON_CRITERIA_METADATA = [
  { id: "functional_correctness", name: "Functional Correctness & Feature Completion", weight: 35, icon: "⚡", standard: "ISO/IEC 25010:2023 §4.2.1" },
  { id: "build_execution", name: "Build & Execution", weight: 15, icon: "🛠️", standard: "IEEE 1074-2006 & ISO 25010" },
  { id: "reliability_testing", name: "Reliability & Testing", weight: 15, icon: "🧪", standard: "ISO/IEC 25010:2023 §4.2.4" },
  { id: "performance_resource", name: "Performance & Resource Use", weight: 10, icon: "🚀", standard: "ISO/IEC 25010:2023 §4.2.2" },
  { id: "security_checks", name: "Security & Vulnerability Analysis", weight: 10, icon: "🛡️", standard: "OWASP ASVS v4.0.3 & ISO 25010" },
  { id: "code_quality_maintainability", name: "Code Quality & Maintainability", weight: 10, icon: "🔍", standard: "ISO/IEC 25010:2023 §4.2.7" },
  { id: "documentation_setup", name: "Documentation & Setup", weight: 5, icon: "📚", standard: "NASA SE SP-2016-6105 §5.3" },
];

const IN_PROGRESS_STATUSES = [
  "QUEUED",
  "PREPARING_ARTIFACT",
  "RUNNING_CHECKS",
  "AGGREGATING_RESULTS",
  "EVALUATING",
];

function EvaluationReport() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const queryId = searchParams.get("id") || searchParams.get("submission_id");

  const [submissionId, setSubmissionId] = useState(queryId || "");
  const [recentSubmissions, setRecentSubmissions] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [reEvaluating, setReEvaluating] = useState(false);
  const [error, setError] = useState("");
  const [logs, setLogs] = useState(null);
  const [showLogs, setShowLogs] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const pollingRef = useRef(null);

  const loadReport = useCallback(async (idToLoad) => {
    const id = String(idToLoad || "").trim();
    if (!id) return;
    setLoading(true);
    setError("");
    setData(null);
    try {
      const res = await api.getWorkflowReport(id);
      if (!res || typeof res !== "object") throw new Error("Invalid response from server");
      setData(res);
      setSubmissionId(id);
    } catch (err) {
      setError(err?.message || "Failed to load evaluation report");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (queryId) {
      loadReport(queryId);
    }
    const fetchList = user?.role === ROLES.ORGANIZER
      ? api.getOrganizerWorkflowEvaluations()
      : api.getStudentSubmissions();

    fetchList
      .then((items) => {
        if (Array.isArray(items)) {
          setRecentSubmissions(items);
          if (!queryId && items.length > 0) {
            const firstId = items[0]?.submission_id || items[0]?.id;
            if (firstId) loadReport(firstId);
          }
        }
      })
      .catch(() => {});
  }, [queryId, user?.role, loadReport]);

  // Poll when status is in-progress
  useEffect(() => {
    const currentStatus = data?.submission?.submission_status;
    const subId = data?.submission?.submission_id || data?.submission?.id;

    if (currentStatus && IN_PROGRESS_STATUSES.includes(currentStatus) && subId) {
      pollingRef.current = setInterval(async () => {
        try {
          const res = await api.getWorkflowReport(subId);
          if (res && typeof res === "object") {
            setData(res);
          }
        } catch {
          // Ignore transient polling errors
        }
      }, 2500);
    } else if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }

    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
    };
  }, [data?.submission?.submission_status, data?.submission?.submission_id, data?.submission?.id]);

  const handleReEvaluate = async () => {
    const subId = data?.submission?.id || data?.submission?.submission_id;
    if (!subId) return;
    setReEvaluating(true);
    setError("");
    try {
      await api.reEvaluateSubmission(subId);
      await loadReport(data?.submission?.submission_id || subId);
    } catch (err) {
      setError(err?.message || "Re-evaluation failed. Check that the backend is running.");
    } finally {
      setReEvaluating(false);
    }
  };

  const handleCancel = async () => {
    const subId = data?.submission?.submission_id || data?.submission?.id;
    if (!subId) return;
    try {
      setCancelling(true);
      await api.cancelEvaluation(subId);
      await loadReport(subId);
    } catch (err) {
      setError(err?.message || "Failed to cancel evaluation.");
    } finally {
      setCancelling(false);
    }
  };

  const handleFetchLogs = async () => {
    const subId = data?.submission?.submission_id || data?.submission?.id;
    if (!subId) return;
    try {
      const res = await api.getWorkflowSubmissionLogs(subId);
      setLogs(res.logs || "No logs available.");
      setShowLogs(true);
    } catch (err) {
      setError(err?.message || "Failed to load logs.");
    }
  };

  // Safe parsing of details JSON
  let details = null;
  try {
    if (data?.evaluation?.details_json) {
      details = typeof data.evaluation.details_json === "string"
        ? JSON.parse(data.evaluation.details_json)
        : data.evaluation.details_json;
    }
  } catch {
    details = null;
  }

  const evalRow = data?.evaluation ?? null;
  const sub = data?.submission ?? null;
  const status = sub?.submission_status;
  const isRunning = IN_PROGRESS_STATUSES.includes(status);
  const engineCriteria = details?.criteria || {};
  const hasEngineCriteria = Boolean(details?.criteria && Object.keys(details.criteria).length > 0);

  const statusColor = (st) => {
    switch (st) {
      case "COMPLETED":
      case "EVALUATED":
        return "bg-green-100 text-green-700 border border-green-200";
      case "FAILED":
      case "TIMEOUT":
      case "EVALUATION_FAILED":
        return "bg-red-100 text-red-700 border border-red-200";
      case "QUEUED":
        return "bg-purple-100 text-purple-700 border border-purple-200";
      case "PREPARING_ARTIFACT":
      case "RUNNING_CHECKS":
      case "AGGREGATING_RESULTS":
      case "EVALUATING":
        return "bg-amber-100 text-amber-700 border border-amber-200 animate-pulse";
      default:
        return "bg-slate-100 text-slate-600 border border-slate-200";
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-5xl mx-auto px-4 py-10">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">📊 Project Evaluation Report</h1>
            <p className="text-sm text-slate-500 mt-1">
              Complete assessment report generated by the Python Evaluation Engine v2.0.0 — 7 measurable standards-based criteria
            </p>
          </div>
          <div className="flex items-center gap-2">
            {sub?.contest_id && (
              <Link
                to={`${ROUTES.LEADERBOARD}?contest_id=${encodeURIComponent(sub.contest_id)}`}
                className="text-xs bg-indigo-50 border border-indigo-200 text-indigo-700 px-3 py-1.5 rounded-lg hover:bg-indigo-100 font-medium transition-colors"
              >
                🏆 View Leaderboard →
              </Link>
            )}
            <Link
              to={ROUTES.DASHBOARD}
              className="text-xs bg-white border border-slate-200 text-slate-700 px-3 py-1.5 rounded-lg hover:bg-slate-100 font-medium transition-colors"
            >
              ← Dashboard
            </Link>
          </div>
        </div>

        {/* Search bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm mb-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadReport(submissionId);
            }}
            className="flex flex-wrap gap-3"
          >
            <input
              type="text"
              placeholder="Enter Submission ID (e.g. 26 or SUB-002-95BFD469)..."
              value={submissionId}
              onChange={(e) => setSubmissionId(e.target.value)}
              className="flex-1 min-w-[240px] rounded-lg border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 font-mono"
            />
            <button
              type="submit"
              disabled={loading || !submissionId.trim()}
              className="bg-indigo-600 text-white px-6 py-2.5 rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors disabled:opacity-50"
            >
              {loading ? "Loading..." : "Load Report"}
            </button>
          </form>

          {/* Quick chips from recent submissions */}
          {recentSubmissions.length > 0 && (
            <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-400 font-medium">
                {user?.role === ROLES.ORGANIZER ? "Recent Submissions:" : "Your Submissions:"}
              </span>
              {recentSubmissions.slice(0, 6).map((s, idx) => {
                const chipId = s?.submission_id || s?.id;
                const chipLabel = s?.submission_id || `#${s?.id}`;
                const teamName = s?.team_name || "";
                if (!chipId) return null;
                const activeChip = String(submissionId) === String(chipId);
                return (
                  <button
                    key={chipId || idx}
                    type="button"
                    onClick={() => loadReport(chipId)}
                    className={`text-xs px-2.5 py-1 rounded-md transition-colors font-mono ${
                      activeChip
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 text-slate-700"
                    }`}
                  >
                    {chipLabel}{teamName ? ` (${teamName})` : ""}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Error banner */}
        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-5 py-3 rounded-xl text-sm flex items-center justify-between">
            <span>⚠️ {error}</span>
            <button onClick={() => setError("")} className="text-red-400 hover:text-red-700 ml-4 font-bold">✕</button>
          </div>
        )}

        {/* Loading spinner */}
        {loading && (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-slate-400 text-sm shadow-sm">
            <div className="animate-spin w-8 h-8 border-2 border-indigo-300 border-t-indigo-600 rounded-full mx-auto mb-3" />
            Loading evaluation report...
          </div>
        )}

        {/* Report Display */}
        {!loading && data && sub && (
          <div className="space-y-6">
            {/* Summary Banner */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3 flex-wrap">
                    <h2 className="text-xl font-bold text-slate-900">{sub.team_name || "Unknown Team"}</h2>
                    <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold ${statusColor(sub.submission_status)}`}>
                      {sub.submission_status || "UNKNOWN"}
                    </span>
                    {details?.detected_language && (
                      <span className="bg-indigo-50 text-indigo-700 text-xs px-2.5 py-0.5 rounded-full font-medium">
                        {details.detected_language}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Hackathon: <strong>{sub.hackathon_name || "—"}</strong>
                    {sub.contest_id ? ` (${sub.contest_id})` : ""}
                    {sub.problem_title ? ` · Problem: ` : ""}
                    {sub.problem_title && <strong>{sub.problem_title}</strong>}
                  </p>
                  <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                    <span className="font-mono text-slate-400">Code: {sub.submission_id || "—"}</span>
                    {sub.repository_url ? (
                      <a
                        href={sub.repository_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 font-medium hover:underline"
                      >
                        <span>📦 GitHub:</span> {sub.repository_url}
                      </a>
                    ) : (
                      <span>File: {sub.file_name || "—"}</span>
                    )}
                    {sub.commit_sha && (
                      <span className="font-mono bg-slate-100 text-slate-600 px-2 py-0.5 rounded text-[11px]">
                        commit: {sub.commit_sha.substring(0, 7)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-right flex flex-col items-end">
                  <div className="bg-gradient-to-br from-indigo-600 to-indigo-800 text-white rounded-2xl px-6 py-3 shadow-md text-center">
                    <p className="text-3xl font-extrabold">
                      {evalRow?.total_score != null ? Number(evalRow.total_score).toFixed(1) : "—"}
                    </p>
                    <p className="text-[11px] text-indigo-200 font-medium">Total Weighted Score / 100</p>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 justify-end">
                    <button
                      onClick={handleFetchLogs}
                      className="text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1"
                    >
                      <span>📄</span> View Logs
                    </button>
                    {isRunning ? (
                      <button
                        onClick={handleCancel}
                        disabled={cancelling}
                        className="text-xs bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 px-3 py-1.5 rounded-lg font-medium transition-colors disabled:opacity-50 flex items-center gap-1"
                      >
                        <span>🛑</span>
                        {cancelling ? "Cancelling..." : "Cancel Job"}
                      </button>
                    ) : (
                      <button
                        onClick={handleReEvaluate}
                        disabled={reEvaluating}
                        className="text-xs text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1 disabled:opacity-50"
                      >
                        <span>🔄</span>
                        {reEvaluating ? "Evaluating..." : "Re-run"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* LIVE EVALUATION IN PROGRESS */}
            {isRunning && (
              <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-5 shadow-sm">
                <div className="flex items-center gap-3">
                  <span className="animate-spin inline-block w-5 h-5 border-2 border-indigo-600 border-t-transparent rounded-full" />
                  <div>
                    <h3 className="font-semibold text-indigo-900 text-sm">
                      Evaluation In Progress: <span className="font-mono font-bold">{status}</span>
                    </h3>
                    <p className="text-xs text-indigo-700 mt-0.5">
                      {status === "QUEUED" && "Submission is queued and waiting for worker..."}
                      {status === "PREPARING_ARTIFACT" && "Downloading and safely isolating submitted artifact..."}
                      {status === "RUNNING_CHECKS" && "Running Python static analysis, syntax verification, complexity profiling, and standards checks..."}
                      {status === "AGGREGATING_RESULTS" && "Aggregating criteria scores and generating assessment report..."}
                      {status === "EVALUATING" && "Running evaluation pipeline..."}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* EVALUATION FAILED / ERROR STATE */}
            {(sub.error_message || status === "FAILED" || status === "TIMEOUT") && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-5 shadow-sm">
                <div className="flex items-start gap-3">
                  <span className="text-2xl">❌</span>
                  <div className="flex-1">
                    <h3 className="font-semibold text-red-900 text-sm">Evaluation Encountered an Error</h3>
                    <p className="text-xs text-red-700 mt-1 whitespace-pre-wrap font-mono">
                      {sub.error_message || `The evaluation failed with status: ${status}.`}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* NO EVALUATION DATA */}
            {!evalRow && !isRunning && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 shadow-sm">
                <div className="flex items-start gap-4">
                  <span className="text-3xl">⚠️</span>
                  <div className="flex-1">
                    <h3 className="font-semibold text-amber-800 text-base mb-1">No Evaluation Data Available</h3>
                    <p className="text-sm text-amber-700 mb-4">
                      This submission has not been evaluated yet or failed earlier. Click the button below to run the Python evaluation engine.
                    </p>
                    <button
                      onClick={handleReEvaluate}
                      disabled={reEvaluating}
                      className="bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium px-5 py-2.5 rounded-lg transition-colors disabled:opacity-50 flex items-center gap-2"
                    >
                      {reEvaluating ? (
                        <>
                          <span className="animate-spin inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                          Running evaluator...
                        </>
                      ) : (
                        <>🔄 Run Evaluation Now</>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* EVALUATION RESULTS */}
            {evalRow && (
              <>
                <div className="space-y-6">
                  {/* Engine Info Pill */}
                  <div className="bg-slate-900 text-white rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="bg-green-500/20 text-green-400 font-mono px-2 py-0.5 rounded border border-green-500/30">
                        Python Evaluation Engine v2.0.0
                      </span>
                      <span className="text-slate-300">
                        Rubric: <strong>7 Measurable Criteria (100 pts)</strong>
                      </span>
                      {details?.engine_duration_ms != null && (
                        <span className="text-slate-400">
                          ⏱️ {details.engine_duration_ms} ms
                        </span>
                      )}
                    </div>
                    {details?.artifact_identity?.content_sha256 && (
                      <div className="text-slate-400 font-mono text-[11px] flex items-center gap-1.5">
                        <span>SHA-256:</span>
                        <span className="text-slate-200">{details.artifact_identity.content_sha256.substring(0, 16)}...</span>
                      </div>
                    )}
                  </div>

                  {/* Criteria Cards Grid */}
                  <div className="grid md:grid-cols-2 gap-5">
                    {PYTHON_CRITERIA_METADATA.map((meta) => {
                      const crit = engineCriteria[meta.id] || {};
                      const checks = crit.checks_performed || [];
                      const awarded = crit.awarded_points != null ? Number(crit.awarded_points).toFixed(1) : (evalRow ? "0.0" : "—");
                      const maxPts = crit.max_points != null ? Number(crit.max_points).toFixed(0) : meta.weight;
                      const execStatus = crit.execution_status || (hasEngineCriteria ? "PASS" : "AWAITING");

                      return (
                        <div key={meta.id} className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between">
                          <div>
                            <div className="flex items-start justify-between pb-3 border-b border-slate-100 gap-2">
                              <div className="flex items-start gap-2.5">
                                <span className="text-2xl">{meta.icon}</span>
                                <div>
                                  <h3 className="font-bold text-slate-900 text-sm">{meta.name}</h3>
                                  <p className="text-[11px] text-slate-400">{meta.standard} · Weight: {meta.weight} pts</p>
                                </div>
                              </div>
                              <div className="text-right">
                                <p className="text-xl font-bold text-indigo-700">
                                  {awarded}
                                  <span className="text-xs text-slate-400 font-normal"> / {maxPts}</span>
                                </p>
                                <span className={`inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-bold ${
                                  execStatus === "PASS" ? "bg-green-100 text-green-700" :
                                  execStatus === "FAIL" ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"
                                }`}>
                                  {execStatus}
                                </span>
                              </div>
                            </div>

                            {/* Checks List */}
                            <div className="mt-3 space-y-2">
                              {checks.length > 0 ? (
                                checks.map((chk, idx) => (
                                  <div key={chk.id || idx} className="bg-slate-50 p-2.5 rounded-lg border border-slate-100 text-xs">
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                        <span className={chk.status === "PASS" ? "text-green-600 font-bold" : "text-red-500 font-bold"}>
                                          {chk.status === "PASS" ? "✓" : "✗"}
                                        </span>
                                        <span className="font-medium text-slate-800 truncate">{chk.name}</span>
                                      </div>
                                      <span className="font-mono text-[11px] font-semibold text-slate-600">
                                        +{Number(chk.points_awarded || 0).toFixed(1)} / {chk.points_possible}
                                      </span>
                                    </div>
                                    {chk.evidence && (
                                      <p className="text-[11px] text-slate-500 mt-1 pl-4 leading-relaxed">
                                        {chk.evidence}
                                      </p>
                                    )}
                                    {chk.file && (
                                      <p className="text-[10px] text-slate-400 mt-0.5 pl-4 font-mono">
                                        📍 {chk.file}{chk.line ? `:${chk.line}` : ""}
                                      </p>
                                    )}
                                  </div>
                                ))
                              ) : (
                                <p className="text-xs text-slate-400 italic">No automated sub-checks recorded.</p>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Complete 7-Criteria Standards-Based Rubric Table */}
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                  <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-slate-800 text-sm">Full 7-Criteria Standards-Based Rubric Breakdown</h3>
                      <p className="text-xs text-slate-400">Total Score Weight: 100 pts · ISO/IEC 25010 &amp; IEEE Standards · 100% Automated by Python Engine</p>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                        <tr>
                          <th className="px-5 py-3 text-left">Criterion</th>
                          <th className="px-5 py-3 text-left">Weight</th>
                          <th className="px-5 py-3 text-left">Engineering Standard</th>
                          <th className="px-5 py-3 text-left">Awarded Points</th>
                          <th className="px-5 py-3 text-left">Execution Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {PYTHON_CRITERIA_METADATA.map((crit) => {
                          const critData = engineCriteria[crit.id] || {};
                          const awarded = critData.awarded_points != null ? Number(critData.awarded_points).toFixed(1) : (evalRow ? "0.0" : "—");
                          const execStatus = critData.execution_status || (hasEngineCriteria ? "PASS" : "AWAITING");
                          return (
                            <tr key={crit.id} className="hover:bg-slate-50 transition-colors">
                              <td className="px-5 py-3.5 font-medium text-slate-800">
                                <span className="mr-2">{crit.icon}</span>
                                {crit.name}
                              </td>
                              <td className="px-5 py-3.5 text-slate-600 font-semibold">{crit.weight} pts</td>
                              <td className="px-5 py-3.5 text-slate-500 text-[11px] font-mono">{crit.standard}</td>
                              <td className="px-5 py-3.5 font-bold text-indigo-700">{awarded} / {crit.weight}</td>
                              <td className="px-5 py-3.5">
                                <span className={`px-2 py-0.5 rounded-full font-semibold text-[10px] ${
                                  execStatus === "PASS" ? "bg-green-100 text-green-700" :
                                  execStatus === "FAIL" ? "bg-red-100 text-red-700" :
                                  "bg-slate-100 text-slate-600"
                                }`}>
                                  {execStatus}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* COMPARATIVE MULTI-CRITERIA RANKING (TOPSIS vs WSM) */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                        <span>🏆</span> Comparative Multi-Criteria Ranking (TOPSIS vs. WSM)
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Evaluates overall team standing relative to Positive (PIS) and Negative (NIS) Ideal Solutions
                      </p>
                    </div>
                    <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                      data?.comparative_ranking?.status === "AVAILABLE"
                        ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                        : "bg-slate-100 text-slate-600 border-slate-200"
                    }`}>
                      {data?.comparative_ranking?.status || "UNAVAILABLE"}
                    </span>
                  </div>

                  {data?.comparative_ranking?.status === "AVAILABLE" ? (
                    <div className="mt-4 grid sm:grid-cols-4 gap-4 text-center">
                      <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                        <p className="text-[11px] text-slate-500 font-medium">TOPSIS Rank</p>
                        <p className="text-2xl font-black text-indigo-600 mt-1">
                          #{data.comparative_ranking.topsis_rank}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          Closeness: {data.comparative_ranking.topsis_closeness}
                        </p>
                      </div>
                      <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                        <p className="text-[11px] text-slate-500 font-medium">WSM Baseline Rank</p>
                        <p className="text-2xl font-black text-slate-800 mt-1">
                          #{data.comparative_ranking.wsm_rank}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          Score: {data.comparative_ranking.wsm_score}
                        </p>
                      </div>
                      <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                        <p className="text-[11px] text-slate-500 font-medium">Kendall's Tau (τ)</p>
                        <p className="text-xl font-extrabold text-slate-700 mt-1">
                          {data.comparative_ranking.kendalls_tau != null ? Number(data.comparative_ranking.kendalls_tau).toFixed(3) : "—"}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">Rank Concordance</p>
                      </div>
                      <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                        <p className="text-[11px] text-slate-500 font-medium">Total Teams Ranked</p>
                        <p className="text-xl font-extrabold text-slate-700 mt-1">
                          {data.comparative_ranking.total_comparable_teams}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">Hackathon Submissions</p>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 p-4 rounded-lg bg-slate-50 border border-slate-100 text-xs text-slate-600 flex items-start gap-2.5">
                      <span className="text-base">ℹ️</span>
                      <div>
                        <p className="font-semibold text-slate-700">Comparative Ranking Not Yet Available</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {data?.comparative_ranking?.reason || "TOPSIS multi-criteria comparison requires at least 2 evaluated submissions in this hackathon to establish positive and negative ideal reference points."}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* ALGORITHM PRECONDITIONS & TRANSPARENCY */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
                  <h4 className="font-bold text-slate-900 text-sm mb-1">
                    🔬 Mathematical Algorithm Registry &amp; Preconditions
                  </h4>
                  <p className="text-xs text-slate-400 mb-4">
                    Transparency disclosure: every measurement algorithm and its precondition status
                  </p>
                  <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-lg border border-slate-100 bg-slate-50">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800">Weighted Sum (WSM)</span>
                        <span className="text-[10px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded font-bold">EXECUTED</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">Linear criteria aggregation baseline.</p>
                    </div>

                    <div className="p-3 rounded-lg border border-slate-100 bg-slate-50">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800">TOPSIS Ranking</span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                          data?.comparative_ranking?.status === "AVAILABLE" ? "bg-green-100 text-green-700" : "bg-slate-200 text-slate-600"
                        }`}>
                          {data?.comparative_ranking?.status === "AVAILABLE" ? "EXECUTED" : "UNAVAILABLE"}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">Multi-criteria relative closeness ranking.</p>
                    </div>

                    <div className="p-3 rounded-lg border border-slate-100 bg-slate-50">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800">Kendall's Tau (τ)</span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                          data?.comparative_ranking?.kendalls_tau != null ? "bg-green-100 text-green-700" : "bg-slate-200 text-slate-600"
                        }`}>
                          {data?.comparative_ranking?.kendalls_tau != null ? "EXECUTED" : "UNAVAILABLE"}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">Rank correlation and consistency analysis.</p>
                    </div>

                    <div className="p-3 rounded-lg border border-slate-100 bg-slate-50">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800">Cyclomatic AST Analyzer</span>
                        <span className="text-[10px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded font-bold">EXECUTED</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">ISO 25010 maintainability evaluation.</p>
                    </div>

                    <div className="p-3 rounded-lg border border-slate-100 bg-slate-50">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800">TF-IDF &amp; N-Gram Duplication</span>
                        <span className="text-[10px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded font-bold">EXECUTED</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">Code duplication &amp; token overlap detector.</p>
                    </div>

                    <div className="p-3 rounded-lg border border-slate-100 bg-slate-50">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800">LLM Score Generation</span>
                        <span className="text-[10px] bg-red-100 text-red-700 px-1.5 py-0.5 rounded font-bold">DISBARRED</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">Policy strictly forbids LLM-generated numerical scores.</p>
                    </div>
                  </div>
                </div>

                {/* Evaluator Feedback */}
                {evalRow.feedback && (
                  <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
                    <h4 className="text-sm font-semibold text-slate-800 mb-2">Evaluator Feedback</h4>
                    <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-4 rounded-lg border border-slate-100 font-mono whitespace-pre-wrap">
                      {evalRow.feedback}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Empty state */}
        {!loading && !data && !error && (
          <div className="bg-white border border-dashed border-slate-300 rounded-xl p-16 text-center shadow-sm">
            <p className="text-4xl mb-4">📋</p>
            <h3 className="text-slate-700 font-semibold text-base mb-1">No Report Loaded</h3>
            <p className="text-slate-400 text-sm">
              Enter a Submission ID above and click <strong>Load Report</strong>, or submit a project first.
            </p>
            {user?.role === ROLES.STUDENT && (
              <Link
                to={ROUTES.SUBMIT_PROJECT}
                className="mt-4 inline-block bg-indigo-600 text-white px-4 py-2 rounded-lg text-xs font-medium hover:bg-indigo-700 transition-colors"
              >
                Go to Submit Project →
              </Link>
            )}
          </div>
        )}

        {/* Execution Logs Modal */}
        {showLogs && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                    <span>📄</span> Execution Logs
                  </h3>
                  <p className="text-xs text-slate-500">Sanitized build, check, and evaluation engine logs</p>
                </div>
                <button
                  onClick={() => setShowLogs(false)}
                  className="text-slate-400 hover:text-slate-600 text-lg font-bold"
                >
                  ✕
                </button>
              </div>
              <div className="p-4 flex-1 overflow-auto bg-slate-900 rounded-b-2xl font-mono text-xs text-green-400 leading-relaxed">
                <pre className="whitespace-pre-wrap">{logs || "No logs available."}</pre>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default EvaluationReport;
