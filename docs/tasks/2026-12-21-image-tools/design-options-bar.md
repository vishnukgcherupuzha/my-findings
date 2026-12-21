# Options bar redesign (frontend-design pass)
Problem: options float in a separate card above the stage; mixed control heights (36/40/44), all-caps mono labels, 2-line target-size group, native selects, ragged baselines.
Plan:
- One surface: options become the stage's header strip (`.pm-shell` = bar + stage, single border/radius, hairline divider). Same in results state.
- One control height: 40px everywhere, one radius 12px. Sentence-case labels inline (no all-caps eyebrows).
- Groups separated by vertical hairlines, single row on desktop, wraps cleanly to stacked rows on mobile.
- Target size = one segmented control (50 / 100 / 200 / 500 KB / 1 MB) + inline custom number field with "KB" suffix, not chips + input on two lines.
- Native <select> replaced by the site's Radix Select (ui.css) so menus match the rest of the UI. --ui-accent follows Picmend blue.
- Fix sidebar "Why Linemend" on Picmend pages.
