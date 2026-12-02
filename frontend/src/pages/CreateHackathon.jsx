import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../services/api.js";
import { ROUTES } from "../utils/constants.js";

const initialForm = {
  name: "",
  description: "",
  registration_deadline: "",
  start_date: "",
  end_date: "",
  venue: "",
  mode: "ONLINE",
  rules: "",
};

function CreateHackathon() {
  const [form, setForm] = useState(initialForm);
  const [problem, setProblem] = useState({ title: "", description: "", domain: "" });
  const [created, setCreated] = useState(null);
  const [problems, setProblems] = useState([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [savingProblem, setSavingProblem] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const update = (event) => setForm({ ...form, [event.target.name]: event.target.value });

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!(form.registration_deadline < form.start_date && form.start_date < form.end_date)) {
      setError("Registration Deadline must be before Hackathon Start Date, which must be before Hackathon End Date.");
      return;
    }
    setSaving(true);
    try {
      const result = await api.createHackathon({ ...form, status: "DRAFT" });
      setCreated(result);
      setMessage(`Hackathon created in DRAFT mode. Contest ID: ${result.contest_id}`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const createProblem = async (event) => {
    event.preventDefault();
    if (savingProblem || !created) return;
    setSavingProblem(true);
    setError("");
    try {
      const result = await api.createProblemStatement(created.id, problem);
      const freshProblems = await api.getProblemStatements(created.id);
      setProblems(freshProblems);
      setProblem({ title: "", description: "", domain: "" });
      setMessage(`Problem statement created successfully. Problem ID: ${result.problem_id}`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSavingProblem(false);
    }
  };

  const handlePublish = async () => {
    if (!created || publishing) return;
    setPublishing(true);
    setError("");
    try {
      await api.publishHackathon(created.id);
      setCreated((prev) => ({ ...prev, status: "PUBLISHED" }));
      setMessage("Hackathon published and now visible to students!");
    } catch (requestError) {
      setError(requestError.message || "Failed to publish hackathon.");
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Create Hackathon</h1>
            <p className="mt-1 text-sm text-slate-500">
              Set schedule, add problem statements, and publish when ready. Contest ID is generated automatically.
            </p>
          </div>
          <Link
            to={ROUTES.DASHBOARD}
            className="text-xs bg-white border border-slate-200 text-slate-700 px-3.5 py-2 rounded-lg hover:bg-slate-100 font-medium transition-colors"
          >
            ← Back to Dashboard
          </Link>
        </div>

        {message && (
          <div className="mb-6 bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-sm flex items-center justify-between">
            <span>✓ {message}</span>
            <button onClick={() => setMessage("")} className="font-bold hover:underline">×</button>
          </div>
        )}
        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm flex items-center justify-between">
            <span>⚠️ {error}</span>
            <button onClick={() => setError("")} className="font-bold hover:underline">×</button>
          </div>
        )}

        <form onSubmit={submit} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Hackathon Name</label>
            <input
              required
              name="name"
              placeholder="e.g. Smart Campus Innovation Hackathon 2026"
              value={form.name}
              onChange={update}
              className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <label className="block text-xs font-semibold text-slate-700">
              Registration Deadline
              <input
                required
                name="registration_deadline"
                type="datetime-local"
                value={form.registration_deadline}
                onChange={update}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Hackathon Start Date
              <input
                required
                name="start_date"
                type="datetime-local"
                value={form.start_date}
                onChange={update}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Hackathon End Date
              <input
                required
                name="end_date"
                type="datetime-local"
                value={form.end_date}
                onChange={update}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Venue</label>
              <input
                name="venue"
                placeholder="e.g. Main Auditorium / Virtual"
                value={form.venue}
                onChange={update}
                className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mode</label>
              <select
                name="mode"
                value={form.mode}
                onChange={update}
                className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
              >
                <option>ONLINE</option>
                <option>OFFLINE</option>
                <option>HYBRID</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <textarea
              name="description"
              placeholder="Describe the theme, goals, and judging overview..."
              value={form.description}
              onChange={update}
              className="min-h-24 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Rules</label>
            <textarea
              name="rules"
              placeholder="Team size, submission guidelines, code of conduct..."
              value={form.rules}
              onChange={update}
              className="min-h-20 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
          </div>

          <button
            disabled={saving || Boolean(created)}
            className="bg-indigo-600 text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-indigo-700 transition-colors disabled:opacity-50"
            type="submit"
          >
            {saving ? "Creating..." : created ? `Created (${created.contest_id})` : "Create Hackathon"}
          </button>
        </form>

        {created && (
          <section className="mt-8 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">Problem Statements</h2>
                  <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                    created.status === "PUBLISHED" ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"
                  }`}>
                    {created.status}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">Add one or more problem statements for {created.name}</p>
              </div>
              <div className="flex items-center gap-2">
                {created.status !== "PUBLISHED" && (
                  <button
                    type="button"
                    onClick={handlePublish}
                    disabled={publishing}
                    className="bg-emerald-600 text-white px-4 py-2 rounded-xl text-xs font-semibold hover:bg-emerald-700 transition-colors disabled:opacity-50"
                  >
                    {publishing ? "Publishing..." : "🚀 Publish Hackathon"}
                  </button>
                )}
                <Link
                  to={`/hackathons/${created.id}`}
                  className="bg-slate-100 text-slate-700 px-4 py-2 rounded-xl text-xs font-semibold hover:bg-slate-200 transition-colors"
                >
                  Open Hackathon Page →
                </Link>
              </div>
            </div>

            <form onSubmit={createProblem} className="mt-5 space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Problem title"
                  value={problem.title}
                  onChange={(event) => setProblem({ ...problem, title: event.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                />
                <input
                  required
                  placeholder="Domain (e.g. AI / Healthcare)"
                  value={problem.domain}
                  onChange={(event) => setProblem({ ...problem, domain: event.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                />
              </div>
              <textarea
                required
                placeholder="Problem description"
                value={problem.description}
                onChange={(event) => setProblem({ ...problem, description: event.target.value })}
                className="min-h-20 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
              <button
                disabled={savingProblem}
                className="bg-indigo-50 text-indigo-700 border border-indigo-200 px-4 py-2 rounded-xl text-xs font-semibold hover:bg-indigo-100 transition-colors disabled:opacity-50"
                type="submit"
              >
                {savingProblem ? "Adding..." : "+ Add Problem Statement"}
              </button>
            </form>

            {problems.length > 0 && (
              <div className="mt-6 space-y-3">
                {problems.map((item) => (
                  <article key={item.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-mono text-indigo-600">{item.problem_id}</p>
                    <h3 className="font-semibold text-slate-900 mt-0.5">{item.title}</h3>
                    <p className="text-xs text-slate-600 mt-1">Domain: {item.domain || "Not specified"} · Status: Active</p>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

export default CreateHackathon;
