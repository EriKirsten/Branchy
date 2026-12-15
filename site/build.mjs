// Writes the website's pages, one per language, from site/src/words.mjs:
//   node site/build.mjs      ->  site/index.html (English), site/de/index.html, site/pt/index.html
// The pages are plain files: nothing runs on the server. Change a word in words.mjs, the page's shape here.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { repo, words } from './src/words.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const LANGS = ['en', 'de', 'pt']
const SITE = 'https://branchy.net'
const folderOf = (lang) => (lang === 'en' ? '' : lang + '/')
/** What stands in a page as text, never as markup. */
const t = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const arrow = '<svg viewBox="0 0 64 12" aria-hidden="true"><path d="M2 6h58M54 1.5 60 6l-6 4.5" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>'
const both = '<svg viewBox="0 0 128 12" aria-hidden="true"><path d="M4 6h120M10 1.5 4 6l6 4.5M118 1.5 124 6l-6 4.5" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>'
const PICTURES = ['term.jpg', 'groups.jpg', 'studio.jpg']
const CLONE = 'git clone ' + repo + '.git ~/Projects/branchy'
const BUILD = String.raw`cd \\wsl.localhost\Ubuntu\home\you\Projects\branchy
powershell -ExecutionPolicy Bypass -File scripts\build-desktop.ps1 -Flavor branchy -Run`

function page(lang) {
  const w = words[lang]
  const up = lang === 'en' ? '' : '../'
  const picker = LANGS.map((l) => `<a href="${up}${folderOf(l)}"${l === lang ? ' aria-current="true"' : ''} lang="${l}" title="${t(words[l].name)}">${l.toUpperCase()}</a>`).join('')
  const alternates = LANGS.map((l) => `  <link rel="alternate" hreflang="${l}" href="${SITE}/${folderOf(l)}">`).join('\n')
  return `<!doctype html>
<!-- Written by site/build.mjs from site/src/words.mjs: change it there. -->
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${t(w.title)}</title>
  <meta name="description" content="${t(w.desc)}">
  <link rel="canonical" href="${SITE}/${folderOf(lang)}">
${alternates}
  <meta property="og:title" content="${t(w.title)}">
  <meta property="og:description" content="${t(w.desc)}">
  <meta property="og:image" content="${SITE}/img/work.jpg">
  <link rel="icon" href="${up}img/branchy-icon.png">
  <link rel="stylesheet" href="${up}site.css">
</head>
<body>
  <header class="bar">
    <div class="wrap">
      <a class="name" href="./"><img src="${up}img/branchy-icon.png" alt="">Branchy</a>
      <nav>
        <span class="langs">${picker}</span>
        <a href="${repo}">GitHub</a>
      </nav>
    </div>
  </header>

  <main>
    <section class="wrap first">
      <p class="over">${t(w.kicker)}</p>
      <h1>${t(w.h1)}</h1>
      <p class="lead">${t(w.lead)}</p>

      <div class="paste">
        <header><span>${t(w.pasteHead)}</span><button class="copy" type="button" data-copy="prompt" data-done="${t(w.copied)}">${t(w.copy)}</button></header>
        <pre id="prompt">${t(w.prompt)}</pre>
        <footer>${t(w.pasteFoot)}</footer>
      </div>

      <figure class="shot">
        <img src="${up}img/work.jpg" width="2000" height="1088" alt="${t(w.shotAlt)}">
        <figcaption>${t(w.shot)}</figcaption>
      </figure>
    </section>

    <section class="wrap">
      <p class="over">${t(w.placesOver)}</p>
      <h2>${t(w.placesH)}</h2>
${w.places.map(([name, text, alt], i) => `      <div class="place">
        <div><span class="num">0${i + 1}</span><h3>${t(name)}</h3><p>${t(text)}</p></div>
        <figure class="shot"><img src="${up}img/${PICTURES[i]}" width="2000" height="1088" loading="lazy" alt="${t(alt)}"></figure>
      </div>`).join('\n')}
    </section>

    <section class="wrap">
      <p class="over">${t(w.yoursOver)}</p>
      <h2>${t(w.yoursH)}</h2>
      <p class="sub">${t(w.yoursSub)}</p>
      <div class="plan">
        <div class="yours">
          <span>${t(w.planYours)}</span>
          <div class="part"><b>${t(w.screens[0])}</b><small>${t(w.screens[1])}</small><code>React · TypeScript</code></div>
          <div class="way">${arrow}</div>
          <div class="part lit"><b>${t(w.node[0])}</b><small>${t(w.node[1])}</small><code>C# · ASP.NET Core · SQLite</code></div>
        </div>
        <div class="way wide">${t(w.way)}${both}</div>
        <div class="theirs">
          <span>${t(w.planShared)}</span>
          <div class="part"><b>${t(w.hub[0])}</b><small>${t(w.hub[1])}</small><code>C# · ASP.NET Core · SQLite</code></div>
        </div>
      </div>
      <div class="facts">
${w.facts.map(([head, text]) => `        <div><b>${t(head)}</b>${t(text)}</div>`).join('\n')}
      </div>
    </section>

    <section class="wrap">
      <p class="over">${t(w.todayOver)}</p>
      <h2>${t(w.todayH)}</h2>
      <div class="two">
        <div><h4><i></i>${t(w.worksH)}</h4><ul>${w.works.map((x) => `<li>${t(x)}</li>`).join('')}</ul></div>
        <div><h4><i class="no"></i>${t(w.notH)}</h4><ul>${w.nots.map((x) => `<li>${t(x)}</li>`).join('')}</ul></div>
      </div>
    </section>

    <section class="wrap">
      <p class="over">${t(w.openOver)}</p>
      <h2>${t(w.openH)}</h2>
      <div class="said">
${w.open.map((x) => `        <p>${t(x)}</p>`).join('\n')}
      </div>
      <p class="row"><a class="btn main" href="${repo}">${t(w.getCode)}</a><a class="btn" href="${repo}/blob/main/AGENTS.md">${t(w.rules)}</a></p>
      <p class="figures">${w.figures.map((x) => `<span>${t(x)}</span>`).join('')}</p>
    </section>

    <section class="wrap">
      <p class="over">${t(w.handOver)}</p>
      <h2>${t(w.handH)}</h2>
      <p class="needs">${w.needs.map((x) => `<span>${t(x)}</span>`).join('')}</p>
      <ol class="steps">
        <li>${t(w.steps[0])}<pre class="code">${t(CLONE)}</pre></li>
        <li>${t(w.steps[1])}<pre class="code">${t(BUILD)}</pre></li>
        <li>${t(w.steps[2])}</li>
      </ol>
      <p class="note">${t(w.handNote)}</p>
    </section>
  </main>

  <footer class="end">
    <div class="wrap">
      <a href="https://erichkirsten.com">${t(w.made)}</a>
      <a href="https://erichkirsten.com/blog">${t(w.blog)}</a>
      <a href="${repo}/blob/main/LICENSE">${t(w.licence)}</a>
      <span class="langs">${picker}</span>
    </div>
  </footer>

  <script src="${up}site.js"></script>
</body>
</html>
`
}

for (const lang of LANGS) {
  const to = join(here, folderOf(lang), 'index.html')
  mkdirSync(dirname(to), { recursive: true })
  writeFileSync(to, page(lang))
  console.log('wrote', to)
}
