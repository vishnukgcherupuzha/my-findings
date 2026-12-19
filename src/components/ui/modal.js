/* Imperative, promise-based modals usable from React and from plain <script> code (Astro pages).
   Nothing is loaded until the first modal is requested. One modal is shown at a time (queued).

     const choice = await confirmModal({ title, description, actions, tone }); // action id | null
     const text   = await promptModal({ title, label, type: "password" });    // string | null
     await copyModal({ title: "Copy this link", value: url });                 // shows value + Copy */

let seq = 0, queue = [], subs = new Set(), mounting = null;
const emit = () => subs.forEach((f) => f());

const store = {
  subscribe(f) { subs.add(f); return () => subs.delete(f); },
  current: () => queue[0] || null,
  settle(id, value) {
    const i = queue.findIndex((q) => q.id === id);
    if (i < 0) return;
    const [item] = queue.splice(i, 1);
    queue = [...queue];
    emit();
    item.resolve(value);
  },
};

function mount() {
  mounting ||= Promise.all([import("react"), import("react-dom/client"), import("./ModalHost.jsx"), import("./modal.css")])
    .then(([React, { createRoot }, { ModalHost }]) => {
      const el = document.createElement("div");
      el.id = "ui-modal-root";
      document.body.append(el);
      createRoot(el).render(React.createElement(ModalHost, { store }));
    })
    .catch((e) => { mounting = null; throw e; });
  return mounting;
}

function open(kind, opts) {
  return new Promise((resolve, reject) => {
    queue = [...queue, { id: ++seq, kind, opts, resolve }];
    mount().then(emit, (e) => { queue = queue.filter((q) => q.resolve !== resolve); reject(e); });
  });
}

export const confirmModal = (opts) => open("alert", opts);
export const promptModal = (opts) => open("prompt", opts);
/** @param {{ title?: string, description?: string, value: string }} o */
export const copyModal = ({ title = "Copy this link", description = undefined, value }) =>
  open("prompt", { title, description, defaultValue: value, readOnly: true, copy: true });

/** Ask for a PDF password. retry = the previous attempt was wrong. Resolves the password or null. */
export const askPdfPassword = (retry) => promptModal({
  title: "This PDF is password protected",
  description: "Enter the password to open it. It stays on your device.",
  label: "Password",
  type: "password",
  confirmLabel: "Unlock",
  error: retry ? "Wrong password. Try again." : undefined,
});
