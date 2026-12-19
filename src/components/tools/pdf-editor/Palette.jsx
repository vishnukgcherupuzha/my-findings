import { useEffect, useMemo, useRef, useState } from "react";

/** Notion-style command menu: "/" or Cmd+K, type to filter, arrows + Enter to run. */
export default function Palette({ commands, onClose }) {
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const input = useRef(null);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return commands.filter((c) => !c.hidden && (!t || `${c.label} ${c.group} ${c.keywords || ""}`.toLowerCase().includes(t)));
  }, [q, commands]);
  useEffect(() => input.current?.focus(), []);

  const run = (c) => { onClose(); setTimeout(() => c.run(), 0); };

  return (
    <div className="pe-pal-scrim" onPointerDown={onClose}>
      <div className="pe-pal" role="dialog" aria-label="Commands" onPointerDown={(e) => e.stopPropagation()}>
        <input
          ref={input}
          value={q}
          placeholder="Type a command, like “highlight” or “export”"
          onChange={(e) => { setQ(e.target.value); setI(0); }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Escape") onClose();
            else if (e.key === "ArrowDown") { e.preventDefault(); setI((v) => Math.min(list.length - 1, v + 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setI((v) => Math.max(0, v - 1)); }
            else if (e.key === "Enter" && list[i]) run(list[i]);
          }}
        />
        <ul role="listbox">
          {list.map((c, n) => {
            const head = n === 0 || list[n - 1].group !== c.group ? c.group : null;
            return (
              <li key={c.label} role="option" aria-selected={n === i}>
                {head && <span className="grp">{head}</span>}
                <button type="button" className={n === i ? "on" : ""} disabled={c.disabled} onMouseEnter={() => setI(n)} onClick={() => run(c)}>
                  <i>{c.icon}</i>
                  <span>{c.label}</span>
                  {c.keys && <kbd>{c.keys}</kbd>}
                </button>
              </li>
            );
          })}
          {!list.length && <li className="none">No command matches “{q}”.</li>}
        </ul>
      </div>
    </div>
  );
}
