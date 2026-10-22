import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth.js";
import { ROLES, ROUTES } from "../utils/constants.js";
import { api } from "../services/api.js";

// ─────────────────────────────────────────────
// 7-Criterion Official Rubric (100 pts total)
// ─────────────────────────────────────────────
const ALL_CRITERIA = [
  { id: "functional_correctness", name: "Functional Correctness & Feature Completion", weight: 35, active: true, icon: "⚡" },
  { id: "build_execution", name: "Build & Execution", weight: 15, active: true, icon: "🛠️" },
  { id: "reliability_testing", name: "Reliability & Testing", weight: 15, active: true, icon: "🧪" },
  { id: "performance_resource", name: "Performance & Resource Use", weight: 10, active: true, icon: "🚀" },
  { id: "security_checks", name: "Security & Vulnerability Analysis", weight: 10, active: true, icon: "🛡️" },
  { id: "code_quality_maintainability", name: "Code Quality & Maintainability", weight: 10, active: true, icon: "🔍" },
  { id: "documentation_setup", name: "Documentation & Setup", weight: 5, active: true, icon: "📚" },
];

// ─────────────────────────────────────────────
// Organizer Dashboard
// ─────────────────────────────────────────────
function StatCard({ label, value, sub, color = "text-indigo-600" }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
      <p className="text-sm text-slate-500">{label}</p>
      <p className={`text-3xl font-bold mt-1 ${color}`}>{value}</p>
      {sub && <p className="text-xs text-slate-400 mt-1">{sub}</p>}
    </div>
  );
}

