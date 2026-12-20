import path from "node:path";
export const fixture = (name) => path.join(import.meta.dirname, "fixtures", name);

/** Open a page in a fixed theme and wait until fonts and lazy content have settled. */
export async function openStable(page, url, theme = "light") {
  await page.addInitScript((t) => { try { localStorage.setItem("theme", t); } catch {} }, theme);
  await page.goto(url + (url.includes("?") ? "&" : "?") + "theme=" + theme, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important} .dot{animation:none!important}" });
}

/** Set a file on the (hidden) file input of the current tool. */
export const upload = (page, files, sel = 'input[type="file"]') => page.locator(sel).first().setInputFiles(files);

/**
 * Flow tests download several files in a row. The post-download feedback modal (ToolEngage,
 * tested on its own in tool-engage.spec.js) would otherwise pop up between steps and block clicks.
 */
export const hideDoneModal = (page) => page.addInitScript(() => { try { localStorage.setItem("te-done-hide", "1"); } catch {} });
