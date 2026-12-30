# CF Night

Seven dark themes for [Codeforces](https://codeforces.com), with custom handle gradients, an interactive rating graph, and a countdown that warms up.

**[Install](https://raw.githubusercontent.com/perchuts/cf-night/main/cf-night.user.js)** · needs [Tampermonkey](https://www.tampermonkey.net) ([Chrome setup](#install)) · [Themes](#themes)

<p align="center">
  <img alt="Standings, top contributors, a problem statement, a rating graph and sample tests in the Abyss theme" src="docs/abyss.png">
  <br>
  <sub><b>Abyss</b> · <code>#071620</code> (default) · Drag the rating graph to zoom, click to pin · The problem is made up</sub>
</p>

## Custom gradients

<kbd>Alt</kbd>-click any handle to give it a gradient only you see, or <kbd>Alt</kbd>-click a contest clock to tune its colors for the final 30 minutes.

<p align="center">
  <img alt="Standings with custom handle gradients next to the color editor" src="docs/handles.png">
</p>

## Themes

Switch themes from the Tampermonkey menu (**Theme…**), or pick any background color. Text and panels adjust automatically.

<table>
  <tr>
    <th align="center">Charcoal · <code>#22272e</code></th>
    <th align="center">Midnight · <code>#101726</code></th>
  </tr>
  <tr>
    <td align="center"><a href="docs/charcoal.png"><img alt="Charcoal" src="docs/charcoal.png" width="410"></a></td>
    <td align="center"><a href="docs/midnight.png"><img alt="Midnight" src="docs/midnight.png" width="410"></a></td>
  </tr>
  <tr>
    <th align="center">Dracula · <code>#282a36</code></th>
    <th align="center">Aubergine · <code>#24192f</code></th>
  </tr>
  <tr>
    <td align="center"><a href="docs/dracula.png"><img alt="Dracula" src="docs/dracula.png" width="410"></a></td>
    <td align="center"><a href="docs/aubergine.png"><img alt="Aubergine" src="docs/aubergine.png" width="410"></a></td>
  </tr>
  <tr>
    <th align="center">Pine · <code>#10241f</code></th>
    <th align="center">Ember · <code>#251a19</code></th>
  </tr>
  <tr>
    <td align="center"><a href="docs/pine.png"><img alt="Pine" src="docs/pine.png" width="410"></a></td>
    <td align="center"><a href="docs/ember.png"><img alt="Ember" src="docs/ember.png" width="410"></a></td>
  </tr>
</table>

<sub><b>Abyss</b> · <code>#071620</code> (default) is shown <a href="#cf-night">at the top</a>.</sub>

## Install

1. Get [Tampermonkey](https://www.tampermonkey.net) for Firefox or Chrome.
2. **On Chrome:** right-click the Tampermonkey icon, choose **Manage Extension**, and turn on **Allow User Scripts**.
3. Open **[cf-night.user.js](https://raw.githubusercontent.com/perchuts/cf-night/main/cf-night.user.js)** and confirm.

<details>
<summary><b>Optional: gitgud notes</b></summary>

Press <kbd>Alt</kbd>+<kbd>N</kbd> on a problem to save a note to [gitgud](https://github.com/perchuts/gitgud). Needs Linux with `systemd` and gitgud in `~/gitgud`:

```bash
git clone https://github.com/perchuts/cf-night.git
cd cf-night
python3 cf-night-notes.py install
```

Keep the folder in place, paste the pairing code it prints on your first note, and save with <kbd>Ctrl</kbd>+<kbd>Enter</kbd>.

</details>

<sub>[MIT](LICENSE) · Not affiliated with Codeforces · Collects nothing · Tests: `node tests/run.mjs`</sub>
