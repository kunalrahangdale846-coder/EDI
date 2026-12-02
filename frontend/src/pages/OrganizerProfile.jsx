import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../services/api.js";
import { ROUTES } from "../utils/constants.js";

function OrganizerProfile() {
  const { userId } = useParams();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.getPublicProfile(userId)
      .then(setProfile)
      .catch((requestError) => setError(requestError.message));
  }, [userId]);

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white border border-red-200 rounded-2xl p-8 max-w-md w-full text-center">
          <p className="text-red-700 font-semibold">{error}</p>
          <Link to={ROUTES.HACKATHONS} className="mt-4 inline-block text-xs text-indigo-600 hover:underline">
            ← Back to Hackathons
          </Link>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-slate-400 text-sm">
        Loading organizer profile...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-4xl px-4 py-10">
        <Link to={ROUTES.HACKATHONS} className="text-xs text-indigo-600 hover:underline inline-block mb-6">
          ← Back to Hackathons
        </Link>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm mb-8 flex items-center gap-4">
          <div className="w-14 h-14 bg-purple-100 rounded-full flex items-center justify-center shrink-0">
            <span className="text-xl font-bold text-purple-700">
              {profile.user.name?.charAt(0).toUpperCase()}
            </span>
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{profile.user.name}</h1>
            <p className="mt-0.5 text-xs text-slate-500">
              {profile.user.role} · {profile.user.college || "DevCollab Organizer"}
            </p>
          </div>
        </div>

        <h2 className="text-lg font-bold text-slate-900 mb-4">Organized Hackathons</h2>
        <div className="space-y-3">
          {profile.hackathons.length ? (
            profile.hackathons.map((hackathon) => (
              <Link
                key={hackathon.id}
                to={`/hackathons/${hackathon.id}`}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-indigo-300 transition-colors"
              >
                <div>
                  <p className="font-semibold text-slate-900">{hackathon.name}</p>
                  <p className="mt-1 text-xs font-mono text-slate-500">{hackathon.contest_id}</p>
                </div>
                <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                  hackathon.status === "PUBLISHED" ? "bg-green-100 text-green-700" :
                  hackathon.status === "CLOSED" ? "bg-slate-100 text-slate-600" : "bg-yellow-100 text-yellow-700"
                }`}>
                  {hackathon.status}
                </span>
              </Link>
            ))
          ) : (
            <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center text-slate-400 text-sm">
              No hackathons created yet.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default OrganizerProfile;
