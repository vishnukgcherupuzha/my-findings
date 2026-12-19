/* Small line icons for segmented controls. */
import { createElement as h } from "react";
const I = (d) => h("svg", { className: "ui-ico", viewBox: "0 0 24 24", "aria-hidden": true }, h("path", { d }));
export const Icons = {
  left: I("M4 6h16M4 10h10M4 14h16M4 18h10"),
  center: I("M4 6h16M7 10h10M4 14h16M7 18h10"),
  right: I("M4 6h16M10 10h10M4 14h16M10 18h10"),
  justify: I("M4 6h16M4 10h16M4 14h16M4 18h16"),
  front: I("M8 8h12v12H8zM4 16V4h12"),
  back: I("M4 4h12v12H4zM8 20h12V8"),
  copy: I("M8 8h12v12H8zM16 8V4H4v12h4"),
  plus: I("M12 5v14M5 12h14"),
  trash: I("M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"),
};
