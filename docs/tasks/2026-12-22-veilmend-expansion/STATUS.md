# Status
- **Stage:** 4, code. Phase 0 (shared pieces) done; Phase 1 (agents A to F) starting.
- **Branch:** `topic/veilmend-expansion`. Agents work on `topic/veilmend-x-<a-f>`. Local commits only.
- **Phase 0 checks:** lint and type check clean, build OK. Existing Veilmend browser tests pass in Chromium (desktop and phone), Firefox and WebKit under the new security policy.
- **Expected failures until the agents are merged:** `tool-icons.test.js` and `tool-nav.spec.js` for the 7 new slugs (no icons or pages yet).
- **Next:** merge one agent at a time, then two fresh reviews (security; product and SEO), then four releases, each needing the user's yes.
