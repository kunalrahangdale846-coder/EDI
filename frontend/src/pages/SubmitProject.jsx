import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../services/api.js";
import { ROUTES } from "../utils/constants.js";

const CRITERIA = [
  { name: "Functional Correctness & Feature Completion", weight: "35%", icon: "⚡", active: true },
  { name: "Build & Execution", weight: "15%", icon: "🛠️", active: true },
  { name: "Reliability & Testing", weight: "15%", icon: "🧪", active: true },
  { name: "Performance & Resource Use", weight: "10%", icon: "🚀", active: true },
  { name: "Security & Vulnerability Analysis", weight: "10%", icon: "🛡️", active: true },
  { name: "Code Quality & Maintainability", weight: "10%", icon: "🔍", active: true },
  { name: "Documentation & Setup", weight: "5%", icon: "📚", active: true },
];

function SubmitModal({ hackathon, onClose, onSubmit, submitting, result, error }) {
  const [tab, setTab] = useState("zip"); // "zip" | "github"
  const [file, setFile] = useState(null);
  const [githubUrl, setGithubUrl] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (tab === "zip" && !file) return;
    if (tab === "github" && !githubUrl.trim()) return;
    onSubmit({ file: tab === "zip" ? file : null, githubUrl: tab === "github" ? githubUrl.trim() : null });
  };

  const status = result?.submission_status || (submitting ? "PREPARING_ARTIFACT" : null);
  const isEvaluating = status && !["COMPLETED", "FAILED", "TIMEOUT", "EVALUATION_FAILED", "EVALUATED"].includes(status);
  const isFailed = status === "FAILED" || status === "TIMEOUT" || status === "EVALUATION_FAILED";
  const isCompleted = status === "COMPLETED" || status === "EVALUATED";
  const reportSubId = result?.submission_id || result?.id;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h2 className="font-bold text-slate-900 text-lg">Submit Project</h2>
            <p className="text-xs text-slate-500 mt-0.5">{hackathon?.name}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 text-xl font-light">✕</button>
        </div>

        {/* Submission Details */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-100">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs text-slate-400">Team</p>
              <p className="font-medium text-slate-700">{hackathon?.team_name || "No team yet"}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Problem</p>
              <p className="font-medium text-slate-700 text-xs">{hackathon?.problem_title || "No problem selected"}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Contest ID</p>
              <p className="font-medium text-slate-700 font-mono text-xs">{hackathon?.contest_id}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Status</p>
              <p className="font-medium text-slate-700">{status || hackathon?.submission_status || "Not submitted"}</p>
            </div>
          </div>
        </div>

        {/* Evaluation Criteria */}
        <div className="px-6 py-4 border-b border-slate-100">
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-3">Evaluation Criteria (100% Automated)</p>
          <div className="space-y-2">
            {CRITERIA.map((c) => (
              <div key={c.name} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span>{c.icon}</span>
                  <span className="text-slate-700">{c.name}</span>
                  {c.active && (
                    <span className="bg-indigo-100 text-indigo-600 px-1.5 py-0.5 rounded text-xs">Auto</span>
                  )}
                </div>
                <span className="text-slate-500 font-medium">{c.weight}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Upload form / In-Progress / Result */}
        {!result || (!isCompleted && !isFailed && !isEvaluating) ? (
          <form onSubmit={handleSubmit} className="px-6 py-5">
            <div className="flex rounded-lg bg-slate-100 p-1 mb-4 text-xs font-medium">
              <button
                type="button"
                onClick={() => setTab("zip")}
                className={`flex-1 py-1.5 rounded-md transition-all ${
                  tab === "zip" ? "bg-white text-indigo-600 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                📦 Upload ZIP Archive
              </button>
              <button
                type="button"
                onClick={() => setTab("github")}
                className={`flex-1 py-1.5 rounded-md transition-all ${
                  tab === "github" ? "bg-white text-indigo-600 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                🐙 GitHub Repository
              </button>
            </div>

            {tab === "zip" ? (
              <div>
                <p className="text-sm font-medium text-slate-700 mb-3">Upload your project ZIP archive</p>
                <div
                  className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
                    file ? "border-green-300 bg-green-50" : "border-slate-200 hover:border-indigo-300 hover:bg-indigo-50"
                  }`}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) setFile(f); }}
                >
                  {file ? (
                    <div>
                      <p className="text-2xl mb-2">✅</p>
                      <p className="font-medium text-green-700 text-sm">{file.name}</p>
                      <p className="text-xs text-green-600 mt-1">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                      <button type="button" onClick={() => setFile(null)} className="mt-2 text-xs text-red-500 hover:underline">Remove</button>
                    </div>
                  ) : (
                    <div>
                      <p className="text-3xl mb-2">📦</p>
                      <p className="text-sm text-slate-600">Drag &amp; drop your ZIP here</p>
                      <p className="text-xs text-slate-400 mt-1">or</p>
                      <label className="mt-2 inline-block cursor-pointer text-indigo-600 font-medium text-sm hover:underline">
                        Browse file
                        <input
                          type="file"
                          accept=".zip,application/zip"
                          className="hidden"
                          onChange={(e) => setFile(e.target.files[0])}
                        />
                      </label>
                      <p className="text-xs text-slate-400 mt-2">ZIP only, max 500 MB</p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div>
                <p className="text-sm font-medium text-slate-700 mb-2">Enter public GitHub Repository URL</p>
                <input
                  type="url"
                  placeholder="https://github.com/username/project-repo"
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 font-mono text-xs"
                />
                <p className="text-xs text-slate-400 mt-2">
                  The evaluator clones revision with immutable commit SHA capture and isolated extraction.
                </p>
              </div>
            )}

            {error && (
              <div className="mt-3 bg-red-50 border border-red-200 text-red-700 px-4 py-2 rounded-lg text-xs">{error}</div>
            )}

            <button
              type="submit"
              disabled={(tab === "zip" && !file) || (tab === "github" && !githubUrl.trim()) || submitting}
              className="mt-4 w-full bg-indigo-600 text-white py-3 rounded-xl font-semibold text-sm hover:bg-indigo-700 transition-colors disabled:opacity-50"
            >
              {submitting ? "⏳ Enqueueing Submission..." : "🚀 Submit Project"}
            </button>
          </form>
        ) : isEvaluating ? (
          <div className="px-6 py-10 text-center">
            <div className="animate-spin w-10 h-10 border-3 border-indigo-200 border-t-indigo-600 rounded-full mx-auto mb-4" />
            <h3 className="font-bold text-slate-800 text-base">Evaluating Submitted Project</h3>
            <p className="text-xs text-indigo-600 font-medium mt-1">
              Current Stage: <span className="font-mono">{status}</span>
            </p>
            <p className="text-xs text-slate-400 mt-3 max-w-xs mx-auto">
              Extracting artifact into isolated workspace, detecting project root, and performing multi-criteria automated evaluation...
            </p>
            {reportSubId && (
              <Link
                to={`${ROUTES.EVALUATION_REPORT}?id=${reportSubId}`}
                className="mt-5 inline-block text-xs text-indigo-600 hover:underline font-medium"
              >
                Track live progress in Evaluation Report →
              </Link>
            )}
          </div>
        ) : isFailed ? (
          <div className="px-6 py-6">
            <div className="text-center mb-4">
              <p className="text-3xl mb-2">⚠️</p>
              <h3 className="font-bold text-red-700 text-base">Evaluation Failed</h3>
              <p className="text-xs text-slate-500 mt-1">An issue occurred while processing the submission</p>
            </div>
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-xs leading-relaxed font-mono">
              {result.error_message || error || "Evaluation encountered an unrecoverable error."}
            </div>
            <div className="mt-5 flex gap-3">
              {reportSubId && (
                <Link
                  to={`${ROUTES.EVALUATION_REPORT}?id=${reportSubId}`}
                  className="flex-1 text-center bg-indigo-600 text-white py-2.5 rounded-xl font-medium text-sm hover:bg-indigo-700 transition-colors"
                >
                  View Logs &amp; Report →
                </Link>
              )}
              <button
                onClick={onClose}
                className="flex-1 bg-slate-900 text-white py-2.5 rounded-xl font-medium text-sm hover:bg-slate-800 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <div className="px-6 py-6">
            <div className="text-center mb-6">
              <p className="text-4xl mb-2">🎉</p>
              <h3 className="font-bold text-green-700 text-lg">Evaluation Completed!</h3>
              <p className="text-xs text-slate-500 mt-1">Your exact artifact was evaluated across all 7 criteria</p>
              {result.commit_sha && (
                <p className="text-[11px] text-slate-400 font-mono mt-0.5">Commit: {result.commit_sha.slice(0, 7)}</p>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4 text-center">
                <p className="text-2xl font-bold text-indigo-700">{result.total_score != null ? Number(result.total_score).toFixed(1) : "—"}</p>
                <p className="text-xs text-indigo-600 mt-1">Total Score / 100</p>
              </div>
              <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-center flex flex-col justify-center">
                <p className="text-sm font-bold text-green-700">7 Criteria</p>
                <p className="text-xs text-green-600 mt-1">All Auto-Evaluated</p>
              </div>
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-center flex flex-col justify-center">
                <p className="text-sm font-bold text-blue-700">Python Engine</p>
                <p className="text-xs text-blue-600 mt-1">v2.0.0 (Standards)</p>
              </div>
            </div>
            <p className="mt-4 text-xs text-slate-500 text-center">{result.feedback}</p>
            <div className="mt-5 flex gap-3">
              {reportSubId && (
                <Link
                  to={`${ROUTES.EVALUATION_REPORT}?id=${reportSubId}`}
                  className="flex-1 text-center bg-indigo-600 text-white py-3 rounded-xl font-semibold text-sm hover:bg-indigo-700 transition-colors"
                >
                  📊 View Full Report →
                </Link>
              )}
              <button
                onClick={onClose}
                className="flex-1 bg-slate-900 text-white py-3 rounded-xl font-medium text-sm hover:bg-slate-800 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SubmitProject() {
  const [participations, setParticipations] = useState([]);
  const [selected, setSelected] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const pollTimerRef = useRef(null);

  const clearPoll = () => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    api.getStudentHackathons()
      .then((items) => {
        const list = Array.isArray(items) ? items : [];
        setParticipations(list);
        setSelected(list[0] || null);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));

    return () => clearPoll();
  }, []);

  const handleSubmit = async (payload) => {
    if (!selected) return;
    clearPoll();
    setSubmitting(true);
    setResult(null);
    setError("");
    try {
      const body = new FormData();
      if (payload.file) {
        body.append("file", payload.file);
      } else if (payload.githubUrl) {
        body.append("github_url", payload.githubUrl);
      }

      const res = await api.uploadWorkflowSubmission(selected.id, body);
      setResult(res);

      const subId = res.id || res.submission_id;
      let attempts = 0;
      pollTimerRef.current = setInterval(async () => {
        attempts++;
        try {
          const report = await api.getWorkflowReport(subId);
          if (report?.submission) {
            const st = report.submission.submission_status;
            setResult({
              ...res,
              ...report.submission,
              ...(report.evaluation || {}),
            });
            if (["COMPLETED", "FAILED", "TIMEOUT", "EVALUATED", "EVALUATION_FAILED"].includes(st) || attempts > 40) {
              clearPoll();
              const fresh = await api.getStudentHackathons();
              setParticipations(fresh);
              const freshSelected = fresh.find((item) => item.id === selected.id) || selected;
              setSelected(freshSelected);
            }
          }
        } catch {
          clearPoll();
        }
      }, 1500);
    } catch (e) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  const openModal = (p) => {
    clearPoll();
    setSelected(p);
    setResult(null);
    setError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    clearPoll();
    setModalOpen(false);
    setResult(null);
    setError("");
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-5xl mx-auto px-4 py-10">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Submit Project</h1>
            <p className="text-sm text-slate-500 mt-1">
              Upload your project ZIP or public GitHub URL — all 7 criteria are auto-evaluated by the Python engine
            </p>
          </div>
          <Link
            to={ROUTES.DASHBOARD}
            className="text-xs bg-white border border-slate-200 text-slate-700 px-3.5 py-2 rounded-lg hover:bg-slate-100 font-medium transition-colors"
          >
            ← Back to Dashboard
          </Link>
        </div>

        {/* Info box */}
        <div className="bg-indigo-50 border border-indigo-200 rounded-xl px-5 py-4 mb-6 flex gap-3">
          <span className="text-xl shrink-0">💡</span>
          <div className="text-sm text-indigo-800">
            <p className="font-semibold">What happens when you submit?</p>
            <p className="mt-1 text-indigo-600">
              Your artifact is safely isolated and analyzed by our Python evaluation engine.
              It evaluates your project across all <strong>7 criteria (100 pts total)</strong>:
              Functional Correctness (35%), Build &amp; Execution (15%), Reliability &amp; Testing (15%),
              Performance &amp; Resource Use (10%), Security &amp; Vulnerability (10%), Code Quality (10%),
              and Documentation &amp; Setup (5%).
            </p>
          </div>
        </div>

        {error && !modalOpen && (
          <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">{error}</div>
        )}

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-slate-400">Loading your hackathons...</div>
        ) : participations.length === 0 ? (
          <div className="bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center text-slate-500">
            <p className="text-3xl mb-2">🏁</p>
            <p className="font-medium text-slate-700">You haven't registered for any hackathons yet.</p>
            <p className="text-xs text-slate-400 mt-1">Register for a hackathon, join or create a team, and pick a problem statement to submit.</p>
            <Link
              to={ROUTES.HACKATHONS}
              className="mt-4 inline-block bg-indigo-600 text-white px-5 py-2.5 rounded-xl text-xs font-semibold hover:bg-indigo-700 transition-colors"
            >
              Browse Hackathons →
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {participations.map((p, idx) => (
              <div key={p.id || idx} className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <Link to={`/hackathons/${p.id}`} className="font-semibold text-slate-900 text-base hover:text-indigo-600 hover:underline">
                      {p.name}
                    </Link>
                    <p className="text-xs text-slate-500 mt-1 font-mono">{p.contest_id}</p>
                    <div className="flex flex-wrap gap-4 mt-3 text-sm">
                      <div>
                        <p className="text-xs text-slate-400">Team</p>
                        <p className="text-slate-700 font-medium">{p.team_name || "—"}</p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-400">Problem</p>
                        <p className="text-slate-700 text-xs">{p.problem_title || "Not selected"}</p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-400">Status</p>
                        <p className={`text-xs font-medium ${
                          p.submission_status === "EVALUATED" || p.submission_status === "COMPLETED" ? "text-green-600" :
                          p.submission_status === "EVALUATION_FAILED" || p.submission_status === "FAILED" ? "text-red-500" : "text-slate-600"
                        }`}>
                          {p.submission_status || "Not submitted"}
                        </p>
                      </div>
                      {p.final_score != null && (
                        <div>
                          <p className="text-xs text-slate-400">Score</p>
                          <p className="text-indigo-700 font-bold">{Number(p.final_score).toFixed(1)} / 100</p>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {p.latest_submission_id && (
                      <Link
                        to={`${ROUTES.EVALUATION_REPORT}?id=${p.latest_submission_id}`}
                        className="border border-slate-200 text-slate-700 px-3.5 py-2.5 rounded-xl text-xs font-medium hover:bg-slate-50 transition-colors"
                      >
                        📊 View Report
                      </Link>
                    )}
                    <button
                      onClick={() => openModal(p)}
                      disabled={!p.team_name || !p.problem_title}
                      className="bg-indigo-600 text-white px-5 py-2.5 rounded-xl text-sm font-medium hover:bg-indigo-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {p.submission_status ? "Re-submit" : "📤 Submit Project"}
                    </button>
                  </div>
                </div>

                {!p.team_name && (
                  <div className="text-xs text-amber-700 mt-3 bg-amber-50 px-3 py-2 rounded-lg flex items-center justify-between">
                    <span>⚠️ Create or join a team to enable submission</span>
                    <Link to={`/hackathons/${p.id}/register`} className="font-semibold text-indigo-600 hover:underline">
                      Setup Team →
                    </Link>
                  </div>
                )}
                {p.team_name && !p.problem_title && (
                  <div className="text-xs text-amber-700 mt-3 bg-amber-50 px-3 py-2 rounded-lg flex items-center justify-between">
                    <span>⚠️ Your team needs to select a problem statement first</span>
                    <Link to={`/hackathons/${p.id}/register`} className="font-semibold text-indigo-600 hover:underline">
                      Select Problem →
                    </Link>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal */}
      {modalOpen && (
        <SubmitModal
          hackathon={selected}
          onClose={closeModal}
          onSubmit={handleSubmit}
          submitting={submitting}
          result={result}
          error={error}
        />
      )}
    </div>
  );
}

export default SubmitProject;
