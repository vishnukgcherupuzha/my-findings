// Pages of one PDF, rearranged inside the file itself, so its form, bookmarks and links stay.
// Whatever pointed only at a deleted page goes with it: otherwise the page's content would stay in the file.
import { PDFArray, PDFDict, PDFHexString, PDFName, PDFNull, PDFNumber, PDFPageLeaf, PDFRef, PDFString } from "pdf-lib";

const N = (s) => PDFName.of(s);
const INHERITED = ["Resources", "MediaBox", "CropBox", "Rotate"];
// What belongs to a form field; the rest of a combined field and widget belongs to the widget.
const FIELD_KEYS = ["FT", "T", "TU", "TM", "Ff", "V", "DV", "Opt", "MaxLen", "TI", "I", "Lock", "SV", "DA", "Q", "DS", "RV"];
const MAX_DEPTH = 200;

const isDict = (v) => v instanceof PDFDict;
const items = (a) => (a instanceof PDFArray ? a.asArray() : []);
const text = (v) => (v instanceof PDFString || v instanceof PDFHexString ? v.decodeText() : v instanceof PDFName ? v.decodeText() : null);
const inTree = (doc, name) => { const names = doc.catalog.lookup(N("Names")); return isDict(names) ? names.lookup(N(name)) : undefined; };

/** Every [key, value] of a name or number tree. */
function treeEntries(ctx, root, kind) {
  const out = [], seen = new Set();
  const walk = (node, d) => {
    if (!isDict(node) || seen.has(node) || d > MAX_DEPTH) return;
    seen.add(node);
    const list = items(node.lookup(N(kind)));
    for (let i = 0; i + 1 < list.length; i += 2) out.push([list[i], list[i + 1]]);
    for (const k of items(node.lookup(N("Kids")))) walk(ctx.lookup(k), d + 1);
  };
  walk(root, 0);
  return out;
}

/** A document whose pages are being changed. Call `finish` once everything else is done. */
export class PageTree {
  /** @param {import("pdf-lib").PDFDocument} doc */
  constructor(doc) {
    this.doc = doc;
    this.ctx = doc.context;
    this.pages = doc.getPages();
    // Damaged files can list one annotation on two pages.
    const seen = new Set(), listed = this.pages.flatMap((p) => [...new Set(items(p.node.lookup(N("Annots"))))]);
    this.shared = new Set(listed.filter((r) => r instanceof PDFRef && (seen.has(r) || !seen.add(r))));
    /** Refs that must not be reachable any more: deleted pages and annotations. */
    this.dead = new Set();
    /** Pages whose own content was replaced, so the document's structure can't refer to it. */
    this.emptied = new Set();
  }

  /**
   * Put the pages in a new order. Pages left out are deleted, pages listed twice are copied.
   * @param {({ index: number } | { size: [number, number] })[]} entries index: page of this document; size: a new page, in points
   * @returns {import("pdf-lib").PDFPage[]} one per entry
   */
  arrange(entries) {
    const { ctx, doc, pages } = this;
    if (entries.length === pages.length && entries.every((e, i) => "index" in e && e.index === i)) return pages;
    this.labels(entries);
    const root = doc.catalog.Pages(), rootRef = doc.catalog.get(N("Pages")), placed = new Set();
    for (const { node } of pages) {
      for (const k of INHERITED) { const v = node.has(N(k)) ? null : node.getInheritableAttribute(N(k)); if (v) node.set(N(k), v); }
    }
    const refs = entries.map((e) => {
      if ("size" in e) {
        const node = PDFPageLeaf.withContextAndParent(ctx, rootRef);
        node.set(N("MediaBox"), ctx.obj([0, 0, ...e.size]));
        node.set(N("Resources"), ctx.obj({}));
        // What isn't set here would come from the original's page tree.
        node.set(N("CropBox"), ctx.obj([0, 0, ...e.size]));
        node.set(N("Rotate"), PDFNumber.of(0));
        return ctx.register(node);
      }
      const page = pages[e.index];
      if (!placed.has(e.index)) { placed.add(e.index); return page.ref; }
      return this.copy(page);
    });
    pages.forEach((p, i) => { if (!placed.has(i)) this.dead.add(p.ref); });
    root.set(N("Kids"), ctx.obj(refs));
    root.set(N("Count"), PDFNumber.of(refs.length));
    for (const r of refs) ctx.lookup(r).set(N("Parent"), rootRef);
    const cached = /** @type {any} */ (doc);
    cached.pageCache.invalidate();
    cached.pageCount = undefined;
    return doc.getPages();
  }

