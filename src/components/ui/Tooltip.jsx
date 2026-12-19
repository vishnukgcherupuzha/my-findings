import { Tooltip as T } from "radix-ui";

export function Tip({ label, children, side = "top" }) {
  if (!label) return children;
  return (
    <T.Root delayDuration={350}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal><T.Content className="ui-tip" side={side} sideOffset={6}>{label}</T.Content></T.Portal>
    </T.Root>
  );
}
export const TipProvider = T.Provider;
