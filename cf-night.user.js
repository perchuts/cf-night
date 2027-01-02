// ==UserScript==
// @name         CF Night
// @namespace    local.perchuts.cf-night
// @version      3.0.3
// @description  Seven dark themes for Codeforces, with vivid ranks, custom handle colors, a matching rating graph and a warming countdown.
// @author       perchuts
// @license      MIT
// @homepageURL  https://github.com/perchuts/cf-night
// @supportURL   https://github.com/perchuts/cf-night/issues
// @updateURL    https://raw.githubusercontent.com/perchuts/cf-night/main/cf-night.user.js
// @downloadURL  https://raw.githubusercontent.com/perchuts/cf-night/main/cf-night.user.js
// @match        *://*.codeforces.com/*
// @match        *://*.codeforc.es/*
// @run-at       document-start
// @noframes
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @connect      127.0.0.1
// @grant        GM_registerMenuCommand
// @grant        GM_setClipboard
// @grant        unsafeWindow
// ==/UserScript==

(() => {
  'use strict';
  // Alt+click a handle or a contest clock to edit its colors. No extra page buttons.
  // Alt+N: gitgud note on this problem. Alt+Shift+N: live round. Ctrl+Enter: save.
  // The optional helper only receives a request when you explicitly pair or save.
  const followSystem = false;  // true restores the system preference from the old setup
  const path = location.pathname.replace(/\/+$/, '');
  // Page, text, link, and syntax accent. Background doubles as the saved preset ID. Abyss is the default.
  const themes = {
    Abyss:     ['#071620','#d6ecf3','#57d4ff','#9ff2c3'],
    Charcoal:  ['#22272e','#cfd8e2','#82c1ff','#ff939f'],
    Dracula:   ['#282a36','#f8f8f2','#bd93f9','#ff79c6'],
    Midnight:  ['#101726','#d5dff0','#78dbf5','#ee9aff'],
    Pine:      ['#10241f','#daeae2','#6ee4b9','#ffbb83'],
    Ember:     ['#251a19','#f4e2d2','#ffb46a','#ff8898'],
    Aubergine: ['#24192f','#ece1fa','#e9a4ff','#85deee'],
  };
  const isColor = s => typeof s === 'string' && /^#[\da-f]{6}$/i.test(s);
  let theme = GM_getValue('theme', themes.Abyss[0]);

  function light(hex) {
    const [r,g,b] = [1,3,5].map(i => {
      const v = parseInt(hex.slice(i,i+2),16)/255;
      return v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4;
    });
    return .2126*r + .7152*g + .0722*b;
  }
  const ranks = ['black','gray','green','cyan','blue','violet','orange','red','admin'];
  function palette(input) {
    const base = isColor(input) ? input.toLowerCase() : themes.Abyss[0];
    // Custom backgrounds borrow Charcoal's neutral text and links.
    const [,fg,accent,keyword] = Object.values(themes).find(([bg]) => bg === base) || themes.Charcoal;
    let bg = base;
    while (light(bg) > .028) bg = blend(bg,'#000000',.06);
    const box = blend(bg,'#ffffff',.055), band = blend(bg,'#ffffff',.033), deep = blend(bg,'#000000',.2);
    const pass = blend(bg,'#0cbb50',.135), fail = blend(bg,'#f04163',.13);
    // Hovering lifts a dark or a light stripe by the same small step.
    const hover = blend(bg,accent,.06), lift = blend(band,accent,.06), focus = blend(bg,accent,.16);
    // Compare against the brightest surface, including selected and solved rows.
    const edge = Math.max(...[bg,box,band,deep,pass,fail,hover,lift,focus].map(light));
    function readable(color, surface = edge) {
      for (let i=0; i<50; i++) {
        if (light(color)+.05 >= (surface+.05)*4.5) return color;
        color = blend(color,'#ffffff',.04);
      }
      return '#ffffff';
    }
    const p = {bg,box,band,deep,pass,fail,hover,lift,focus,fg:readable(fg),
      line:blend(bg,fg,.25),sub:readable(blend(bg,fg,.78)),math:blend(fg,'#ffffff',.48),
      title:readable(blend(accent,fg,.42)),link:readable(accent),visited:readable(blend(accent,'#e3b7ff',.55)),
      ok:readable('#39ef63'),bad:readable('#ff8095'),keyword:readable(keyword),str:readable('#9cd8b3'),
      type:readable('#efbd81'),lit:readable('#9dc4ff'),empty:blend(bg,fg,.145)};
    const colors = [fg,'#acb7c4','#68d88b','#45d6cf','#82a5ff','#d293ff','#ffae30','#ff1d32','#ffd455'];
    ranks.forEach((rank,i) => { p[rank] = readable(colors[i]); });
    // Headquarters uses the same rank marker on profile labels and handles.
    const edgeColor = readable('#ffac51');
    p.hq = [p.admin,edgeColor,p.admin,'#fffceb',p.admin,edgeColor,p.admin].join(',');
    // Keep the GM red saturated where the surface permits it.
    p['red-tint'] = p.red;
    p['red-box'] = readable(colors[7],light(box));
    p['red-lift'] = readable(colors[7],light(lift));
    p.red = readable(colors[7],light(bg));
    const rainbow = ['#ff414b','#ff9234','#ffd719','#6fea39','#20ee71','#20eed0',
                     '#19dbff','#499fff','#7363ff','#b056ff','#ff54ee','#ff52a4','#ff414b'];
    const sky = rainbow.map(c => readable(c));
    sky.forEach((c,i) => { p['sky-'+i] = c; });  // SVG gradients need one color per stop
    p.spectrum = sky.join(',');
    return p;
  }
  function themeCSS(color) {
    return Object.entries(palette(color)).map(([k,v]) => `--cn-${k}:${v};`).join('');
  }

  const logo = '#header img[alt="Codeforces" i], #header img[src*="codeforces-logo" i]';

  // Your own rows, unless the whole table is yours: on your submissions page, marking every row says nothing.
  const mine = '.datatable table:where(:has(tr:not(.highlighted-row) > td)) tr.highlighted-row';

  // Paint before the page loads. Keep CF's layout, native links, copy targets and form controls.
  GM_addStyle(`@media ${followSystem ? 'screen and (prefers-color-scheme: dark)' : 'screen'} {
    :root {
      ${themeCSS(theme)} --cn-rank: var(--cn-ok);
      color-scheme: dark !important; accent-color: var(--cn-link);
      background: var(--cn-bg) !important; scrollbar-color: var(--cn-line) var(--cn-bg);
    }
    html body, html #body { background: transparent !important; color: var(--cn-fg) !important; }
    body :is(#pageContent, .title, .roundbox, .info, .ttypography, .problem-statement,
        .ttypography :is(h1,h2,h3,h4,h5,h6), table, .setting-name, .popup .content,
        .comments label, .comments .comment-content, .contest-state-phase) { color: var(--cn-fg) !important; }
    body :is(.notice, .lang-chooser, #footer, .cell-time, .small, .smaller, .flot-text,
        .legendLabel, .format-humantime, .userbox [style*="#777"], #pageContent > [style*="#888"],
        #pageContent div[style*="#888"], .tag-box,
        ._UserActivityFrame_counterDescription) { color: var(--cn-sub) !important; }
    /* CF gives nested quotes their own dark color. Keep the native italics. */
    #body .ttypography blockquote, #body .ttypography blockquote :is(p,li) {
      color: var(--cn-fg) !important;
    }
    /* MathJax puts glyphs several spans below the outer formula. */
    html :is(body,#body) :is(.MathJax, .MathJax_Display, .MathJax_CHTML, .MathJax_SVG, .MathJax_Preview,
        mjx-container, .katex, .tex-span, math),
    html :is(body,#body) :is(.MathJax, .MathJax_Display, .MathJax_CHTML, .MathJax_SVG, .MathJax_Preview,
        mjx-container, .katex, .tex-span, math) * {
      color: var(--cn-math) !important; -webkit-text-fill-color: currentColor !important;
    }
    :is(.MathJax_SVG, mjx-container) svg :is(g, use, path, rect):not([fill="none"]) { fill: currentColor !important; }
    :is(.MathJax_SVG, mjx-container) svg [stroke]:not([stroke="none"]) { stroke: currentColor !important; }
    img.tex-formula, .SumoSelect > .CaptionCont > label > i, .delete-resource-link { filter: invert(.9); }
    img:is(.tex-graphics, .tex-graphic) { background-color: color-mix(in srgb, var(--cn-bg) 16%, white); }
    .problem-statement img:not(.tex-formula) { filter: brightness(.86); }
    body a:any-link { color: var(--cn-link); }
    body a:visited { color: var(--cn-visited); }
    body :is(.menu-box, .second-level-menu-list, .roundbox th) a:not(.rated-user),
    .roundbox .caption, .roundbox .caption a { color: var(--cn-fg) !important; }
    body :is(.menu-box .current, .second-level-menu-list .current) a,
    body a:hover:not(.rated-user) { color: var(--cn-math) !important; }
    #body .datatable td a:any-link:not(.rated-user,[class*="user-"],[style*="background" i],.cn-clock),
    #body #sidebar .sidebar-menu li a:any-link:not(.rated-user),
    #body #sidebar .sidebar-menu li a:any-link:not(.rated-user) > span:not(.rated-user,.resource-locale),
    #body .ttypography a:any-link:not(.rated-user,[style*="background" i],[class*="user-"]) {
      color: var(--cn-link) !important;
    }
    #body .datatable td a:visited:not(.rated-user,[class*="user-"],[style*="background" i],.cn-clock),
    #body #sidebar .sidebar-menu li a:visited:not(.rated-user) { color: var(--cn-visited) !important; }
    /* Blog cards put a paragraph inside the link. Standings use an inline blue. */
    #body #pageContent :is(.topic > .title, .topic a.title, .contest-name.title),
    #body #pageContent :is(.topic > .title, .contest-name.title) :is(a,p,span):not(.rated-user,[class*="user-"]) {
      color: var(--cn-title) !important;
    }
    /* The blog owner's heading has inline color:black !important. */
    #body #pageContent h3 > a[href^="/blog/"]:not(.rated-user) {
      color: var(--cn-title) !important; -webkit-text-fill-color: var(--cn-title) !important;
    }
    #body#body a.red-link.red-link:any-link { color: #fff !important; }
    #body #sidebar .resource-locale { color: var(--cn-sub) !important; }
    #body #sidebar .rtable:has(.contest-state-phase) :is(th,td,.dark) {
      background: var(--cn-box) !important; color: var(--cn-fg) !important;
    }
    #body #sidebar .rtable:has(.contest-state-phase) :is(a,span,div,font):not(.rated-user,.cn-clock,.cn-clock *,[class*="user-"]) {
      color: var(--cn-fg) !important;
    }
    #body #sidebar .rtable:has(.contest-state-phase) :is(td.dark, [class*="contest-state-"]):not(.cn-clock) {
      background-color: var(--cn-box) !important; opacity: 1 !important;
    }
    #body #sidebar .rtable:has(.contest-state-phase) a:any-link:not(.rated-user,.cn-clock) { color: var(--cn-link) !important; }
    .second-level-menu-list li.backLava { filter: invert(.9) hue-rotate(180deg); }
    /* Small icons on a solid white square, such as the tag delete marks. Inverted white is black,
       and screen drops black, so only the mark is left. */
    #sidebar#sidebar .roundbox:has(.tag-box) :is(img, [class*="delete" i], [class*="remove" i]):not(:has(img)), body img.cn-boxed {
      filter: invert(1) hue-rotate(180deg) brightness(1.3); mix-blend-mode: screen;
      background-color: transparent; border-color: transparent;
    }
    body img:is([src*="/no-avatar."], [src*="/no-title."]) { filter: invert(.9) hue-rotate(180deg); }
    #footer img[src*="telegram-"] { border-radius: 50%; }  /* A round logo on a white square */
    body .menu-box li.current { border-bottom-color: var(--cn-link) !important; }
    body :focus-visible { outline: 2px solid var(--cn-link); outline-offset: 2px; }
    ::selection { color: #f5f9ff; background: #315a82; -webkit-text-fill-color: #f5f9ff; }

    /* Panels, menus and tables */
    body :is(.roundbox, .bottom-links, .spoiler-content, .popup .content, .SumoSelect > .optWrapper,
        .SumoSelect > .CaptionCont, .ac_results, .state, .pagination .active, .highlight-blue,
        .ui-widget-content, .ttypography .tt, .ttypography .bordertable thead th,
        .datatable, .datatable th, .sidebar-menu li.active, .sidebar-menu li:hover) {
      background: var(--cn-box) !important;
    }
    /* CF's older boxes, still used by CF Analytics, fake round corners with white images. */
    body .roundbox > :is(.roundbox-lt, .roundbox-rt, .roundbox-lb, .roundbox-rb) { background: none !important; }
    body .roundbox:has(> .roundbox-lt) { border-top-left-radius: 6px; border-top-right-radius: 6px; }
    body .roundbox:has(> .roundbox-lb) { border-bottom-left-radius: 6px; border-bottom-right-radius: 6px; }
    body :is(.datatable > div[style*="background"], .datatable table, .rtable .dark, .tag-box,
        .file .text, .status-frame-datatable, .SumoSelect .opt:hover) { background: var(--cn-bg) !important; }
    .datatable :is(.lt,.rt,.lb,.rb,.ilt,.irt,.ilb,.irb) { background: none !important; }
    body :is(.roundbox, .rtable td, .rtable th, .sidebar-menu li, .bottom-links, .titled,
        .datatable, .datatable td, .datatable th, .bordertable, .bordertable td, .bordertable th,
        .sample-tests .input, .sample-tests .output, .sample-tests .title, .sample-tests pre,
        .comment-table, .comment, .pagination span, .topic .content, .topic .meta, .ttypography .tt,
        .spoiler-content, .file, #footer, hr, blockquote, .title-photo, .userbox, .popup .content) {
      border-color: var(--cn-line) !important;
    }
    .datatable table td.dark, body .roundbox .rtable th { background-color: var(--cn-band) !important; }
    /* Drop the site's own blue. Your rows among others get ours back below. */
    .datatable table tr.highlighted-row > td:where(:not(.dark)) { background: none !important; }
    .datatable table tr:hover > td { background-color: var(--cn-hover) !important; }
    .datatable table tr:hover > td:where(.dark) { background-color: var(--cn-lift) !important; }
    ${mine} > td { background: var(--cn-focus) !important; }
    #body ${mine} > td:first-child { border-left: 3px solid var(--cn-link) !important; }
    .datatable .problems tr.accepted-problem > td { background-color: var(--cn-pass) !important; }
    .datatable .problems tr.rejected-problem > td { background-color: var(--cn-fail) !important; }
    /* Reuse the native edge. No grey border behind an extra inset stripe. */
    #body .datatable table.problems tr:is(.accepted-problem,.rejected-problem) > td:first-child {
      border-left: 3px solid var(--cn-ok) !important; box-shadow: none !important;
    }
    #body .datatable table.problems tr.rejected-problem > td:first-child { border-left-color: var(--cn-bad) !important; }
    .collapsible-topic.collapsed .collapsible-topic-options::before {
      background-image: linear-gradient(transparent, var(--cn-bg)) !important;
    }
    #MathJax_Message, .jGrowl-notification, .alert, .alert-info {
      background: var(--cn-box) !important; color: var(--cn-fg) !important; text-shadow: none !important;
    }
    /* Suggestions while you type a handle */
    .ac_results .ac_odd { background: var(--cn-band) !important; }
    .ac_results .ac_over { background: var(--cn-focus) !important; color: var(--cn-fg) !important; }
    /* Colors that CF's scripts set on cells and buttons after the page loads */
    body :is([style*="background-color: rgb(221, 238, 255)"], [style*="background-color: rgb(227, 227, 255)"],
        [style*="background-color: rgb(231, 235, 240)"]) { background-color: var(--cn-focus) !important; }
    body :is([style*="background-color: rgb(212, 237, 201)"], .challenge-add-progress) { background-color: var(--cn-pass) !important; }
    body [style*="background-color: rgb(255, 227, 227)"] { background-color: var(--cn-fail) !important; }
    /* White squares drawn as pictures: the picture viewer's frame and the text editors. */
    #cboxLoadingOverlay, [id^="cboxTop"], [id^="cboxMiddle"], [id^="cboxBottom"], .markItUpEditor, div.wysiwyg {
      background-image: none !important;
    }
    /* Dark icons, and previews in a frame of their own, which this script doesn't reach */
    #facebox .close img, .markItUpHeader ul a, .markItUpPreviewFrame, div.wysiwyg iframe { filter: invert(.9) hue-rotate(180deg); }
    /* Menu labels are inverted along with their icons, so they start dark. */
    .markItUpHeader.markItUpHeader ul ul a { color: #222 !important; }
    .markItUpHeader ul ul a:hover { background-color: #d3d9de !important; }

    /* Native input, samples and source views */
    body :is(input:not([type=image]), select, textarea, button, .input-output-copier, .markItUpEditor) {
      background-color: var(--cn-box) !important; color: var(--cn-fg) !important;
      border-color: var(--cn-line) !important; text-shadow: none !important;
    }
    body :is(input[type=submit], input[type=button], button) { border: 1px solid var(--cn-line) !important; border-radius: 4px; }
    body :is(input[type=submit], button, .input-output-copier):hover { background: var(--cn-focus) !important; }
    body :is(input, select, button):disabled { opacity: .65; }
    body :is(pre, pre code, .ace-chrome, .ace-chrome .ace_scroller, .file .text pre,
        .ttypography code, .problem-statement .sample-tests pre, .source-popup pre) {
      background: var(--cn-deep) !important; color: var(--cn-fg) !important;
    }
    .ttypography pre, .source-popup pre, #program-source-text {
      font-family: 'JetBrains Mono', 'DejaVu Sans Mono', monospace; line-height: 1.48;
      tab-size: 4; overflow-x: auto; text-shadow: none !important;
    }
    .problem-statement .html2md-panel.input-output-copier { display: none !important; }
    .sample-tests .test-example-line-even { background: var(--cn-band) !important; }
    .sample-tests .test-example-line-odd { background: var(--cn-deep) !important; }
    /* CF marks the hovered test, in input and output, with an inline color. */
    .sample-tests .test-example-line[style*="background"], .problem-statement .darkhighlight {
      background: var(--cn-focus) !important;
    }
    .ace-chrome .ace_gutter, .ace-chrome .ace_marker-layer .ace_active-line { background: var(--cn-band) !important; color: var(--cn-sub); }
    .ace-chrome .ace_cursor { color: var(--cn-fg); }
    .ace-chrome .ace_marker-layer .ace_selection { background: color-mix(in srgb, var(--cn-link) 32%, var(--cn-bg)) !important; }
    .ttypography pre:not(.sample-tests pre), .source-popup pre, pre#program-source-text {
      padding: .85em 1em; border: 1px solid var(--cn-line) !important; border-radius: 5px;
    }
    pre.prettyprint li, pre .prettyprint li { background: transparent !important; }
    .verdict-badge { background: var(--cn-band) !important; color: inherit !important; border-color: var(--cn-line) !important; }
    body :is(.prettyprint .pln, .prettyprint .pun, .hljs, .ace-chrome .ace_identifier) { color: var(--cn-fg) !important; }
    body :is(.prettyprint .kwd, .hljs-keyword, .ace-chrome .ace_keyword) { color: var(--cn-keyword) !important; }
    body :is(.prettyprint .str, .hljs-string, .ace-chrome .ace_string) { color: var(--cn-str) !important; }
    body :is(.prettyprint .com, .hljs-comment, .ace-chrome .ace_comment) { color: var(--cn-sub) !important; }
    body :is(.prettyprint .typ, .prettyprint .dec, .hljs-type, .ace-chrome .ace_storage) { color: var(--cn-type) !important; }
    body :is(.prettyprint .lit, .hljs-number, .ace-chrome .ace_constant) { color: var(--cn-lit) !important; }
    #body .topic-rating[data-rawrating="0"], #body .commentRating > span[style*="gray" i] { color: var(--cn-sub) !important; }
    /* Blog scores have a raw rating. Comment scores carry an inline color. */
    #body .topic-rating[data-rawrating]:not([data-rawrating^="-"],[data-rawrating="0"],[data-rawrating=""]),
    #body :is(.topic-rating,.commentRating,.commentRating > span)[style*="green" i],
    body :is(.verdict-accepted, .verdict-accepted-challenged, .verdict-successful-challenge,
        .cell-passed-system-test, .cell-accepted, .cell-solved, .cell-pretest-passed, .positive) { color: var(--cn-ok) !important; }
    #body .topic-rating[data-rawrating^="-"],
    #body :is(.topic-rating,.commentRating,.commentRating > span)[style*="red" i],
    body :is(.verdict-failed, .verdict-challenged, .verdict-rejected, .verdict-unsuccessful-challenge,
        .cell-rejected, .cell-failed, .negative, .error, .error-message) { color: var(--cn-bad) !important; }
    body :is(.verdict-waiting, .verdict-challenging, .cell-pending) { color: var(--cn-type) !important; }
    .standings td [data-cn-score] { color: var(--cn-score) !important; }

    :is(.roundbox, .datatable, .menu-box) { --cn-red: var(--cn-red-box); }
    .datatable tr:hover { --cn-red: var(--cn-red-lift); }
    .datatable tr:is(.accepted-problem,.rejected-problem), ${mine} { --cn-red: var(--cn-red-tint); }
    /* The site's rank classes also work for handles inserted after page load. */
    ${ranks.map(rank => `
    body .user-${rank}, body a.user-${rank}:any-link { color: var(--cn-${rank}) !important; }
    #pageContent:has(.userbox h1 .user-${rank}) { --cn-rank: var(--cn-${rank}); }`).join('')}
    body .user-red:not(.user-legendary) { text-shadow: 0 1px 2px #0009; }
    @keyframes cn-flow { from { background-position: 0% 50%; } to { background-position: 200% 50%; } }
    @keyframes cn-glow {
      0%,100% { filter: brightness(1.04) saturate(1.1); text-shadow: 0 0 1px #fff3, 0 0 4px #78b4ff24; }
      50% { filter: brightness(1.14) saturate(1.22); text-shadow: 0 0 2px #ffffff47, 0 0 6px #b478ff2e; }
    }
    @supports ((background-clip: text) or (-webkit-background-clip: text)) {
      body .user-admin {
        background-image: linear-gradient(110deg, var(--cn-hq)) !important;
        background-size: 185% 100% !important; background-position: 50% 50%;
        -webkit-background-clip: text !important; background-clip: text !important;
        -webkit-text-fill-color: transparent !important; font-weight: 800 !important;
        animation: cn-shimmer 7s ease-in-out infinite alternate !important;
      }
      @keyframes cn-shimmer {
        0%, 12% { background-position: 0% 50%; }
        88%, 100% { background-position: 100% 50%; }
      }
      body .user-legendary {
        background-image: linear-gradient(90deg, var(--cn-spectrum)) !important;
        background-size: 200% 100% !important; background-repeat: repeat-x !important;
        -webkit-background-clip: text !important; background-clip: text !important;
        font-weight: 800 !important;
        animation: cn-flow 4.6s linear infinite, cn-glow 2.4s ease-in-out infinite !important;
      }
      body .user-legendary, body .user-legendary::first-letter, .user-legendary .legendary-user-first-letter {
        color: transparent !important; -webkit-text-fill-color: transparent !important;
      }
      .user-legendary .legendary-user-first-letter { display: inline !important; float: none !important; }
      body .user-legendary:hover { filter: brightness(1.14) saturate(1.3) !important; text-decoration: none !important; }
      @media (prefers-reduced-motion: reduce) { body .user-admin, body .user-legendary { animation: none !important; } }
      @media (forced-colors: active) {
        body .user-admin, body .user-legendary, .user-legendary .legendary-user-first-letter, body .user-legendary::first-letter {
          color: LinkText !important; -webkit-text-fill-color: currentColor !important; animation: none !important;
        }
      }
    }

    @property --cn-rank { syntax: "<color>"; inherits: true; initial-value: #39ef63; }
    /* Profile signature. Preserve the four activity levels even on a rainbow profile. */
    #pageContent:has(.userbox h1 .user-legendary) { --cn-rank: var(--cn-violet); }
    #pageContent .roundbox:has(> .userbox) {
      background: linear-gradient(112deg, color-mix(in srgb, var(--cn-rank) 9%, var(--cn-box)), var(--cn-box) 65%) !important;
      box-shadow: inset 3px 0 var(--cn-rank);
    }
    #usersRatingGraphPlaceholder .flot-base { filter: brightness(.86); }
    #usersRatingGraphPlaceholder .legend > div { background: var(--cn-box) !important; }
    /* Our graph covers the native one, which keeps its layout and returns if CF changes its data. */
    #usersRatingGraphPlaceholder.cn-off { visibility: hidden; }
    .cn-graph { position: relative; height: 300px; margin-top: -300px; font: 11px/1.5 verdana, arial, sans-serif;
      cursor: crosshair; user-select: none; touch-action: pan-y; }
    .cn-graph[hidden], .cn-tip[hidden] { display: none; }
    .cn-graph svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
    .cn-graph text { fill: var(--cn-sub); }
    .cn-graph .cn-grid { stroke: var(--cn-fg); stroke-opacity: .13; }
    .cn-graph .cn-path { fill: none; stroke-width: 1.8; stroke-linejoin: round; }
    /* A thin outline keeps the line readable on a band of its own color. */
    .cn-graph .cn-case { fill: var(--cn-bg); stroke: var(--cn-bg); stroke-width: 0; }
    .cn-graph .cn-case .cn-path { stroke-width: 4.6; }
    .cn-graph .cn-peak rect { fill: var(--cn-box); stroke: var(--cn-line); }
    .cn-graph .cn-peak text { font-size: 11px; }
    .cn-graph .cn-hint { opacity: 0; transition: opacity .15s; }
    .cn-graph:is(:hover,:focus-visible) .cn-hint { opacity: 1; }
    .cn-graph .cn-drag { fill: var(--cn-link); fill-opacity: .18; }
    .cn-graph .cn-at { stroke: var(--cn-fg); fill: none; }
    .cn-graph .cn-at line { stroke-opacity: .35; }
    .cn-graph .cn-at circle { stroke-width: 2; }
    .cn-tip { position: absolute; z-index: 5; max-width: 270px; padding: 8px 11px; pointer-events: none;
      background: var(--cn-box); color: var(--cn-sub); border: 1px solid var(--cn-line); border-radius: 7px;
      box-shadow: 0 4px 16px #0005; }
    .cn-tip.cn-pinned { pointer-events: auto; cursor: auto; user-select: text; border-color: var(--cn-link); }
    .cn-tip b { font-size: 16px; } .cn-tip i { font-style: normal; font-weight: 700; margin: 0 1px; }
    .cn-tip .cn-lgm { background: linear-gradient(90deg, var(--cn-spectrum)); -webkit-background-clip: text;
      background-clip: text; color: transparent !important; }
    .cn-tip .cn-title { text-transform: capitalize; }
    .cn-tip .cn-round { display: block; margin: 2px 0; font-size: 12px; }
    body > #tooltip { background: var(--cn-box) !important; color: var(--cn-fg) !important;
      border-color: var(--cn-line) !important; opacity: 1 !important; }
    .userActivityRoundBox text { fill: var(--cn-sub) !important; }
    .userActivityRoundBox rect.day { rx: 2px; }
    /* A static spectrum by week for LGMs, with violet as a fallback. */
    @supports (width: calc(sibling-index() * 1px)) {
      #pageContent:has(.userbox h1 .user-legendary) .userActivityRoundBox svg > g > g {
        --cn-rank: oklch(79% .14 calc(15 + sibling-index() * 6.6));
      }
    }
    .userActivityRoundBox rect.day[fill="#ebedf0" i] { fill: var(--cn-empty); }
    .userActivityRoundBox rect.day[fill="#91da9e" i] { fill: color-mix(in srgb, var(--cn-rank) 30%, var(--cn-bg)); }
    .userActivityRoundBox rect.day[fill="#40c463" i] { fill: color-mix(in srgb, var(--cn-rank) 53%, var(--cn-bg)); }
    .userActivityRoundBox rect.day[fill="#30a14e" i] { fill: color-mix(in srgb, var(--cn-rank) 76%, var(--cn-bg)); }
    .userActivityRoundBox rect.day[fill="#216e39" i] { fill: var(--cn-rank); }
    .userActivityRoundBox rect.day:hover { stroke: var(--cn-fg); }

    /* Dark logo fallback is ready while the image decodes, including on mirrors. */
    ${logo} { filter: invert(.9) hue-rotate(180deg); }
    #header img.cn-logo { content: var(--cn-logo); filter: none; opacity: 1; }
    /* The notice flyout owns its display, positioning and open/closed state. */
    #header :is([class*="notification" i], [id*="notification" i]),
    #header .lang-chooser :is([bgcolor],[style*="background" i]) {
      background-color: var(--cn-box) !important; color: var(--cn-sub) !important;
      border-color: var(--cn-line) !important; box-shadow: none !important;
    }
    /* These sit on the page itself. Page color, not transparent, in case one is inside the flyout. */
    #header#header .cn-notice,
    #header#header :is(div, span, td, table, a):has(> .cn-notice):not(.lang-chooser),
    #header#header .lang-chooser :is(td,table,div,span):has(.cn-notice) {
      background-color: var(--cn-bg) !important; color: var(--cn-sub) !important;
      border-color: transparent !important; box-shadow: none !important;
    }
    /* A background on the image itself would be inverted along with it. */
    #header#header#header img { background: none !important; border-color: transparent !important; }
    #header .cn-notice, #header :is(div,span,td,table,a):has(> .cn-notice):not(.lang-chooser) {
      background-image: none !important;
    }
    #header .cn-notice :is(span, b, a) { background: transparent !important; color: inherit !important; }
    #header .cn-notice a, #header a.cn-notice { color: var(--cn-link) !important; }
    #header .cn-notice img { filter: invert(.9) hue-rotate(180deg); }
    #header .cn-icon { filter: url(#cn-key) !important; }
  }`);
  // CF still has about a hundred light colors in popups, hover states, menus and labels. Give each a
  // dark version where it is defined, so none turns up white. Everything else about the rule stays.
  const swatch = document.createElement('canvas').getContext('2d'), repainted = new WeakSet();
  function darkVersion(property, value) {
    swatch.fillStyle = '#010203';
    swatch.fillStyle = value.replace(/var\((--[\w-]+)[^)]*\)/,(_,name) =>
      getComputedStyle(document.documentElement).getPropertyValue(name).trim());
    const hex = swatch.fillStyle;
    if (!isColor(hex) || hex === '#010203') return;  // See-through, or not a plain color.
    const rgb = [1,3,5].map(i => parseInt(hex.slice(i,i+2),16)), low = Math.min(...rgb), range = Math.max(...rgb)-low;
    const y = light(hex), gray = range < 12;
    const hue = gray ? '' : '#' + rgb.map(v => Math.round((v-low)/range*255).toString(16).padStart(2,'0')).join('');
    if (property === 'color') return y > .3 ? '' : gray ? `var(--cn-${y < .03 ? 'fg' : 'sub'})` : `color-mix(in srgb, ${hue} 45%, var(--cn-math))`;
    if (y < (gray ? .2 : .34)) return;               // Solid buttons and dark borders are fine.
    if (property !== 'background-color') return gray ? 'var(--cn-line)' : `color-mix(in srgb, ${hue} 40%, var(--cn-bg))`;
    return gray ? `var(--cn-${y > .97 ? 'box' : y > .6 ? 'band' : 'line'})` : `color-mix(in srgb, ${hue} 15%, var(--cn-bg))`;
  }
  function repaintStyle(style) {
    for (const property of ['background-color','color',...['top','right','bottom','left'].map(side => `border-${side}-color`)]) {
      const value = style.getPropertyValue(property), dark = value && darkVersion(property,value);
      if (dark) style.setProperty(property,dark,style.getPropertyPriority(property));
    }
  }
  function repaint({ownerNode:owner, cssRules}) {
    if (repainted.has(owner) || /--cn-/.test(owner.textContent)) return;
    repainted.add(owner);
    (function walk(rules) {
      for (const {cssRules:inner, selectorText, style} of rules) {
        if (style && !/iframe|PreviewFrame/.test(selectorText)) repaintStyle(style);
        if (inner) walk(inner);
      }
    })(cssRules);
  }
  function repaintAll() {
    if (followSystem && !matchMedia('(prefers-color-scheme: dark)').matches) return;
    for (const sheet of document.styleSheets) try { repaint(sheet); } catch { /* On another site, so not readable. */ }
  }
  // Icons drawn on a solid white square, wherever they turn up. Flags and photos stay as they are.
  const boxed = new Map();
  function checkIcon(img) {
    const {src, naturalWidth:w, naturalHeight:h} = img;
    if (!w || Math.max(w,h) > 48 || !src.includes('/images/') || src.includes('/flags') || img.closest('#header')) return;
    if (!boxed.has(src)) {
      const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
      canvas.width = w+1;  // One empty column. If it reads as white, the browser is hiding canvas data.
      canvas.height = h;
      try {
        ctx.drawImage(img,0,0);
        const d = ctx.getImageData(0,0,w+1,h).data;
        const white = ([x,y]) => { const i = 4*(y*(w+1)+x); return d[i+3] > 200 && Math.min(d[i],d[i+1],d[i+2]) > 235; };
        boxed.set(src,!white([w,0]) && [[0,0],[w-1,0],[0,h-1],[w-1,h-1]].filter(white).length > 2);
      } catch { boxed.set(src,false); /* On another site, so not readable. */ }
    }
    img.classList.toggle('cn-boxed',boxed.get(src));
  }
  document.addEventListener('load',({target}) => {
    if (/^(LINK|STYLE)$/.test(target.nodeName)) repaintAll();
    if (target.nodeName === 'IMG') checkIcon(target);
  },true);
  document.addEventListener('DOMContentLoaded',() => {
    repaintAll();
    [...document.images].forEach(checkIcon);
    // Colors written on single elements, by CF or by the author of a post. Scores have rules above.
    if (!followSystem) for (const el of document.querySelectorAll('body [style*="background" i], body [style*="color" i]:not(.topic-rating,.commentRating,.commentRating *)')) repaintStyle(el.style);
  });

  // Recolor only neutral pixels. Use alpha for antialiasing against the page.
  function recolor(img) {
    if (!img.naturalWidth || img.naturalWidth < 200 || img.naturalHeight < 36) return;
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    try {
      ctx.drawImage(img, 0, 0);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = pixels.data;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i+1], b = d[i+2];
        const hi = Math.max(r, g, b);
        if (hi && Math.min(r, g, b) <= .82 * hi) continue;
        const y = .2126*r + .7152*g + .0722*b;
        d[i+3] *= y > 245 ? 0 : 1 - y/255;
        d[i] = 201; d[i+1] = 209; d[i+2] = 217;
      }
      ctx.putImageData(pixels, 0, 0);
      img.style.setProperty('--cn-logo', `url("${canvas.toDataURL()}")`);
      img.classList.add('cn-logo');
    } catch { /* A cross-origin logo keeps its CSS filter. */ }
  }

  function headerFixes(header) {
    // Turns a dark-on-white picture into its shape alone, in the theme's text color.
    const key = document.createElement('div');
    key.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
      <filter id="cn-key" color-interpolation-filters="sRGB">
        <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -1.2 -1.2 -1.2 3.6 0" result="shape"/>
        <feFlood style="flood-color:var(--cn-fg)"/><feComposite operator="in" in2="shape"/></filter></svg>`;
    document.body.append(key.firstChild);
    const mark = (name, targets) => {
      for (const el of header.querySelectorAll('.' + name)) if (!targets.has(el)) el.classList.remove(name);
      for (const el of targets) el.classList.add(name);
    };
    const fix = () => {
      const notices = new Set(), icons = new Set();
      for (const el of header.querySelectorAll('a, span, div, img, i, button')) {
        const label = [el.id, el.classList.value, el.getAttribute('src'), el.getAttribute('href'),
          el.getAttribute('title'), el.getAttribute('alt')].join(' ').replace(/cn-(icon|notice)/g, '');
        const target = el.closest('a, button') || el;
        if (target.matches('.lang-chooser, .rated-user, a[href*="/profile/"]')) continue;
        const badge = /\/messages?(?:[/?#\s]|$)/i.test(label) ||
          [...el.childNodes].some(n => n.nodeType === 3 && /^(You have\b|Wow\b)/i.test(n.textContent.trim()));
        if (badge && !target.querySelector('.lang-chooser, .rated-user')) notices.add(target);
      }
      mark('cn-notice', notices);
      const lines = [...notices].map(el => el.getBoundingClientRect()).filter(r => r.height && r.height < 40);
      // CF gives the bell no reliable name, and it may be an image or a background. Go by looks:
      // any small picture in the header, except the flags and the envelope beside the message.
      for (const el of header.querySelectorAll('.lang-chooser *')) {
        const back = getComputedStyle(el).backgroundImage;
        if (!el.matches('img, input[type=image]') && !back.includes('url(')) continue;
        if (el.closest('.cn-notice') || el.querySelector('img')) continue;
        if (/flag|\b(?:gb|ru|en)\b|english|русск/i.test([el.getAttribute('src'), back, el.title, el.alt].join(' '))) continue;
        const {width,height,top} = el.getBoundingClientRect(), middle = top + height/2;
        if (lines.some(r => middle > r.top && middle < r.bottom)) continue;
        if (width >= 8 && width <= 40 && height >= 8 && height <= 40) icons.add(el);
      }
      mark('cn-icon', icons);
    };
    const fixLogo = img => {
      if (!img.matches(logo) && (img.naturalWidth < 250 || img.naturalHeight < 40)) return;
      img.classList.remove('cn-logo');
      if (img.complete) recolor(img);
    };
    header.querySelectorAll('img').forEach(fixLogo);
    header.addEventListener('load', e => { if (e.target instanceof HTMLImageElement) { fixLogo(e.target); fix(); } }, true);
    fix();
    new MutationObserver(fix).observe(header, {childList:true, subtree:true, characterData:true,
      attributes:true, attributeFilter:['href','title','alt','src','style']});
    window.addEventListener('load', fix, {once:true});
  }

  // Color positive CF scores by fraction of the column maximum. Ignore ICPC +/− cells.
  function standings(table) {
    const paint = () => {
      const columns = [...table.querySelectorAll('th')].flatMap(th => {
        const max = Number(th.querySelector('span.small, span[title]')?.textContent);
        return max > 0 && th.querySelector('a[href*="/problem/"]') ? [[th.cellIndex, max]] : [];
      });
      if (!columns.length) return;
      for (const tr of table.rows) {
        if (tr.matches('.standingsStatisticsRow')) continue;
        for (const [i, max] of columns) {
          const cell = tr.cells[i]?.querySelector('span:first-of-type');
          if (!cell || !cell.closest('td[problemid]')) continue;
          const points = cell.textContent.trim();
          if (!/^\d+(?:\.\d+)?$/.test(points) || +points <= 0) {
            cell.removeAttribute('data-cn-score');
            continue;
          }
          const f = Math.min(1, points / max);
          const hue = f < .7 ? 5 + 60*f : 47 + 310*(f - .7);
          cell.dataset.cnScore = '';
          cell.style.setProperty('--cn-score', `hsl(${Math.round(hue)} 82% 70%)`);
        }
      }
    };
    paint();
    let frame;
    new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(paint);
    }).observe(table, {childList:true, characterData:true, subtree:true});
  }

  // Rating graph, redrawn as SVG from the data CF already loaded. Colors are CSS variables,
  // so themes apply live. Hover: nearest contest. Click: pin. Drag: zoom. Double-click: reset.
  // [lowest rating, rank, band color, opacity]. Bands look equally bright, so none stands out,
  // and use purer hues than the rank text, so neighbors such as pupil and specialist stay distinct.
  const bands = [[-1e4,'gray','#5f6f7f',.72],[1200,'green','#34b23a',.72],[1400,'cyan','#00b1c9',.72],[1600,'blue','#4b80ff',.72],[1900,'violet','#b25be9',.72],
    [2100,'orange','#f07620',.72],[2300,'orange','#faa300',.72],[2400,'red','#f34d64',.72],[2600,'red','#fd141d',.72],[3000,'lgm','url(#cn-sky)',.6]];
  const bandAt = rating => bands.findLast(([from]) => rating >= from)[1];
  const bandColor = name => name === 'lgm' ? 'url(#cn-sky)' : `var(--cn-${name})`;
  function ratingGraph(box) {
    if (followSystem && !matchMedia('(prefers-color-scheme: dark)').matches) return;
    const page = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    const H = 300, L = 42, R = 8, T = 8, B = 24, DAY = 864e5;
    const host = document.createElement('div');
    host.className = 'cn-graph';
    host.hidden = true;
    host.tabIndex = 0;
    host.setAttribute('role','group');
    host.setAttribute('aria-label','Rating graph. Use the arrow keys to step through contests.');
    host.innerHTML = `<svg></svg><div class="cn-tip" role="status" hidden><b></b> <i></i> <span class="cn-title"></span>
      <a class="cn-round"></a><span class="cn-place"></span> · <a class="cn-date"></a> · <a class="cn-share">Share</a></div>`;
    const svg = host.firstChild, tip = host.lastChild, $ = s => host.querySelector(s);
    let rows = [], unrated = new Set(), full, view, X, Y, at = null, pinned = false, drag = null;

    function draw() {
      const W = host.clientWidth;
      if (!W || !rows.length) return;
      const [x0,x1] = view, wide = W-L-R, tall = H-T-B;
      const shown = rows.filter(r => r[0] >= x0 && r[0] <= x1);
      const ratings = shown.map(r => r[1]);
      const lo = Math.min(...ratings), hi = Math.max(...ratings), room = Math.max(90,.14*(hi-lo));
      X = t => L + wide*(t-x0)/(x1-x0);
      Y = v => T + tall*(hi+room-v)/(hi-lo+2*room);
      const inside = v => Math.max(T,Math.min(H-B,Y(v)));
      const stripes = bands.map(([from,name,fill,tint],i) => ({from,name,fill,tint,
        top:inside(bands[i+1]?.[0] ?? 1e5), end:inside(from)})).filter(s => s.end > s.top);
      const sky = stripes.find(s => s.name === 'lgm');

      let labels = '', last = Infinity;
      for (const s of stripes) {
        if (s.from < 0 || s.end >= H-B || last - s.end < 13) continue;
        labels += `<text x="${L-6}" y="${s.end+4}" text-anchor="end">${s.from}</text>`;
        last = s.end;
      }
      const step = [1,2,3,6,12,24,60].find(m => (x1-x0)/(30.4*DAY*m) < wide/62) || 120;
      const year = new Date(x0).getFullYear(), base = year - year % Math.max(1,step/12);
      for (let m = 0, t; (t = new Date(base,m,1)) <= x1; m += step) {
        if (t < x0) continue;
        const x = X(+t), name = t.getMonth() ? t.toLocaleString('en',{month:'short'}) : t.getFullYear();
        labels += `<path class="cn-grid" d="M${x} ${T}V${H-B}"/><text x="${x}" y="${H-7}" text-anchor="middle">${name}</text>`;
      }
      const line = 'M' + rows.map(r => X(r[0]).toFixed(1) + ' ' + Y(r[1]).toFixed(1)).join('L');
      const size = Math.max(1.5,Math.min(3.6,.5*wide/shown.length));
      const dots = shown.map(r => {
        const free = unrated.has(r[0]);
        return `<circle cx="${X(r[0])}" cy="${Y(r[1])}" r="${free ? Math.max(2.2,size-.6) : size}" style="${free ?
          'fill:var(--cn-box);stroke:var(--cn-sub)' : 'fill:'+bandColor(bandAt(r[1]))}"/>`;
      }).join('');
      const best = rows.reduce((a,b) => b[1] > a[1] ? b : a), [bx,by] = [X(best[0]),Y(best[1])];
      const zoomed = view !== full, band = bandAt(best[1]);
      svg.innerHTML = `<defs>
          <clipPath id="cn-plot"><rect x="${L}" y="${T}" width="${wide}" height="${tall}"/></clipPath>
          <clipPath id="cn-high"><rect x="${L}" y="${T}" width="${wide}" height="${sky ? sky.end-T : 0}"/></clipPath>
          <linearGradient id="cn-sky" gradientUnits="userSpaceOnUse" x1="${L}" x2="${W-R}" y1="0" y2="0">
            ${Array.from({length:13},(_,i) => `<stop offset="${i/12}" style="stop-color:var(--cn-sky-${i})"/>`).join('')}</linearGradient>
          <linearGradient id="cn-rise" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${T}" y2="${H-B}">
            ${stripes.toReversed().map(s => [s.top,s.end].map(y => `<stop offset="${(y-T)/tall}" style="${s === sky ?
              'stop-opacity:0' : 'stop-color:'+bandColor(s.name)}"/>`).join('')).join('')}</linearGradient></defs>
        ${stripes.map(s => `<rect x="${L}" y="${s.top}" width="${wide}" height="${s.end-s.top}"
          style="fill:${s.fill};fill-opacity:${s.tint}"/>`).join('')}
        ${labels}
        <g class="cn-case" clip-path="url(#cn-plot)"><path class="cn-path" d="${line}"/>${shown.map(r =>
          `<circle cx="${X(r[0])}" cy="${Y(r[1])}" r="${size+1.3}"/>`).join('')}</g>
        <g clip-path="url(#cn-plot)"><path class="cn-path" d="${line}" stroke="url(#cn-rise)"/>
          <path class="cn-path" d="${line}" stroke="url(#cn-sky)" clip-path="url(#cn-high)"/></g>
        ${dots}
        ${best[0] < x0 || best[0] > x1 ? '' : `<circle cx="${bx}" cy="${by}" r="${size+1.6}" style="fill:${bandColor(band)};stroke:var(--cn-fg)"/>
          <g class="cn-peak"><rect height="18" rx="5"/><text y="12.5" text-anchor="middle">max <tspan
            style="fill:${band === 'lgm' ? 'var(--cn-fg)' : bandColor(band)};font-weight:700">${best[1]}</tspan></text></g>`}
        <text class="cn-hint" x="${L}" y="-6">${zoomed ? 'Double-click to reset' : 'Drag to zoom · click to pin'}</text>
        <rect class="cn-drag" y="${T}" height="${tall}" width="0"/>
        <g class="cn-at" visibility="hidden"><line y1="${T}" y2="${H-B}"/><circle r="${size+3}"/></g>`;
      const peak = $('.cn-peak');
      if (peak) {
        // Sized to its text, centered over the point and kept inside the plot.
        const w = peak.lastChild.getComputedTextLength()+14, x = Math.max(L+3,Math.min(W-R-3-w,bx-w/2));
        peak.setAttribute('transform',`translate(${x} ${Math.max(T+3,by-size-26)})`);
        peak.firstChild.setAttribute('width',w);
        peak.lastChild.setAttribute('x',w/2);
      }
      point(at);
    }

    function link(el, url, text) {
      el.textContent = text;
      if (/^(https?:\/\/|\/(?!\/))/.test(url)) el.href = url; else el.removeAttribute('href');
    }
    function point(i) {
      const r = rows[i];
      const visible = Boolean(r) && r[0] >= view[0] && r[0] <= view[1];
      at = visible ? i : null;
      if (!visible) pinned = false;
      tip.hidden = !visible;
      tip.classList.toggle('cn-pinned',pinned);
      $('.cn-at').setAttribute('visibility',visible ? 'visible' : 'hidden');
      if (!visible) return;
      const [time,rating,,name,,delta,place,standings,title] = r, x = X(time), y = Y(rating);
      const band = bandAt(rating), free = unrated.has(time);
      $('.cn-at line').setAttribute('transform',`translate(${x})`);
      $('.cn-at circle').setAttribute('transform',`translate(${x} ${y})`);
      $('.cn-tip b').textContent = rating;
      $('.cn-tip b').className = band === 'lgm' ? 'cn-lgm' : '';
      $('.cn-tip b').style.color = band === 'lgm' ? '' : bandColor(band);
      $('.cn-tip i').textContent = free ? 'unrated' : (delta > 0 ? '+' : delta < 0 ? '−' : '') + Math.abs(delta);
      $('.cn-tip i').style.color = `var(--cn-${free || !+delta ? 'sub' : delta > 0 ? 'ok' : 'bad'})`;
      $('.cn-title').textContent = title;
      $('.cn-place').textContent = 'Rank ' + place;
      link($('.cn-round'),standings,name);
      link($('.cn-date'),r[13],new Date(time).toLocaleString('en',{dateStyle:'medium',timeStyle:'short',hourCycle:'h23'}));
      link($('.cn-share'),/^\d+$/.test(r[10]) ? '/bestRatingChanges/'+r[10] : '','Share');
      // Beside the point, in the half of the graph the line is not using there.
      const w = tip.offsetWidth, h = tip.offsetHeight, right = x+14+w <= host.clientWidth;
      tip.style.left = (right ? x+14 : Math.max(0,x-14-w)) + 'px';
      tip.style.top = (y < (H-B)/2 ? H-B-h-6 : T+6) + 'px';
    }
    // Mostly horizontal, with enough vertical weight to separate contests on nearby days.
    function nearest(e) {
      const {left,top} = host.getBoundingClientRect(), x = e.clientX-left, y = e.clientY-top;
      let found = null, least = Infinity;
      rows.forEach((r,i) => {
        if (r[0] < view[0] || r[0] > view[1]) return;
        const d = (X(r[0])-x)**2 + .12*(Y(r[1])-y)**2;
        if (d < least) [found,least] = [i,d];
      });
      return found;
    }
    const timeAt = x => view[0] + (view[1]-view[0])*Math.max(0,Math.min(1,(x-L)/(host.clientWidth-L-R)));
    const inTip = e => pinned && tip.contains(e.target);
    host.addEventListener('pointerdown', e => {
      if (e.button || inTip(e)) return;
      drag = {from:e.clientX - host.getBoundingClientRect().left, wide:false};
      host.setPointerCapture(e.pointerId);
    });
    host.addEventListener('pointermove', e => {
      if (drag) {
        const x = Math.max(L,Math.min(host.clientWidth-R,e.clientX - host.getBoundingClientRect().left));
        drag.to = x;
        drag.wide ||= Math.abs(x-drag.from) > 6;
        if (drag.wide) {
          pinned = false;
          point(null);
          $('.cn-drag').setAttribute('x',Math.min(x,drag.from));
          $('.cn-drag').setAttribute('width',Math.abs(x-drag.from));
        }
      } else if (!pinned) point(nearest(e));
    });
    host.addEventListener('pointerup', e => {
      if (!drag) return;
      const {from,to,wide} = drag;
      drag = null;
      if (!wide) { pinned = !pinned; return point(nearest(e)); }
      let [a,b] = [timeAt(from),timeAt(to)].sort((p,q) => p-q);
      const spare = (45*DAY - (b-a))/2;  // Keep at least 45 days in view.
      if (spare > 0) { a -= spare; b += spare; }
      if (rows.some(r => r[0] >= a && r[0] <= b)) view = [a,b];
      draw();
    });
    host.addEventListener('pointercancel', () => { drag = null; draw(); });
    host.addEventListener('pointerleave', () => { if (!pinned && !drag) point(null); });
    const reset = () => { view = full; pinned = false; at = null; draw(); };
    host.addEventListener('dblclick', e => { if (!inTip(e)) reset(); });
    host.addEventListener('keydown', e => {
      const move = {ArrowLeft:-1,ArrowRight:1}[e.key];
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Escape') return reset();
      if (!move) return;
      e.preventDefault();
      const next = at === null ? rows.findLastIndex(r => r[0] <= view[1]) : at + move;
      if (rows[next] && rows[next][0] >= view[0] && rows[next][0] <= view[1]) { pinned = true; point(next); }
    });

    // Copy plain values by index. Firefox forbids page arrays from calling the script's functions.
    const own = list => Array.from({length:list.length},(_,i) => list[i]);
    function sync() {
      let series = [];
      try {
        series = own(page.jQuery(box).data('plot').getData()).map(s => ({label:s.label,data:own(s.data).map(own)}));
      } catch { /* Not plotted yet. */ }
      const named = series.filter(s => s.label && s.data.length);
      const usable = named.length === 1 && named[0].data.every(r => r.length > 8 && r[0] > 0 && Number.isFinite(r[1]));
      host.hidden = !usable;
      box.classList.toggle('cn-off',usable);
      if (!usable) return;
      rows = named[0].data.sort((a,b) => a[0]-b[0]);
      // "All" adds a second series with the unrated contests, marked by contest -1.
      unrated = new Set(series.filter(s => !s.label).flatMap(s => s.data.filter(r => r[2] === -1).map(r => r[0])));
      const first = rows[0][0], end = rows.at(-1)[0], pad = Math.max(15*DAY,.012*(end-first));
      view = full = [first-pad,end+pad];
      draw();
    }
    box.after(host);
    new MutationObserver(sync).observe(box,{childList:true});
    new ResizeObserver(draw).observe(host);
    sync();
  }

  // Only validated handles and hex colors are interpolated into CSS.
  const isHandle = s => /^[a-z0-9_.-]{1,64}$/i.test(s);
  const initialTime = {a:'#66efc1', b:'#73bfff', hotA:'#ffce64', hotB:'#ff637d', minutes:30};
  const initialName = {a:'#72dffc', b:'#db98ff', flow:true};
  let clock = GM_getValue('clock', initialTime);
  let names = new Map(GM_getValue('handles', []));
  const contestPage = /^\/(?:group\/[^/]+\/)?(?:contest|gym)\/\d+(?:\/|$)/.test(path);
  const clockSelector = '.countdown, .contest-countdown, #time-left, #contest-time-left, .contest-time-left, #timebox';
  let custom;
  function colors() {
    if (!custom) {
      custom = document.createElement('style');
      (document.head || document.documentElement).append(custom);
    }
    const rules = [];
    for (const [name, c] of names) {
      if (!isHandle(name) || !isColor(c.a) || !isColor(c.b)) continue;
      const p = '/profile/' + name;
      const sel = `a.rated-user:is([href$="${p}" i],[href$="${p}/" i],[href*="${p}?" i],[href*="${p}#" i])`;
      rules.push(`
        body ${sel} {
          filter: none !important;
          background-image: linear-gradient(90deg, ${c.a}, ${c.b}${c.flow ? ', '+c.a : ''}) !important;
          background-size: ${c.flow ? '200%' : '100%'} 100% !important; background-repeat: repeat-x !important;
          -webkit-background-clip: text !important; background-clip: text !important;
          color: transparent !important; -webkit-text-fill-color: transparent !important;
          text-shadow: none !important; animation: ${c.flow ? 'cn-flow 5s linear infinite' : 'none'} !important;
          font-weight: 750 !important;
        }
        body ${sel} .legendary-user-first-letter { -webkit-text-fill-color: transparent !important; }
        @media (prefers-reduced-motion:reduce) { body ${sel} { animation:none !important; } }
      `);
    }
    custom.textContent = `@media screen and (forced-colors:none)${followSystem ? ' and (prefers-color-scheme:dark)' : ''} {
      :root { ${themeCSS(theme)} }
      @supports ((background-clip:text) or (-webkit-background-clip:text)) {
        ${rules.join('')}
        body .cn-clock {
          display:inline-block; font-variant-numeric:tabular-nums; font-weight:750;
          background-image:linear-gradient(90deg,var(--cn-start),var(--cn-end)) !important;
          -webkit-background-clip:text !important; background-clip:text !important;
        }
        body .cn-clock, body .cn-clock * { color:transparent !important; -webkit-text-fill-color:transparent !important; }
      }
    }`;
  }

  function secondsLeft(text) {
    const m = text.trim().match(/^(?:(\d{1,4}):)?([0-5]?\d):([0-5]\d)$/);
    return m ? +(m[1] || 0)*3600 + +m[2]*60 + +m[3] : null;
  }
  function blend(x, y, t) {
    return '#' + [1,3,5].map(i => {
      const channel = color => parseInt(color.slice(i,i+2), 16);
      return Math.round((1-t)*channel(x) + t*channel(y)).toString(16).padStart(2,'0');
    }).join('');
  }
  function timerColors(seconds, c) {
    const t = Math.max(0, Math.min(1, 1 - seconds / (60*c.minutes)));
    return [blend(c.a,c.hotA,t), blend(c.b,c.hotB,t)];
  }
  function paintClocks() {
    for (const el of document.querySelectorAll(clockSelector)) {
      if (el.closest('.problem-statement, .ttypography, .comments')) continue;
      const remaining = secondsLeft(el.textContent);
      // Never replace text, intercept clock updates or touch CF's countdown logic.
      if (remaining === null || el.querySelector(clockSelector)) {
        el.classList.remove('cn-clock');
        continue;
      }
      const [start, end] = timerColors(remaining, clock);
      el.style.setProperty('--cn-start', start);
      el.style.setProperty('--cn-end', end);
      el.classList.add('cn-clock');
    }
  }
  function clocks() {
    if (!contestPage) return;
    let pending = false;
    const watcher = new MutationObserver(() => {
      if (!pending) requestAnimationFrame(() => { pending = false; paintClocks(); });
      pending = true;
    });
    for (const el of document.querySelectorAll(clockSelector)) {
      watcher.observe(el.parentElement || el, {childList:true, subtree:true, characterData:true});
    }
    paintClocks();
    window.addEventListener('load', paintClocks, {once:true});
  }

  // The small dialogs are created on demand. The page gets no menu, buttons or note fields.
  function panel(title, markup) {
    const host = document.createElement('div');
    host.id = 'cn-editor';
    const root = host.attachShadow({mode:'closed'});
    root.innerHTML = `<style>
      dialog { width:min(344px,82vw); background:var(--cn-box); color:var(--cn-fg); color-scheme:dark;
        border:1px solid var(--cn-line); border-radius:14px; padding:20px; font:14px/1.5 system-ui;
        box-shadow:0 16px 64px #0008; }
      dialog::backdrop { background:#0b10175c } dialog:has(#preset)::backdrop { background:transparent }
      h2 { margin:0 0 14px; font-size:17px } p { margin:6px 0 10px; color:var(--cn-sub); font-size:13px }
      label, footer, .line { display:flex; align-items:center; gap:9px; margin-top:10px }
      label > span { flex:1 } footer { margin-top:17px; justify-content:flex-end }
      input, select, button, textarea { background:var(--cn-deep); color:inherit; font:inherit;
        border:1px solid var(--cn-line); border-radius:6px; padding:6px 9px; box-sizing:border-box; min-width:0 }
      textarea { width:100%; resize:vertical } input[type=number] { width:85px }
      button, input[type=color] { cursor:pointer } input[type=color] { padding:1px 3px; width:54px; height:32px }
      button { background:var(--cn-band) } button:hover { border-color:var(--cn-link) }
      button:disabled { opacity:.55; cursor:default } [hidden] { display:none !important }
      button:first-child { margin-right:auto } #save { color:var(--cn-bg); background:var(--cn-link); font-weight:650 }
      #error { margin-top:9px; color:var(--cn-bad); font-size:13px } #error:empty { display:none }
      .preview { font-size:21px; font-weight:800; display:inline-block; font-variant-numeric:tabular-nums;
        background-clip:text; -webkit-background-clip:text; color:transparent }
      .swatches { background:var(--cn-bg); border:1px solid var(--cn-line); border-radius:7px;
        padding:10px; margin-top:12px; display:flex; flex-wrap:wrap; gap:6px 12px; font-weight:700 }
      .swatches .lgm, .swatches .hq { background:linear-gradient(90deg,var(--cn-spectrum)); background-clip:text; color:transparent }
      .swatches .hq { background-image:linear-gradient(110deg,var(--cn-hq)) }
      .line { justify-content:space-between; flex-wrap:wrap }
      input[type=password] { width:100% } summary { color:var(--cn-link); cursor:pointer; margin-top:10px }
    </style><dialog aria-labelledby="heading"><h2 id="heading"></h2>${markup}
      <div id="error" role="alert"></div></dialog>`;
    const $ = id => root.getElementById(id);
    const dialog = root.querySelector('dialog');
    $('heading').textContent = title;
    document.body.append(host);
    dialog.onclose = () => host.remove();
    $('cancel').onclick = () => dialog.close();
    // Stop site shortcuts while typing, without preventing native editing or Escape.
    for (const key of ['keydown','keyup','keypress']) dialog.addEventListener(key, e => e.stopPropagation());
    dialog.showModal();
    return {$, dialog};
  }

  const colorPair = (label,a,b) => `<label><span>${label}</span>
    <input type="color" aria-label="${label}, left" id="${a}"><input type="color" aria-label="${label}, right" id="${b}"></label>`;
  function editColors(handle) {
    if (document.getElementById('cn-editor')) return;
    const timer = !handle;
    const value = timer ? clock : names.get(handle.toLowerCase()) || initialName;
    const {$, dialog} = panel(timer ? 'Contest countdown' : 'Handle gradient', `
      <div class="line"><span class="preview" id="preview"></span>${timer ?
        '<span class="preview" id="middle"></span><span class="preview" id="finish"></span>' : ''}</div>
      ${colorPair(timer ? 'Early' : 'Colors','a','b')}
      ${timer ? colorPair('Final seconds','hotA','hotB') +
        '<label><span>Warm up in the last</span><input id="minutes" type="number" min="1" max="600" required> min</label>' :
        '<label><input type="checkbox" id="flow"> Animate gradient</label>'}
      <footer><button id="reset">${timer?'Defaults':'Use rank'}</button><button id="cancel">Cancel</button><button id="save">Save</button></footer>`);
    for (const [k,v] of Object.entries(value)) {
      if (k === 'flow') $(k).checked = v;
      else $(k).value = v;
    }
    function read() {
      const pair = {a:$('a').value, b:$('b').value};
      return timer ? {...pair,hotA:$('hotA').value,hotB:$('hotB').value,minutes:+$('minutes').value} :
        {...pair,flow:$('flow').checked};
    }
    function preview() {
      const c = read();
      const show = (id,text,pair) => {
        $(id).textContent = text;
        $(id).style.backgroundImage = 'linear-gradient(90deg,' + pair.join(',') + ')';
      };
      if (!timer) return show('preview',handle,[c.a,c.b]);
      const minutes = $('minutes').validity.valid ? c.minutes : initialTime.minutes;
      const two = n => String(n).padStart(2,'0');
      const format = t => Math.floor(t/3600) + ':' + two(Math.floor(t/60)%60) + ':' + two(t%60);
      show('preview',format(60*minutes),[c.a,c.b]);
      show('middle',format(30*minutes),[blend(c.a,c.hotA,.5),blend(c.b,c.hotB,.5)]);
      show('finish','0:00:00',[c.hotA,c.hotB]);
    }
    dialog.oninput = preview;
    preview();
    function apply(reset) {
      if (timer) {
        if (!reset && !$('minutes').reportValidity()) return;
        clock = reset ? initialTime : read();
        GM_setValue('clock', clock);
        if (contestPage) paintClocks();
      } else {
        names = new Map(GM_getValue('handles', []));
        if (reset) names.delete(handle.toLowerCase());
        else names.set(handle.toLowerCase(),read());
        GM_setValue('handles',[...names]);
        colors();
      }
      dialog.close();
    }
    $('save').onclick = () => apply(false);
    $('reset').onclick = () => apply(true);
  }

  function editTheme() {
    if (document.getElementById('cn-editor')) return;
    const {$,dialog} = panel('CF Night · Theme', `
      <label><span>Palette</span><select id="preset">
        ${Object.keys(themes).map(name => `<option>${name}</option>`).join('')}
        <option>Custom</option></select></label>
      <label><span>Background</span><input id="bg" type="color"></label>
      <div class="swatches" aria-label="Rank colors">
        ${['Newbie','Pupil','Specialist','Expert','CM','Master','GM','IGM'].map((name,i) =>
          `<span style="color:var(--cn-${ranks[Math.min(7,i+1)]})">${name}</span>`).join('')}
        <span class="lgm">LGM</span><span class="hq">Headquarters</span>
      </div>
      <p><b style="color:var(--cn-title)">Standings</b> · <b style="color:var(--cn-ok)">Accepted</b> · <b style="color:var(--cn-bad)">Wrong answer</b>
        · <u style="color:var(--cn-link)">Tutorial</u></p>
      <p id="actual"></p>
      <footer><button id="reset">Reset</button><button id="cancel">Cancel</button><button id="save">Save</button></footer>`);
    const preview = document.createElement('style');
    document.head.append(preview);
    dialog.addEventListener('close', () => preview.remove());
    function show(value) {
      $('bg').value = value;
      $('preset').value = Object.keys(themes).find(k => themes[k][0] === value) || 'Custom';
      preview.textContent = `@media screen${followSystem ? ' and (prefers-color-scheme:dark)' : ''} { :root:root { ${themeCSS(value)} } }`;
      const actual = palette(value).bg;
      $('actual').textContent = actual === value ? `${actual} · Text and panels adjust automatically.`
        : `Darkened to ${actual} for contrast.`;
    }
    show(isColor(theme) ? theme : themes.Abyss[0]);
    $('preset').onchange = () => {
      if ($('preset').value === 'Custom') $('bg').focus();
      else show(themes[$('preset').value][0]);
    };
    $('bg').oninput = () => show($('bg').value);
    $('reset').onclick = () => show(themes.Abyss[0]);
    $('save').onclick = () => {
      theme = $('bg').value;
      GM_setValue('theme',theme);
      colors();
      dialog.close();
    };
  }


  function colorControls() {
    colors();
    clocks();
    GM_registerMenuCommand('Theme…', editTheme);
    const profile = path.match(/^\/profile\/([a-z0-9_.-]+)$/i)?.[1];
    if (profile) GM_registerMenuCommand('Handle colors · ' + profile, () => editColors(profile));
    GM_registerMenuCommand('Countdown colors…', () => editColors(null));
    document.addEventListener('click', e => {
      if (!e.isTrusted || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
      const link = e.target.closest('a.rated-user[href*="/profile/"]');
      const name = link?.pathname.match(/^\/profile\/([a-z0-9_.-]+)\/?$/i)?.[1];
      if (!name && !e.target.closest('.cn-clock')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      editColors(name || null);
    }, true);
  }

  // Only exact, single-problem routes are eligible. Never infer the original task of a Gym.
  function problemAt(url) {
    const gymOrRound = url.match(/^\/(contest|gym)\/([1-9]\d{0,9})\/problem\/([A-Za-z]\d{0,2})$/);
    const set = url.match(/^\/problemset\/problem\/([1-9]\d{0,9})\/([A-Za-z]\d{0,2})$/);
    if (set) return {mode:'practice',contest:+set[1],index:set[2].toUpperCase()};
    if (!gymOrRound) return null;
    const [,kind,id,letter] = gymOrRound;
    return {mode:kind === 'gym' ? 'mashup' : 'auto',contest:+id,index:letter.toUpperCase()};
  }

  // Only the contest's own status table can identify participation. A clock by
  // itself is also visible to spectators. The separate virtual signup box is an ad.
  function noteMode(problem) {
    if (problem.mode !== 'auto') return problem.mode;
    const phase = document.querySelector('#sidebar .rtable .contest-state-phase');
    const table = phase?.closest('table');
    if (!table) return 'auto';
    const link = table.querySelector('th a[href*="/contest/"]');
    if (link && !new RegExp(`^/contest/${problem.contest}/?$`).test(link.pathname)) return 'auto';
    const labels = [...table.querySelectorAll('td, [class*="contest-state-"], .countdown')]
      .filter(el => el.getClientRects().length && !el.closest('form, button'))
      .flatMap(td => (td.innerText || '').split('\n').map(s => s.trim().replace(/\s+/g,' ')));
    const has = re => labels.some(s => re.test(s));
    if (has(/^(practice|практика)$/i)) return 'practice';
    if (has(/^(finished|before contest|contest (?:is )?over|ended|spectator|observer|manager|до начала|заверш[её]н[оа]?|наблюдатель|зритель)$/i)) return 'auto';
    const virtual = has(/^(?:virtual(?: (?:contest(?: (?:is )?running)?|participant|participation|contestant))?|виртуальн(?:ое участие|ый участник|ый контест))$/i);
    const live = has(/^(?:contestant|participant|out of competition|unofficial (?:participant|contestant)|участник|вне конкурса)$/i);
    const running = has(/^(?:(?:virtual )?contest (?:is )?running|running|ид[её]т (?:соревнование|контест)|(?:соревнование|контест) ид[её]т)$/i);
    const remaining = labels.map(secondsLeft).find(s => s !== null);
    if (remaining === 0 || (!running && remaining === undefined)) return 'auto';
    if (virtual) return 'start-vc';
    return live ? 'start-live' : 'auto';
  }

  // gitgud learns a mashup's Gym number only at its first report, usually after the contest.
  // Until then, the name gitgud gave the contest, in the sidebar, says which mashup it is.
  function mashupId(contest) {
    for (const link of document.querySelectorAll('#sidebar a[href*="/gym/"]')) {
      const name = /^gitgud ([0-9a-f]{16})$/.exec(link.textContent.trim());
      if (name && link.pathname.replace(/\/+$/,'') === `/gym/${contest}`) return name[1];
    }
    return null;
  }

  // Copy a fixed prefix, never shell commands containing the user's note or page text.
  function commandFor({mode, contest, index}) {
    if (mode === 'practice') return 'gitgud note';
    const local = mode === 'mashup' && mashupId(contest);
    if (local) return `gitgud mashup --id ${local} note ${index}`;
    return `gitgud ${mode === 'auto' ? 'vc' : mode.replace(/^start-/, '')} note ${contest} ${index}`;
  }
  function toast(text) {
    const msg = document.createElement('div');
    msg.setAttribute('role','status');
    msg.textContent = text;
    msg.style.cssText = 'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:2147483647;' +
      'background:var(--cn-box);color:var(--cn-fg);border:1px solid var(--cn-line);padding:8px 14px;border-radius:8px;' +
      'font:14px system-ui;box-shadow:0 4px 18px #0005;pointer-events:none';
    document.body.append(msg);
    setTimeout(() => msg.remove(),2400);
  }

  function localRequest(code, payload) {
    const match = /^night\.(2\d{4}|3[01]\d{3})\.([0-9a-f]{64})$/.exec(code);
    if (!match) throw Error('Paste the private code printed by cf-night-notes.py install.');
    const url = `http://127.0.0.1:${match[1]}/cf-night/v1/note`;
    const uncertain = 'No confirmation. Check gitgud before retrying and run the helper with status.';
    return new Promise((resolve,reject) => {
      const fail = () => reject(Error(uncertain));
      GM_xmlhttpRequest({method:'POST', url, anonymous:true, redirect:'error', timeout:12000,
        headers:{'Content-Type':'application/json','X-CF-Night-Key':match[2]}, data:JSON.stringify(payload),
        ontimeout:fail, onerror:fail, onabort:fail,
        onload:res => {
          if (res.finalUrl && res.finalUrl !== url) return fail();
          let data;
          try { data = JSON.parse(res.responseText); } catch { return fail(); }
          if (res.status === 200 && data?.ok && (payload.ping ||
              ['practice','vc','live','mashup'].includes(data.mode))) resolve(data);
          else reject(Error(data?.error || uncertain));
        }
      });
    });
  }

  function editNote(problem, live) {
    if (document.getElementById('cn-editor')) return;
    const {contest,index,mode} = problem;
    const savedCode = GM_getValue('notes-pairing','');
    const title = mode === 'mashup' ? `Gym ${contest} · ${index}` : `${contest}${index}`;
    const {$,dialog} = panel('gitgud · ' + title, `
      <textarea id="text" maxlength="4000" rows="3" aria-label="Note" placeholder="What’s your current idea?" autofocus></textarea>
      <div class="line">
        <select id="mode" aria-label="Save to">
          ${mode === 'mashup' ? '<option value="mashup">Mashup</option>' : `
          <option value="auto">Auto · open session</option>
          <option value="start-vc">VC · start or resume</option>
          <option value="start-live">Live · start or resume</option>
          <option value="practice">Practice</option>
          <option value="vc">VC · upsolve</option>
          <option value="live">Live · upsolve</option>`}
        </select>
        <input id="confidence" type="number" aria-label="Confidence out of 100" placeholder="0–100%" min="0" max="100" step="1">
      </div>
      <details id="pair"><summary>${savedCode?'Change pairing':'Pair with gitgud'}</summary>
        <p>Run cf-night-notes.py install once and paste the private code below.</p>
        <input type="password" autocomplete="off" id="code" aria-label="Pairing code" placeholder="night.…">
      </details>
      <footer><button id="copy">Copy CLI</button><button id="cancel">Cancel</button><button id="save">Save</button></footer>
      <p style="margin-bottom:0">Ctrl+Enter saves. Confidence is optional.</p>`);
    $('pair').open = !savedCode;
    $('mode').value = live ? 'start-live' : noteMode(problem);
    $('text').focus();
    function label() {
      const prefix = commandFor({...problem,mode:$('mode').value});
      $('copy').title = 'Copy just the command prefix · ' + prefix;
      $('copy').textContent = $('mode').value === 'auto' ? 'Copy VC CLI' : 'Copy CLI';
    }
    $('mode').onchange = label;
    label();
    $('copy').onclick = e => {
      if (!e.isTrusted) return;
      const cmd = commandFor({...problem,mode:$('mode').value});
      GM_setClipboard(cmd,'text');
      $('copy').textContent = 'Copied';
    };
    dialog.oncancel = e => { if ($('save').disabled) e.preventDefault(); };
    async function submit() {
      if ($('save').disabled || !$('confidence').reportValidity()) return;
      $('error').textContent = '';
      const text = $('text').value.trim();
      const code = $('code').value.trim() || savedCode;
      if (!text) { $('error').textContent = 'Enter a note first.'; $('text').focus(); return; }
      if (!code) { $('pair').open = true; $('code').focus(); $('error').textContent = 'Pair once to save notes here.'; return; }
      const selected = $('mode').value;
      const confidence = $('confidence').value === '' ? null : +$('confidence').value;
      const fields = ['save','cancel','copy','code','text','confidence','mode'];
      for (const field of fields) $(field).disabled = true;
      $('save').textContent = 'Saving…';
      try {
        if (code !== savedCode) {
          await localRequest(code, {ping:true});
          GM_setValue('notes-pairing',code);
        }
        const local = selected === 'mashup' && mashupId(contest);
        const reply = await localRequest(code,{mode:selected, contest, index, text, confidence, ...(local && {mashup:local})});
        dialog.close();
        toast(`Saved · ${reply.mode} · ${title}${confidence === null ? '' : ' · '+confidence+'%'}`);
      } catch (error) {
        $('error').textContent = error.message;
        for (const field of fields) $(field).disabled = false;
        $('save').textContent = 'Save';
      }
    }
    $('save').onclick = e => { if (e.isTrusted) submit(); };
    dialog.addEventListener('keydown', e => {
      if (e.isTrusted && !e.repeat && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        submit();
      }
    });
  }
  function shortcuts() {
    const problem = problemAt(path);
    if (!problem) return;
    GM_registerMenuCommand('gitgud note · Alt+N', () => editNote(problem,false));
    document.addEventListener('keydown', e => {
      if (!e.isTrusted || e.defaultPrevented || e.repeat || e.isComposing || e.code !== 'KeyN' ||
          !e.altKey || e.ctrlKey || e.metaKey || e.target.isContentEditable ||
          e.target.closest('input, textarea, select, [role=textbox], .ace_editor, .monaco-editor, #cn-editor')) return;
      if (e.shiftKey && problem.mode === 'mashup') return;
      e.preventDefault();
      editNote(problem,e.shiftKey);
    });
  }

  function start() {
    const header = document.querySelector('#header');
    if (header) headerFixes(header);
    document.querySelectorAll('table.standings').forEach(standings);
    const graph = document.getElementById('usersRatingGraphPlaceholder');
    if (graph) ratingGraph(graph);
    colorControls();
    shortcuts();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once:true});
  else start();
})();

