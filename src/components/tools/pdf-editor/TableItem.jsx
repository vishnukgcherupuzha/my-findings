import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { tableCellCss } from "../../../lib/pdf/convert.js";
import { tableOps } from "./table.js";
import { cssObj, round, styleObj } from "./util.js";

/**
 * A table on the canvas. Click selects the table (drag it from the border), double-click a cell to type.
 * Tab / Shift+Tab move between cells, Tab in the last cell adds a row, Enter on the last row adds a row too.
 * Column borders can be dragged to resize.
 */
export default function TableItem({ it, pi, selected, editing, h: H, zoomRef }) {
  const [cellState, setCell] = useState(null); // [r, c] being edited
  const [activeState, setActive] = useState(null); // [r, c] last clicked, for the row/column menu
  // Cell focus only means something while the table is selected.
  const cell = selected ? cellState : null, active = selected ? activeState : null;
  const refs = useRef({});
  const editingCell = editing && cell ? cell : null;

  useLayoutEffect(() => {
    if (!editingCell) return;
    const el = refs.current[`${editingCell[0]}:${editingCell[1]}`];
    if (!el) return;
    el.focus({ preventScroll: true });
    const sel = getSelection(), range = document.createRange();
    range.selectNodeContents(el); range.collapse(false);
    sel.removeAllRanges(); sel.addRange(range);
  }, [editingCell?.[0], editingCell?.[1], editing]); // eslint-disable-line react-hooks/exhaustive-deps


  // Reflow: keep the page below the table in step with its height (see Canvas flowTable).
  // Split across pages only once no cell of this table has the caret.
  const tableRef = useRef(null);
  useLayoutEffect(() => {
    if (!tableRef.current?.contains(document.activeElement)) H.flow(pi, it.id, true);
  }, [it.cells, it.cols, it.size, it.pad, it.font, it.header, editingCell?.[0], editingCell?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const commit = (r, c, el) => {
    H.typing();
    const text = el.innerText.replace(/\n$/, "");
    if (text !== it.cells[r][c]) H.patch(pi, it.id, tableOps.setCell(it, r, c, text));
  };

  const moveTo = (r, c) => { setCell([r, c]); setActive([r, c]); H.edit(it.id); };

  function onKey(e, r, c) {
    e.stopPropagation();
    const rows = it.cells.length, cols = it.cols.length;
    if (e.key === "Escape") { e.preventDefault(); commit(r, c, e.currentTarget); setCell(null); H.edit(null); return; }
    if (e.key === "Tab") {
      e.preventDefault();
      commit(r, c, e.currentTarget);
      let i = r * cols + c + (e.shiftKey ? -1 : 1);
      if (i >= rows * cols) { H.patch(pi, it.id, tableOps.insertRow(it, rows)); i = rows * cols; }
      if (i < 0) return;
      moveTo(Math.floor(i / cols), i % cols);
    }
  }

  // Drag a column border to resize the two columns either side of it.
  function onColDrag(e, c) {
    e.stopPropagation(); e.preventDefault();
    const sx = e.clientX, a = it.cols[c], b = it.cols[c + 1];
    H.checkpoint();
    const mm = (ev) => {
      const d = (ev.clientX - sx) / zoomRef.current;
      const na = Math.max(16, a + d), nb = b == null ? null : Math.max(16, b - (na - a));
      const cols = [...it.cols]; cols[c] = round(na); if (nb != null) cols[c + 1] = round(nb);
      H.patch(pi, it.id, { cols }, { history: false });
    };
    const up = () => { removeEventListener("pointermove", mm); removeEventListener("pointerup", up); };
    addEventListener("pointermove", mm); addEventListener("pointerup", up);
  }

  const edges = it.cols.map((_, i) => it.cols.slice(0, i + 1).reduce((a, b) => a + b, 0));

  return (
    <div className={`pe-it k-table${selected ? " sel" : ""}${editing ? " editing-table" : ""}${it.hidden ? " hid" : ""}`} style={styleObj(it)} data-id={it.id}
      onPointerDown={(e) => { if (e.target.closest("td[contenteditable]")) { e.stopPropagation(); return; } H.down(e, it, pi); }} onClick={(e) => H.tap(e, it, pi)}>
      <table className="tb" ref={tableRef}>
        <colgroup>{it.cols.map((w, i) => <col key={i} style={{ width: w }} />)}</colgroup>
        <tbody>
          {it.cells.map((row, r) => (
            <tr key={r}>
              {row.map((v, c) => {
                const isEd = editingCell && editingCell[0] === r && editingCell[1] === c;
                const isAct = selected && active && active[0] === r && active[1] === c;
                return (
                  <td key={c} style={cssObj(tableCellCss(it, r))} className={`${isEd ? "ed" : ""}${isAct ? " act" : ""}`}
                    ref={(el) => { refs.current[`${r}:${c}`] = el; }}
                    contentEditable={isEd ? "plaintext-only" : undefined} suppressContentEditableWarning
                    onClick={(e) => { if (selected) { e.stopPropagation(); if (isAct && !isEd && matchMedia("(pointer: coarse)").matches) { flushSync(() => moveTo(r, c)); return; } setActive([r, c]); H.cellFocus(pi, it.id, r, c); } }}
                    onDoubleClick={(e) => { e.stopPropagation(); H.select(pi, it.id); moveTo(r, c); H.cellFocus(pi, it.id, r, c); }}
                    onContextMenu={() => { setActive([r, c]); H.cellFocus(pi, it.id, r, c); }}
                    onBlur={isEd ? (e) => commit(r, c, e.currentTarget) : undefined}
                    onKeyDown={isEd ? (e) => onKey(e, r, c) : undefined}
                    onInput={isEd ? (e) => { H.typing(pi, it.id, tableOps.setCell(it, r, c, e.currentTarget.innerText.replace(/\n$/, ""))); H.flow(pi, it.id, false); } : undefined}>
                    {v}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {selected && !editing && edges.map((x, i) => (
        <i key={i} className="pe-colgrip" style={{ left: x }} onPointerDown={(e) => onColDrag(e, i)} title="Drag to resize column" />
      ))}
      {selected && !editing && (
        <>
          <button type="button" className="pe-tb-add r" title="Add row" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); H.patch(pi, it.id, tableOps.insertRow(it, it.cells.length)); }}>+</button>
          <button type="button" className="pe-tb-add c" title="Add column" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); H.patch(pi, it.id, tableOps.insertCol(it, it.cols.length)); }}>+</button>
        </>
      )}
    </div>
  );
}
