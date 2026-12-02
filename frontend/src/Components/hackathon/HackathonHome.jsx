import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../../services/api.js";
import { useAuth } from "../../hooks/useAuth.js";
import { ROLES, ROUTES } from "../../utils/constants.js";

function HackathonHome() {
  const { user } = useAuth();
  const [hackathons, setHackathons] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    api.getHackathons()
      .then((items) => setHackathons(Array.isArray(items) ? items : []))
      .catch(() => setHackathons([]))
      .finally(() => setLoading(false));
  }, []);

  const visible = hackathons.filter((hackathon) =>
    `${hackathon.name} ${hackathon.description || ""} ${hackathon.contest_id || ""}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <section className="bg-white border-b border-slate-200">
        <div className="mx-auto max-w-7xl px-4 py-12 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-block text-xs font-semibold uppercase tracking-wider bg-indigo-50 text-indigo-700 px-3 py-1 rounded-full mb-3">
              DevCollab Pro
            </span>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 md:text-4xl">
              Explore Hackathons
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-600 md:text-base">
              Discover published hackathons, form your team, pick a problem statement, and submit for automated 7-criterion evaluation.
            </p>
          </div>
          {user?.role === ROLES.ORGANIZER && (
            <Link
              to={ROUTES.CREATE_HACKATHON}
              className="bg-indigo-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-indigo-700 transition-colors shadow-sm"
            >
              + Create Hackathon
            </Link>
          )}
        </div>
      </section>

      {/* Search & List */}
      <div className="mx-auto max-w-7xl px-4 py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search hackathons by name, topic, or contest ID..."
            className="flex-1 min-w-[260px] bg-white rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-indigo-400 shadow-xs"
          />
          <p className="text-xs font-medium text-slate-500">
            Showing <strong className="text-slate-800">{visible.length}</strong> hackathon{visible.length === 1 ? "" : "s"}
          </p>
        </div>

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-2xl py-16 text-center text-slate-400 text-sm">
            Loading hackathons...
          </div>
        ) : visible.length ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {visible.map((hackathon) => (
              <article
                key={hackathon.id}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:border-indigo-300 hover:shadow-md transition-all"
              >
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      hackathon.status === "PUBLISHED"
                        ? "bg-green-100 text-green-700"
                        : hackathon.status === "CLOSED"
                        ? "bg-slate-100 text-slate-600"
                        : "bg-yellow-100 text-yellow-700"
                    }`}>
                      {hackathon.status}
                    </span>
                    <span className="rounded-full bg-indigo-50 text-indigo-700 px-2.5 py-0.5 text-xs font-medium">
                      {hackathon.mode || "ONLINE"}
                    </span>
                  </div>
                  <span className="text-xs font-mono text-slate-400">{hackathon.contest_id}</span>
                </div>

                <h3 className="text-lg font-bold text-slate-900 tracking-tight">{hackathon.name}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600 line-clamp-3">
                  {hackathon.description || "No description provided."}
                </p>

                <div className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Registration closes</span>
                    <span className="font-semibold text-slate-700">
                      {hackathon.registration_deadline
                        ? new Date(hackathon.registration_deadline).toLocaleDateString()
                        : "—"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Organizer</span>
                    <Link
                      to={`/organizers/${hackathon.organizer_id}`}
                      className="font-medium text-indigo-600 hover:underline"
                    >
                      {hackathon.organizer_name || "View Organizer"}
                    </Link>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Leaderboard</span>
                    <span className={`font-semibold ${hackathon.leaderboard_published ? "text-emerald-600" : "text-slate-400"}`}>
                      {hackathon.leaderboard_published ? "● Live" : "○ Pending"}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => navigate(`/hackathons/${hackathon.id}`)}
                  className="mt-5 w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition-colors"
                >
                  View Details &amp; Participate →
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 py-16 text-center">
            <p className="text-3xl mb-2">🔍</p>
            <h3 className="text-base font-semibold text-slate-800">No matching hackathons found</h3>
            <p className="mt-1 text-xs text-slate-500">
              {search ? "Try clearing your search filter." : "Published hackathons will appear here once organizers publish them."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default HackathonHome;
