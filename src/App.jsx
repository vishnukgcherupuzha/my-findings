import { Suspense } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { TOPICS } from "./topics";
import Home from "./pages/Home.jsx";
import { useTheme } from "./theme";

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
        <Link to="/" className="brand"><span className="logo">MF</span> My Findings</Link>
        <button className="theme-btn" onClick={toggle} aria-label="Toggle light and dark mode" title="Toggle theme">
          <span className={`knob ${theme}`}>{theme === "dark" ? "🌙" : "☀️"}</span>
        </button>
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
