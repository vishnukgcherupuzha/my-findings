import { Link } from "react-router-dom";
import { TOPICS } from "../topics";

export default function Home() {
  return (
    <main className="page">
      <h1>My Findings</h1>
      <p className="muted">A growing collection of research topics, each with its own interactive page.</p>
      <div className="cards">
        {TOPICS.map((t) => (
          <Link key={t.slug} to={`/${t.slug}`} className="card">
            <span className="date">{t.date}</span>
            <h2>{t.title}</h2>
            <p>{t.summary}</p>
            <div className="tags">{t.tags.map((g) => <span key={g}>{g}</span>)}</div>
          </Link>
        ))}
      </div>
    </main>
  );
}
