import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Input from "../Components/common/Input.jsx";
import Button from "../Components/common/Button.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { ROLES, ROUTES } from "../utils/constants.js";

function Login() {
  const [mode, setMode] = useState("login"); // "login" | "signup"
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: ROLES.STUDENT,
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { user, login, signup } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const rawRedirect = searchParams.get("redirect");
  const safeRedirect = rawRedirect && rawRedirect.startsWith("/") ? rawRedirect : ROUTES.DASHBOARD;

  useEffect(() => {
    if (user) {
      navigate(safeRedirect, { replace: true });
    }
  }, [user, navigate, safeRedirect]);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (mode === "login") {
        await login({ email: form.email, password: form.password });
      } else {
        await signup({
          name: form.name,
          email: form.email,
          password: form.password,
          role: form.role,
        });
      }
      navigate(safeRedirect, { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-64px)] bg-slate-50 flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
        <div className="mb-6">
          <span className="inline-block text-xs font-semibold bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-full mb-2">
            DevCollab Pro
          </span>
          <h1 className="text-2xl font-bold text-slate-900">
            {mode === "login" ? "Welcome back" : "Create your account"}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {mode === "login"
              ? "Sign in with your student or organizer credentials."
              : "Register to participate in hackathons or organize events."}
          </p>
        </div>

        <div className="flex gap-1 p-1 bg-slate-100 rounded-xl text-sm mb-6">
          <button
            type="button"
            onClick={() => { setMode("login"); setError(""); }}
            className={`flex-1 py-2 rounded-lg font-medium transition-colors ${
              mode === "login" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setMode("signup"); setError(""); }}
            className={`flex-1 py-2 rounded-lg font-medium transition-colors ${
              mode === "signup" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {mode === "signup" && (
            <Input
              label="Full name"
              name="name"
              value={form.name}
              onChange={handleChange}
              placeholder="Your full name"
              required
            />
          )}

          <Input
            label="Email address"
            type="email"
            name="email"
            value={form.email}
            onChange={handleChange}
            placeholder="you@college.edu"
            required
          />

          <Input
            label="Password"
            type="password"
            name="password"
            value={form.password}
            onChange={handleChange}
            placeholder="••••••••"
            required
          />

          {mode === "signup" && (
            <div>
              <p className="text-sm font-medium text-slate-700 mb-2">I am signing up as</p>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <label
                  className={`flex items-center gap-2 p-3 rounded-xl border cursor-pointer transition-colors ${
                    form.role === ROLES.STUDENT
                      ? "border-indigo-500 bg-indigo-50 text-indigo-800 font-semibold"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <input
                    type="radio"
                    name="role"
                    value={ROLES.STUDENT}
                    checked={form.role === ROLES.STUDENT}
                    onChange={handleChange}
                  />
                  <span>🎓 Student</span>
                </label>
                <label
                  className={`flex items-center gap-2 p-3 rounded-xl border cursor-pointer transition-colors ${
                    form.role === ROLES.ORGANIZER
                      ? "border-indigo-500 bg-indigo-50 text-indigo-800 font-semibold"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <input
                    type="radio"
                    name="role"
                    value={ROLES.ORGANIZER}
                    checked={form.role === ROLES.ORGANIZER}
                    onChange={handleChange}
                  />
                  <span>🎯 Organizer</span>
                </label>
              </div>
            </div>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-xl text-xs">
              ⚠️ {error}
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            disabled={submitting}
            className="mt-1 w-full bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 rounded-xl font-semibold"
          >
            {submitting ? "Connecting..." : mode === "login" ? "Sign In →" : "Create Account →"}
          </Button>
        </form>
      </div>
    </div>
  );
}

export default Login;
