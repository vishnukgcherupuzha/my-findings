import TopicOutro from "../../components/TopicOutro.jsx";
import { Wave } from "./Stage.jsx";
import { AtHome, Bill, Checking, Cloning, HonestBill, LastWord, TwoVoices } from "./scenes.jsx";
import "../how-ai-thinks/styles.css";
import "./styles.css";

export default function WhyRentMyVoice() {
  return (
    <main className="page think voice">
      <header className="rv-open">
        <span className="label">Finding #007 · A short story with sound</span>
        <h1>Why am I <span className="rv-mark">renting</span> my own voice?</h1>
        <svg className="rv-openwave" viewBox="0 0 1200 170" aria-hidden="true"><Wave className="is-rented" w={600} h={170} /><Wave className="is-home" x={600} w={600} h={170} flip /></svg>
        <p>Two AI copies of my voice tell this story. One is rented. One lives on my Mac. Press play, or just read. It works either way.</p>
      </header>
      <Bill />
      <TwoVoices />
      <Cloning />
      <AtHome />
      <Checking />
      <HonestBill />
      <LastWord />
      <TopicOutro slug="why-rent-my-voice" title="Why Am I Renting My Own Voice?" />
    </main>
  );
}
