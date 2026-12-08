const feedGrid = document.getElementById('feedGrid');
const briefText = document.getElementById('briefText');
const briefDate = document.getElementById('brief-date');
const briefSourceCount = document.getElementById('briefSourceCount');
const briefStoryCount = document.getElementById('briefStoryCount');
const refreshBtn = document.getElementById('refreshBtn');
const clockEl = document.getElementById('clock');
const tickerItems = document.querySelectorAll('.ticker__item');

let allStories = [];
let activeCategory = 'ALL';
let loadToken = 0;          // identifies the most recent loadFeed() call
let skeletonTimer = null;   // pending "show skeletons" timer
let failures = [];          // per-feed error details from the last load

const FEEDS = [
  { name: 'IEEE Spectrum', url: 'https://spectrum.ieee.org/feeds/feed.rss' },
  { name: 'EE Times', url: 'https://www.eetimes.com/feed/' },
  { name: 'Semiconductor Engineering', url: 'https://semiengineering.com/feed/' },
];

// Browsers can't read these feeds directly (no CORS headers), so we go through
// a relay. Our own Netlify Function comes first; the public relays are fallbacks.
// They're tried in order, so one relay being down/rate-limited is not fatal.
const RELAYS = [
  { name: 'netlify',    type: 'xml',  build: u => `/api/feed?url=${encodeURIComponent(u)}` },
  { name: 'allorigins', type: 'xml',  build: u => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}` },
  { name: 'codetabs',   type: 'xml',  build: u => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}` },
  { name: 'rss2json',   type: 'json', build: u => `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(u)}` },
];
const FETCH_TIMEOUT_MS = 8000;
const CACHE_KEY = 'ecedaily:stories:v1';

function tickClock() {
  clockEl.textContent = new Date().toLocaleTimeString([], { hour12: false });
}
tickClock();
setInterval(tickClock, 1000);

// Cyberpunk Glitch Effect
// Each element keeps its own timer so a new call cancels the previous one;
// otherwise two overlapping glitches fight and the slower one wins.
function glitchText(element, finalString) {
  clearInterval(element._glitch);
  const chars = '!<>-_\\/[]{}—=+*^?#_01';
  let iter = 0;

  element._glitch = setInterval(() => {
    element.textContent = finalString.split('').map((char, index) => {
      if (index < iter) return char;
      return chars[Math.floor(Math.random() * chars.length)];
    }).join('');

    if (iter >= finalString.length) {
      clearInterval(element._glitch);
      element.textContent = finalString;
    }
    iter += 1 / 2;
  }, 30);
}

// Terminal Typing Effect
function typeText(element, text) {
  element.innerHTML = '';
  const chars = text.split('').map(c => `<span class="char" style="opacity:0">${c === ' ' ? '&nbsp;' : escapeHtml(c)}</span>`).join('');
  element.innerHTML = chars;

  anime({
    targets: element.querySelectorAll('.char'),
    opacity: [0, 1],
    translateY: [-3, 0],
    delay: anime.stagger(12),
    easing: 'easeOutQuad',
    duration: 100
  });
}

document.addEventListener('DOMContentLoaded', () => {
  anime({
    targets: '.topbar__inner > *',
    translateY: [-15, 0],
    opacity: [0, 1],
    delay: anime.stagger(80),
    duration: 700,
    easing: 'easeOutExpo'
  });

  anime({
    targets: '.scope__content > *',
    translateY: [15, 0],
    opacity: [0, 1],
    delay: anime.stagger(100),
    duration: 700,
    easing: 'easeOutCubic'
  });

});

tickerItems.forEach(btn => {
  btn.addEventListener('click', () => {
    tickerItems.forEach(b => b.classList.remove('is-active'));
    btn.classList.add('is-active');
    activeCategory = btn.dataset.cat;

    // Still loading: loadFeed() will render with the new category when it finishes.
    if (!allStories.length) return;
    if (!feedGrid.querySelector('.card')) { renderCards(); return; }

    anime({
      targets: '.feed__grid .card',
      opacity: [1, 0],
      translateY: [0, 15],
      duration: 150,
      easing: 'easeInQuad',
      complete: renderCards
    });
  });
});

