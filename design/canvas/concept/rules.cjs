// The rules of the "New UI concept". Each comes from an audit of the screens against the interface skills that come with
// Branchy (impeccable, better-interface and its field skills, emil-design-eng), made on 11 December 2026. The ids (C, T, M)
// are those of the audits; the board ConceptRules.dc.html says each in plain words, and what was left out.
// A rule changes craft only: sizes, colours, strokes, radii, states, movement. No layout, no words, no new control.
const STROKE = 1.5; // how thick an icon's line is drawn, in pixels on the screen
const tag = /<[a-zA-Z][^<>]*>/g;
const block = /<[a-zA-Z][^<>]*>|[^{}<>\n]*\{[^{}]*\}/g;
const each = (re, test, fn) => ({ re, to: (m) => (test.test(m) ? fn(m) : m) });
module.exports = {
  // T1/C5: the quietest text passes 4.5:1 on every surface it stands on (was #7d7f87: 4.17 on a line under the pointer)
  tok: { t4: '#85878f' },
  shared: [
    ['.b.bad{color:$red}', '.b.bad{color:#f27f7f}', 1], // C14/T8: red words use the red made for words
    ['.b.bad:hover{background:$rtint;color:$red}', '.b.bad:hover{background:$rtint;color:#f27f7f}', 1],
    ['.b.main:hover{background:#ffffff;color:$ground}', '.b.main:hover{background:$t2;color:$ground}', 1], // C20: a hover that can be seen
    ['.row:hover{background:$lift}', '.row:hover{background:$pick}', 1], // T3/C8: a line under the pointer lights up, also inside a pop-up
    ['.scroll{scrollbar-width:thin;scrollbar-color:$frame transparent}', '.scroll{scrollbar-width:thin;scrollbar-color:$frame transparent;overscroll-behavior:contain}', 1], // C22
    ['border-radius:4px;font-size:11px;font-weight:500;line-height:1;white-space:nowrap}', 'border-radius:4px;font-size:12px;font-weight:500;line-height:1;white-space:nowrap}', 1], // T2: the words that call him
    ['font:500 11px/1.45 $font', 'font:500 12px/1.4 $font', 1], // T2: tooltips
    ['@keyframes t3dlg{from{opacity:0;transform:scale(.96)}}', '@keyframes t3dlg{from{opacity:0;transform:scale(.98)}}', 1], // M9: a dialog comes from 98%
    ['animation:t3gonea .24s $out both}', 'animation:t3gonea .15s $out both}', 1], // M8: the old step leaves faster than the new one comes
    ['.field:focus{border-color:$strong}', '.field:focus{border-color:$t4}', 1], // C10/T9: a field in focus shows it
    ['transition:background-color .1s ease,color .1s ease}', 'transition:background-color .1s ease,color .1s ease,transform .16s $out}', 1], // M3: a line of a menu answers a press
    ['[data-tip]:focus-visible::after{opacity:1}', '', 1] // M5, written again below
  ],
  sharedMore: [
    '::selection{background:$strong;color:$t1}', // C9: selected text in the program's own grey
    '.opt:active{transform:scale(.98)}', '.opt.in:active,.opt[aria-disabled="true"]:active{transform:none}', // M3
    '.b[aria-disabled="true"]:active,.b.off:active{transform:none}', // M7: a switched-off button does not give way
    '[data-tip]:focus-visible::after{opacity:1;transform:translateX(-50%) scale(1);transition-duration:0s}', // M5: with the keyboard a tooltip stands at once, full size
    '[data-tip].tr:focus-visible::after{transform:translateY(-50%) scale(1)}',
    '[data-tip].tl:focus-visible::after{transform:scale(1)}'
  ].join('\n'),
  patterns: [
    // C1/T6: the half-pixel sizes go. 10.5 becomes 11, 11.5 becomes 12; 12.5 becomes 12 where it is quiet text or code, 13 where it is read
    { id: 'size-10.5', shared: true, re: /(font-size: ?)10\.5px/g, to: '$111px' },
    { id: 'size-11.5', shared: true, re: /(font-size: ?|font: ?500 )11\.5px/g, to: '$112px' },
    { id: 'size-12.5', shared: true, ...each(block, /font-size: ?12\.5px/, (m) => {
      const code = /\bmono\b/.test(m); const quiet = /color: ?\$t[34]\b/.test(m); const read = /color: ?\$t1\b|line-height: 21px/.test(m);
      return m.replace(/(font-size: ?)12\.5px/g, '$1' + ((code && !read) || quiet ? '12px' : '13px'));
    }) },
    { id: 'size-12.5-logic', re: /'12\.5px'/g, to: "'12px'" },
    // C2: an icon's line is as thick as the text beside it, and one icon size has one stroke
    { id: 'icon-stroke', ...each(tag, /^<svg [^>]*viewBox="0 0 24 24"[^>]*fill="none"[^>]*stroke-width="[\d.]+"/, (m) => {
      const w = m.match(/ width="(\d+)"/); const s = m.match(/stroke-width="([\d.]+)"/);
      if (!w || Number(w[1]) > 16 || Number(w[1]) < 9) return m;
      const now = Number(s[1]) * Number(w[1]) / 24;
      return now >= STROKE ? m : m.replace(s[0], 'stroke-width="' + String(Math.round(STROKE * 2400 / Number(w[1])) / 100) + '"');
    }) },
    // C3/T5: one set of colours for every switch
    { id: 'switch-track', re: /'\$t2' : '\$frame'/g, to: "'$t1' : '$strong'" },
    { id: 'switch-knob', re: /'\$ground' : '\$t4'/g, to: "'$ground' : '$t2'" },
    // C6: the rule above Delete in a menu can be seen
    { id: 'menu-rule', re: /height: 1px; margin: 4px 0; background: \$hair/g, to: 'height: 1px; margin: 4px 0; background: $frame' },
    // C7: a menu is as round as its lines ask for (6 + 4)
    { id: 'menu-radius', re: /padding: 4px; border: 1px solid \$frame; border-radius: 8px/g, to: 'padding: 4px; border: 1px solid $frame; border-radius: 10px' },
    // T3: a message under the pointer, and the line whose menu is open
    { id: 'msg-hover', re: /\.msg:hover\{background:\$lift\}/g, to: '.msg:hover{background:$pick}' },
    { id: 'row-open', re: /'\$lift' : 'transparent'/g, to: "'$pick' : 'transparent'" },
    // C11: a menu's icon follows its line (lighter under the pointer, red in a red line)
    { id: 'menu-icon', ...each(/class="opt"[^>]*><svg[^>]*>/g, /stroke="\$t3"/, (m) => m.replace('stroke="$t3"', 'stroke="currentColor"').replace('style="flex: none"', 'style="flex: none; opacity: .75"')) },
    // C12: two shadows, one for pop-ups and one for dialogs
    { id: 'shadow-pop', re: /0 16px 40px rgba\(0,0,0,\.55\)/g, to: '0 12px 32px rgba(0,0,0,.55)' },
    { id: 'shadow-dialog', files: ['T3Rail', 'T3Settings'], re: /0 30px 80px rgba\(0,0,0,\.6\)/g, to: '0 24px 64px rgba(0,0,0,.7)' },
    // C13/T11: one box for every question that asks before something goes
    { id: 'ask-padding', ...each(tag, /role="alertdialog"/, (m) => m.replace(/padding: (20px|18px 16px 14px 20px|16px 12px 12px 16px)(?=[;"])/, 'padding: 18px 18px 12px')) },
    // C15: Market's one-line fields are the field every other screen has
    { id: 'market-field', files: ['T3Market'], re: /height: 34px; padding: 0 10px; border: 1px solid \$frame; border-radius: 8px; background: \$ground/g, to: 'height: 32px; padding: 0 10px; border: 1px solid $frame; border-radius: 6px; background: $ground' },
    // C16: a button that begins with an icon has 2px less room on that side
    { id: 'button-icon', re: /<(?:button|a) class="b(?: line)?"[^<>]*>(?=<svg)/g, to: (m) => (/padding/.test(m) ? m : / style="/.test(m) ? m.replace(' style="', ' style="padding: 0 10px 0 8px; ') : m.replace(/>$/, ' style="padding: 0 10px 0 8px">')) },
    // C17: the box he writes in is as round in a conversation as on Home
    { id: 'composer-radius', files: ['T3Term', 'T3Work'], re: /(class="box" style="position: relative; border: 1px solid \$frame; border-radius: )10px(; background: \$lift")/g, to: '$112px$2' },
    // M2: a list that opens because he typed "/" or "@" stands there at once
    { id: 'typed-list', re: /class="pop scroll" role="listbox"/g, to: 'class="scroll" role="listbox"' }
  ],
  local: {
    T3Rail: [
      ['height: 26px; margin-top: 18px; padding: 0 2px 0 8px', 'height: 26px; margin-top: 16px; padding: 0 2px 0 8px', 1], // T17: one gap above the heads of the left side
      ['height: 26px; margin-top: 14px; padding: 0 2px 0 8px', 'height: 26px; margin-top: 16px; padding: 0 2px 0 8px', 1],
      ["bg: ask.dead ? '$pick' : '$red', fg: ask.dead ? '$t4' : '$t1'", "bg: ask.dead ? '$pick' : '$rtint', fg: ask.dead ? '$t4' : '#f27f7f'", 1] // C4/T4: white on red read 3.27:1
    ],
    T3Home: [
      ['line-height: 1.1; letter-spacing: 0; color: $t1; text-wrap: balance">{{hello}}', 'line-height: 1.1; letter-spacing: -0.01em; color: $t1; text-wrap: balance">{{hello}}', 1], // T19
      ["op: on ? '1' : '.5'", "op: on ? '1' : '.6'", 1] // C19/T16: a switched-off schedule can still be read
    ]
  },
  skip: ['T3From', 'T3Check'],
  today: { pieces: ['Main', 'T3Home', 'T3Rail', 'T3Face', 'T3Models', 'T3Terms', 'T3Term', 'T3Viewer', 'T3Changes', 'T3Group', 'T3Work', 'T3Person', 'T3Market', 'T3Board', 'T3Settings', 'T3Look'] },
  rulesBoard: { w: 1440, h: 1560 },
  pageNote: 'Every picture of "Third look" once more, built from the same sources with the rules of the interface skills applied. At the left of each row stands the picture as it is today. Nothing in the program is changed by this page. Press Play on a screen before you click in it.'
};
