import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.js";
import { ROUTES, ROLES } from "../../utils/constants.js";
import { useState } from "react";

function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogout = () => {
    setMenuOpen(false);
    logout();
    navigate(ROUTES.HOME);
  };

  const isActive = (path) => {
    if (path === ROUTES.HOME) return location.pathname === ROUTES.HOME;
    return location.pathname === path || location.pathname.startsWith(`${path}/`);
  };

  const navLinkClass = (path) =>
    `px-2.5 py-1.5 rounded-lg transition-colors font-medium ${
      isActive(path)
        ? "bg-indigo-50 text-indigo-700"
        : "text-slate-600 hover:text-indigo-600 hover:bg-slate-50"
    }`;

  const mobileLinkClass = (path) =>
    `block px-3 py-2 rounded-lg transition-colors ${
      isActive(path)
        ? "bg-indigo-50 text-indigo-700 font-semibold"
        : "text-slate-600 hover:text-indigo-600 hover:bg-slate-50"
    }`;

  return (
    <header className="bg-white/95 backdrop-blur border-b border-slate-200 sticky top-0 z-50 shadow-sm">
      <nav className="max-w-7xl mx-auto flex items-center justify-between px-4 py-3">
        {/* Logo */}
        <Link to={ROUTES.HOME} className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center shadow-sm shadow-indigo-200">
            <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
            </svg>
          </div>
          <span className="font-bold text-slate-900 text-lg">DevCollab <span className="text-indigo-600">Pro</span></span>
        </Link>

        {/* Desktop Nav */}
        <div className="hidden md:flex items-center gap-2 text-sm">
          {!user && (
            <>
              <Link to={ROUTES.HOME} className={navLinkClass(ROUTES.HOME)}>Home</Link>
              <Link to={ROUTES.HACKATHONS} className={navLinkClass(ROUTES.HACKATHONS)}>Hackathons</Link>
              <Link to={ROUTES.LEADERBOARD} className={navLinkClass(ROUTES.LEADERBOARD)}>Leaderboard</Link>
              <Link
                to={ROUTES.LOGIN}
                className="ml-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors font-medium shadow-sm"
              >
                Sign In
              </Link>
            </>
          )}

          {user && (
            <>
              <Link to={ROUTES.DASHBOARD} className={navLinkClass(ROUTES.DASHBOARD)}>Dashboard</Link>
              <Link to={ROUTES.HACKATHONS} className={navLinkClass(ROUTES.HACKATHONS)}>Hackathons</Link>
              {user.role === ROLES.ORGANIZER && (
                <>
                  <Link to={ROUTES.EVALUATION_SECTION} className={navLinkClass(ROUTES.EVALUATION_SECTION)}>Evaluate</Link>
                  <Link to={ROUTES.CREATE_HACKATHON} className={navLinkClass(ROUTES.CREATE_HACKATHON)}>Create</Link>
                </>
              )}
              {user.role === ROLES.STUDENT && (
                <>
                  <Link to={ROUTES.SUBMIT_PROJECT} className={navLinkClass(ROUTES.SUBMIT_PROJECT)}>Submit</Link>
                  <Link to={ROUTES.EVALUATION_REPORT} className={navLinkClass(ROUTES.EVALUATION_REPORT)}>Reports</Link>
                </>
              )}
              <Link to={ROUTES.LEADERBOARD} className={navLinkClass(ROUTES.LEADERBOARD)}>Leaderboard</Link>
              <Link to={ROUTES.PROFILE} className={navLinkClass(ROUTES.PROFILE)}>Profile</Link>

              <div className="flex items-center gap-3 pl-3 ml-1 border-l border-slate-200">
                <Link to={ROUTES.PROFILE} className="flex items-center gap-2 hover:opacity-80 transition-opacity">
                  <div className="w-7 h-7 bg-indigo-100 rounded-full flex items-center justify-center">
                    <span className="text-xs font-semibold text-indigo-700">{user.name?.charAt(0).toUpperCase()}</span>
                  </div>
                  <span className="text-slate-700 font-medium">{user.name?.split(" ")[0]}</span>
                  <span className="text-xs bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full capitalize">
                    {user.role === ROLES.ORGANIZER ? "Organizer" : "Student"}
                  </span>
                </Link>
                <button
                  onClick={handleLogout}
                  className="text-slate-500 hover:text-red-600 text-xs border border-slate-200 px-3 py-1.5 rounded-lg hover:border-red-200 transition-colors"
                >
                  Logout
                </button>
              </div>
            </>
          )}
        </div>

        {/* Mobile menu toggle */}
        <button
          aria-label="Toggle navigation menu"
          className="md:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            {menuOpen
              ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            }
          </svg>
        </button>
      </nav>

      {/* Mobile Nav */}
      {menuOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1 text-sm">
          {!user && (
            <>
              <Link to={ROUTES.HOME} className={mobileLinkClass(ROUTES.HOME)} onClick={() => setMenuOpen(false)}>Home</Link>
              <Link to={ROUTES.HACKATHONS} className={mobileLinkClass(ROUTES.HACKATHONS)} onClick={() => setMenuOpen(false)}>Hackathons</Link>
              <Link to={ROUTES.LEADERBOARD} className={mobileLinkClass(ROUTES.LEADERBOARD)} onClick={() => setMenuOpen(false)}>Leaderboard</Link>
              <Link to={ROUTES.LOGIN} className="block px-3 py-2 text-indigo-600 font-semibold" onClick={() => setMenuOpen(false)}>Sign In →</Link>
            </>
          )}
          {user && (
            <>
              <Link to={ROUTES.DASHBOARD} className={mobileLinkClass(ROUTES.DASHBOARD)} onClick={() => setMenuOpen(false)}>Dashboard</Link>
              <Link to={ROUTES.HACKATHONS} className={mobileLinkClass(ROUTES.HACKATHONS)} onClick={() => setMenuOpen(false)}>Hackathons</Link>
              {user.role === ROLES.ORGANIZER && (
                <>
                  <Link to={ROUTES.EVALUATION_SECTION} className={mobileLinkClass(ROUTES.EVALUATION_SECTION)} onClick={() => setMenuOpen(false)}>Evaluate</Link>
                  <Link to={ROUTES.CREATE_HACKATHON} className={mobileLinkClass(ROUTES.CREATE_HACKATHON)} onClick={() => setMenuOpen(false)}>Create Hackathon</Link>
                </>
              )}
              {user.role === ROLES.STUDENT && (
                <>
                  <Link to={ROUTES.SUBMIT_PROJECT} className={mobileLinkClass(ROUTES.SUBMIT_PROJECT)} onClick={() => setMenuOpen(false)}>Submit Project</Link>
                  <Link to={ROUTES.EVALUATION_REPORT} className={mobileLinkClass(ROUTES.EVALUATION_REPORT)} onClick={() => setMenuOpen(false)}>Evaluation Report</Link>
                </>
              )}
              <Link to={ROUTES.LEADERBOARD} className={mobileLinkClass(ROUTES.LEADERBOARD)} onClick={() => setMenuOpen(false)}>Leaderboard</Link>
              <Link to={ROUTES.PROFILE} className={mobileLinkClass(ROUTES.PROFILE)} onClick={() => setMenuOpen(false)}>Profile</Link>
              <button onClick={handleLogout} className="block w-full text-left px-3 py-2 text-red-600 font-medium">Logout</button>
            </>
          )}
        </div>
      )}
    </header>
  );
}

export default Navbar;
