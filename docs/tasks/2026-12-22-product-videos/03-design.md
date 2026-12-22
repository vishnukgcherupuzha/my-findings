# Design
Approved with the plan.
- URLs: `/tools/<category>/tutorials/<slug>`. The existing PDF address is unchanged.
- Data: one `TUTORIALS` list, newest first; chapters, dates and text come from the YouTube descriptions.
- Hub: `TutorialCard` under the tool cards, picture beside the text from 700px up.
- Privacy: the strict policy written by `scripts/veilmend-csp.mjs` covers pages directly in `/tools/privacy/`. Watch pages sit one level deeper, so YouTube can play there and the tool pages stay locked down.
