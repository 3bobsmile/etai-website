(() => {
  const FORM_ENDPOINT = 'https://formsubmit.co/ajax/etaistudio2026@gmail.com';
  const root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const easeOut = t => 1 - Math.pow(1 - t, 3);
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

    /* Assembly: the app's parts start scattered and come together as you scroll. */
    const pieces = [...$$('.ui-side > *'), $('.ui-top'), $('.ui-head'), $('.ui-summary'), ...$$('.ui-col'), codex];
    let sd = 11; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
    pieces.forEach((el, i) => {
      const side = el.closest('.ui-side');
      el._a = { dx: side ? -260 - rnd() * 260 : (rnd() - .35) * 640, dy: 140 + rnd() * 420, r: (rnd() - .5) * 46, d: rnd() * .4 };
      if (el.classList.contains('ui-col')) el._a = { dx: (i % 3 - 1) * 260, dy: 360 + rnd() * 200, r: (rnd() - .5) * 30, d: .25 + rnd() * .2 };
      if (el === codex) el._a = { dx: -420, dy: 120, r: -14, d: .05 };
    });
    let assembled = false;
    function assemble() {
      if (reduced || !wide()) { if (!assembled) { pieces.forEach(el => { el.style.transform = el.style.opacity = ''; }); frame.style.setProperty('--asm', 1); frame.classList.remove('assembling'); assembled = true; } return; }
      assembled = false;
      const r = frame.getBoundingClientRect();
      const p = clamp((innerHeight * .98 - r.top) / (innerHeight * .78));
      frame.style.setProperty('--asm', easeOut(clamp(p * 1.3)).toFixed(3));
      frame.classList.toggle('assembling', p < 1);
      pieces.forEach(el => {
        const a = el._a, k = 1 - easeOut(clamp((p - a.d) / (1 - a.d)));
        el.style.transform = k < .001 ? '' : `translate(${(a.dx * k).toFixed(1)}px,${(a.dy * k).toFixed(1)}px) rotate(${(a.r * k).toFixed(2)}deg)`;
        el.style.opacity = k < .001 ? '' : (1 - k * .85).toFixed(3);
      });
    }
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

  /* ---------- About: hanging project pass (drag to swing, hold to stamp) ---------- */
  const rig = $('#passRig');
  if (rig) {
    const card = $('.pass', rig);
    let th = reduced ? 0 : .32, w = 0, dragging = false, lastT = performance.now(), lastMouse = null;
    const STAMPS = [['Arrived', 'green'], ['On time', 'blue'], ['Approved', 'green'], ['Done', 'blue']];
    let stampIdx = 0, holdTimer = null, start = null, ring = $('#holdRing');
    const pivot = () => { const r = rig.parentElement.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top }; };

    function tick(now) {
      const dt = Math.min(.05, (now - lastT) / 1000); lastT = now;
      if (!dragging) { w += (-24 * Math.sin(th) - 1.6 * w) * dt; th += w * dt; }
      rig.style.transform = `rotate(${th}rad)`;
      raf(tick);
    }
    if (!reduced) raf(tick);

    // Mouse movement nearby nudges the pass like a breeze.
    rig.parentElement.parentElement.addEventListener('pointermove', e => {
      if (dragging || reduced) return;
      if (lastMouse) w += clamp((e.clientX - lastMouse) * .012, -.5, .5);
      lastMouse = e.clientX;
    });

    card.addEventListener('pointerdown', e => {
      e.preventDefault();
      card.setPointerCapture(e.pointerId);
      start = { x: e.clientX, y: e.clientY, t: performance.now(), mode: 'hold' };
      ring.style.left = e.clientX + 'px'; ring.style.top = e.clientY + 'px'; ring.classList.add('on');
      holdTimer = setTimeout(() => { if (start && start.mode === 'hold') { stamp(e.clientX, e.clientY); start.mode = 'done'; } ring.classList.remove('on'); }, 600);
    });
    card.addEventListener('pointermove', e => {
      if (!start) return;
      if (start.mode === 'hold' && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) { start.mode = 'drag'; clearTimeout(holdTimer); ring.classList.remove('on'); dragging = true; card.classList.add('grab'); }
      if (start.mode === 'drag') {
        const p = pivot(), nt = clamp(Math.atan2(-(e.clientX - p.x), e.clientY - p.y), -1.1, 1.1);
        w = (nt - th) / .016; th = nt;
      }
    });
    const end = () => { clearTimeout(holdTimer); ring.classList.remove('on'); if (dragging) { w = clamp(w, -8, 8); dragging = false; card.classList.remove('grab'); } start = null; };
    card.addEventListener('pointerup', end); card.addEventListener('pointercancel', end);

    function stamp(cx, cy) {
      // Convert the screen point into the card's own (unrotated) coordinates.
      const p = pivot(), dx = cx - p.x, dy = cy - p.y, c = Math.cos(-th), s = Math.sin(-th);
      const lx = dx * c - dy * s, ly = dx * s + dy * c;
      const x = lx + card.offsetWidth / 2, y = ly - card.offsetTop;
      const [label, tone] = STAMPS[stampIdx++ % STAMPS.length];
      const el = document.createElement('div');
      el.className = `pass-stamp ${tone}`; el.innerHTML = `<span>✓</span>${label}`;
      el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.setProperty('--r', (Math.random() * 40 - 20) + 'deg');
      card.append(el);
      $$('.pass-stamp', card).slice(0, -5).forEach(s => s.remove());
      w += (Math.random() - .5) * 1.2;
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
