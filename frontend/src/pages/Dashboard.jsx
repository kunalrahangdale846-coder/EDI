import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth.js";
import { ROLES, ROUTES } from "../utils/constants.js";
import { api } from "../services/api.js";

const ALL_CRITERIA = [
  { id: "functional_correctness", name: "Functional Correctness & Feature Completion", weight: 35, icon: "⚡" },
  { id: "build_execution", name: "Build & Execution", weight: 15, icon: "🛠️" },
  { id: "reliability_testing", name: "Reliability & Testing", weight: 15, icon: "🧪" },
  { id: "performance_resource", name: "Performance & Resource Use", weight: 10, icon: "🚀" },
  { id: "security_checks", name: "Security & Vulnerability Analysis", weight: 10, icon: "🛡️" },
  { id: "code_quality_maintainability", name: "Code Quality & Maintainability", weight: 10, icon: "🔍" },
  { id: "documentation_setup", name: "Documentation & Setup", weight: 5, icon: "📚" },
];

function StatCard({ label, value, sub, accent = "text-indigo-600", badge }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm hover:border-indigo-200 transition-colors">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">{label}</p>
        {badge && (
          <span className="text-[11px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full font-medium">
            {badge}
          </span>
        )}
      </div>
      <p className={`text-3xl font-extrabold mt-2 ${accent}`}>{value}</p>
      {sub && <p className="text-xs text-slate-400 mt-1">{sub}</p>}
    </div>
  );
}

