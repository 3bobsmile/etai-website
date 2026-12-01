(() => {
  const FORM_ENDPOINT = 'https://formsubmit.co/ajax/etaistudio2026@gmail.com';
  const root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const raf = fn => requestAnimationFrame(fn);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pad = n => String(n).padStart(2, '0');
  const fmtMS = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}m ${pad(s % 60)}s`; };
  const fmtClock = s => { s = Math.max(0, Math.round(s)); return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`; };

  /* ---------- Odometer: digits roll into place ---------- */
  function odo(el, str) {
    const shape = str.replace(/\d/g, '0');
    if (el.dataset.shape !== shape) {
      el.dataset.shape = shape;
      el.replaceChildren(...[...str].map((ch, i) => {
        if (!/\d/.test(ch)) return document.createTextNode(ch);
        const w = document.createElement('span'); w.className = 'odo';
        const col = document.createElement('span'); col.className = 'odo-col';
        col.style.setProperty('--od', i * 60 + 'ms');
        for (let d = 0; d < 10; d++) { const s = document.createElement('span'); s.textContent = d; col.append(s); }
        w.append(col); return w;
      }));
      el.offsetHeight; // commit the zero state so the roll animates
    }
    const cols = $$('.odo-col', el);
    [...str].filter(c => /\d/.test(c)).forEach((d, i) => cols[i].style.setProperty('--d', d));
  }

  /* ---------- Header: page ETA clock ---------- */
  const topbar = $('.topbar'), pageEta = $('#pageEta'), etaPill = $('.page-eta');
  const READ_SECONDS = 90;
  function onScrollHeader() {
    const max = root.scrollHeight - innerHeight;
    const p = max > 0 ? clamp(scrollY / max) : 1;
    topbar.classList.toggle('scrolled', scrollY > 8);
    if (!pageEta) return;
    etaPill.style.setProperty('--hand', p * 360 + 'deg');
    const arrived = p > .985;
    etaPill.classList.toggle('arrived', arrived);
    pageEta.textContent = arrived ? 'Arrived' : `${fmtClock((1 - p) * READ_SECONDS).replace(/^0/, '')} left`;
  }

  /* ---------- Reveal on scroll ---------- */
  const reveals = $$('[data-reveal]');
  if ('IntersectionObserver' in window && !reduced) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12, rootMargin: '0px 0px -6% 0px' });
    reveals.forEach(el => io.observe(el));
  } else reveals.forEach(el => el.classList.add('in'));

  /* ---------- Hero demo: Codex → ETAi board ---------- */
  const demo = (() => {
    const ui = $('#ui'); if (!ui) return null;
    const stage = $('#stage'), frame = $('#uiFrame');
    const runList = $('#colRun .ui-list'), doneList = $('#colDone .ui-list');
    const input = $('#codexInput'), form = $('#codexForm'), hint = $('#codexHint'), codex = $('#codex');
    const NORMAL = 24, FAST = 420, MAX_RUN = 3, MAX_DONE = 3;
    const HINT = hint.textContent;
    let speed = NORMAL, running = [], completed = 2, userTouched = false, visible = true, last = performance.now(), idleTimer;

    // Fit the 1280px app into the page width.
    const fit = () => {
      if (innerWidth < 900) { frame.style.removeProperty('--s'); return; }
      frame.style.setProperty('--s', Math.min(1, frame.parentElement.clientWidth / 1280));
    };
    fit(); addEventListener('resize', fit);

    const rules = [[/test/i, 4.5], [/fix|bug|flaky/i, 3], [/refactor/i, 7.5], [/migrat|schema|database/i, 11], [/dark mode|style|css|ui|page/i, 5], [/doc|readme/i, 2], [/rate limit|api|auth/i, 6], [/build|create|add/i, 6.5]];
    const estimate = t => { const h = rules.find(([re]) => re.test(t)); return Math.max(90, ((h ? h[1] : 3 + t.length % 5) + (Math.random() - .5) * 1.4) * 60); };

    const summary = () => {
      $('#uiSummary').textContent = `${1 + running.length + completed} tracked · ${running.length} running`;
      $('#runCount').textContent = running.length;
      $('#doneCount').textContent = completed;
    };

    function runCard(task) {
      const el = document.createElement('article');
      el.className = 'tcard';
      el.innerHTML = `<div class="tcard-title"><span class="t"></span><span class="kebab">⋮</span></div><span class="run">Running</span>
        <div class="trow"><span>Estimated progress</span><b class="pct num">0%</b></div><div class="tbar"><span></span></div>
        <div class="telapsed num"></div><div class="tlabel">Estimated total time</div><div class="tbig num"></div><span class="ttag">gpt-6.1-sol · high</span>`;
      $('.t', el).textContent = task.title;
      task.el = el; task.pct = $('.pct', el); task.bar = $('.tbar span', el); task.elapsedEl = $('.telapsed', el); task.big = $('.tbig', el);
      return el;
    }
    function doneCard(title, secs, ago) {
      const el = document.createElement('article');
      el.className = 'tcard done';
      el.innerHTML = `<div class="tcard-title"><span class="t"></span><span class="okbox">✓</span><span class="kebab">⋮</span></div><p class="tcard-sub">Your request is complete.</p>
        <div class="trow"><span>Estimated progress</span><b>100%</b></div><div class="tbar"><span></span></div>
        <div class="tlabel">Actual total time</div><div class="tbig num"></div><p class="tdone-note">◎ Terminal event received from Codex</p>
        <div class="tdone-foot"><span>✓ Completed</span><span>${ago}</span></div>`;
      $('.t', el).textContent = title;
      return el;
    }
    const paint = t => {
      const f = t.est ? t.elapsed / t.est : 0;
      t.pct.textContent = t.est ? Math.min(99, Math.floor(f * 100)) + '%' : '0%';
      t.bar.style.width = (t.est ? Math.min(99, f * 100) : 0) + '%';
      t.elapsedEl.textContent = `${fmtMS(t.elapsed)} elapsed`;
    };

    function start(title, { est, elapsed = 0, actual, instant } = {}) {
      const task = { title, elapsed, est: 0 };
      runList.prepend(runCard(task));
      if (!instant) task.el.classList.add('arrive');
      running.unshift(task); summary(); paint(task);
      const setEst = e => { task.est = e; task.actual = actual || e * (.9 + Math.random() * .2); task.big.classList.remove('estimating'); odo(task.big, fmtMS(e)); };
      if (est) setEst(est);
      else { task.big.classList.add('estimating'); task.big.textContent = 'Estimating…'; setTimeout(() => setEst(estimate(title)), 1100); }
      return task;
    }

    function finish(task) {
      running = running.filter(t => t !== task);
      completed++;
      const card = doneCard(task.title, task.actual, 'just now');
      const first = task.el.getBoundingClientRect();
      task.el.remove();
      doneList.prepend(card);
      odo($('.tbig', card), fmtMS(task.actual));
      while (doneList.children.length > MAX_DONE) doneList.lastElementChild.remove();
      if (!reduced && innerWidth >= 900) {
        const lastR = card.getBoundingClientRect(), s = parseFloat(getComputedStyle(frame).getPropertyValue('--s')) || 1;
        card.animate([{ transform: `translate(${(first.left - lastR.left) / s}px,${(first.top - lastR.top) / s}px)` }, { transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.2,.7,.2,1)' });
      }
      card.classList.add('flash');
      summary(); popup(task.title, `Finished in ${fmtMS(task.actual)}`);
      hint.classList.remove('warn'); hint.textContent = HINT;
      scheduleAuto();
    }

    let popTimer;
    function popup(title, sub) {
      const p = $('#miniPop');
      $('#miniTitle').textContent = title; $('#miniTime').textContent = sub;
      p.classList.remove('show'); p.offsetHeight; p.classList.add('show');
      clearTimeout(popTimer); popTimer = setTimeout(() => p.classList.remove('show'), 3800);
    }

    function packet(from, to) {
      if (reduced) return Promise.resolve();
      const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
      const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + b.width / 2, y1 = b.top + 30;
      const dot = document.createElement('div'); dot.className = 'packet'; document.body.append(dot);
      const mx = (x0 + x1) / 2, my = Math.min(y0, y1) - 120;
      const anim = dot.animate([
        { transform: `translate(${x0}px,${y0}px) scale(.6)` },
        { transform: `translate(${mx}px,${my}px) scale(1.2)`, offset: .5 },
        { transform: `translate(${x1}px,${y1}px) scale(.4)`, opacity: .2 }
      ], { duration: 750, easing: 'cubic-bezier(.5,0,.3,1)' });
      dot.style.left = dot.style.top = '0';
      return anim.finished.then(() => dot.remove());
    }

    async function submit(title) {
      title = title.trim(); if (!title) return;
      if (running.length >= MAX_RUN) {
        hint.textContent = 'Three tasks are running. Hold the fast-forward button to speed things up.'; hint.classList.add('warn');
        codex.classList.remove('nudge'); codex.offsetHeight; codex.classList.add('nudge');
        return;
      }
      input.value = '';
      await packet($('button', form), $('#colRun'));
      start(title);
    }

    form.addEventListener('submit', e => { e.preventDefault(); userTouched = true; submit(input.value || 'Add dark mode to the settings page'); });
    input.addEventListener('focus', () => { userTouched = true; clearTimeout(idleTimer); });

    // Auto-type a sample when the visitor is idle, so the board always feels alive.
    const samples = ['Add rate limiting to the API', 'Fix the flaky CI build', 'Write tests for the auth flow', 'Migrate the users table', 'Refactor the payments module'];
    let sampleIdx = 0, typing = false;
    async function autoType() {
      if (typing || document.activeElement === input || running.length >= 2 || !visible) return scheduleAuto();
      typing = true;
      const text = samples[sampleIdx++ % samples.length];
      for (let i = 1; i <= text.length; i++) { if (document.activeElement === input) { typing = false; return; } input.value = text.slice(0, i); await wait(38 + Math.random() * 40); }
      await wait(380); typing = false;
      submit(text);
    }
    function scheduleAuto() { clearTimeout(idleTimer); idleTimer = setTimeout(autoType, userTouched ? 9000 : 2600); }

    // Hold to fast-forward.
    const ff = $('#ffBtn');
    const ffOn = e => { e && e.preventDefault(); speed = FAST; ff.classList.add('on'); stage.classList.add('ffwd'); };
    const ffOff = () => { speed = NORMAL; ff.classList.remove('on'); stage.classList.remove('ffwd'); };
    ff.addEventListener('pointerdown', ffOn);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => ff.addEventListener(ev, ffOff));
    ff.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) ffOn(e); });
    ff.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') ffOff(); });

    // Seed the board to match the real app.
    doneList.append(doneCard('Codex runtime data check', 64, '9 min ago'), doneCard('Build ETAi frontend in HTML', 465, '24 min ago'));
    $$('.tbig', doneList).forEach((el, i) => { el.textContent = fmtMS([64, 465][i]); });
    start('Supabase backend setup', { est: 1643, elapsed: 952, actual: 1688, instant: true });

    function loop(now) {
      const dt = Math.min(.1, (now - last) / 1000); last = now;
      if (visible) running.slice().forEach(t => { if (!t.est) return; t.elapsed += dt * speed; paint(t); if (t.elapsed >= t.actual) finish(t); });
      raf(loop);
    }
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(stage);

    return { begin() { last = performance.now(); raf(loop); if (!reduced) scheduleAuto(); } };
  })();

  /* ---------- Loader ---------- */
  const loader = $('#loader');
  function begin() { root.classList.add('ready'); demo && demo.begin(); }
  async function runLoader() {
    $$('.t-row', loader).forEach((r, i) => setTimeout(() => r.classList.add('on'), 120 + i * 150));
    await wait(450);
    const TOTAL = 1.6, DUR = 1300, t0 = performance.now();
    await new Promise(res => {
      const step = now => {
        const f = clamp((now - t0) / DUR), e = 1 - Math.pow(1 - f, 2);
        $('#ldBar').style.width = e * 100 + '%';
        $('#ldPct').textContent = Math.round(e * 100) + '%';
        $('#ldLeft').textContent = ((1 - e) * TOTAL).toFixed(1) + 's';
        f < 1 ? raf(step) : res();
      };
      raf(step);
    });
    if (document.readyState !== 'complete') await Promise.race([new Promise(r => addEventListener('load', r, { once: true })), wait(2500)]);
    $('#ldLeft').textContent = 'Done';
    $('#ldStatus').textContent = 'Arrived on time';
    loader.classList.add('done');
    await wait(750);
    loader.classList.add('out');
    try { sessionStorage.setItem('etai-loaded', '1'); } catch {}
    await wait(250); begin();
    await wait(700); root.classList.remove('loading');
  }
  if (loader && root.classList.contains('loading')) runLoader(); else begin();

  /* ---------- How it works: horizontal ride ---------- */
  const ride = $('#how');
  const RIDE_TEXT = 'Add rate limiting to the API';
  const RING_C = 2 * Math.PI * 88, RIDE_TOTAL = 372;
  let lastPanel = -1;
  function onScrollRide() {
    if (!ride) return;
    const r = ride.getBoundingClientRect();
    const p = clamp(-r.top / (ride.offsetHeight - innerHeight));
    // Hold on each panel, slide between them.
    let x;
    if (p < .26) x = 0; else if (p < .38) x = ease((p - .26) / .12);
    else if (p < .7) x = 1; else if (p < .82) x = 1 + ease((p - .7) / .12); else x = 2;
    $('#rideTrack').style.setProperty('--x', x.toFixed(4));
    const panel = Math.round(x);
    if (panel !== lastPanel) { ride.dataset.panel = panel; $('#rideCount').textContent = `0${panel + 1} / 03`; lastPanel = panel; }
    const l1 = clamp(p / .24), l2 = clamp((p - .38) / .3), l3 = clamp((p - .82) / .16);
    const segs = $$('.ride-progress i', ride);
    [l1, l2, l3].forEach((l, i) => segs[i].style.setProperty('--f', l));

    // 1. typing
    const n = Math.round(clamp(l1 / .75) * RIDE_TEXT.length);
    $('#rideType').textContent = RIDE_TEXT.slice(0, n);
    $('.codex-xl', ride).classList.toggle('sent', l1 > .82);
    $('#ridePicked').classList.toggle('on', l1 > .86);
    // 2. ring countdown
    $('#ringFg').style.strokeDashoffset = (RING_C * (1 - l2)).toFixed(1);
    $('#ringLeft').textContent = fmtClock(RIDE_TOTAL * (1 - l2));
    $('#ringPct').textContent = Math.round(l2 * 100) + '%';
    // 3. landed
    $('#checkCircle').style.strokeDashoffset = (339.3 * (1 - clamp(l3 / .45))).toFixed(1);
    $('#checkPath').style.strokeDashoffset = (90 * (1 - clamp((l3 - .3) / .3))).toFixed(1);
    $('.done-big', ride).classList.toggle('on', l3 > .5);
    $('#rideMini').classList.toggle('show', l3 > .62);
  }

  /* ---------- Forms (FormSubmit → etaistudio2026@gmail.com) ---------- */
  async function send(form, msgEl, button, okText) {
    const label = button.textContent;
    button.disabled = true; button.textContent = 'Sending…';
    msgEl.className = 'form-msg'; msgEl.textContent = '';
    try {
      const res = await fetch(FORM_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      const data = await res.json();
      if (!res.ok || String(data.success) !== 'true') throw new Error(data.message || 'failed');
      msgEl.classList.add('ok'); msgEl.textContent = okText; form.reset();
    } catch {
      msgEl.classList.add('err'); msgEl.textContent = 'Couldn’t send that just now. Please try again in a moment.';
    } finally { button.disabled = false; button.textContent = label; }
  }
  const waitlist = $('#waitlistForm');
  if (waitlist) waitlist.addEventListener('submit', e => {
    e.preventDefault();
    const input = $('#waitlistEmail'), msg = $('#waitlistMsg');
    if (!input.checkValidity()) { msg.className = 'form-msg err'; msg.textContent = 'Please enter a valid email address.'; input.focus(); return; }
    send(waitlist, msg, $('button', waitlist), 'You’re on the list. We’ll email you when the beta opens.');
  });
  const contact = $('#contactForm');
  if (contact) contact.addEventListener('submit', e => {
    e.preventDefault();
    if (!contact.reportValidity()) return;
    send(contact, $('#contactMsg'), $('button', contact), 'Thanks. We’ll get back to you soon.');
  });

  /* ---------- Scroll loop ---------- */
  let ticking = false;
  const onScroll = () => { if (ticking) return; ticking = true; raf(() => { onScrollHeader(); onScrollRide(); ticking = false; }); };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();
})();