function categorizeStory(title, excerpt) {
  const text = (title + ' ' + excerpt).toLowerCase();
  // Word boundaries so short keywords don't match inside other words
  // (e.g. "gan" in "organization", "sic" in "basic", "rf" in "perform").
  if (/\b(power\w*|batter\w+|gan|sic|grid\w*|voltage|converter\w*|inverter\w*|energy)\b/.test(text)) return 'POWER';
  if (/\b(rf|5g|6g|wireless|antenna\w*|radar|microwave\w*|spectrum|telecom\w*)\b/.test(text)) return 'RF';
  if (/\b(embed\w*|mcu|microcontroller\w*|iot|firmware|rtos|sensor\w*|arduino|raspberry)\b/.test(text)) return 'EMBED';
  if (/\b(dsp|signal\w*|algorithm\w*|audio|filter\w*|fourier|fft|image processing)\b/.test(text)) return 'DSP';
  if (/\b(vlsi|chip\w*|fpga\w*|risc-v|eda|architecture\w*|cpu\w*|gpu\w*|soc|asic\w*|wafer\w*)\b/.test(text)) return 'VLSI';
  return 'SEMI';
}

// Turns "&#8217;" / "&amp;" etc. into real characters.
function decodeEntities(str) {
  const t = document.createElement('textarea');
  t.innerHTML = str || '';
  return t.value;
}

function cleanExcerpt(text) {
  if (!text) return '';
  const cleaned = decodeEntities(text.replace(/<[^>]*>?/gm, ' ')).replace(/\s+/g, ' ').trim();
  const words = cleaned.split(' ');
  if (words.length > 35) {
    return words.slice(0, 35).join(' ') + '...';
  }
  return cleaned;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str || '';
  return div.innerHTML;
}

// Only allow http(s) links in cards.
function safeUrl(u) {
  try {
    const x = new URL(u);
    return /^https?:$/.test(x.protocol) ? x.href : '#';
  } catch { return '#'; }
}

function renderCards() {
  const stories = activeCategory === 'ALL'
    ? allStories
    : allStories.filter(s => s.category === activeCategory);

  if (!stories.length) {
    feedGrid.innerHTML = `<div class="feed__empty">No stories in this category yet. Try "ALL" or refresh.</div>`;
    return;
  }

  feedGrid.innerHTML = stories.map(s => `
    <a class="card entering" href="${escapeHtml(safeUrl(s.link))}" target="_blank" rel="noopener noreferrer" style="opacity: 0;">
      <div class="card__tags">
        <span class="card__tag">${s.category}</span>
        <span class="card__source">${escapeHtml(s.source)}</span>
      </div>
      <h3 class="card__title">${escapeHtml(s.title)}</h3>
      <p class="card__summary">${escapeHtml(s.summary || '')}</p>
      <div class="card__footer">
        <span>${escapeHtml(s.date || '')}</span>
        <span>Read →</span>
      </div>
    </a>
  `).join('');

  feedGrid.querySelectorAll('.card').forEach(c => revealIO.observe(c));
}

/* ---------- Fetching ---------- */

async function fetchWithTimeout(url, ms = FETCH_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res;
  } finally {
    clearTimeout(timer);
  }
}

// RSS 2.0 (<item>) and Atom (<entry>) -> plain objects
function parseXmlFeed(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
  if (doc.querySelector('parsererror')) throw new Error('Invalid XML');
  const nodes = [...doc.querySelectorAll('item, entry')];
  if (!nodes.length) throw new Error('No items in feed');
  const txt = (el, sel) => el.querySelector(sel)?.textContent?.trim() || '';
  return nodes.map(n => {
    const linkEl = n.querySelector('link');
    return {
      title: txt(n, 'title'),
      link: linkEl?.getAttribute('href') || linkEl?.textContent?.trim() || '',
      pubDate: txt(n, 'pubDate') || txt(n, 'published') || txt(n, 'updated') || txt(n, 'date'),
      description: txt(n, 'description') || txt(n, 'summary') || txt(n, 'encoded') || txt(n, 'content'),
    };
  });
}

function parseDate(raw) {
  if (!raw) return { ts: 0, date: '' };
  // rss2json gives "YYYY-MM-DD HH:MM:SS" (UTC); Safari can't parse that form natively.
  const iso = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(raw) ? raw.replace(' ', 'T') + 'Z' : raw;
  const d = new Date(iso);
  return isNaN(d) ? { ts: 0, date: '' } : { ts: d.getTime(), date: d.toISOString().slice(0, 10) };
}

function normalizeItem(item, sourceName) {
  const { ts, date } = parseDate(item.pubDate);
  return {
    source: sourceName,
    title: decodeEntities((item.title || '').trim()) || 'Untitled',
    link: item.link || '',
    ts,
    date,
    excerpt: (item.description || '').slice(0, 1500),
  };
}