function SubmissionStatusPill({ status }) {
  if (!status) return <span className="text-slate-400 italic text-xs">Not submitted</span>;
  const cls =
    status === "EVALUATED" || status === "COMPLETED"
      ? "bg-green-100 text-green-700"
      : status === "EVALUATION_FAILED" || status === "FAILED" || status === "TIMEOUT"
      ? "bg-red-100 text-red-700"
      : ["EVALUATING", "RUNNING_CHECKS", "PREPARING_ARTIFACT", "AGGREGATING_RESULTS", "QUEUED"].includes(status)
      ? "bg-amber-100 text-amber-700"
      : "bg-blue-100 text-blue-700";
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${cls}`}>
      {status.replaceAll("_", " ")}
    </span>
  );
}

// ─────────────────────────────────────────────
// Organizer Dashboard
// ─────────────────────────────────────────────
function OrganizerView({ user }) {
  const [hackathons, setHackathons] = useState([]);
  const [evaluations, setEvaluations] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState("");
  const [actionErr, setActionErr] = useState("");
  const [actionId, setActionId] = useState(null);

  const loadData = useCallback(() => {
    setLoading(true);
    Promise.all([
      api.getHackathons(),
      api.getOrganizerWorkflowEvaluations().catch(() => []),
    ])
      .then(([hList, eList]) => {
        setHackathons(Array.isArray(hList) ? hList : []);
        setEvaluations(Array.isArray(eList) ? eList : []);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const myUserId = Number(user?.user_id || user?.id);
  const myHackathons = hackathons.filter((h) => !myUserId || Number(h.organizer_id) === myUserId);
  const displayedHackathons = myHackathons.length > 0 ? myHackathons : hackathons;

  const publishedCount = displayedHackathons.filter((h) => h.status === "PUBLISHED").length;
  const liveBoardsCount = displayedHackathons.filter((h) => Boolean(h.leaderboard_published)).length;
  const completedEvals = evaluations.filter(
    (e) => ["COMPLETED", "EVALUATED"].includes(e.submission_status) && e.total_score != null
  );
  const avgScore =
    completedEvals.length > 0
      ? (completedEvals.reduce((sum, e) => sum + Number(e.total_score || 0), 0) / completedEvals.length).toFixed(1)
      : "—";

  const handlePublishHackathon = async (hId) => {
    setActionId(`hack-${hId}`);
    setActionErr("");
    setActionMsg("");
    try {
      await api.publishHackathon(hId);
      setActionMsg("Hackathon published and visible to students.");
      setHackathons((prev) => prev.map((h) => (h.id === hId ? { ...h, status: "PUBLISHED" } : h)));
    } catch (e) {
      setActionErr(e.message || "Failed to publish hackathon.");
    } finally {
      setActionId(null);
    }
  };

  const handlePublishLeaderboard = async (hId) => {
    setActionId(`lb-${hId}`);
    setActionErr("");
    setActionMsg("");
    try {
      const res = await api.publishLeaderboard(hId);
      setActionMsg(res.message || "Leaderboard published successfully!");
      setHackathons((prev) =>
        prev.map((h) =>
          h.id === hId
            ? { ...h, leaderboard_published: 1, leaderboard_published_at: res.leaderboard_published_at }
            : h
        )
      );
    } catch (e) {
      setActionErr(e.message || "Failed to publish leaderboard.");
    } finally {
      setActionId(null);
    }
  };

  const handleUnpublishLeaderboard = async (hId) => {
    setActionId(`lb-${hId}`);
    setActionErr("");
    setActionMsg("");
    try {
      const res = await api.unpublishLeaderboard(hId);
      setActionMsg(res.message || "Leaderboard unpublished successfully.");
      setHackathons((prev) =>
        prev.map((h) =>
          h.id === hId
            ? { ...h, leaderboard_published: 0, leaderboard_published_at: null }
            : h
        )
      );
    } catch (e) {
      setActionErr(e.message || "Failed to unpublish leaderboard.");
    } finally {
      setActionId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Organizer Command Center</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Create hackathons, review automated 7-criterion evaluations, and publish official leaderboards
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to={ROUTES.EVALUATION_SECTION}
            className="bg-white border border-slate-200 text-slate-700 px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-50 transition-colors"
          >
            🔍 Review Evaluations
          </Link>
          <Link
            to={ROUTES.CREATE_HACKATHON}
            className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <span>+</span> Create Hackathon
          </Link>
        </div>
      </div>

      {actionMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-xs flex items-center justify-between">
          <span>✓ {actionMsg}</span>
          <button onClick={() => setActionMsg("")} className="font-bold hover:underline">×</button>
        </div>
      )}

      {actionErr && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl text-xs flex items-center justify-between">
          <span>⚠️ {actionErr}</span>
          <button onClick={() => setActionErr("")} className="font-bold hover:underline">×</button>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">{error}</div>
      )}

      {/* KPI Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Hackathons"
          value={displayedHackathons.length}
          sub={`${publishedCount} published`}
          accent="text-indigo-600"
        />
        <StatCard
          label="Total Submissions"
          value={evaluations.length}
          sub={`${completedEvals.length} scored by engine`}
          accent="text-slate-900"
        />
        <StatCard
          label="Avg Engine Score"
          value={avgScore === "—" ? "—" : `${avgScore}`}
          sub="Out of 100 pts (7 criteria)"
          accent="text-emerald-600"
          badge="v2.0.0"
        />
        <StatCard
          label="Live Leaderboards"
          value={liveBoardsCount}
          sub={`of ${displayedHackathons.length} events public`}
          accent="text-purple-600"
        />
      </div>

      {/* Hackathons Table */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-400 text-sm">
          Loading hackathons...
        </div>
      ) : displayedHackathons.length > 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold text-slate-800 text-sm">Your Hackathons</h3>
            <span className="text-xs text-slate-400">Manage events, evaluations &amp; public leaderboards</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                <tr>
                  <th className="px-5 py-3 text-left">Name</th>
                  <th className="px-5 py-3 text-left">Contest ID</th>
                  <th className="px-5 py-3 text-left">Event Status</th>
                  <th className="px-5 py-3 text-left">Leaderboard</th>
                  <th className="px-5 py-3 text-left">Start Date</th>
                  <th className="px-5 py-3 text-left">Actions</th>
                </tr>
              </thead>
              <tbody>
                {displayedHackathons.map((h) => (
                  <tr key={h.id} className="border-t border-slate-100 hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-3.5 font-medium text-slate-800">
                      <Link to={`/hackathons/${h.id}`} className="hover:text-indigo-600 hover:underline font-semibold">
                        {h.name}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 font-mono text-xs">{h.contest_id}</td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-col items-start gap-1">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          h.status === "PUBLISHED"
                            ? "bg-green-100 text-green-700"
                            : h.status === "CLOSED"
                            ? "bg-slate-100 text-slate-600"
                            : "bg-yellow-100 text-yellow-700"
                        }`}>
                          {h.status}
                        </span>
                        {h.status === "DRAFT" && (
                          <button
                            type="button"
                            onClick={() => handlePublishHackathon(h.id)}
                            disabled={actionId === `hack-${h.id}`}
                            className="text-[11px] text-emerald-700 hover:text-emerald-900 underline font-semibold"
                          >
                            {actionId === `hack-${h.id}` ? "Publishing..." : "Publish Event →"}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      {h.leaderboard_published ? (
                        <div className="flex flex-col gap-1 items-start">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                            ● LIVE
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUnpublishLeaderboard(h.id)}
                            disabled={actionId === `lb-${h.id}`}
                            className="text-[11px] text-rose-600 hover:text-rose-800 underline font-medium transition-colors"
                          >
                            {actionId === `lb-${h.id}` ? "Updating..." : "Unpublish"}
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-1 items-start">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                            ○ UNPUBLISHED
                          </span>
                          <button
                            type="button"
                            onClick={() => handlePublishLeaderboard(h.id)}
                            disabled={actionId === `lb-${h.id}`}
                            className="text-[11px] text-indigo-600 hover:text-indigo-800 underline font-semibold transition-colors"
                          >
                            {actionId === `lb-${h.id}` ? "Publishing..." : "Publish →"}
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 text-xs">
                      {h.start_date ? new Date(h.start_date).toLocaleDateString() : "—"}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <Link
                          to={`/hackathons/${h.id}`}
                          className="text-slate-700 hover:text-slate-900 font-medium underline"
                        >
                          Manage
                        </Link>
                        <Link
                          to={`${ROUTES.EVALUATION_SECTION}?hackathon_id=${h.id}`}
                          className="text-indigo-600 hover:text-indigo-800 font-semibold"
                        >
                          Evaluate →
                        </Link>
                        <Link
                          to={`${ROUTES.LEADERBOARD}?contest_id=${encodeURIComponent(h.contest_id)}`}
                          className="text-purple-600 hover:text-purple-800 font-medium"
                        >
                          Board
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        !error && (
          <div className="bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center">
            <p className="text-slate-500">No hackathons yet.</p>
            <Link to={ROUTES.CREATE_HACKATHON} className="mt-3 inline-block text-indigo-600 font-medium text-sm hover:underline">
              Create your first hackathon →
            </Link>
          </div>
        )
      )}

      {/* Recent Submissions Snapshot */}
      {evaluations.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-slate-800 text-sm">Recent Team Submissions</h3>
              <p className="text-xs text-slate-400">Latest automated evaluations across your hackathons</p>
            </div>
            <Link to={ROUTES.EVALUATION_SECTION} className="text-xs text-indigo-600 hover:underline font-medium">
              Open Full Evaluation Panel →
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {evaluations.slice(0, 5).map((ev) => (
              <div key={ev.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 transition-colors">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-800 text-sm">{ev.team_name}</span>
                    <SubmissionStatusPill status={ev.submission_status} />
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {ev.hackathon_name} · <span className="font-mono">{ev.submission_id}</span>
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <span className="font-bold text-indigo-700 text-sm">
                      {ev.total_score != null ? `${Number(ev.total_score).toFixed(1)} / 100` : "Pending"}
                    </span>
                  </div>
                  <Link
                    to={`${ROUTES.EVALUATION_REPORT}?id=${ev.submission_id}`}
                    className="text-xs bg-indigo-50 text-indigo-700 px-3 py-1.5 rounded-lg font-medium hover:bg-indigo-100 transition-colors"
                  >
                    Report →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// Student Dashboard
// ─────────────────────────────────────────────
function ScoreBar({ weighted, maxWeighted, color = "bg-indigo-500" }) {
  const pct = maxWeighted > 0 && weighted != null ? Math.round((weighted / maxWeighted) * 100) : 0;
  return (
    <div>
      <div className="flex items-center justify-end text-xs mb-1">
        <span className="text-slate-500 font-medium">{weighted != null ? weighted.toFixed(1) : "—"} / {maxWeighted}</span>
      </div>
      <div className="w-full bg-slate-100 rounded-full h-2">
        <div
          className={`${color} h-2 rounded-full transition-all duration-700`}
          style={{ width: `${Math.min(pct, 100)}%` }}
        />
      </div>
    </div>
  );
}

function StudentView() {
  const [participations, setParticipations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api.getStudentHackathons()
      .then((data) => setParticipations(Array.isArray(data) ? data : []))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const submittedCount = participations.filter((p) => Boolean(p.submission_status)).length;
  const scoredRows = participations.filter((p) => p.final_score != null);
  const bestEval = [...scoredRows].sort((a, b) => Number(b.final_score) - Number(a.final_score))[0];
  const latestEval = scoredRows[0] || participations.find((p) => p.latest_submission_id);

  let engineCriteria = {};
  if (bestEval?.details_json) {
    try {
      const details = JSON.parse(bestEval.details_json);
      engineCriteria = details?.criteria || {};
    } catch { /* ignore */ }
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Student Workspace</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Track your registered hackathons, team setups, submissions, and 7-criterion evaluation scores
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to={ROUTES.HACKATHONS}
            className="bg-white border border-slate-200 text-slate-700 px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-50 transition-colors"
          >
            🔍 Browse Hackathons
          </Link>
          <Link
            to={ROUTES.SUBMIT_PROJECT}
            className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors flex items-center gap-1.5 shadow-sm"
          >
            📤 Submit Project
          </Link>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">{error}</div>
      )}

      {/* KPI Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Registered Events"
          value={participations.length}
          sub="Active hackathon enrollments"
          accent="text-indigo-600"
        />
        <StatCard
          label="Submissions"
          value={submittedCount}
          sub={`${scoredRows.length} evaluated`}
          accent="text-slate-900"
        />
        <StatCard
          label="Best Score"
          value={bestEval ? `${Number(bestEval.final_score).toFixed(1)}` : "—"}
          sub={bestEval ? `${bestEval.name}` : "Submit a project to get scored"}
          accent="text-emerald-600"
          badge="/ 100 pts"
        />
        <StatCard
          label="Rubric Coverage"
          value="7 / 7"
          sub="Automated Python Engine"
          accent="text-purple-600"
          badge="ISO 25010"
        />
      </div>

      {/* Hackathon participation table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-semibold text-slate-800 text-sm">Registered Hackathons</h3>
          <Link to={ROUTES.HACKATHONS} className="text-xs text-indigo-600 hover:underline font-medium">
            + Join another hackathon
          </Link>
        </div>
        {loading ? (
          <div className="p-10 text-center text-slate-400 text-sm">Loading...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                <tr>
                  <th className="px-5 py-3 text-left">Hackathon</th>
                  <th className="px-5 py-3 text-left">Team</th>
                  <th className="px-5 py-3 text-left">Problem</th>
                  <th className="px-5 py-3 text-left">Submission</th>
                  <th className="px-5 py-3 text-left">Score</th>
                  <th className="px-5 py-3 text-left">Next Action</th>
                </tr>
              </thead>
              <tbody>
                {participations.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center text-slate-400">
                      <p className="mb-2">You haven't registered for any hackathons yet.</p>
                      <Link
                        to={ROUTES.HACKATHONS}
                        className="inline-block bg-indigo-600 text-white px-4 py-2 rounded-lg text-xs font-medium hover:bg-indigo-700 transition-colors"
                      >
                        Browse Open Hackathons →
                      </Link>
                    </td>
                  </tr>
                ) : (
                  participations.map((p, idx) => {
                    const needsSetup = !p.team_name || !p.problem_title;
                    return (
                      <tr key={p.id || idx} className="border-t border-slate-100 hover:bg-slate-50 transition-colors">
                        <td className="px-5 py-3.5 font-medium text-slate-800">
                          <Link to={`/hackathons/${p.id}`} className="hover:text-indigo-600 hover:underline font-semibold">
                            {p.name}
                          </Link>
                          <p className="text-[11px] font-mono text-slate-400">{p.contest_id}</p>
                        </td>
                        <td className="px-5 py-3.5 text-slate-600">{p.team_name || <span className="text-slate-400 italic">No team</span>}</td>
                        <td className="px-5 py-3.5 text-slate-600 text-xs">
                          {p.problem_title || <span className="text-slate-400 italic">Not selected</span>}
                        </td>
                        <td className="px-5 py-3.5">
                          <SubmissionStatusPill status={p.submission_status} />
                        </td>
                        <td className="px-5 py-3.5">
                          {p.final_score != null ? (
                            <span className="font-bold text-indigo-700">{Number(p.final_score).toFixed(1)} / 100</span>
                          ) : (
                            <span className="text-slate-400 text-xs italic">Pending</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            {needsSetup ? (
                              <Link
                                to={`/hackathons/${p.id}/register`}
                                className="text-amber-700 bg-amber-50 hover:bg-amber-100 px-2.5 py-1 rounded-lg font-medium"
                              >
                                Setup Team →
                              </Link>
                            ) : p.latest_submission_id ? (
                              <Link
                                to={`${ROUTES.EVALUATION_REPORT}?id=${p.latest_submission_id}`}
                                className="text-indigo-600 hover:text-indigo-800 font-semibold hover:underline"
                              >
                                View Report →
                              </Link>
                            ) : (
                              <Link
                                to={ROUTES.SUBMIT_PROJECT}
                                className="text-indigo-600 hover:text-indigo-800 font-semibold hover:underline"
                              >
                                Submit Project →
                              </Link>
                            )}
                            {Boolean(p.leaderboard_published) && (
                              <Link
                                to={`${ROUTES.LEADERBOARD}?contest_id=${encodeURIComponent(p.contest_id)}`}
                                className="text-purple-600 hover:underline font-medium"
                              >
                                Board
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Evaluation Criteria Breakdown */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold text-slate-800 text-sm">Evaluation Rubric (7 Criteria · 100 pts)</h3>
            <p className="text-xs text-slate-400">
              {bestEval
                ? `Showing best evaluated project: ${bestEval.name} (${bestEval.team_name})`
                : "All criteria automated via Python Evaluation Engine v2.0.0"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {bestEval && (
              <span className="text-xs bg-green-100 text-green-700 px-2.5 py-1 rounded-full font-semibold">
                Best: {Number(bestEval.final_score).toFixed(1)} / 100
              </span>
            )}
            {latestEval?.latest_submission_id && (
              <Link
                to={`${ROUTES.EVALUATION_REPORT}?id=${latestEval.latest_submission_id}`}
                className="text-xs text-indigo-600 hover:underline font-medium"
              >
                Full Report →
              </Link>
            )}
          </div>
        </div>
        <div className="p-5 space-y-4">
          {ALL_CRITERIA.map((c) => {
            const critData = engineCriteria[c.id];
            const awarded = critData?.awarded_points != null ? Number(critData.awarded_points) : null;
            const maxPts = critData?.max_points != null ? Number(critData.max_points) : c.weight;
            const execStatus = critData?.execution_status;

            return (
              <div key={c.id} className="flex items-start gap-4">
                <span className="text-xl mt-0.5 shrink-0">{c.icon}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-slate-700">{c.name}</span>
                      <span className="text-xs text-slate-400">{c.weight} pts</span>
                      <span className="text-[11px] bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded-full">Auto</span>
                    </div>
                    {execStatus && (
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                        execStatus === "PASS" ? "bg-green-100 text-green-700" :
                        execStatus === "FAIL" ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"
                      }`}>
                        {execStatus}
                      </span>
                    )}
                  </div>
                  {awarded != null ? (
                    <ScoreBar
                      weighted={awarded}
                      maxWeighted={maxPts}
                      color="bg-indigo-500"
                    />
                  ) : (
                    <div className="w-full bg-slate-100 rounded-full h-2">
                      <div className="bg-slate-200 h-2 rounded-full w-0" />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// Dashboard root
// ─────────────────────────────────────────────
function Dashboard() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Welcome bar */}
        <div className="bg-gradient-to-r from-indigo-600 to-indigo-800 text-white rounded-2xl px-6 py-5 mb-8 flex flex-wrap items-center justify-between gap-4 shadow-md shadow-indigo-100">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-white/15 border border-white/20 rounded-full flex items-center justify-center shrink-0">
              <span className="text-white font-bold text-lg">{user?.name?.charAt(0).toUpperCase()}</span>
            </div>
            <div>
              <p className="font-bold text-lg">Welcome back, {user?.name}!</p>
              <p className="text-xs text-indigo-100">
                {user?.role === ROLES.ORGANIZER ? "Organizer Account" : "Student Account"} · {user?.email}
              </p>
            </div>
          </div>
          <Link
            to={ROUTES.PROFILE}
            className="text-xs bg-white/15 hover:bg-white/25 text-white border border-white/20 px-3.5 py-2 rounded-xl font-medium transition-colors"
          >
            View Profile →
          </Link>
        </div>

        {user?.role === ROLES.ORGANIZER ? <OrganizerView user={user} /> : <StudentView />}
      </div>
    </div>
  );
}

export default Dashboard;
