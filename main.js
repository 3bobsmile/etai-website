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
  const scrollFns = [];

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
      el.offsetHeight;
    }
    const cols = $$('.odo-col', el);
    [...str].filter(c => /\d/.test(c)).forEach((d, i) => cols[i].style.setProperty('--d', d));
  }

  /* ---------- Header ---------- */
  const topbar = $('.topbar');
  scrollFns.push(() => topbar.classList.toggle('scrolled', scrollY > 8));

  /* ---------- Reveal on scroll ---------- */
  const reveals = $$('[data-reveal]');
  if ('IntersectionObserver' in window && !reduced) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12, rootMargin: '0px 0px -6% 0px' });
    reveals.forEach(el => io.observe(el));
  } else reveals.forEach(el => el.classList.add('in'));

  /* ---------- Hero demo: Codex → Tracking → In progress → Completed → (✓) Tracking ---------- */
  const demo = (() => {
    const ui = $('#ui'); if (!ui) return null;
    const stage = $('#stage'), frame = $('#uiFrame');
    const trackList = $('#colTrack .ui-list'), runList = $('#colRun .ui-list'), doneList = $('#colDone .ui-list');
    const input = $('#codexInput'), form = $('#codexForm'), hint = $('#codexHint'), codex = $('#codex');
    const NORMAL = 24, FAST = 420, MAX_ACTIVE = 3, MAX_LIST = 3;
    const HINT = hint.textContent;
    let speed = NORMAL, running = [], pending = 0, userTouched = false, visible = true, last = performance.now(), idleTimer;
    const wide = () => innerWidth >= 900;
    const scale = () => parseFloat(frame.style.getPropertyValue('--s')) || 1;

    const fit = () => { if (!wide()) frame.style.removeProperty('--s'); else frame.style.setProperty('--s', Math.min(1, frame.parentElement.clientWidth / 1280)); };
    fit(); addEventListener('resize', fit);

    const rules = [[/test/i, 4.5], [/fix|bug|flaky/i, 3], [/refactor/i, 7.5], [/migrat|schema|database|table/i, 11], [/dark mode|style|css|ui|page/i, 5], [/doc|readme/i, 2], [/rate limit|api|auth/i, 6], [/build|create|add/i, 6.5]];
    const estimate = t => { const h = rules.find(([re]) => re.test(t)); return Math.max(90, ((h ? h[1] : 3 + t.length % 5) + (Math.random() - .5) * 1.4) * 60); };

    function counts() {
      const t = trackList.children.length, r = runList.children.length, d = doneList.children.length;
      $('#trackCount').textContent = t; $('#runCount').textContent = r; $('#doneCount').textContent = d;
      $('#uiSummary').textContent = `${t + r + d} tracked · ${r} running`;
    }
    const make = (cls, html, title) => { const el = document.createElement('article'); el.className = 'tcard ' + cls; el.innerHTML = html; $('.t', el).textContent = title; return el; };
    const waitingCard = (title, foot) => make('', `<div class="tcard-title"><span class="t"></span><span class="kebab">⋮</span></div><p class="tcard-sub">Waiting for the next request</p><div class="tcard-foot">${foot}</div>`, title);
    const pendingCard = title => make('pending', `<div class="tcard-title"><span class="t"></span><span class="kebab">⋮</span></div><span class="run fromcodex">Picked up from Codex</span><div class="tlabel">Estimated total time</div><div class="tbig estimating">Estimating…</div>`, title);
    function runCard(task) {
      const el = make('', `<div class="tcard-title"><span class="t"></span><span class="kebab">⋮</span></div><span class="run">Running</span>
        <div class="trow"><span>Estimated progress</span><b class="pct num">0%</b></div><div class="tbar"><span></span></div>
        <div class="telapsed num"></div><div class="tlabel">Estimated total time</div><div class="tbig num"></div><span class="ttag">gpt-6.1-sol · high</span>`, task.title);
      Object.assign(task, { el, pct: $('.pct', el), bar: $('.tbar span', el), elapsedEl: $('.telapsed', el), big: $('.tbig', el) });
      return el;
    }
    const doneCard = (title, ago) => make('done', `<div class="tcard-title"><span class="t"></span><button class="okbox" type="button" title="Move back to Tracking" aria-label="Mark as seen and move back to Tracking">✓</button><span class="kebab">⋮</span></div><p class="tcard-sub">Your request is complete.</p>
        <div class="trow"><span>Estimated progress</span><b>100%</b></div><div class="tbar"><span></span></div>
        <div class="tlabel">Actual total time</div><div class="tbig num"></div><p class="tdone-note">◎ Terminal event received from Codex</p>
        <div class="tdone-foot"><span>✓ Completed</span><span>${ago}</span></div>`, title);

    // Move a card between columns with a FLIP animation.
    function flip(oldEl, newEl, list) {
      const a = oldEl && oldEl.isConnected ? oldEl.getBoundingClientRect() : null;
      oldEl && oldEl.remove();
      list.prepend(newEl);
      while (list.children.length > MAX_LIST) list.lastElementChild.remove();
      counts();
      if (!a || !a.width || reduced) { newEl.classList.add('arrive'); return; }
      const b = newEl.getBoundingClientRect(), s = wide() ? scale() : 1;
      newEl.animate([{ transform: `translate(${(a.left - b.left) / s}px,${(a.top - b.top) / s}px) scale(.96)`, boxShadow: '0 30px 50px -10px #1d2b4a40' }, { transform: 'none' }], { duration: 750, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }

    const paint = t => {
      const f = t.elapsed / t.est;
      t.pct.textContent = Math.min(99, Math.floor(f * 100)) + '%';
      t.bar.style.width = Math.min(99, f * 100) + '%';
      t.elapsedEl.textContent = `${fmtMS(t.elapsed)} elapsed`;
    };

    function startRunning(task, fromEl) {
      runCard(task);
      flip(fromEl, task.el, runList);
      task.actual = task.actual || task.est * (.9 + Math.random() * .2);
      running.push(task); paint(task);
      odo(task.big, fmtMS(task.est));
    }

    function finish(task) {
      running = running.filter(t => t !== task);
      const card = doneCard(task.title, 'just now');
      flip(task.el, card, doneList);
      odo($('.tbig', card), fmtMS(task.actual));
      card.classList.add('flash');
      popup(task.title, `Finished in ${fmtMS(task.actual)}`);
      hint.classList.remove('warn'); hint.textContent = HINT;
      scheduleAuto();
    }

    // ✓ on a completed card sends it back to Tracking.
    doneList.addEventListener('click', e => {
      const btn = e.target.closest('.okbox'); if (!btn) return;
      userTouched = true;
      const card = btn.closest('.tcard');
      const title = $('.t', card).textContent, time = $('.tbig', card).textContent.replace(/\s+/g, ' ').trim();
      flip(card, waitingCard(title, `◎ Last run · ${time}`), trackList);
    });

    let popTimer;
    function popup(title, sub) {
      const p = $('#miniPop');
      $('#miniTitle').textContent = title; $('#miniTime').textContent = sub;
      p.classList.remove('show'); p.offsetHeight; p.classList.add('show');
      clearTimeout(popTimer); popTimer = setTimeout(() => p.classList.remove('show'), 3800);
    }

    function packet(from, to) {
      if (reduced || !to.getBoundingClientRect().width) return Promise.resolve();
      const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
      const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + b.width / 2, y1 = b.top + 40;
      const dot = document.createElement('div'); dot.className = 'packet'; dot.style.left = dot.style.top = '0'; document.body.append(dot);
      const mx = (x0 + x1) / 2, my = Math.min(y0, y1) - 120;
      return dot.animate([
        { transform: `translate(${x0}px,${y0}px) scale(.6)` },
        { transform: `translate(${mx}px,${my}px) scale(1.2)`, offset: .5 },
        { transform: `translate(${x1}px,${y1}px) scale(.4)`, opacity: .2 }
      ], { duration: 750, easing: 'cubic-bezier(.5,0,.3,1)' }).finished.then(() => dot.remove());
    }

    async function submit(title) {
      title = title.trim(); if (!title) return;
      if (running.length + pending >= MAX_ACTIVE) {
        hint.textContent = 'Three tasks are running. Hold fast-forward to speed things up.'; hint.classList.add('warn');
        codex.classList.remove('nudge'); codex.offsetHeight; codex.classList.add('nudge');
        return;
      }
      input.value = ''; pending++;
      await packet($('button', form), $('#colTrack'));
      const card = pendingCard(title);
      flip(null, card, trackList);
      await wait(1500);
      pending--;
      startRunning({ title, elapsed: 0, est: estimate(title) }, card);
    }

    form.addEventListener('submit', e => { e.preventDefault(); userTouched = true; submit(input.value || 'Add dark mode to the settings page'); });
    input.addEventListener('focus', () => { userTouched = true; clearTimeout(idleTimer); if (typing) { typing = false; input.value = ''; } });

    const samples = ['Add rate limiting to the API', 'Fix the flaky CI build', 'Write tests for the auth flow', 'Migrate the users table', 'Refactor the payments module'];
    let sampleIdx = 0, typing = false;
    async function autoType() {
      if (typing || document.activeElement === input || running.length + pending >= 2 || !visible) return scheduleAuto();
      typing = true;
      const text = samples[sampleIdx++ % samples.length];
      for (let i = 1; i <= text.length; i++) { if (!typing || document.activeElement === input) { typing = false; return; } input.value = text.slice(0, i); await wait(38 + Math.random() * 40); }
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
    [['Build ETAi frontend in HTML', 465, '24 min ago'], ['Codex runtime data check', 64, '9 min ago']].forEach(([t, s, ago]) => {
      const c = doneCard(t, ago); doneList.prepend(c); $('.tbig', c).textContent = fmtMS(s);
    });
    const seed = { title: 'Supabase backend setup', est: 1643, elapsed: 952, actual: 1688 };
    runCard(seed); runList.append(seed.el); running.push(seed); paint(seed); seed.big.textContent = fmtMS(seed.est);
    counts();

    function loop(now) {
      const dt = Math.min(.1, (now - last) / 1000); last = now;
      if (visible) running.slice().forEach(t => { t.elapsed += dt * speed; paint(t); if (t.elapsed >= t.actual) finish(t); });
      raf(loop);
    }
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(stage);

    /* Assembly: parts fly in a few at a time ("ta-da-da-da") as you scroll into the preview. */
    const sideKids = $$('.ui-side > *');
    const waves = [
      [...sideKids.slice(0, 3)],                       // logo, search, all conversations
      [...sideKids.slice(3)],                          // projects, recent, footer
      [$('.ui-top')],
      [$('.ui-head'), $('.ui-summary')],
      [...$$('.ui-col')],
      [codex]
    ];
    let sd = 11; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
    waves.forEach((group, wi) => group.forEach((el, i) => {
      let dx, dy, r;
      if (wi < 2) { dx = -380 - rnd() * 320; dy = (rnd() - .5) * 260; r = (rnd() - .5) * 40; }
      else if (wi === 2) { dx = 120; dy = -260; r = 6; }
      else if (wi === 3) { dx = 420 + rnd() * 200; dy = -60 + i * 80; r = 14 - i * 22; }
      else if (wi === 4) { dx = (i - 1) * 300; dy = 520 + i * 60; r = (i - 1) * 18 + 6; }
      else { dx = -520; dy = 260; r = -18; }
      el.classList.add('asm-piece');
      el.style.setProperty('--dx', dx.toFixed(0) + 'px'); el.style.setProperty('--dy', dy.toFixed(0) + 'px');
      el.style.setProperty('--r', (r * .15).toFixed(1) + 'deg'); el.style.setProperty('--dl', i * 90 + 'ms');
    }));
    const STEPS = waves.length + 1;                   // step 0 = nothing; step 1 = the empty frame
    let shown = 0, target = 0, stepTimer = null;
    const applyStep = n => {
      frame.classList.toggle('shell-in', n > 0);
      waves.forEach((g, i) => g.forEach(el => el.classList.toggle('in', n > i + 1)));
      frame.classList.toggle('assembling', n < STEPS);
    };
    const stepToward = () => {
      if (shown === target) { stepTimer = null; return; }
      shown += shown < target ? 1 : -1; applyStep(shown);
      stepTimer = setTimeout(stepToward, shown < target ? 280 : 180);
    };
    function assemble() {
      const on = !reduced && wide();
      stage.classList.toggle('asm-on', on);
      if (!on) { target = shown = STEPS; applyStep(STEPS); return; }
      const r = frame.getBoundingClientRect();
      const p = clamp((innerHeight * .92 - r.top) / (innerHeight * .7));
      target = p <= 0 ? 0 : Math.min(STEPS, 1 + Math.floor(p / .13));
      if (!stepTimer && shown !== target) stepToward();
    }
    applyStep(0);
    scrollFns.push(assemble);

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
    $('#ldStatus').textContent = 'Ready · on time';
    loader.classList.add('done');
    await wait(750);
    loader.classList.add('out');
    await wait(250); begin();
    await wait(700); root.classList.remove('loading');
  }
  if (loader && root.classList.contains('loading')) runLoader(); else begin();

  /* ---------- How it works: horizontal ride ---------- */
  const ride = $('#how');
  if (ride) {
    const RIDE_TEXT = 'Add rate limiting to the API', RING_C = 2 * Math.PI * 88, RIDE_TOTAL = 372;
    const segs = $$('.ride-progress i', ride);
    let lastPanel = -1;
    scrollFns.push(() => {
      const r = ride.getBoundingClientRect();
      const p = clamp(-r.top / (ride.offsetHeight - innerHeight));
      let x;
      if (p < .26) x = 0; else if (p < .38) x = ease((p - .26) / .12);
      else if (p < .7) x = 1; else if (p < .82) x = 1 + ease((p - .7) / .12); else x = 2;
      $('#rideTrack').style.setProperty('--x', x.toFixed(4));
      const panel = Math.round(x);
      if (panel !== lastPanel) { ride.dataset.panel = panel; $('#rideCount').textContent = `0${panel + 1} / 03`; lastPanel = panel; }
      const l1 = clamp(p / .24), l2 = clamp((p - .38) / .3), l3 = clamp((p - .82) / .16);
      [l1, l2, l3].forEach((l, i) => segs[i].style.setProperty('--f', l));
      $('#rideType').textContent = RIDE_TEXT.slice(0, Math.round(clamp(l1 / .75) * RIDE_TEXT.length));
      $('.codex-xl', ride).classList.toggle('sent', l1 > .82);
      $('#ridePicked').classList.toggle('on', l1 > .86);
      $('#ringFg').style.strokeDashoffset = (RING_C * (1 - l2)).toFixed(1);
      $('#ringLeft').textContent = fmtClock(RIDE_TOTAL * (1 - l2));
      $('#ringPct').textContent = Math.round(l2 * 100) + '%';
      $('#checkCircle').style.strokeDashoffset = (339.3 * (1 - clamp(l3 / .45))).toFixed(1);
      $('#checkPath').style.strokeDashoffset = (90 * (1 - clamp((l3 - .3) / .3))).toFixed(1);
      $('.done-big', ride).classList.toggle('on', l3 > .5);
      $('#rideMini').classList.toggle('show', l3 > .62);
    });
  }

  /* ---------- About: project pass (click and hold to stamp) ---------- */
  const rig = $('#passRig');
  if (rig) {
    const card = $('.pass', rig), ring = $('#holdRing');
    const STAMPS = [['On time', 'green'], ['Approved', 'blue'], ['Done', 'green'], ['Ready', 'blue']];
    let stampIdx = 0, holdTimer = null;
    card.addEventListener('pointerdown', e => {
      e.preventDefault();
      const x = e.clientX, y = e.clientY;
      ring.style.left = x + 'px'; ring.style.top = y + 'px';
      ring.classList.remove('on'); ring.offsetHeight; ring.classList.add('on');
      holdTimer = setTimeout(() => { stamp(x, y); ring.classList.remove('on'); }, 600);
    });
    const cancel = () => { clearTimeout(holdTimer); ring.classList.remove('on'); };
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => card.addEventListener(ev, cancel));
    function stamp(cx, cy) {
      const b = card.getBoundingClientRect();
      const [label, tone] = STAMPS[stampIdx++ % STAMPS.length];
      const el = document.createElement('div');
      el.className = `pass-stamp ${tone}`; el.innerHTML = `<span>✓</span>${label}`;
      el.style.left = cx - b.left + 'px'; el.style.top = cy - b.top + 'px'; el.style.setProperty('--r', (Math.random() * 40 - 20) + 'deg');
      card.append(el);
      $$('.pass-stamp', card).slice(0, -5).forEach(s => s.remove());
      card.classList.remove('thud'); card.offsetHeight; card.classList.add('thud');
    }
  }

  /* ---------- About: a familiar afternoon (clock rolls with the story) ---------- */
  const story = $('#afternoon');
  if (story) {
    const clock = $('#aClock'), lines = $$('.log-line', story), label = $('#aClockLabel');
    odo(clock, '00:00');
    const setActive = line => {
      const i = lines.indexOf(line);
      lines.forEach((l, j) => { l.classList.toggle('seen', j <= i); l.classList.toggle('active', j === i); });
      odo(clock, line.dataset.t);
      story.dataset.tone = line.dataset.tone || '';
      label.textContent = line.dataset.label || 'Elapsed';
    };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && setActive(e.target)), { rootMargin: '-45% 0px -45% 0px' });
      lines.forEach(l => io.observe(l));
    } else setActive(lines[lines.length - 1]);
  }

  /* ---------- About: the drive (scroll = driving; reasons are road signs + a HUD) ---------- */
  const drive = $('#drive');
  if (drive && !reduced) {
    drive.classList.add('live');
    const cv = $('#driveCanvas'), ctx = cv.getContext('2d'), signs = $$('.sign', drive), sticky = $('.drive-sticky', drive);
    const N = signs.length, GAP = 26, FIRST = 20, CAM_H = 1.2;
    const signZ = signs.map((_, i) => FIRST + i * GAP);
    const hud = $('#hud'), hudNum = $('#hudNum'), hudTitle = $('#hudTitle'), hudDetail = $('#hudDetail');
    const navDist = $('#navDist'), navNext = $('#navNext'), spdEl = $('#spd'), spdArc = $('#spdArc');
    const route = $('#gpsRoute'), car = $('#gpsCar'), routeLen = route.getTotalLength(), ARC = spdArc.getTotalLength();
    route.style.strokeDasharray = routeLen; route.style.strokeDashoffset = routeLen;
    spdArc.style.strokeDasharray = ARC; spdArc.style.strokeDashoffset = ARC;
    let W = 0, H = 0, hy = 0, f = 1, xs = 1, mobile = false, panelH = signs.map(() => 120), READ_FAR = 7, READ_NEAR = 4.4;

    const mobile0 = () => cv.getBoundingClientRect().width < 700;
    function size() {
      const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
      W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      hy = H * (mobile0() ? .46 : .5); f = (H - hy) / CAM_H; mobile = W < 700; xs = mobile ? .5 : 1;
      READ_FAR = mobile ? 4.6 : 7; READ_NEAR = mobile ? 3.2 : 4.4;
      panelH = signs.map(s => s.offsetHeight);
    }

    // Scroll progress → distance driven. The car eases off while each sign is readable.
    function distanceAt(p) {
      const introEnd = .06, outroStart = .88, span = (outroStart - introEnd) / N;
      if (p <= introEnd) return 0;
      let prevP = introEnd, prevD = 0;
      for (let i = 0; i < N; i++) {
        const a = introEnd + span * i, readStart = a + span * .32, readEnd = a + span;
        const dFar = signZ[i] - READ_FAR, dNear = signZ[i] - READ_NEAR;
        if (p <= readStart) return prevD + (dFar - prevD) * ease((p - prevP) / (readStart - prevP));
        if (p <= readEnd) return dFar + (dNear - dFar) * ((p - readStart) / (readEnd - readStart));
        prevP = readEnd; prevD = dNear;
      }
      return prevD + (signZ[N - 1] + 16 - prevD) * ease(clamp((p - outroStart) / (1 - outroStart)));
    }

    const px = (x, z) => W / 2 + x * xs * f / z;
    const py = (y, z) => hy + (CAM_H - y) * f / z;
    function quad(x0, x1, z0, z1, color) {
      ctx.fillStyle = color; ctx.beginPath();
      ctx.moveTo(px(x0, z0), py(0, z0)); ctx.lineTo(px(x1, z0), py(0, z0));
      ctx.lineTo(px(x1, z1), py(0, z1)); ctx.lineTo(px(x0, z1), py(0, z1)); ctx.closePath(); ctx.fill();
    }

    function draw(d) {
      const sky = ctx.createLinearGradient(0, 0, 0, hy);
      sky.addColorStop(0, '#dfeaff'); sky.addColorStop(1, '#f7faff');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, hy + 1);
      ctx.fillStyle = '#e6eef9';
      [[.18, .16], [.42, .1], [.7, .14], [.92, .09]].forEach(([cx, h]) => { ctx.beginPath(); ctx.ellipse(W * cx, hy, W * .2, H * h, 0, Math.PI, 0); ctx.fill(); });
      const ground = ctx.createLinearGradient(0, hy, 0, H);
      ground.addColorStop(0, '#eef3f8'); ground.addColorStop(1, '#f6f8fb');
      ctx.fillStyle = ground; ctx.fillRect(0, hy, W, H - hy);
      const ZN = .9, ZF = 400;
      quad(-3.4, 3.4, ZN, ZF, '#dde3ec');
      quad(-3.4, -3.2, ZN, ZF, '#c3ccd8'); quad(3.2, 3.4, ZN, ZF, '#c3ccd8');
      const DASH = 4, LEN = 1.7, off = d % DASH;
      for (let k = 0; k < 60; k++) {
        const z0 = k * DASH - off; if (z0 + LEN < ZN) continue;
        const a = Math.max(z0, ZN), b = z0 + LEN;
        quad(-1.18, -1.06, a, b, '#ffffff'); quad(1.06, 1.18, a, b, '#ffffff');
      }
      const POST = 7, poff = d % POST;
      for (let k = 0; k < 30; k++) {
        const z = k * POST - poff + 2; if (z < ZN) continue;
        [-5.2, 5.2].forEach(x => {
          const w = Math.max(1, .12 * f / z), top = py(1.1, z), bot = py(0, z);
          ctx.fillStyle = 'rgba(160,172,188,' + Math.min(1, 6 / z) + ')';
          ctx.fillRect(px(x, z) - w / 2, top, w, bot - top);
        });
      }
      const haze = ctx.createLinearGradient(0, hy - 30, 0, hy + 60);
      haze.addColorStop(0, 'rgba(247,250,255,0)'); haze.addColorStop(.4, 'rgba(247,250,255,.9)'); haze.addColorStop(1, 'rgba(247,250,255,0)');
      ctx.fillStyle = haze; ctx.fillRect(0, hy - 30, W, 90);
    }

    function placeSigns(d) {
      const legPx = 1.9 * 460 / 4.5;
      let active = -1;
      signs.forEach((el, i) => {
        const z = signZ[i] - d, side = +el.dataset.side;
        if (z < .9 || z > 90) { el.style.opacity = 0; return; }
        const x = side * (mobile ? .5 : 4.2), gx = px(x, z), gy = py(0, z);
        const s = (f / z) * 4.5 / 460 * (mobile ? .5 : 1);
        el.style.transform = `translate(${gx - 230}px,${gy - panelH[i] - legPx}px) scale(${s})`;
        el.style.opacity = clamp((z - 1.3) / 1.6) * clamp((80 - z) / 30);
        el.style.zIndex = Math.round(1000 - z * 5);
        if (active < 0 && z > READ_NEAR - .6) active = i;
      });
      return active;
    }

    // Speedometer follows how fast you're scrolling (slow while reading, fast between signs).
    let lastD = 0, lastT = performance.now(), target = 0, shown = 0, spinning = false;
    function speedLoop() {
      target *= .93; shown += (target - shown) * .14;
      spdEl.textContent = Math.round(shown);
      spdArc.style.strokeDashoffset = ARC * (1 - Math.min(1, shown / 140));
      if (shown > .5 || target > .5) raf(speedLoop); else { spinning = false; spdEl.textContent = '0'; spdArc.style.strokeDashoffset = ARC; }
    }

    let lastActive = -2;
    function update() {
      const r = drive.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      const p = clamp(-r.top / (drive.offsetHeight - innerHeight));
      const d = distanceAt(p);
      draw(d);
      const active = placeSigns(d);
      $('#driveIntro').style.opacity = 1 - clamp((p - .015) / .045);
      // The car pulls up as the drive starts and parks before the section scrolls away.
      sticky.style.setProperty('--car', (ease(clamp(p / .035)) * (1 - ease(clamp((p - .95) / .045)))).toFixed(3));

      const now = performance.now(), v = Math.abs(d - lastD) / (Math.max(16, now - lastT) / 1000);
      lastD = d; lastT = now;
      target = Math.min(140, Math.max(target, v * 7));
      if (!spinning) { spinning = true; raf(speedLoop); }

      const zA = active >= 0 ? signZ[active] - d : Infinity;
      hud.classList.toggle('on', active >= 0 && p > .05 && zA < READ_FAR + 9);
      if (active !== lastActive) {
        lastActive = active;
        if (active >= 0) {
          hudNum.textContent = `${pad(active + 1)} / ${pad(N)}`;
          hudTitle.textContent = $('b', signs[active]).textContent;
          hudDetail.textContent = $('small', signs[active]).textContent;
          hud.classList.remove('swap'); hud.offsetHeight; hud.classList.add('swap');
          navNext.textContent = $('b', signs[active]).textContent;
        } else navNext.textContent = 'Destination: your time, back';
      }
      if (active >= 0) {
        const m = Math.max(0, Math.round((zA - READ_FAR) * 25 / 10) * 10);
        navDist.textContent = m <= 0 ? 'Now' : `${m} m`;
      } else navDist.textContent = `${Math.max(0, Math.round((1 - p) * 2400 / 10) * 10)} m`;

      const left = 1 - p;
      $('#gpsEta').textContent = left < .03 ? 'Now' : `${Math.max(1, Math.ceil(left * 4))} min`;
      $('#gpsDist').textContent = `${(left * 2.4).toFixed(1)} km left`;
      route.style.strokeDashoffset = routeLen * (1 - p);
      const pt = route.getPointAtLength(routeLen * p); car.setAttribute('cx', pt.x); car.setAttribute('cy', pt.y);
      $('#destination').classList.toggle('on', p > .92);
    }
    const resize = () => { size(); update(); };
    addEventListener('resize', resize);
    resize();
    scrollFns.push(update);
  }

  /* ---------- About: one continuous backdrop + chapter marker ---------- */
  const chapters = $$('main > section[data-bg]');
  if (chapters.length) {
    document.body.classList.add('tinted');
    const TONES = { late: '#fbf3f0', good: '#eef8f2' };
    const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const chEl = $('#chapter'), chNum = $('#chNum'), chName = $('#chName'), bar = $('#readBar');
    let lastCh = '01';
    if (chNum) odo(chNum, '01');
    scrollFns.push(() => {
      // Mix each section's colour by how much of the screen it fills.
      const vh = innerHeight, mix = [0, 0, 0]; let total = 0, cur = chapters[0];
      chapters.forEach(s => {
        const r = s.getBoundingClientRect(), w = Math.min(r.bottom, vh) - Math.max(r.top, 0);
        if (r.top <= vh * .45) cur = s;
        if (w <= 0) return;
        rgb(TONES[s.dataset.tone] || s.dataset.bg).forEach((v, i) => { mix[i] += v * w; });
        total += w;
      });
      if (total) root.style.setProperty('--pg', `rgb(${mix.map(v => Math.round(v / total)).join(',')})`);
      if (!chEl) return;
      chEl.classList.toggle('on', scrollY > 8);
      if (cur.dataset.ch !== lastCh || chName.textContent !== cur.dataset.name) {
        lastCh = cur.dataset.ch; odo(chNum, lastCh); chName.textContent = cur.dataset.name;
        chEl.classList.remove('swap'); chEl.offsetHeight; chEl.classList.add('swap');
      }
      const max = root.scrollHeight - vh;
      bar.style.transform = `scaleX(${max > 0 ? clamp(scrollY / max).toFixed(4) : 0})`;
    });
  }

  /* ---------- About: tickets tilt toward the pointer ---------- */
  if (!reduced) $$('[data-tilt]').forEach(el => {
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      el.style.transform = `perspective(800px) rotateY(${x * 14}deg) rotateX(${-y * 14}deg) translateY(-4px)`;
      el.style.setProperty('--gx', (x + .5) * 100 + '%'); el.style.setProperty('--gy', (y + .5) * 100 + '%');
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });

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
  const onScroll = () => { if (ticking) return; ticking = true; raf(() => { scrollFns.forEach(f => f()); ticking = false; }); };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();
})();
