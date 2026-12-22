// Text still being typed must reach the browser copy, without touching the document or its undo history.
import { expect, test } from "vitest";
import { E, editorReducer, initialEditor, withTyping } from "../../src/components/tools/pdf-editor/state/editorReducer.js";

const doc = { title: "t", pages: [{ id: "p", items: [{ id: "a", text: "one" }, { id: "b", text: "two" }] }] };
const run = (...actions) => actions.reduce(editorReducer, initialEditor);

test("typed text goes into the browser copy only", () => {
  const s = run(E.load(doc), E.edit("a"), E.typing({ pi: 0, id: "a", patch: { text: "one more" } }));
  expect(withTyping(s).pages[0].items.map((i) => i.text)).toEqual(["one more", "two"]);
  expect(s.doc).toBe(doc);
  expect(s.past).toEqual([]);
});

test("typed text is dropped once editing moves on", () => {
  const typed = [E.load(doc), E.edit("a"), E.typing({ pi: 0, id: "a", patch: { text: "x" } })];
  expect(run(...typed, E.edit("b")).typing).toBe(null);
  expect(run(...typed, E.edit(null)).typing).toBe(null);
  expect(withTyping(run(...typed, E.edit(null)))).toBe(doc);
});
