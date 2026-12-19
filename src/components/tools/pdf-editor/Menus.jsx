import { useState } from "react";
import { ContextMenu as CM } from "radix-ui";

/** Google Docs style size picker: hover the grid to choose rows x columns. */
export function GridPicker({ onPick, max = 8 }) {
  const [h, setH] = useState([1, 1]);
  return (
    <div className="pe-grid-pick" onPointerLeave={() => setH([1, 1])}>
      <div className="cells" style={{ gridTemplateColumns: `repeat(${max}, 18px)` }}>
        {Array.from({ length: max * max }, (_, i) => {
          const r = Math.floor(i / max) + 1, c = (i % max) + 1;
          return (
            <button key={i} type="button" aria-label={`${r} by ${c} table`} className={r <= h[0] && c <= h[1] ? "on" : ""}
              onPointerEnter={() => setH([r, c])} onFocus={() => setH([r, c])} onClick={() => onPick(r, c)} />
          );
        })}
      </div>
      <span className="size">{h[1]} × {h[0]}</span>
    </div>
  );
}

const Item = ({ children, onSelect, keys, disabled, danger }) => (
  <CM.Item className={`ui-item pe-cm-item${danger ? " danger" : ""}`} onSelect={onSelect} disabled={disabled}>
    <span>{children}</span>{keys && <kbd>{keys}</kbd>}
  </CM.Item>
);

/**
 * Right-click anywhere on a page. Shows table actions when the click was in a table cell,
 * otherwise insert actions (with a table size picker) for the spot that was clicked.
 */
export function CanvasMenu({ children, ctx, actions }) {
  return (
    <CM.Root>
      <CM.Trigger asChild>{children}</CM.Trigger>
      <CM.Portal>
        <CM.Content className="ui-pop pe-cm" collisionPadding={8}>
          {ctx?.table ? (
            <>
              <CM.Label className="pe-cm-label">Table · row {ctx.table.r + 1}, column {ctx.table.c + 1}</CM.Label>
              <Item onSelect={() => actions.editCell()}>Edit cell</Item>
              <CM.Separator className="pe-cm-sep" />
              <Item onSelect={() => actions.table("insertRow", ctx.table.r)}>Insert row above</Item>
              <Item onSelect={() => actions.table("insertRow", ctx.table.r + 1)}>Insert row below</Item>
              <Item onSelect={() => actions.table("insertCol", ctx.table.c)}>Insert column left</Item>
              <Item onSelect={() => actions.table("insertCol", ctx.table.c + 1)}>Insert column right</Item>
              <CM.Separator className="pe-cm-sep" />
              <Item onSelect={() => actions.table("deleteRow", ctx.table.r)} disabled={ctx.table.rows < 2} danger>Delete row</Item>
              <Item onSelect={() => actions.table("deleteCol", ctx.table.c)} disabled={ctx.table.cols < 2} danger>Delete column</Item>
              <Item onSelect={() => actions.removeSelected()} danger>Delete table</Item>
              <CM.Separator className="pe-cm-sep" />
              <Item onSelect={() => actions.table("distribute")}>Make columns equal</Item>
            </>
          ) : ctx?.item ? (
            <>
              <Item onSelect={actions.duplicate} keys="⌘D">Duplicate</Item>
              <Item onSelect={actions.front} keys="⌘]">Bring to front</Item>
              <Item onSelect={actions.back} keys="⌘[">Send to back</Item>
              <CM.Separator className="pe-cm-sep" />
              <Item onSelect={actions.removeSelected} keys="⌫" danger>Delete</Item>
            </>
          ) : (
            <>
              <CM.Label className="pe-cm-label">Insert here</CM.Label>
              <CM.Sub>
                <CM.SubTrigger className="ui-item pe-cm-item"><span>Table</span><span className="chev">›</span></CM.SubTrigger>
                <CM.Portal>
                  <CM.SubContent className="ui-pop pe-cm" sideOffset={4} collisionPadding={8}>
                    <GridPicker onPick={(r, c) => { actions.insertTable(r, c); document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); }} />
                  </CM.SubContent>
                </CM.Portal>
              </CM.Sub>
              <Item onSelect={actions.insertText} keys="T">Text</Item>
              <Item onSelect={actions.insertBox} keys="R">Box</Item>
              <Item onSelect={actions.insertImage} keys="I">Image</Item>
              <CM.Separator className="pe-cm-sep" />
              <Item onSelect={actions.paste} disabled={!actions.canPaste}>Paste</Item>
            </>
          )}
        </CM.Content>
      </CM.Portal>
    </CM.Root>
  );
}