  /** A second copy of a page. Its form fields show the same value as the first one's. */
  copy(page) {
    const { ctx } = this, node = page.node.clone(ctx), ref = ctx.register(node);
    for (const k of ["StructParents", "B", "Tabs"]) node.delete(N(k));
    const annots = page.node.lookup(N("Annots"));
    if (!(annots instanceof PDFArray)) return ref;
    const list = ctx.obj([]), twins = new Map();
    for (const raw of annots.asArray()) {
      const from = ctx.lookup(raw);
      if (!isDict(from) || from.lookup(N("Subtype")) === N("Popup")) continue;
      const widget = from.lookup(N("Subtype")) === N("Widget");
      if (widget && this.fieldType(from) === "Sig") continue; // a signature can only be in one place
      const a = from.clone(ctx), at = ctx.register(a);
      for (const k of ["StructParent", "Popup", "NM"]) a.delete(N(k));
      a.set(N("P"), ref);
      twins.set(raw, at);
      if (widget && raw instanceof PDFRef) this.shareField(raw, from, at, a);
      list.push(at);
    }
    for (const at of twins.values()) {
      const a = ctx.lookup(at), to = a.get(N("IRT"));
      if (to) { if (twins.has(to)) a.set(N("IRT"), twins.get(to)); else a.delete(N("IRT")); }
    }
    node.set(N("Annots"), list);
    return ref;
  }

  fieldType(widget) {
    for (let f = widget, d = 0; isDict(f) && d < MAX_DEPTH; f = f.lookup(N("Parent")), d++) { const t = f.lookup(N("FT")); if (t) return text(t); }
    return null;
  }

  /** Make widget `a` another place where the field of widget `from` is shown. */
  shareField(raw, from, at, a) {
    const { ctx } = this;
    let parent = from.get(N("Parent"));
    if (from.has(N("T")) || !parent) {
      // Field and widget in one: divide them, so that the field can have two widgets.
      const field = ctx.obj({}), ref = ctx.register(field);
      for (const k of FIELD_KEYS) {
        const v = from.get(N(k));
        if (!v) continue;
        field.set(N(k), v);
        for (const w of [from, a]) w.delete(N(k));
      }
      if (parent) field.set(N("Parent"), parent);
      field.set(N("Kids"), ctx.obj([raw]));
      from.set(N("Parent"), ref);
      const above = parent ? ctx.lookup(parent) : this.form(), list = isDict(above) ? above.lookup(N(parent ? "Kids" : "Fields")) : null;
      const i = items(list).indexOf(raw);
      if (i >= 0) list.set(i, ref); else if (list instanceof PDFArray) list.push(ref);
      parent = ref;
    }
    a.set(N("Parent"), parent);
    ctx.lookup(parent).lookup(N("Kids"))?.push(at);
  }

  form() { const f = this.doc.catalog.lookup(N("AcroForm")); return isDict(f) ? f : null; }

  /** Page numbers shown by readers ("iv", "A-3") are listed by position, so list them again. */
  labels(entries) {
    const { ctx, doc, pages } = this, root = doc.catalog.lookup(N("PageLabels"));
    if (!isDict(root)) return;
    const runs = treeEntries(ctx, root, "Nums").map(([k, v]) => [ctx.lookup(k)?.asNumber?.(), ctx.lookup(v)]).filter(([k, v]) => k >= 0 && isDict(v)).sort((a, b) => a[0] - b[0]);
    const at = pages.map((_, i) => runs.findLast(([k]) => k <= i));
    const list = ctx.obj([]);
    entries.forEach((e, i) => {
      const run = "index" in e ? at[e.index] : null, label = run ? run[1].clone(ctx) : ctx.obj({});
      if (run) label.set(N("St"), PDFNumber.of((run[1].lookup(N("St"))?.asNumber?.() ?? 1) + e.index - run[0]));
      list.push(PDFNumber.of(i));
      list.push(label);
    });
    doc.catalog.set(N("PageLabels"), ctx.obj({ Nums: list }));
  }

  /** Remove annotations from a page. @param {any} node @param {(a: any, raw: any) => boolean} drop */
  dropAnnots(node, drop) {
    const annots = node.lookup(N("Annots"));
    if (!(annots instanceof PDFArray)) return;
    const gone = new Set();
    const keep = annots.asArray().filter((raw) => {
      const a = this.ctx.lookup(raw);
      if (!isDict(a) || !drop(a, raw)) return true;
      gone.add(raw);
      const popup = a.get(N("Popup"));
      if (popup) gone.add(popup);
      return false;
    }).filter((raw) => !gone.has(raw));
    if (!gone.size) return;
    node.set(N("Annots"), this.ctx.obj(keep));
    for (const r of gone) if (r instanceof PDFRef && !this.elsewhere(r)) this.dead.add(r);
  }

