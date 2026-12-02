import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../services/api.js";
import { useAuth } from "../hooks/useAuth.js";

function Leaderboard() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialContestId = searchParams.get("contest_id");
  const initialHackathonId = searchParams.get("hackathon_id");

  const [hackathons, setHackathons] = useState([]);
  const [selected, setSelected] = useState(null);
  const [rows, setRows] = useState([]);
  const [mcdaRanking, setMcdaRanking] = useState([]);
  const [kendallsTau, setKendallsTau] = useState(null);
  const [isUnpublished, setIsUnpublished] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingRows, setLoadingRows] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionSuccess, setActionSuccess] = useState("");
  const [expandedTeam, setExpandedTeam] = useState(null);

  const isOwnerOrganizer = Boolean(
    (user?.role === "organizer" || user?.rawRole === "ORGANIZER") &&
    selected?.organizer_id &&
    Number(selected.organizer_id) === Number(user?.user_id || user?.id)
  );

  useEffect(() => {
    api.getHackathons()
      .then((items) => {
        const list = Array.isArray(items) ? items : [];
        setHackathons(list);
        if (list.length > 0) {
          const matched =
            (initialContestId && list.find((h) => h.contest_id === initialContestId)) ||
            (initialHackathonId && list.find((h) => String(h.id) === String(initialHackathonId))) ||
            list[0];
          setSelected(matched);
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [initialContestId, initialHackathonId]);

  const loadLeaderboardData = useCallback((contestId, hackathonId) => {
    if (!contestId) return;
    setLoadingRows(true);
    setError("");
    setIsUnpublished(false);
    setActionSuccess("");
    setExpandedTeam(null);

    api.getWorkflowLeaderboardByContest(contestId)
      .then((data) => {
        setRows(Array.isArray(data) ? data : []);
        setIsUnpublished(false);
        if (hackathonId) {
          api.getHackathonMcdaRanking(hackathonId)
            .then((res) => {
              const topsisList = Array.isArray(res?.rankings?.topsis) ? res.rankings.topsis : [];
              setMcdaRanking(topsisList);
              setKendallsTau(res?.rankings?.tau ?? null);
            })
            .catch(() => {
              setMcdaRanking([]);
              setKendallsTau(null);
            });
        }
      })
      .catch((e) => {
        const msg = String(e.message || "");
        if (msg.toLowerCase().includes("not published") || msg.toLowerCase().includes("resource not found")) {
          setIsUnpublished(true);
          setRows([]);
          setMcdaRanking([]);
          setKendallsTau(null);
        } else {
          setError(msg);
        }
      })
      .finally(() => setLoadingRows(false));
  }, []);

  const selectedId = selected?.id;
  const selectedContestId = selected?.contest_id;

  useEffect(() => {
    if (!selectedContestId) return;
    loadLeaderboardData(selectedContestId, selectedId);
  }, [selectedId, selectedContestId, loadLeaderboardData]);

  const handleSelectHackathon = (contestId) => {
    const found = hackathons.find((h) => h.contest_id === contestId) || null;
    setSelected(found);
    if (found) {
      setSearchParams({ contest_id: found.contest_id }, { replace: true });
    }
  };

  const handlePublish = async () => {
    if (!selected) return;
    setActionLoading(true);
    setError("");
    try {
      const res = await api.publishLeaderboard(selected.id);
      setActionSuccess(res.message || "Leaderboard published successfully! Participants can now view rankings.");
      setSelected((prev) => ({
        ...prev,
        leaderboard_published: 1,
        leaderboard_published_at: res.leaderboard_published_at,
      }));
      setHackathons((prev) =>
        prev.map((h) =>
          h.id === selected.id
            ? { ...h, leaderboard_published: 1, leaderboard_published_at: res.leaderboard_published_at }
            : h
        )
      );
      loadLeaderboardData(selected.contest_id, selected.id);
    } catch (err) {
      setError(err.message || "Failed to publish leaderboard.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleUnpublish = async () => {
    if (!selected) return;
    setActionLoading(true);
    setError("");
    try {
      const res = await api.unpublishLeaderboard(selected.id);
      setActionSuccess(res.message || "Leaderboard unpublished successfully. Results are hidden from participants.");
      setSelected((prev) => ({
        ...prev,
        leaderboard_published: 0,
        leaderboard_published_at: null,
      }));
      setHackathons((prev) =>
        prev.map((h) =>
          h.id === selected.id
            ? { ...h, leaderboard_published: 0, leaderboard_published_at: null }
            : h
        )
      );
      loadLeaderboardData(selected.contest_id, selected.id);
    } catch (err) {
      setError(err.message || "Failed to unpublish leaderboard.");
    } finally {
      setActionLoading(false);
    }
  };

  const medalColor = (rank) => {
    if (rank === 1) return "text-yellow-500";
    if (rank === 2) return "text-slate-400";
    if (rank === 3) return "text-amber-600";
    return "text-slate-400";
  };

  const medalIcon = (rank) => {
    if (rank === 1) return "🥇";
    if (rank === 2) return "🥈";
    if (rank === 3) return "🥉";
    return `#${rank}`;
  };

  const maxScore = rows.reduce((m, r) => Math.max(m, Number(r.total_score || 0)), 0);

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-5xl mx-auto px-4 py-10">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">🏆 Hackathon Leaderboard</h1>
            <p className="text-sm text-slate-500 mt-1">
              Multi-criteria verified rankings evaluated across the 7-criterion software engineering rubric
            </p>
          </div>
          <div className="flex items-center gap-2">
            {selected && (
              <Link
                to={`/hackathons/${selected.id}`}
                className="text-xs bg-white border border-slate-200 text-slate-700 px-3 py-1.5 rounded-lg hover:bg-slate-100 font-medium transition-colors"
              >
                {isOwnerOrganizer ? "⚙️ Manage Hackathon →" : "View Hackathon Details →"}
              </Link>
            )}
          </div>
        </div>

        {/* Hackathon selector */}
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-slate-400 text-sm">
            Loading hackathons...
          </div>
        ) : hackathons.length > 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-4 mb-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide block">
                Select Hackathon
              </label>
              <div className="flex items-center gap-3">
                {kendallsTau != null && (
                  <span className="text-[11px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full font-medium">
                    Kendall's τ = {Number(kendallsTau).toFixed(3)}
                  </span>
                )}
                {selected && (
                  <span className="text-xs font-mono text-slate-400">Contest ID: {selected.contest_id}</span>
                )}
              </div>
            </div>
            <select
              value={selected?.contest_id || ""}
              onChange={(e) => handleSelectHackathon(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
            >
              {hackathons.map((h) => (
                <option key={h.contest_id} value={h.contest_id}>
                  {h.name} ({h.contest_id}) — {h.status} {h.leaderboard_published ? "· [LIVE]" : "· [UNPUBLISHED]"}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center text-slate-400">
            No hackathons available.
          </div>
        )}

        {/* Organizer Preview / Publication Management Banner */}
        {isOwnerOrganizer && selected && (
          <div className={`p-4 rounded-xl border mb-6 flex flex-wrap items-center justify-between gap-3 shadow-sm ${
            selected.leaderboard_published
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-amber-50 border-amber-200 text-amber-900"
          }`}>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm">
                  {selected.leaderboard_published ? "🟢 Public Leaderboard is LIVE" : "🟡 Organizer Draft Preview (Unpublished)"}
                </span>
                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                  selected.leaderboard_published
                    ? "bg-emerald-200 text-emerald-800"
                    : "bg-amber-200 text-amber-800"
                }`}>
                  {selected.leaderboard_published ? "VISIBLE TO STUDENTS" : "HIDDEN FROM STUDENTS"}
                </span>
              </div>
              <p className="text-xs mt-1 opacity-90">
                {selected.leaderboard_published
                  ? `Students are currently viewing this leaderboard. Published at ${
                      selected.leaderboard_published_at ? new Date(selected.leaderboard_published_at).toLocaleString() : "Recently"
                    }.`
                  : "Only you (the hackathon organizer) can see this preview. Click Publish to make rankings visible to participants."}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {selected.leaderboard_published ? (
                <button
                  onClick={handleUnpublish}
                  disabled={actionLoading}
                  className="px-3.5 py-1.5 bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 rounded-lg text-xs font-semibold shadow-sm transition-colors disabled:opacity-50"
                >
                  {actionLoading ? "Updating..." : "🔒 Unpublish Leaderboard"}
                </button>
              ) : (
                <button
                  onClick={handlePublish}
                  disabled={actionLoading || rows.length === 0}
                  className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors disabled:opacity-50"
                >
                  {actionLoading ? "Publishing..." : "🚀 Publish Leaderboard"}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Action success / error alerts */}
        {actionSuccess && (
          <div className="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-xs flex items-center justify-between">
            <span>✓ {actionSuccess}</span>
            <button onClick={() => setActionSuccess("")} className="font-bold hover:underline">×</button>
          </div>
        )}

        {error && (
          <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
            ⚠️ {error}
          </div>
        )}

        {/* Main Content Area */}
        {loadingRows ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-slate-400">
            Loading rankings and scores...
          </div>
        ) : isUnpublished ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center shadow-sm">
            <div className="w-16 h-16 bg-amber-50 border border-amber-200 rounded-full flex items-center justify-center mx-auto mb-4 text-3xl">
              ⏳
            </div>
            <h3 className="text-xl font-bold text-slate-800">Leaderboard Not Published Yet</h3>
            <p className="text-sm text-slate-600 max-w-md mx-auto mt-2 leading-relaxed">
              The organizer has not yet published the official leaderboard for <strong className="text-slate-800">{selected?.name}</strong>.
            </p>
            <div className="mt-5 inline-flex flex-wrap items-center justify-center gap-3 bg-slate-50 border border-slate-200 px-4 py-2 rounded-xl text-xs text-slate-600">
              <span>Contest: <strong className="font-mono text-slate-800">{selected?.contest_id}</strong></span>
              <span>•</span>
              <span>Status: <strong className="text-slate-800">{selected?.status}</strong></span>
              {selected?.mode && (
                <>
                  <span>•</span>
                  <span>Mode: <strong className="text-slate-800">{selected?.mode}</strong></span>
                </>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-6 max-w-lg mx-auto">
              Verified multi-criteria rankings, 7-criterion score breakdowns, and TOPSIS rankings will appear here once the organizer publishes the results.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
            {rows.length === 0 ? (
              <div className="p-12 text-center text-slate-400">
                <p className="text-3xl mb-3">📋</p>
                <p className="font-medium text-slate-600">No published evaluation results yet.</p>
                <p className="text-xs mt-2 text-slate-400">
                  Submissions are currently being processed or waiting for evaluation.
                </p>
              </div>
            ) : (
              <>
                {/* Top 3 podium */}
                {rows.length >= 3 && (
                  <div className="bg-gradient-to-br from-indigo-50 to-purple-50 border-b border-slate-200 px-5 py-6">
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide text-center mb-6">
                      Top 3 Ranked Teams
                    </p>
                    <div className="flex items-end justify-center gap-4">
                      {/* 2nd place */}
                      <div className="flex flex-col items-center">
                        <p className="text-2xl mb-1">🥈</p>
                        <div className="bg-slate-200 rounded-t-xl w-24 h-20 flex items-end justify-center pb-2">
                          <p className="text-xs font-bold text-slate-700 text-center px-1 truncate max-w-[90px]">
                            {rows[1]?.team_name}
                          </p>
                        </div>
                        <p className="mt-1 text-sm font-bold text-slate-600">
                          {Number(rows[1]?.total_score || 0).toFixed(1)}
                        </p>
                      </div>
                      {/* 1st place */}
                      <div className="flex flex-col items-center">
                        <p className="text-3xl mb-1">🥇</p>
                        <div className="bg-yellow-400 rounded-t-xl w-28 h-28 flex items-end justify-center pb-2 shadow-sm">
                          <p className="text-xs font-bold text-yellow-900 text-center px-1 truncate max-w-[100px]">
                            {rows[0]?.team_name}
                          </p>
                        </div>
                        <p className="mt-1 text-lg font-bold text-yellow-600">
                          {Number(rows[0]?.total_score || 0).toFixed(1)}
                        </p>
                      </div>
                      {/* 3rd place */}
                      <div className="flex flex-col items-center">
                        <p className="text-2xl mb-1">🥉</p>
                        <div className="bg-amber-300 rounded-t-xl w-24 h-14 flex items-end justify-center pb-2">
                          <p className="text-xs font-bold text-amber-900 text-center px-1 truncate max-w-[90px]">
                            {rows[2]?.team_name}
                          </p>
                        </div>
                        <p className="mt-1 text-sm font-bold text-amber-700">
                          {Number(rows[2]?.total_score || 0).toFixed(1)}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                      <tr>
                        <th className="px-5 py-3 text-left">Rank</th>
                        <th className="px-5 py-3 text-left">Team</th>
                        <th className="px-5 py-3 text-left">Problem</th>
                        <th className="px-5 py-3 text-left">MCDA / TOPSIS</th>
                        <th className="px-5 py-3 text-left">Final Score</th>
                        <th className="px-5 py-3 text-left w-36">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rows.map((row) => {
                        const pct = maxScore > 0 ? (Number(row.total_score || 0) / maxScore) * 100 : 0;
                        const mcda = Array.isArray(mcdaRanking)
                          ? mcdaRanking.find((m) => m.team_name === row.team_name)
                          : null;
                        const isExpanded = expandedTeam === row.team_id;

                        return (
                          <tr
                            key={`${row.team_id}-${row.problem_id}`}
                            className={`hover:bg-slate-50 transition-colors ${
                              row.rank_position <= 3 ? "bg-amber-50/20" : ""
                            }`}
                          >
                            <td className="px-5 py-3.5">
                              <span className={`font-bold text-lg ${medalColor(row.rank_position)}`}>
                                {medalIcon(row.rank_position)}
                              </span>
                            </td>
                            <td className="px-5 py-3.5 font-medium text-slate-800">
                              <div>
                                <p className="font-semibold text-slate-900">{row.team_name}</p>
                                <p className="text-[10px] text-slate-400 font-mono">{row.team_id}</p>
                              </div>
                            </td>
                            <td className="px-5 py-3.5 text-xs text-slate-600">
                              <span className="font-mono bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded text-[11px] mr-1">
                                {row.problem_id}
                              </span>
                              {row.problem_title && (
                                <span className="text-slate-500 hidden sm:inline">{row.problem_title}</span>
                              )}
                            </td>
                            <td className="px-5 py-3.5 text-xs">
                              {mcda ? (
                                <div className="flex flex-col">
                                  <span className="font-semibold text-indigo-700">
                                    TOPSIS Rank #{mcda.rank}
                                  </span>
                                  <span className="text-[10px] text-slate-400">
                                    Closeness: {(Number(mcda.closeness) * 100).toFixed(1)}%
                                  </span>
                                </div>
                              ) : (
                                <span className="text-slate-400 text-xs">WSM Rank #{row.rank_position}</span>
                              )}
                            </td>
                            <td className="px-5 py-3.5">
                              <div className="flex items-baseline gap-1">
                                <span className="font-bold text-base text-indigo-700">
                                  {Number(row.total_score || 0).toFixed(1)}
                                </span>
                                <span className="text-slate-400 text-xs font-normal">/100</span>
                              </div>
                              <div className="w-24 bg-slate-100 rounded-full h-1.5 mt-1.5">
                                <div
                                  className={`h-1.5 rounded-full ${
                                    row.rank_position === 1
                                      ? "bg-yellow-400"
                                      : row.rank_position === 2
                                      ? "bg-slate-400"
                                      : row.rank_position === 3
                                      ? "bg-amber-400"
                                      : "bg-indigo-500"
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </td>
                            <td className="px-5 py-3.5">
                              {row.criteria_summary ? (
                                <button
                                  onClick={() => setExpandedTeam(isExpanded ? null : row.team_id)}
                                  className="text-xs text-indigo-600 hover:text-indigo-800 font-medium underline"
                                >
                                  {isExpanded ? "Hide Rubric ▲" : "7 Criteria ▼"}
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Expanded criteria breakdown panel */}
                {expandedTeam && (() => {
                  const targetRow = rows.find((r) => r.team_id === expandedTeam);
                  if (!targetRow || !targetRow.criteria_summary) return null;
                  return (
                    <div className="p-5 bg-slate-50 border-t border-slate-200">
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="font-bold text-xs text-slate-700 uppercase tracking-wide">
                          7-Criterion Assessment: {targetRow.team_name}
                        </h4>
                        <button
                          onClick={() => setExpandedTeam(null)}
                          className="text-xs text-slate-500 hover:text-slate-800 font-medium"
                        >
                          ✕ Close Breakdown
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {Object.entries(targetRow.criteria_summary).map(([cid, c]) => (
                          <div key={cid} className="bg-white border border-slate-200 rounded-lg p-2.5 text-xs">
                            <p className="text-slate-500 text-[11px] truncate font-medium">{c.name || cid}</p>
                            <div className="flex items-center justify-between mt-1">
                              <span className="font-bold text-slate-800">
                                {c.awarded_points != null ? Number(c.awarded_points).toFixed(1) : "—"} / {c.max_points}
                              </span>
                              <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                c.status === "PASS"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : c.status === "FAIL"
                                  ? "bg-rose-100 text-rose-800"
                                  : "bg-slate-100 text-slate-600"
                              }`}>
                                {c.status || "SCORED"}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default Leaderboard;
