import { Link } from "react-router-dom";
import { ROUTES } from "../../utils/constants.js";

function Footer() {
  return (
    <footer className="bg-white border-t border-slate-200 text-xs text-slate-500">
      <div className="max-w-7xl mx-auto px-4 py-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-800">DevCollab Pro</span>
          <span>·</span>
          <span>Automated Multi-Criteria Hackathon Evaluation (Rubric v2.0.0)</span>
        </div>
        <div className="flex items-center gap-4">
          <Link to={ROUTES.HACKATHONS} className="hover:text-indigo-600 transition-colors">Hackathons</Link>
          <Link to={ROUTES.LEADERBOARD} className="hover:text-indigo-600 transition-colors">Leaderboard</Link>
          <Link to={ROUTES.DASHBOARD} className="hover:text-indigo-600 transition-colors">Dashboard</Link>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