  /** Is this annotation still on a page? */
  elsewhere(ref) { return this.shared.has(ref) && this.doc.getPages().some((p) => items(p.node.lookup(N("Annots"))).includes(ref)); }

  /** The page a destination leads to. */
  target(dest) {
    const { ctx } = this;
    let d = ctx.lookup(dest);
    const name = text(d);
    if (name !== null) d = this.named().get(name);
    if (isDict(d)) d = d.lookup(N("D"));
    return d instanceof PDFArray && d.size() ? d.get(0) : null;
  }

  named() {
    if (this.names) return this.names;
    const { ctx, doc } = this, old = doc.catalog.lookup(N("Dests"));
    this.names = new Map(treeEntries(ctx, inTree(doc, "Dests"), "Names").map(([k, v]) => [text(ctx.lookup(k)), ctx.lookup(v)]));
    if (isDict(old)) for (const [k, v] of old.entries()) this.names.set(k.decodeText(), ctx.lookup(v));
    return this.names;
  }

  /** Does a link, bookmark or action lead to a deleted page? */
  leadsNowhere(o) {
    const act = o.lookup(N("A")), dest = o.get(N("Dest")) ?? (isDict(act) && act.lookup(N("S")) === N("GoTo") ? act.get(N("D")) : null);
    return !!dest && this.dead.has(this.target(dest));
  }

  /** Remove everything that only made sense with the pages, annotations and content that are gone. */
  finish() {
    const { ctx, doc, dead } = this, { catalog } = doc;
    const lost = [...dead].filter((r) => ctx.lookup(r) instanceof PDFPageLeaf);
    if (lost.length) {
      for (const r of lost) for (const a of items(ctx.lookup(r).lookup(N("Annots")))) if (a instanceof PDFRef && !this.elsewhere(a)) dead.add(a);
      for (const p of doc.getPages()) this.dropAnnots(p.node, (a) => this.leadsNowhere(a));
      this.outline();
      const open = catalog.lookup(N("OpenAction"));
      if (open && dead.has(isDict(open) ? this.target(open.get(N("D")) ?? PDFNull) : this.target(open))) catalog.delete(N("OpenAction"));
      this.dropNames();
      if (catalog.has(N("Threads"))) { catalog.delete(N("Threads")); for (const p of doc.getPages()) p.node.delete(N("B")); }
    }
    if (dead.size) this.fields();
    if (dead.size || this.emptied.size) this.structure();
    if (dead.size) this.scrub();
  }

  outline() {
    const { ctx } = this, root = this.doc.catalog.lookup(N("Outlines"));
    if (!isDict(root)) return;
    const seen = new Set();
    /** Prunes the children of `node`; returns how many lines it shows when open. */
    const prune = (node, ref, d) => {
      const kids = [];
      let shown = 0;
      for (let r = node.get(N("First")), i = 0; r instanceof PDFRef && !seen.has(r) && i < 1e5; i++) {
        seen.add(r);
        const o = ctx.lookup(r), next = isDict(o) ? o.get(N("Next")) : null;
        if (isDict(o)) {
          const count = o.lookup(N("Count"))?.asNumber?.() ?? 0, below = d < MAX_DEPTH ? prune(o, r, d + 1) : 0, gone = this.leadsNowhere(o);
          if (!gone || below) {
            if (gone) { o.delete(N("Dest")); o.delete(N("A")); }
            kids.push(r);
            shown += 1 + (count > 0 ? below : 0);
            if (below) o.set(N("Count"), PDFNumber.of(count > 0 ? below : -below)); else o.delete(N("Count"));
          }
        }
        r = next;
      }
      kids.forEach((r, i) => {
        const o = ctx.lookup(r);
        o.set(N("Parent"), ref);
        if (i) o.set(N("Prev"), kids[i - 1]); else o.delete(N("Prev"));
        if (i < kids.length - 1) o.set(N("Next"), kids[i + 1]); else o.delete(N("Next"));
      });
      for (const [k, r] of [["First", kids[0]], ["Last", kids.at(-1)]]) if (r) node.set(N(k), r); else node.delete(N(k));
      return shown;
    };
    const shown = prune(root, this.doc.catalog.get(N("Outlines")), 0);
    if (shown) root.set(N("Count"), PDFNumber.of(shown)); else this.doc.catalog.delete(N("Outlines"));
  }

