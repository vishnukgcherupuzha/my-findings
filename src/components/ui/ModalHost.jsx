/* Renders the head of the modal queue from modal.js. Mounted once, lazily, by modal.js. */
import { useSyncExternalStore } from "react";
import { AlertModal } from "./AlertModal.jsx";
import { PromptModal } from "./PromptModal.jsx";

export function ModalHost({ store }) {
  const cur = useSyncExternalStore(store.subscribe, store.current, () => null);
  if (!cur) return null;
  const done = (v) => store.settle(cur.id, v);
  return cur.kind === "prompt"
    ? <PromptModal key={cur.id} {...cur.opts} onResult={done} />
    : <AlertModal key={cur.id} {...cur.opts} onResult={done} />;
}
