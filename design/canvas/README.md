# The sources of the design canvas "Branchy version 2"

The canvas is drawn from short sources, one per screen, and built into the board files that are published. These
sources and tools lived only in an agent's scratch folder, which was cleared once (found on 2 December 2026); they were
rebuilt from the published boards and are kept here so that cannot happen again. Nothing here is part of the program.

- `t3-src/<Screen>.txt`: one source per screen or piece (`@title @size @props @plain @css @body @logic`; colours and
  fonts as `$names`). `_shared.css`: styles every board gets. `_rows.json`: the rows of the canvas and their states
  (written by `r37-rows.js` from its own list and `r36-rows-late.json`). `_check.json` and `_check-template.html`: the
  checklists. `PORTING.md`, `REVIEW-common.md`, `R36-*.md`: the rules and the owner's points, as given to helpers.
- `node t3-build.js [Name]`: builds the board files into `branchy-v2/project/`.
- `node t3-one.js <Name> ",state,state"`: builds one screen, draws its states, presses every function twice, checks loops,
  links and colours, and writes plain drawings to `render-out/` (`node serve-render.js` shows them on localhost:5377).
- `node t3-check-all.js`: the same for the whole canvas. `node r34-links.js`: links, imports, states, overlaps.
- `node r37-check.js [heights.json]`: writes the checklists. `node merge-v9.js <published canvas.json>`: lays out
  `canvas.json` and lists the files to publish.
- `node unbuild.js <folder with published project files>`: the way back: turns published boards into sources again and
  proves the build reproduces them byte for byte.

Not recovered: the behaviour test of the Studio (`t3-board-test.js`, 112 tests).
- `node concept/build.cjs <out folder> <published canvas.json>`: the page "New UI concept" of the canvas: every board once more
  with the rules in `concept/rules.cjs` (prefix `N3`), today beside it (`P3`), and the index with that page added.
  On 11 December 2026 the owner took the concept and its rules were written into `t3-src/` themselves, so the
  program draws them. The builder is kept as the record of how the page was made: run on today's sources it stops
  at its first rule, which finds nothing left to change. The page "Third look" of the canvas shows the look before.