  dropNames() {
    const { ctx, doc, dead } = this, tree = inTree(doc, "Dests"), old = doc.catalog.lookup(N("Dests"));
    const gone = (v) => { const d = ctx.lookup(v), a = isDict(d) ? d.lookup(N("D")) : d; return a instanceof PDFArray && a.size() > 0 && dead.has(a.get(0)); };
    if (isDict(tree)) {
      const all = treeEntries(ctx, tree, "Names"), keep = all.filter(([, v]) => !gone(v));
      if (keep.length < all.length) doc.catalog.lookup(N("Names")).set(N("Dests"), ctx.obj({ Names: keep.flat() }));
    }
    if (isDict(old)) for (const [k, v] of old.entries()) if (gone(v)) old.delete(k);
  }

  /** Form fields that are no longer shown anywhere go; ones that never were stay. */
  fields() {
    const { ctx, dead } = this, form = this.form();
    if (!form) return;
    const seen = new Set();
    const prune = (list, d) => {
      const all = items(list), keep = all.filter((raw) => {
        const f = ctx.lookup(raw);
        if (!isDict(f) || seen.has(f) || d > MAX_DEPTH) return isDict(f);
        seen.add(f);
        const kids = f.lookup(N("Kids"));
        const gone = dead.has(raw) || dead.has(f.get(N("P"))) || (items(kids).length > 0 && prune(kids, d + 1) === 0);
        if (gone && raw instanceof PDFRef) dead.add(raw);
        return !gone;
      });
      if (keep.length < all.length) { while (list.size()) list.remove(0); for (const k of keep) list.push(k); }
      return keep.length;
    };
    prune(form.lookup(N("Fields")), 0);
    const order = form.lookup(N("CO"));
    if (order instanceof PDFArray) for (let i = order.size() - 1; i >= 0; i--) if (dead.has(order.get(i))) order.remove(i);
  }

  /** The document's structure (for screen readers) can hold copies of the words: remove what described lost content. */
  structure() {
    const { ctx, dead, emptied } = this, root = this.doc.catalog.lookup(N("StructTreeRoot"));
    if (!isDict(root)) return;
    const seen = new Set(), lost = (pg) => dead.has(pg) || emptied.has(pg);
    const keeps = (raw, pg, d) => {
      const e = ctx.lookup(raw);
      if (e instanceof PDFNumber) return !lost(pg);
      if (!isDict(e) || seen.has(e) || d > MAX_DEPTH) return isDict(e);
      seen.add(e);
      const type = e.lookup(N("Type")), own = e.get(N("Pg")) ?? pg;
      if (type === N("MCR")) return !lost(own);
      if (type === N("OBJR")) return !dead.has(own) && !dead.has(e.get(N("Obj")));
      const k = e.lookup(N("K"));
      if (k === undefined) return !lost(e.get(N("Pg")));
      const kids = k instanceof PDFArray ? k.asArray() : [e.get(N("K"))], left = kids.filter((x) => keeps(x, own, d + 1));
      if (left.length === kids.length) return true;
      if (!left.length) { if (raw instanceof PDFRef) dead.add(raw); return false; }
      e.set(N("K"), ctx.obj(left));
      for (const s of ["ActualText", "Alt", "E", "T"]) e.delete(N(s));
      return true;
    };
    const k = root.lookup(N("K"));
    const kids = k instanceof PDFArray ? k.asArray() : k ? [root.get(N("K"))] : [];
    const left = kids.filter((x) => keeps(x, undefined, 0));
    if (left.length < kids.length) root.set(N("K"), ctx.obj(left));
    for (const r of emptied) ctx.lookup(r)?.delete(N("StructParents"));
  }

  /** Take out every remaining mention of something that is gone. */
  scrub() {
    const { ctx, dead } = this, seen = new Set();
    const clean = (o) => {
      if (o?.dict instanceof PDFDict) o = o.dict;
      if (seen.has(o)) return;
      seen.add(o);
      if (o instanceof PDFDict) for (const [k, v] of o.entries()) { if (dead.has(v)) o.delete(k); else if (!(v instanceof PDFRef)) clean(v); }
      else if (o instanceof PDFArray) for (let i = 0; i < o.size(); i++) { const v = o.get(i); if (dead.has(v)) o.set(i, PDFNull); else if (!(v instanceof PDFRef)) clean(v); }
    };
    for (const [ref, o] of ctx.enumerateIndirectObjects()) if (!dead.has(ref)) clean(o);
  }
}
