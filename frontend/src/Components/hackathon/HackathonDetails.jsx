import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { api } from "../../services/api.js";
import { useAuth } from "../../hooks/useAuth.js";
import { ROLES, ROUTES } from "../../utils/constants.js";

function HackathonDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [hackathon, setHackathon] = useState(null);
  const [problems, setProblems] = useState([]);
  const [teams, setTeams] = useState([]);
  const [organizer, setOrganizer] = useState(null);
  const [participations, setParticipations] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  // Organizer inline actions
  const [publishingHackathon, setPublishingHackathon] = useState(false);
  const [showAddProblem, setShowAddProblem] = useState(false);
  const [newProblem, setNewProblem] = useState({ title: "", domain: "", description: "", requirements: "" });
  const [savingProblem, setSavingProblem] = useState(false);
  const [orgActionMsg, setOrgActionMsg] = useState("");
  const [orgActionErr, setOrgActionErr] = useState("");

  // Leaderboard publication state
  const [leaderboardStatus, setLeaderboardStatus] = useState(null);
  const [lbLoading, setLbLoading] = useState(false);
  const [lbActionError, setLbActionError] = useState("");
  const [lbActionSuccess, setLbActionSuccess] = useState("");
  const [confirmModal, setConfirmModal] = useState(null); // 'publish' | 'unpublish' | null

  const isOrganizerRole = user?.role === ROLES.ORGANIZER || user?.rawRole === "ORGANIZER";
  const isOwnerOrganizer = Boolean(
    isOrganizerRole &&
    hackathon?.organizer_id &&
    Number(hackathon.organizer_id) === Number(user?.user_id || user?.id)
  );

  const fetchLeaderboardStatus = useCallback(async (hackathonId) => {
    try {
      const status = await api.getLeaderboardStatus(hackathonId || id);
      setLeaderboardStatus(status);
    } catch {
      setLeaderboardStatus(null);
    }
  }, [id]);

  useEffect(() => {
    const fetchStudentData = user && !isOrganizerRole
      ? api.getStudentHackathons().catch(() => [])
      : Promise.resolve([]);

    Promise.all([
      api.getHackathon(id),
      api.getProblemStatements(id).catch(() => []),
      api.getHackathonTeams(id).catch(() => []),
      fetchStudentData,
    ])
      .then(async ([nextHackathon, nextProblems, nextTeams, nextParts]) => {
        setHackathon(nextHackathon);
        setProblems(nextProblems || []);
        setTeams(nextTeams || []);
        setParticipations(nextParts || []);
        try {
          const publicProfile = await api.getPublicProfile(nextHackathon.organizer_id);
          setOrganizer(publicProfile.user);
        } catch {
          // Profile may not be available
        }

        const isOwner = Boolean(
          isOrganizerRole &&
          nextHackathon?.organizer_id &&
          Number(nextHackathon.organizer_id) === Number(user?.user_id || user?.id)
        );
        if (isOwner) {
          fetchLeaderboardStatus(nextHackathon.id);
        }
      })
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, [id, user, isOrganizerRole, fetchLeaderboardStatus]);

  const handlePublishHackathon = async () => {
    setPublishingHackathon(true);
    setOrgActionErr("");
    setOrgActionMsg("");
    try {
      await api.publishHackathon(id);
      setHackathon((prev) => ({ ...prev, status: "PUBLISHED" }));
      setOrgActionMsg("Hackathon published! Students can now discover and register for it.");
      await fetchLeaderboardStatus(id);
    } catch (err) {
      setOrgActionErr(err.message || "Failed to publish hackathon.");
    } finally {
      setPublishingHackathon(false);
    }
  };

  const handleAddProblem = async (e) => {
    e.preventDefault();
    setSavingProblem(true);
    setOrgActionErr("");
    setOrgActionMsg("");
    try {
      const created = await api.createProblemStatement(id, newProblem);
      const freshProblems = await api.getProblemStatements(id);
      setProblems(freshProblems || []);
      setNewProblem({ title: "", domain: "", description: "", requirements: "" });
      setShowAddProblem(false);
      setOrgActionMsg(`Problem statement "${created.title}" (${created.problem_id}) added.`);
    } catch (err) {
      setOrgActionErr(err.message || "Failed to add problem statement.");
    } finally {
      setSavingProblem(false);
    }
  };

  const handlePublishLeaderboard = async () => {
    setLbLoading(true);
    setLbActionError("");
    setLbActionSuccess("");
    try {
      const res = await api.publishLeaderboard(id);
      setLbActionSuccess(res.message || "Leaderboard published successfully! Participants can now view rankings.");
      setHackathon((prev) => ({
        ...prev,
        leaderboard_published: 1,
        leaderboard_published_at: res.leaderboard_published_at,
      }));
      await fetchLeaderboardStatus(id);
      setConfirmModal(null);
    } catch (err) {
      setLbActionError(err.message || "Failed to publish leaderboard.");
    } finally {
      setLbLoading(false);
    }
  };

  const handleUnpublishLeaderboard = async () => {
    setLbLoading(true);
    setLbActionError("");
    setLbActionSuccess("");
    try {
      const res = await api.unpublishLeaderboard(id);
      setLbActionSuccess(res.message || "Leaderboard unpublished successfully. Rankings are now hidden from participants.");
      setHackathon((prev) => ({
        ...prev,
        leaderboard_published: 0,
        leaderboard_published_at: null,
      }));
      await fetchLeaderboardStatus(id);
      setConfirmModal(null);
    } catch (err) {
      setLbActionError(err.message || "Failed to unpublish leaderboard.");
    } finally {
      setLbLoading(false);
    }
  };

  const currentParticipation = participations.find((p) => String(p.id) === String(id));
  const isRegistered = Boolean(currentParticipation);
  const readyToSubmit = Boolean(currentParticipation?.team_name && currentParticipation?.problem_title);

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white border border-red-200 rounded-2xl p-8 max-w-md w-full text-center">
          <p className="text-3xl mb-2">⚠️</p>
          <p className="font-semibold text-red-700">{error}</p>
          <button onClick={() => navigate("/hackathons")} className="mt-4 text-xs text-indigo-600 hover:underline">
            ← Back to Hackathons
          </button>
        </div>
      </div>
    );
  }

  if (loading || !hackathon) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-slate-400 text-sm">Loading hackathon details...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-6xl mx-auto px-4 py-10">
        {/* Breadcrumb */}
        <button
          onClick={() => navigate("/hackathons")}
          className="text-xs text-indigo-600 hover:underline flex items-center gap-1 mb-6"
        >
          ← All Hackathons
        </button>

        {orgActionMsg && (
          <div className="mb-6 bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-xs flex items-center justify-between">
            <span>✓ {orgActionMsg}</span>
            <button onClick={() => setOrgActionMsg("")} className="font-bold hover:underline">×</button>
          </div>
        )}
        {orgActionErr && (
          <div className="mb-6 bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl text-xs flex items-center justify-between">
            <span>⚠️ {orgActionErr}</span>
            <button onClick={() => setOrgActionErr("")} className="font-bold hover:underline">×</button>
          </div>
        )}

        {/* Hero Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm mb-8">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="max-w-2xl flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold bg-indigo-50 text-indigo-700 px-3 py-1 rounded-full uppercase tracking-wider">
                  {hackathon.mode || "ONLINE"}
                </span>
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                  hackathon.status === "PUBLISHED" ? "bg-green-100 text-green-700" :
                  hackathon.status === "CLOSED" ? "bg-slate-100 text-slate-600" : "bg-yellow-100 text-yellow-700"
                }`}>
                  {hackathon.status}
                </span>
                <span className="text-xs text-slate-400 font-mono">{hackathon.contest_id}</span>
                {hackathon.leaderboard_published ? (
                  <span className="text-xs font-semibold bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-full">
                    ● Leaderboard Live
                  </span>
                ) : (
                  <span className="text-xs font-semibold bg-amber-100 text-amber-800 px-2.5 py-1 rounded-full">
                    ○ Leaderboard Unpublished
                  </span>
                )}
              </div>

              <h1 className="text-3xl font-extrabold text-slate-900 mt-3">{hackathon.name}</h1>
              <p className="text-slate-600 text-sm mt-3 leading-relaxed">{hackathon.description}</p>

              {organizer && (
                <p className="text-xs text-slate-500 mt-4">
                  Organized by{" "}
                  <Link to={`/organizers/${hackathon.organizer_id}`} className="font-semibold text-indigo-600 hover:underline">
                    {organizer.name}
                  </Link>
                  {organizer.college && ` (${organizer.college})`}
                </p>
              )}
            </div>

            {/* Action Card */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 min-w-[260px] text-center">
              {isOwnerOrganizer ? (
                <div className="space-y-2.5">
                  <span className="bg-indigo-100 text-indigo-800 text-xs font-semibold px-3 py-1.5 rounded-full inline-block">
                    👑 Organizer Controls
                  </span>
                  <p className="text-xs text-slate-500">You manage this hackathon.</p>
                  {hackathon.status === "DRAFT" && (
                    <button
                      type="button"
                      onClick={handlePublishHackathon}
                      disabled={publishingHackathon}
                      className="block w-full bg-emerald-600 text-white py-2.5 px-4 rounded-xl text-sm font-semibold hover:bg-emerald-700 transition-colors shadow-sm disabled:opacity-50"
                    >
                      {publishingHackathon ? "Publishing..." : "🚀 Publish Hackathon"}
                    </button>
                  )}
                  <Link
                    to={`${ROUTES.EVALUATION_SECTION}?hackathon_id=${id}`}
                    className="block w-full bg-indigo-600 text-white py-2.5 px-4 rounded-xl text-sm font-semibold hover:bg-indigo-700 transition-colors shadow-sm"
                  >
                    Evaluate Submissions →
                  </Link>
                  <Link
                    to={`${ROUTES.LEADERBOARD}?contest_id=${encodeURIComponent(hackathon.contest_id)}`}
                    className="block w-full bg-white border border-slate-200 text-slate-700 py-2.5 px-4 rounded-xl text-sm font-semibold hover:bg-slate-100 transition-colors"
                  >
                    View Leaderboard →
                  </Link>
                </div>
              ) : isOrganizerRole ? (
                <div className="space-y-2.5">
                  <span className="bg-slate-200 text-slate-700 text-xs font-semibold px-3 py-1.5 rounded-full inline-block">
                    Organizer Preview
                  </span>
                  <p className="text-xs text-slate-500">Switch to a student account to register or submit.</p>
                  <Link
                    to={`${ROUTES.LEADERBOARD}?contest_id=${encodeURIComponent(hackathon.contest_id)}`}
                    className="block w-full bg-white border border-slate-200 text-slate-700 py-2.5 px-4 rounded-xl text-sm font-semibold hover:bg-slate-100 transition-colors"
                  >
                    View Leaderboard →
                  </Link>
                </div>
              ) : isRegistered ? (
                <div className="space-y-2.5">
                  <span className="bg-green-100 text-green-700 text-xs font-semibold px-3 py-1.5 rounded-full inline-block">
                    ✓ You're Registered
                  </span>
                  {currentParticipation.team_name && (
                    <p className="text-xs text-slate-600">
                      Team: <strong>{currentParticipation.team_name}</strong>
                    </p>
                  )}
                  {readyToSubmit ? (
                    <Link
                      to={ROUTES.SUBMIT_PROJECT}
                      className="block w-full bg-indigo-600 text-white py-2.5 px-4 rounded-xl text-sm font-semibold hover:bg-indigo-700 transition-colors shadow-sm"
                    >
                      {currentParticipation.submission_status ? "📤 Re-submit Project →" : "📤 Submit Project →"}
                    </Link>
                  ) : (
                    <Link
                      to={`/hackathons/${id}/register`}
                      className="block w-full bg-indigo-600 text-white py-2.5 px-4 rounded-xl text-sm font-semibold hover:bg-indigo-700 transition-colors shadow-sm"
                    >
                      Complete Team &amp; Problem Setup →
                    </Link>
                  )}
                  {currentParticipation.latest_submission_id && (
                    <Link
                      to={`${ROUTES.EVALUATION_REPORT}?id=${currentParticipation.latest_submission_id}`}
                      className="block w-full bg-white border border-indigo-200 text-indigo-700 py-2 px-4 rounded-xl text-xs font-semibold hover:bg-indigo-50 transition-colors"
                    >
                      📊 View Evaluation Report →
                    </Link>
                  )}
                  {readyToSubmit && (
                    <Link
                      to={`/hackathons/${id}/register`}
                      className="block text-xs text-slate-500 hover:text-indigo-600 underline pt-1"
                    >
                      View Team &amp; Problem Details
                    </Link>
                  )}
                </div>
              ) : (
                <div>
                  <p className="text-xs text-slate-500 mb-3">Registration is currently open</p>
                  <Link
                    to={`/hackathons/${id}/register`}
                    className="block w-full bg-indigo-600 text-white py-3 px-6 rounded-xl text-sm font-semibold hover:bg-indigo-700 transition-colors shadow-sm shadow-indigo-100"
                  >
                    Register / Join Team →
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ORGANIZER LEADERBOARD PUBLICATION & MANAGEMENT CARD */}
        {isOwnerOrganizer && (
          <div className="bg-white border border-indigo-100 rounded-2xl p-6 shadow-sm mb-8 ring-1 ring-indigo-50">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xl">🏆</span>
                  <h2 className="text-lg font-bold text-slate-900">Leaderboard Publication &amp; Management</h2>
                  {leaderboardStatus?.leaderboard_published ? (
                    <span className="bg-emerald-100 text-emerald-800 text-xs font-semibold px-2.5 py-0.5 rounded-full border border-emerald-200">
                      LIVE / PUBLISHED
                    </span>
                  ) : (
                    <span className="bg-amber-100 text-amber-800 text-xs font-semibold px-2.5 py-0.5 rounded-full border border-amber-200">
                      UNPUBLISHED (DRAFT)
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Control whether participants and the public can view verified rankings, 7-criterion breakdown scores, and TOPSIS rankings.
                </p>
              </div>

              <div className="flex items-center gap-3">
                {leaderboardStatus?.leaderboard_published ? (
                  <button
                    onClick={() => setConfirmModal("unpublish")}
                    disabled={lbLoading}
                    className="px-4 py-2 bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 rounded-xl text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    {lbLoading ? "Updating..." : "🔒 Unpublish Leaderboard"}
                  </button>
                ) : (
                  <button
                    onClick={() => setConfirmModal("publish")}
                    disabled={!leaderboardStatus?.can_publish || lbLoading}
                    className="px-4 py-2 bg-indigo-600 text-white hover:bg-indigo-700 rounded-xl text-xs font-semibold transition-colors shadow-sm disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
                  >
                    {lbLoading ? "Publishing..." : "🚀 Publish Leaderboard"}
                  </button>
                )}
                <Link
                  to={`${ROUTES.LEADERBOARD}?contest_id=${encodeURIComponent(hackathon.contest_id)}`}
                  className="px-3.5 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-medium transition-colors"
                >
                  👁️ {leaderboardStatus?.leaderboard_published ? "View Public Board" : "Preview Draft Board"}
                </Link>
              </div>
            </div>

            {lbActionSuccess && (
              <div className="mt-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center justify-between">
                <span>✓ {lbActionSuccess}</span>
                <button onClick={() => setLbActionSuccess("")} className="text-emerald-600 font-bold hover:underline">×</button>
              </div>
            )}
            {lbActionError && (
              <div className="mt-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between">
                <span>⚠️ {lbActionError}</span>
                <button onClick={() => setLbActionError("")} className="text-rose-600 font-bold hover:underline">×</button>
              </div>
            )}

            {!leaderboardStatus?.leaderboard_published && leaderboardStatus?.publish_blockers?.length > 0 && (
              <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800">
                <p className="font-semibold mb-1">Cannot publish leaderboard yet:</p>
                <ul className="list-disc list-inside space-y-0.5">
                  {leaderboardStatus.publish_blockers.map((b, idx) => (
                    <li key={idx}>{b}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-center">
                <p className="text-xs text-slate-500 font-medium">Total Submissions</p>
                <p className="text-2xl font-bold text-slate-800 mt-1">
                  {leaderboardStatus?.metrics?.total_submissions ?? 0}
                </p>
              </div>
              <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3.5 text-center">
                <p className="text-xs text-emerald-700 font-medium">Evaluated &amp; Scored</p>
                <p className="text-2xl font-bold text-emerald-800 mt-1">
                  {leaderboardStatus?.metrics?.completed_evaluations ?? 0}
                </p>
              </div>
              <div className="bg-amber-50 border border-amber-100 rounded-xl p-3.5 text-center">
                <p className="text-xs text-amber-700 font-medium">Pending / In Progress</p>
                <p className="text-2xl font-bold text-amber-800 mt-1">
                  {leaderboardStatus?.metrics?.pending_evaluations ?? 0}
                </p>
              </div>
              <div className="bg-rose-50 border border-rose-100 rounded-xl p-3.5 text-center">
                <p className="text-xs text-rose-700 font-medium">Failed Evaluations</p>
                <p className="text-2xl font-bold text-rose-800 mt-1">
                  {leaderboardStatus?.metrics?.failed_evaluations ?? 0}
                </p>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between text-xs text-slate-400 gap-2">
              <div>
                {leaderboardStatus?.leaderboard_published ? (
                  <span>
                    Visible to students. Published at:{" "}
                    <strong className="text-slate-600">
                      {leaderboardStatus.leaderboard_published_at ? new Date(leaderboardStatus.leaderboard_published_at).toLocaleString() : "Recently"}
                    </strong>
                  </span>
                ) : (
                  <span>
                    Leaderboard is unpublished. Only the organizer ({organizer?.name || "you"}) can preview draft results.
                  </span>
                )}
              </div>
              <Link to={`${ROUTES.EVALUATION_SECTION}?hackathon_id=${id}`} className="text-indigo-600 hover:underline font-medium">
                Go to Evaluation Panel to review teams →
              </Link>
            </div>
          </div>
        )}

        {/* Confirmation Modal */}
        {confirmModal && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {confirmModal === "publish" ? "🚀 Publish Official Leaderboard?" : "🔒 Unpublish Leaderboard?"}
              </h3>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                {confirmModal === "publish" ? (
                  <>
                    This will make all completed evaluations (
                    <strong>{leaderboardStatus?.metrics?.completed_evaluations || 0} teams</strong>) publicly visible to participants.
                    Students will see final scores, 7-criterion breakdown pills, and TOPSIS rankings.
                  </>
                ) : (
                  <>
                    This will immediately revoke participant access to the leaderboard. Students will see a neutral
                    unpublished notice until you choose to republish.
                  </>
                )}
              </p>
              <div className="flex items-center justify-end gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setConfirmModal(null)}
                  disabled={lbLoading}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmModal === "publish" ? handlePublishLeaderboard : handleUnpublishLeaderboard}
                  disabled={lbLoading}
                  className={`px-4 py-2 text-xs font-semibold text-white rounded-xl shadow-sm transition-colors ${
                    confirmModal === "publish"
                      ? "bg-indigo-600 hover:bg-indigo-700"
                      : "bg-rose-600 hover:bg-rose-700"
                  }`}
                >
                  {lbLoading ? "Processing..." : confirmModal === "publish" ? "Confirm & Publish" : "Confirm & Unpublish"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Schedule & Metadata Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <p className="text-xs text-slate-400 font-medium">Registration Deadline</p>
            <p className="text-sm font-bold text-slate-800 mt-1">
              {new Date(hackathon.registration_deadline).toLocaleDateString()}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {new Date(hackathon.registration_deadline).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <p className="text-xs text-slate-400 font-medium">Hackathon Starts</p>
            <p className="text-sm font-bold text-slate-800 mt-1">
              {new Date(hackathon.start_date).toLocaleDateString()}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {new Date(hackathon.start_date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <p className="text-xs text-slate-400 font-medium">Hackathon Ends</p>
            <p className="text-sm font-bold text-slate-800 mt-1">
              {new Date(hackathon.end_date).toLocaleDateString()}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {new Date(hackathon.end_date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <p className="text-xs text-slate-400 font-medium">Venue / Format</p>
            <p className="text-sm font-bold text-slate-800 mt-1">{hackathon.venue || "Virtual / Remote"}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">{hackathon.mode || "ONLINE"}</p>
          </div>
        </div>

        {/* Problem Statements */}
        <div className="mb-8">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="text-xl font-bold text-slate-900">Problem Statements ({problems.length})</h2>
            {isOwnerOrganizer ? (
              <button
                type="button"
                onClick={() => setShowAddProblem(!showAddProblem)}
                className="text-xs bg-indigo-50 text-indigo-700 border border-indigo-200 px-3 py-1.5 rounded-lg font-semibold hover:bg-indigo-100 transition-colors"
              >
                {showAddProblem ? "Cancel" : "+ Add Problem Statement"}
              </button>
            ) : !isOrganizerRole ? (
              <Link
                to={`/hackathons/${id}/register`}
                className="text-xs text-indigo-600 hover:underline font-medium"
              >
                Select a Problem for Your Team →
              </Link>
            ) : null}
          </div>

          {isOwnerOrganizer && showAddProblem && (
            <form onSubmit={handleAddProblem} className="bg-white border border-indigo-200 rounded-xl p-5 shadow-sm mb-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-800">Add New Problem Statement</h3>
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Problem Title"
                  value={newProblem.title}
                  onChange={(e) => setNewProblem({ ...newProblem, title: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                />
                <input
                  required
                  placeholder="Domain (e.g. AI / FinTech / Sustainability)"
                  value={newProblem.domain}
                  onChange={(e) => setNewProblem({ ...newProblem, domain: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                />
              </div>
              <textarea
                required
                placeholder="Problem description..."
                value={newProblem.description}
                onChange={(e) => setNewProblem({ ...newProblem, description: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-20 focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
              <input
                placeholder="Requirements (optional)"
                value={newProblem.requirements}
                onChange={(e) => setNewProblem({ ...newProblem, requirements: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
              <button
                type="submit"
                disabled={savingProblem}
                className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
              >
                {savingProblem ? "Adding..." : "Save Problem Statement"}
              </button>
            </form>
          )}

          {problems.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center text-slate-400 text-sm">
              No problem statements published yet.
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {problems.map((p) => (
                <div key={p.id} className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-mono font-medium text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">
                        {p.problem_id}
                      </span>
                      {p.domain && (
                        <span className="text-xs text-slate-500 font-medium">{p.domain}</span>
                      )}
                    </div>
                    <h3 className="font-bold text-slate-900 text-base">{p.title}</h3>
                    <p className="text-xs text-slate-600 mt-2 leading-relaxed">{p.description}</p>
                  </div>
                  {p.requirements && (
                    <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
                      <strong className="text-slate-700">Requirements:</strong> {p.requirements}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Existing Teams in Hackathon */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-slate-900">Participating Teams ({teams.length})</h2>
            {!isOrganizerRole && (
              <Link
                to={`/hackathons/${id}/register`}
                className="text-xs text-indigo-600 hover:underline font-medium"
              >
                + Create or Join a Team
              </Link>
            )}
          </div>

          {teams.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-slate-400 text-sm">
              No teams created yet.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
              {teams.map((t) => (
                <div key={t.id} className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-800 text-sm">{t.team_name}</h4>
                    <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                      {t.member_count} member{t.member_count > 1 ? "s" : ""}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 font-mono mt-1">{t.team_id}</p>
                  <p className="text-xs text-slate-500 mt-2">Leader: {t.leader_name}</p>
                  {t.problem_title && (
                    <p className="text-xs text-indigo-600 font-medium mt-1 truncate">
                      🎯 {t.problem_title}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default HackathonDetails;
