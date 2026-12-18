import { Suspense } from "react";
import { Link, Route, Routes } from "react-router-dom";
import { TOPICS } from "./topics";
import Home from "./pages/Home.jsx";

export default function App() {
  return (
    <>
      <nav className="nav">
        <Link to="/" className="brand">My Findings</Link>
        <span className="nav-sub">research notes, one topic at a time</span>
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
