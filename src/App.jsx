import { Suspense } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { TOPICS } from "./topics";
import Home from "./pages/Home.jsx";
import { useTheme } from "./theme";
import { Line, Wordmark } from "./components/Line.jsx";
import Icon from "./components/Icon.jsx";
import { PROFILE } from "./profile";

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  const [theme, toggle] = useTheme();
  return (
    <>
      <ScrollTop />
      <nav className="nav">
        <Link to="/" className="brand"><Wordmark /><span className="label">/ my findings</span></Link>
        <div className="nav-right">
          {PROFILE.socials.filter((s) => s.name !== "GitHub").map((s) => (
            <a key={s.name} href={s.url} target="_blank" rel="noreferrer" className="nav-soc" title={`${s.name} ${s.handle}`} aria-label={s.name}>
              <Icon name={s.name} size={17} />
            </a>
          ))}
          <button className="theme-btn" onClick={toggle} aria-label="Toggle light and dark mode" title="Toggle theme">
            <span className={`knob ${theme}`}><Line name={theme === "dark" ? "moon" : "sun"} size={14} stroke={2.4} /></span>
          </button>
        </div>
      </nav>
      <Suspense fallback={<p className="page">Loading...</p>}>
        <Routes>
          <Route path="/" element={<Home />} />
          {TOPICS.map(({ slug, component: C }) => (
            <Route key={slug} path={`/${slug}`} element={<C />} />
          ))}
          <Route path="*" element={<p className="page">Not found. <Link to="/">Back home</Link></p>} />
        </Routes>
      </Suspense>
    </>
  );
}
