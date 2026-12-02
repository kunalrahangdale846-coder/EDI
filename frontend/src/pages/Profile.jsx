import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth.js";
import { api } from "../services/api.js";
import { ROLES, ROUTES } from "../utils/constants.js";

const ALL_CRITERIA = [
  { id: "functional_correctness", name: "Functional Correctness & Feature Completion", weight: 35, icon: "⚡" },
  { id: "build_execution", name: "Build & Execution", weight: 15, icon: "🛠️" },
  { id: "reliability_testing", name: "Reliability & Testing", weight: 15, icon: "🧪" },
  { id: "performance_resource", name: "Performance & Resource Use", weight: 10, icon: "🚀" },
  { id: "security_checks", name: "Security & Vulnerability Analysis", weight: 10, icon: "🛡️" },
  { id: "code_quality_maintainability", name: "Code Quality & Maintainability", weight: 10, icon: "🔍" },
  { id: "documentation_setup", name: "Documentation & Setup", weight: 5, icon: "📚" },
];

function StudentProfile() {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.getStudentProfile()
      .then(setProfile)
      .catch((e) => setError(e.message));
  }, []);

  const best = profile?.participations?.filter((p) => p.final_score != null)
    .sort((a, b) => Number(b.final_score) - Number(a.final_score))[0];

  let bestCriteria = {};
  if (best?.details_json) {
    try {
      const parsed = JSON.parse(best.details_json);
      bestCriteria = parsed?.criteria || {};
    } catch { /* ignore */ }
  }

  if (error) return <div className="text-red-600 text-sm">{error}</div>;
  if (!profile) return <div className="text-slate-400 text-sm">Loading profile...</div>;

  return (
    <div className="space-y-6">
      {best && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-700">Best Evaluation Score</h3>
            {best.latest_submission_id && (
              <Link
                to={`${ROUTES.EVALUATION_REPORT}?id=${best.latest_submission_id}`}
                className="text-xs text-indigo-600 hover:underline font-medium"
              >
                View Full Report →
              </Link>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4 text-center">
              <p className="text-3xl font-bold text-indigo-700">{Number(best.final_score).toFixed(1)}</p>
              <p className="text-xs text-indigo-500 mt-1">Total Score / 100</p>
            </div>
            <div className="bg-green-50 border border-green-100 rounded-xl p-4 text-center flex flex-col justify-center">
              <p className="text-sm font-bold text-green-700">7 Criteria Auto-Evaluated</p>
              <p className="text-xs text-green-600 mt-1">Python Evaluation Engine v2.0.0</p>
            </div>
          </div>

          <div className="mt-5 space-y-3">
            {ALL_CRITERIA.map((c) => {
              const critData = bestCriteria[c.id];
              const weighted = critData?.awarded_points != null ? Number(critData.awarded_points) : null;
              const maxPts = critData?.max_points != null ? Number(critData.max_points) : c.weight;
              const pct = weighted != null && maxPts > 0 ? (weighted / maxPts) * 100 : 0;
              return (
                <div key={c.id} className="flex items-center gap-3 text-xs">
                  <span className="w-4 shrink-0">{c.icon}</span>
                  <span className="w-48 shrink-0 text-slate-600 truncate">{c.name}</span>
                  <div className="flex-1 bg-slate-100 rounded-full h-2">
                    {weighted != null ? (
                      <div
                        className="h-2 rounded-full bg-indigo-500"
                        style={{ width: `${Math.min(pct, 100)}%` }}
                      />
                    ) : (
                      <div className="h-2 rounded-full bg-slate-200 w-0" />
                    )}
                  </div>
                  <span className="w-20 text-right text-slate-500 shrink-0 font-medium">
                    {weighted != null ? `${weighted.toFixed(1)} / ${maxPts}` : `— / ${c.weight}`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Participation history */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-semibold text-slate-800 text-sm">Hackathon History</h3>
          <Link to={ROUTES.HACKATHONS} className="text-xs text-indigo-600 hover:underline font-medium">
            Explore Hackathons →
          </Link>
        </div>
        {profile.participations.length === 0 ? (
          <p className="px-5 py-8 text-center text-slate-400 text-sm">No hackathon participation yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {profile.participations.map((p, idx) => (
              <div key={p.id || idx} className="px-5 py-4 hover:bg-slate-50 transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <Link to={`/hackathons/${p.id}`} className="font-medium text-slate-800 text-sm hover:text-indigo-600 hover:underline">
                      {p.name}
                    </Link>
                    <p className="text-xs text-slate-400 mt-0.5 font-mono">{p.contest_id}</p>
                    <div className="flex flex-wrap gap-3 mt-2 text-xs text-slate-600">
                      <span>Team: <strong>{p.team_name || "—"}</strong></span>
                      <span>Role: <strong className="capitalize">{(p.team_role || "—").toLowerCase().replace("_", " ")}</strong></span>
                      <span>Problem: <strong>{p.problem_title || "—"}</strong></span>
                    </div>
                  </div>
                  <div className="text-right shrink-0 flex flex-col items-end gap-1">
                    {p.final_score != null ? (
                      <p className="font-bold text-indigo-700">{Number(p.final_score).toFixed(1)}<span className="text-slate-400 font-normal text-xs">/100</span></p>
                    ) : (
                      <span className={`text-xs px-2 py-0.5 rounded-full ${
                        p.submission_status === "EVALUATED" || p.submission_status === "COMPLETED" ? "bg-green-100 text-green-600"
                          : p.submission_status === "EVALUATION_FAILED" || p.submission_status === "FAILED" ? "bg-red-100 text-red-600"
                          : "bg-slate-100 text-slate-500"
                      }`}>
                        {p.submission_status || "Not submitted"}
                      </span>
                    )}
                    {p.latest_submission_id && (
                      <Link
                        to={`${ROUTES.EVALUATION_REPORT}?id=${p.latest_submission_id}`}
                        className="text-xs text-indigo-600 hover:underline font-medium"
                      >
                        Report →
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function OrganizerProfileSection({ user }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.getPublicProfile(user.user_id)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [user.user_id]);

  if (error) return <div className="text-red-600 text-sm">{error}</div>;
  if (!data) return <div className="text-slate-400 text-sm">Loading...</div>;

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
        <h3 className="font-semibold text-slate-800 text-sm">Hackathons Organized</h3>
        <Link to={ROUTES.CREATE_HACKATHON} className="text-xs text-indigo-600 hover:underline font-medium">
          + Create Hackathon
        </Link>
      </div>
      {data.hackathons.length === 0 ? (
        <p className="px-5 py-8 text-center text-slate-400 text-sm">No hackathons organized yet.</p>
      ) : (
        <div className="divide-y divide-slate-100">
          {data.hackathons.map((h) => (
            <Link
              key={h.id}
              to={`/hackathons/${h.id}`}
              className="px-5 py-4 flex items-center justify-between hover:bg-slate-50 transition-colors"
            >
              <div>
                <p className="font-medium text-slate-800 text-sm hover:text-indigo-600">{h.name}</p>
                <p className="text-xs text-slate-400 mt-0.5 font-mono">{h.contest_id}</p>
              </div>
              <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                h.status === "PUBLISHED" ? "bg-green-100 text-green-700" :
                h.status === "CLOSED" ? "bg-slate-100 text-slate-600" : "bg-yellow-100 text-yellow-700"
              }`}>
                {h.status}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function Profile() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-4xl mx-auto px-4 py-10">
        {/* User card */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-5">
            <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center shrink-0">
              <span className="text-2xl font-bold text-indigo-700">{user?.name?.charAt(0).toUpperCase()}</span>
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">{user?.name}</h1>
              <p className="text-sm text-slate-500 mt-0.5">{user?.email}</p>
              {user?.college && <p className="text-xs text-slate-400 mt-0.5">🏫 {user.college}</p>}
              <span className={`mt-2 inline-block text-xs px-3 py-1 rounded-full font-medium ${
                user?.role === ROLES.ORGANIZER ? "bg-purple-100 text-purple-700" : "bg-indigo-100 text-indigo-700"
              }`}>
                {user?.role === ROLES.ORGANIZER ? "🎯 Organizer" : "🎓 Student"}
              </span>
            </div>
          </div>
          <Link
            to={ROUTES.DASHBOARD}
            className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-3.5 py-2 rounded-lg font-medium transition-colors"
          >
            ← Back to Dashboard
          </Link>
        </div>

        {/* Role-specific content */}
        {user?.role === ROLES.ORGANIZER ? (
          <OrganizerProfileSection user={user} />
        ) : (
          <StudentProfile />
        )}
      </div>
    </div>
  );
}

export default Profile;
