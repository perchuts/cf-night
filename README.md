# CF Night

A Codeforces userscript with seven dark themes, rank colors, a rainbow LGM gradient, paired samples and a contest countdown that warms up as time runs out.

Install `cf-night.user.js` in Tampermonkey. Pick **Theme…** in the extension menu, or Alt-click a handle or countdown to edit its colors.

On profiles, the rating graph follows the theme and rank colors. Hover for the nearest contest, click to pin it, drag to zoom and double-click to reset.

## Optional gitgud notes

On Linux with systemd and gitgud configured in `~/gitgud`, run `python3 cf-night-notes.py install` once. Keep the file in place. Press **Alt+N** on a problem, paste the private pairing code and save with **Ctrl+Enter**. The first saved note can open a local VC or live session. Start the contest itself on Codeforces.

## Tests

`node tests/run.mjs` checks the script in Firefox and Chrome, the theme colors and the gitgud notes helper. It uses made-up pages and notes, never your own, and takes about 20 seconds.