// Try each relay in turn until one returns usable stories for this feed.
async function fetchFeed(feed) {
  const tried = [];
  for (const relay of RELAYS) {
    try {
      const res = await fetchWithTimeout(relay.build(feed.url));
      let items;
      if (relay.type === 'json') {
        const data = await res.json();
        if (data.status !== 'ok') throw new Error(data.message || 'rss2json error');
        items = (data.items || []).map(i => ({
          title: i.title, link: i.link, pubDate: i.pubDate, description: i.description || i.content
        }));
      } else {
        items = parseXmlFeed(await res.text());
      }
      if (!items.length) throw new Error('Empty feed');
      return items.slice(0, 10).map(i => normalizeItem(i, feed.name));
    } catch (e) {
      tried.push(`${relay.name}: ${e.name === 'AbortError' ? 'timeout' : e.message}`);
      console.warn(`${feed.name}: ${relay.name} failed (${e.message})`);
    }
  }
  throw new Error(`${feed.name} -> ${tried.join('; ')}`);
}

function saveCache(stories, sources) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), sources, stories })); } catch {}
}
function loadCache() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY));
    return c && Array.isArray(c.stories) && c.stories.length ? c : null;
  } catch { return null; }
}

const amusingBriefs = [
  "Warning: Prolonged exposure to semiconductor news may induce a spontaneous urge to redesign your PCB. Proceed with caution.",
  "Magic smoke contained successfully. Decrypting the latest signals from the ether...",
  "Coffee-to-code conversion operating at 99.9% efficiency. Oscillators are stable. Please stop shorting the power rails.",
  "Scanning frequencies... 99% of today's news is about AI. We filtered out the noise to bring you the actual hardware updates.",
  "Maxwell's equations remain undefeated. Here is today's proof.",
  "Vcc is stable. Ground loop isolated. Downloading today's dose of engineering existential dread...",
  "The flux capacitor is fully charged. Parsing today's data stream before it collapses.",
  "Wait, did you remember to attach the pull-up resistor? Oh well, here's the news anyway."
];

function showStories(stories, sourceCount, cachedAt) {
  allStories = stories.map(s => ({
    ...s,
    category: categorizeStory(s.title, s.excerpt),
    summary: cleanExcerpt(s.excerpt) || s.title,
  })).sort((a, b) => b.ts - a.ts);

  if (cachedAt) {
    typeText(briefText, `Live feeds unreachable. Showing stories cached ${new Date(cachedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}.`);
    glitchText(briefDate, 'OFFLINE — CACHED SIGNALS');
  } else {
    typeText(briefText, amusingBriefs[Math.floor(Math.random() * amusingBriefs.length)]);
    glitchText(briefDate, `SIGNAL BRIEF — ${new Date().toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`);
  }

  const statsObj = { sources: 0, stories: 0 };
  anime({
    targets: statsObj,
    sources: sourceCount,
    stories: allStories.length,
    round: 1,
    duration: 1200,
    easing: 'easeOutExpo',
    update: function () {
      briefSourceCount.textContent = `${statsObj.sources} sources`;
      briefStoryCount.textContent = `${statsObj.stories} stories analyzed`;
    }
  });

  renderCards();
}

async function loadFeed() {
  const token = ++loadToken;
  clearTimeout(skeletonTimer);
  refreshBtn.disabled = true;
  glitchText(briefDate, 'CALIBRATING INSTRUMENTS…');

  if (feedGrid.querySelector('.card')) {
    anime({
      targets: '.feed__grid .card',
      opacity: 0,
      translateY: 10,
      duration: 200,
      easing: 'easeInQuad'
    });
  }

  // Skeletons only if loading takes a moment. The timer is cancelled as soon as
  // the load finishes, so it can never overwrite the final result.
  skeletonTimer = setTimeout(() => {
    feedGrid.innerHTML = `
      <div class="skeleton"></div><div class="skeleton"></div>
      <div class="skeleton"></div><div class="skeleton"></div>`;
  }, 200);

  try {
    const results = await Promise.allSettled(FEEDS.map(fetchFeed));
    if (token !== loadToken) return;

    const rawStories = [];
    let workingSources = 0;
    failures = results.filter(r => r.status === 'rejected').map(r => r.reason.message);
    results.forEach(r => {
      if (r.status === 'fulfilled' && r.value.length) {
        workingSources++;
        rawStories.push(...r.value);
      }
    });

    if (rawStories.length === 0) throw new Error('No stories retrieved from feeds.');

    clearTimeout(skeletonTimer);
    saveCache(rawStories, workingSources);
    showStories(rawStories, workingSources);
  } catch (err) {
    if (token !== loadToken) return;
    clearTimeout(skeletonTimer);
    console.error(err);

    const cached = loadCache();
    if (cached) {
      showStories(cached.stories, cached.sources, cached.at);
    } else {
      glitchText(briefDate, 'FEED UNAVAILABLE');
      typeText(briefText, 'Could not fetch RSS feeds. Someone tripped over the server cord again.');
      feedGrid.innerHTML = `<div class="feed__empty">Feed fetching failed. Please check your network connection and hit Refresh.<br><small style="opacity:.7;font-family:var(--font-mono)">${failures.map(escapeHtml).join('<br>')}</small></div>`;
    }
  } finally {
    if (token === loadToken) refreshBtn.disabled = false;
  }
}

