// Table element: a grid of plain-text cells with column widths in page px.
// Every op returns a patch for the store (pure, so it works with undo/redo).

const r1 = (n) => Math.round(n * 10) / 10;
const sum = (a) => a.reduce((x, y) => x + y, 0);

export function makeTable(rows, cols, { x, y, width, size = 12, font, color }) {
  const cw = r1(width / cols);
  return {
    type: "table", x, y, size, font, color,
    cols: Array(cols).fill(cw),
    cells: Array.from({ length: rows }, () => Array(cols).fill("")),
    stroke: "#1C1F16", strokeWidth: 1, header: rows > 1, headerFill: "#DFE5D3", pad: 6,
  };
}

export const tableOps = {
  setCell: (t, r, c, text) => ({ cells: t.cells.map((row, i) => (i !== r ? row : row.map((v, j) => (j === c ? text : v)))) }),
  insertRow: (t, at) => ({ cells: [...t.cells.slice(0, at), Array(t.cols.length).fill(""), ...t.cells.slice(at)] }),
  deleteRow: (t, at) => (t.cells.length < 2 ? null : { cells: t.cells.filter((_, i) => i !== at) }),
  // New columns copy their neighbour's width, then all columns scale so the table keeps its width (like Google Docs).
  insertCol: (t, at) => {
    const ref = t.cols[Math.min(at, t.cols.length - 1)];
    const total = sum(t.cols), cols = [...t.cols.slice(0, at), ref, ...t.cols.slice(at)];
    const k = total / (total + ref);
    return { cols: cols.map((w) => r1(w * k)), cells: t.cells.map((row) => [...row.slice(0, at), "", ...row.slice(at)]) };
  },
  deleteCol: (t, at) => {
    if (t.cols.length < 2) return null;
    const total = sum(t.cols), cols = t.cols.filter((_, i) => i !== at), k = total / sum(cols);
    return { cols: cols.map((w) => r1(w * k)), cells: t.cells.map((row) => row.filter((_, i) => i !== at)) };
  },
  distribute: (t) => ({ cols: t.cols.map(() => r1(sum(t.cols) / t.cols.length)) }),
  resize: (t, width) => ({ cols: t.cols.map((w) => r1((w * Math.max(40, width)) / sum(t.cols))) }),
  /** Grow or shrink to rows x cols, adding/removing at the end. */
  grid: (t, rows, cols) => {
    let cur = { cols: t.cols, cells: t.cells };
    while (cur.cells.length < rows) cur = { ...cur, ...tableOps.insertRow(cur, cur.cells.length) };
    while (cur.cells.length > rows && cur.cells.length > 1) cur = { ...cur, ...tableOps.deleteRow(cur, cur.cells.length - 1) };
    while (cur.cols.length < cols) cur = { ...cur, ...tableOps.insertCol(cur, cur.cols.length) };
    while (cur.cols.length > cols && cur.cols.length > 1) cur = { ...cur, ...tableOps.deleteCol(cur, cur.cols.length - 1) };
    return cur;
  },
};

export const tableWidth = (t) => sum(t.cols);