function OrganizerView() {
  const [hackathons, setHackathons] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState("");
  const [actionErr, setActionErr] = useState("");
  const [actionId, setActionId] = useState(null);

  const loadHackathons = () => {
    api.getHackathons()
      .then(setHackathons)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadHackathons();
  }, []);

  const handlePublish = async (hId) => {
    setActionId(hId);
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

  const handleUnpublish = async (hId) => {
    setActionId(hId);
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
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Organizer Dashboard</h2>
          <p className="text-sm text-slate-500 mt-1">Manage your hackathons and evaluate submissions</p>
        </div>
        <Link
          to={ROUTES.CREATE_HACKATHON}
          className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors flex items-center gap-2"
        >
          <span>+</span> Create Hackathon
        </Link>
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

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Hackathons Created" value={hackathons.length} sub="Total organized" />
        <StatCard
          label="Evaluation Panel"
          value={
            <Link to={ROUTES.EVALUATION_SECTION} className="text-indigo-600 hover:underline text-base font-semibold">
              View All Evaluations →
            </Link>
          }
          sub="Score submissions"
        />
        <StatCard
          label="Leaderboard"
          value={
            <Link to={ROUTES.LEADERBOARD} className="text-purple-600 hover:underline text-base font-semibold">
              View Rankings →
            </Link>
          }
          sub="Published results"
        />
      </div>

      {/* Hackathons Table */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-400 text-sm">
          Loading hackathons...
        </div>
      ) : hackathons.length > 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="font-semibold text-slate-800 text-sm">Your Hackathons</h3>
            <span className="text-xs text-slate-400">Manage submissions &amp; public leaderboards</span>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
              <tr>
                <th className="px-5 py-3 text-left">Name</th>
                <th className="px-5 py-3 text-left">Contest ID</th>
                <th className="px-5 py-3 text-left">Hackathon Status</th>
                <th className="px-5 py-3 text-left">Leaderboard</th>
                <th className="px-5 py-3 text-left">Start Date</th>
                <th className="px-5 py-3 text-left">Actions</th>
              </tr>
            </thead>
            <tbody>
              {hackathons.map((h) => (
                <tr key={h.id} className="border-t border-slate-100 hover:bg-slate-50 transition-colors">
                  <td className="px-5 py-3 font-medium text-slate-800">
                    <Link to={`/hackathons/${h.id}`} className="hover:text-indigo-600 hover:underline">
                      {h.name}
                    </Link>
                  </td>
                  <td className="px-5 py-3 text-slate-500 font-mono text-xs">{h.contest_id}</td>
                  <td className="px-5 py-3">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${
                      h.status === "PUBLISHED"
                        ? "bg-green-100 text-green-700"
                        : h.status === "CLOSED"
                        ? "bg-slate-100 text-slate-600"
                        : "bg-yellow-100 text-yellow-700"
                    }`}>
                      {h.status}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    {h.leaderboard_published ? (
                      <div className="flex flex-col gap-1 items-start">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                          ● LIVE
                        </span>
                        {h.leaderboard_published_at && (
                          <span className="text-[10px] text-slate-400">
                            {new Date(h.leaderboard_published_at).toLocaleDateString()}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleUnpublish(h.id)}
                          disabled={actionId === h.id}
                          className="text-[11px] text-rose-600 hover:text-rose-800 underline font-medium transition-colors"
                        >
                          {actionId === h.id ? "Updating..." : "Unpublish"}
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1 items-start">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                          ○ UNPUBLISHED
                        </span>
                        <button
                          type="button"
                          onClick={() => handlePublish(h.id)}
                          disabled={actionId === h.id}
                          className="text-[11px] text-indigo-600 hover:text-indigo-800 underline font-semibold transition-colors"
                        >
                          {actionId === h.id ? "Publishing..." : "Publish →"}
                        </button>
                      </div>
                    )}
                  </td>
                  <td className="px-5 py-3 text-slate-500">
                    {h.start_date ? new Date(h.start_date).toLocaleDateString() : "—"}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <Link
                        to={`/hackathons/${h.id}`}
                        className="text-slate-600 hover:text-slate-900 font-medium text-xs underline"
                      >
                        Manage
                      </Link>
                      <Link
                        to={ROUTES.EVALUATION_SECTION}
                        className="text-indigo-600 hover:text-indigo-800 font-medium text-xs"
                      >
                        Evaluate →
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
    </div>
  );
}

// ─────────────────────────────────────────────
// Student Dashboard
// ─────────────────────────────────────────────
function ScoreBar({ label, weighted, maxWeighted, color = "bg-indigo-500" }) {
  const pct = maxWeighted > 0 && weighted != null ? Math.round((weighted / maxWeighted) * 100) : 0;
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="text-slate-600 font-medium">{label}</span>
        <span className="text-slate-500">{weighted != null ? weighted.toFixed(1) : "—"} / {maxWeighted}</span>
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
      .then(setParticipations)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const latestEval = participations.find((p) => p.final_score != null);

  // Parse details JSON if present
  let details = null;
  let engineCriteria = {};
  if (latestEval?.details_json) {
    try {
      details = JSON.parse(latestEval.details_json);
      engineCriteria = details?.criteria || {};
    } catch {}
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900">My Hackathons</h2>
          <p className="text-sm text-slate-500 mt-1">Track your submissions and evaluation results</p>
        </div>
        <Link
          to={ROUTES.SUBMIT_PROJECT}
          className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors flex items-center gap-2"
        >
          📤 Submit Project
        </Link>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">{error}</div>
      )}

      {/* Hackathon participation table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="font-semibold text-slate-800 text-sm">Registered Hackathons</h3>
        </div>
        {loading ? (
          <div className="p-10 text-center text-slate-400 text-sm">Loading...</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
              <tr>
                <th className="px-5 py-3 text-left">Hackathon</th>
                <th className="px-5 py-3 text-left">Team</th>
                <th className="px-5 py-3 text-left">Problem</th>
                <th className="px-5 py-3 text-left">Submission</th>
                <th className="px-5 py-3 text-left">Total Score</th>
                <th className="px-5 py-3 text-left">Report</th>
              </tr>
            </thead>
            <tbody>
              {participations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-400">
                    No registrations.{" "}
                    <Link to={ROUTES.HACKATHONS} className="text-indigo-600 hover:underline">Browse hackathons</Link>
                  </td>
                </tr>
              ) : (
                participations.map((p, idx) => (
                  <tr key={idx} className="border-t border-slate-100 hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-3 font-medium text-slate-800">{p.name}</td>
                    <td className="px-5 py-3 text-slate-600">{p.team_name || <span className="text-slate-400 italic">No team</span>}</td>
                    <td className="px-5 py-3 text-slate-600 text-xs">
                      {p.problem_title || <span className="text-slate-400 italic">Not selected</span>}
                    </td>
                    <td className="px-5 py-3">
                      {p.submission_status ? (
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                          p.submission_status === "EVALUATED" || p.submission_status === "COMPLETED"
                            ? "bg-green-100 text-green-700"
                            : p.submission_status === "EVALUATION_FAILED" || p.submission_status === "FAILED"
                            ? "bg-red-100 text-red-700"
                            : ["EVALUATING", "RUNNING_CHECKS", "PREPARING_ARTIFACT", "QUEUED"].includes(p.submission_status)
                            ? "bg-yellow-100 text-yellow-700"
                            : "bg-blue-100 text-blue-700"
                        }`}>
                          {p.submission_status}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic text-xs">Not submitted</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      {p.final_score != null ? (
                        <span className="font-bold text-indigo-700">{Number(p.final_score).toFixed(1)} / 100</span>
                      ) : (
                        <span className="text-slate-400 text-xs italic">Pending</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      {p.latest_submission_id ? (
                        <Link
                          to={`${ROUTES.EVALUATION_REPORT}?id=${p.latest_submission_id}`}
                          className="text-indigo-600 hover:text-indigo-800 font-medium text-xs hover:underline flex items-center gap-1"
                        >
                          View Report →
                        </Link>
                      ) : (
                        <span className="text-slate-300 text-xs">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Evaluation Criteria Breakdown */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-slate-800 text-sm">Evaluation Rubric (7 Criteria · 100 pts)</h3>
            <p className="text-xs text-slate-400">All criteria automated via Python Evaluation Engine v2.0.0</p>
          </div>
          {latestEval && (
            <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded-full font-medium">
              Latest: {Number(latestEval.final_score).toFixed(1)} / 100
            </span>
          )}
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
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-slate-700">{c.name}</span>
                      <span className="text-xs text-slate-400">{c.weight} pts</span>
                      <span className="text-xs bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded-full">Auto</span>
                    </div>
                    {execStatus && (
                      <span className={`text-[10px] px-1.5 py-0.2 rounded font-semibold ${
                        execStatus === "PASS" ? "bg-green-100 text-green-700" :
                        execStatus === "FAIL" ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"
                      }`}>
                        {execStatus}
                      </span>
                    )}
                  </div>
                  {awarded != null ? (
                    <ScoreBar
                      label=""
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
      <div className="max-w-7xl mx-auto px-4 py-10">
        {/* Welcome bar */}
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 mb-8 flex items-center gap-4 shadow-sm">
          <div className="w-10 h-10 bg-indigo-100 rounded-full flex items-center justify-center">
            <span className="text-indigo-700 font-bold">{user?.name?.charAt(0).toUpperCase()}</span>
          </div>
          <div>
            <p className="font-semibold text-slate-900">Welcome back, {user?.name}!</p>
            <p className="text-xs text-slate-500 capitalize">
              {user?.role === ROLES.ORGANIZER ? "Organizer Account" : "Student Account"} · {user?.email}
            </p>
          </div>
        </div>

        {user?.role === ROLES.ORGANIZER ? <OrganizerView /> : <StudentView />}
      </div>
    </div>
  );
}

export default Dashboard;