refreshBtn.addEventListener('click', loadFeed);

loadFeed();

/* ===== Motion upgrades ===== */
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Logo draws itself on load
anime.timeline({ easing: 'easeOutExpo' })
  .add({ targets: '.logo__body', strokeDashoffset: [anime.setDashoffset, 0], duration: 900 })
  .add({ targets: '.logo__pins', strokeDashoffset: [anime.setDashoffset, 0], duration: 800 }, '-=500')
  .add({ targets: '.logo__wave', strokeDashoffset: [anime.setDashoffset, 0], duration: 900 }, '-=400');

// Hero oscilloscope: trace morphs sine -> square -> sine (analog to digital)
const traceA = document.getElementById('traceA');
const traceB = document.getElementById('traceB');
const scanDot = document.getElementById('scanDot');
function waveY(x, t, amp, speed, k, off = 0) {
  const s = Math.sin((x / 1200) * Math.PI * 6 - t * speed + off);
  return 60 - (Math.tanh(s * k) / Math.tanh(k)) * amp;
}
function wave(t, amp, speed, k, off) {
  let d = '';
  for (let x = 0; x <= 1200; x += 8) d += `${x ? 'L' : 'M'}${x},${waveY(x, t, amp, speed, k, off).toFixed(1)}`;
  return d;
}
function drawScope(ms) {
  const t = ms / 1000;
  const k = 1 + (Math.sin(t * 0.5) + 1) * 4; // 1 = sine ... 9 = near square
  traceA.setAttribute('d', wave(t, 38, 2, k, 0));
  traceB.setAttribute('d', wave(t, 22, 1.3, Math.max(1, k * 0.5), 1.5));
  const dx = (t * 220) % 1200;
  scanDot.setAttribute('cx', dx);
  scanDot.setAttribute('cy', waveY(dx, t, 38, 2, k, 0));
  if (!reduceMotion) requestAnimationFrame(drawScope);
}
requestAnimationFrame(drawScope);

// Headline glitch-in
setTimeout(() => glitchText(document.getElementById('brief-heading'), "Today's Signal Brief"), 500);

// Cards reveal as they scroll into view, staggered per batch
const revealIO = new IntersectionObserver((entries) => {
  const vis = entries.filter(e => e.isIntersecting).map(e => e.target);
  if (!vis.length) return;
  vis.forEach(el => revealIO.unobserve(el));
  anime({
    targets: vis,
    translateY: [30, 0],
    opacity: [0, 1],
    scale: [0.97, 1],
    delay: anime.stagger(70),
    duration: 650,
    easing: 'easeOutCubic',
    complete: () => vis.forEach(c => { c.style.transform = ''; c.classList.remove('entering'); })
  });
}, { threshold: 0.08 });

// Card tilt + cursor spotlight
feedGrid.addEventListener('pointermove', (e) => {
  const c = e.target.closest('.card');
  if (!c || e.pointerType === 'touch' || reduceMotion) return;
  const r = c.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  c.style.setProperty('--mx', x + 'px');
  c.style.setProperty('--my', y + 'px');
  c.style.setProperty('--ry', ((x / r.width - 0.5) * 8) + 'deg');
  c.style.setProperty('--rx', ((0.5 - y / r.height) * 8) + 'deg');
});
feedGrid.addEventListener('pointerout', (e) => {
  const c = e.target.closest('.card');
  if (c && !c.contains(e.relatedTarget)) {
    c.style.setProperty('--rx', '0deg');
    c.style.setProperty('--ry', '0deg');
  }
});

// Scroll progress bar
const progressBar = document.getElementById('progress');
addEventListener('scroll', () => {
  const h = document.documentElement;
  progressBar.style.transform = `scaleX(${h.scrollTop / ((h.scrollHeight - h.clientHeight) || 1)})`;
}, { passive: true });
