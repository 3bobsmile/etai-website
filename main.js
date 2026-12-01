(() => {
  const FORM_ENDPOINT = 'https://formsubmit.co/ajax/etaistudio2026@gmail.com';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mmss = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const mins = s => { s = Math.round(s); return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`; };

  /* ---------- Header: border + scroll progress ---------- */
  const topbar = $('.topbar');
  const onScrollHeader = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    topbar.style.setProperty('--scroll', max > 0 ? scrollY / max : 0);
    topbar.classList.toggle('scrolled', scrollY > 8);
  };

  /* ---------- Reveal on scroll ---------- */
  const reveals = $$('[data-reveal]');
  if ('IntersectionObserver' in window && !reduced) {
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { threshold: .12, rootMargin: '0px 0px -6% 0px' });
    reveals.forEach(el => io.observe(el));
  } else reveals.forEach(el => el.classList.add('in'));

  /* ---------- Toasts ---------- */
  const toastBox = $('#toasts');
  function toast(title, sub) {
    if (!toastBox) return;
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = '<span class="tick">✓</span><div><b></b><small></small></div>';
    $('b', t).textContent = title; $('small', t).textContent = sub;
    toastBox.append(t);
    while (toastBox.children.length > 3) toastBox.firstElementChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, 4200);
  }

  /* ---------- Hero: tilt-in + live card ---------- */
  const shot = $('#shot');
  const onScrollShot = () => {
    if (!shot || reduced) return;
    const r = shot.getBoundingClientRect();
    shot.style.setProperty('--tilt', clamp((r.top - innerHeight * .12) / (innerHeight * .75)).toFixed(3));
  };

  const heroCard = $('#heroCard');
  if (heroCard) {
    const TOTAL = 300; let elapsed = 216;
    const tick = () => {
      elapsed++;
      const pct = Math.min(100, Math.round(elapsed / TOTAL * 100));
      $('#heroBar').style.width = pct + '%';
      $('#heroPct').textContent = pct + '%';
      $('#heroElapsed').textContent = `${mins(elapsed)} elapsed`;
      if (elapsed >= TOTAL) {
        clearInterval(timer);
        heroCard.classList.replace('running', 'done');
        $('#heroStatus').textContent = 'Done';
        $('#heroElapsed').textContent = `Finished in ${mins(elapsed)}`;
        $('#heroEmpty').hidden = true;
        $('#heroDoneCol').append(heroCard);
        $('#heroRunCount').textContent = '1';
        $('#heroDoneCount').textContent = '1';
      }
    };
    const timer = setInterval(tick, 1000);
  }

  /* ---------- Story: scroll-driven session ---------- */
  const story = $('#how'), stage = $('#stage');
  const steps = $$('.step');
  const STORY_TOTAL = 298;
  let lastState = '';
  const onScrollStory = () => {
    if (!story) return;
    const r = story.getBoundingClientRect();
    const p = clamp(-r.top / (story.offsetHeight - innerHeight));
    let state, cur, local, f;
    if (p < .22) { state = 'tracking'; cur = 0; local = p / .22; f = 0; }
    else if (p < .78) { state = 'running'; cur = 1; f = (p - .22) / .56; local = f; }
    else { state = 'done'; cur = 2; local = (p - .78) / .22; f = 1; }

    if (state !== lastState) { stage.dataset.state = state; lastState = state; }
    steps.forEach((s, i) => {
      s.classList.toggle('on', i === cur);
      s.style.setProperty('--fill', i < cur ? 1 : i === cur ? local.toFixed(3) : 0);
    });

    const el = STORY_TOTAL * f;
    $('#storyBar').style.width = (f * 100).toFixed(1) + '%';
    $('#storyPct').textContent = Math.round(f * 100) + '%';
    $('#storyElapsed').textContent = mmss(el);
    const pill = $('#storyPill'), left = $('#storyLeft'), label = $('#storyLeftLabel');
    if (state === 'tracking') { pill.textContent = 'Tracking'; left.textContent = '~5:00'; label.textContent = 'estimated'; }
    else if (state === 'running') { pill.textContent = 'Running'; left.textContent = mmss(STORY_TOTAL - el); label.textContent = 'left'; }
    else { pill.textContent = 'Done'; left.textContent = 'Done'; label.textContent = 'in 4m 58s'; }
  };

  /* ---------- Why: words light up as you scroll ---------- */
  const why = $('#whyText');
  let words = [];
  if (why) {
    const frag = document.createDocumentFragment();
    why.childNodes.forEach(node => {
      const accent = node.nodeType === 1;
      node.textContent.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.append(part); return; }
        const w = document.createElement('span');
        w.className = 'w' + (accent ? ' accent' : '');
        w.textContent = part;
        frag.append(w);
      });
    });
    why.replaceChildren(frag);
    words = $$('.w', why);
    if (reduced) words.forEach(w => w.classList.add('lit'));
  }
  const onScrollWhy = () => {
    if (!words.length || reduced) return;
    const r = why.getBoundingClientRect();
    const p = clamp((innerHeight * .85 - r.top) / (r.height + innerHeight * .4));
    const n = Math.round(p * words.length);
    words.forEach((w, i) => w.classList.toggle('lit', i < n));
  };

  /* ---------- Try it: interactive board ---------- */
  const tryForm = $('#tryForm');
  if (tryForm) {
    const SPEED = 40, MAX_RUNNING = 3, MAX_DONE = 3;
    const cols = Object.fromEntries($$('.try-board .col').map(c => [c.dataset.col, c]));
    const list = k => $('.list', cols[k]);
    const queue = [];
    const rules = [[/test/i, 4.5], [/fix|bug|flaky/i, 3], [/refactor/i, 7], [/migrat|schema|database/i, 9], [/dark mode|style|css|ui/i, 5], [/doc|readme/i, 2], [/build|create|add/i, 6]];
    const estimate = text => {
      const hit = rules.find(([re]) => re.test(text));
      const base = hit ? hit[1] : 3 + (text.length % 5);
      return Math.max(1.5, base + (Math.random() - .5) * 1.5);
    };

    const refresh = () => Object.entries(cols).forEach(([, c]) => {
      const n = $('.list', c).children.length;
      $('.count', c).textContent = n;
      $('.empty', c).hidden = n > 0;
    });

    const move = (card, dest) => {
      const first = card.getBoundingClientRect();
      dest.prepend(card); refresh();
      if (reduced) return;
      const last = card.getBoundingClientRect();
      card.animate([{ transform: `translate(${first.left - last.left}px,${first.top - last.top}px)` }, { transform: 'none' }], { duration: 550, easing: 'cubic-bezier(.2,.7,.2,1)' });
    };

    const run = job => {
      const { card } = job;
      card.classList.add('running');
      $('.status', card).textContent = 'Running';
      $('.eta', card).innerHTML = `<span>Est. <b>~${Math.round(job.est)} min</b></span><b class="num left"></b>`;
      move(card, list('running'));
      const real = job.est * 60 * (.85 + Math.random() * .25);
      const start = performance.now(), dur = real * 1000 / SPEED;
      const bar = $('.bar span', card), left = $('.left', card);
      const step = now => {
        const f = clamp((now - start) / dur);
        bar.style.width = (f * 100).toFixed(1) + '%';
        left.textContent = `${mmss(real * (1 - f))} left`;
        if (f < 1) return requestAnimationFrame(step);
        card.classList.replace('running', 'done');
        $('.status', card).textContent = 'Done';
        $('.eta', card).innerHTML = `<span>Finished in</span><b class="num">${mins(real)}</b>`;
        move(card, list('done'));
        while (list('done').children.length > MAX_DONE) list('done').lastElementChild.remove();
        refresh();
        toast(job.title, `Finished in ${mins(real)} · come back whenever`);
        const next = queue.shift(); if (next) run(next);
      };
      requestAnimationFrame(step);
    };

    const track = title => {
      title = title.trim(); if (!title) return;
      const card = document.createElement('article');
      card.className = 'card';
      card.innerHTML = '<strong></strong><span class="status">Tracking</span><div class="eta"><span>Estimating…</span></div><div class="bar"><span></span></div>';
      $('strong', card).textContent = title;
      card.addEventListener('animationend', () => { card.style.animation = 'none'; }, { once: true });
      list('tracking').prepend(card); refresh();
      const job = { title, card, est: estimate(title) };
      setTimeout(() => {
        if (list('running').children.length < MAX_RUNNING) run(job);
        else { $('.eta', card).innerHTML = '<span>Queued · waiting for a free slot</span>'; queue.push(job); }
      }, 900);
    };

    tryForm.addEventListener('submit', e => { e.preventDefault(); const i = $('#tryInput'); track(i.value || i.placeholder.replace(/^e\.g\.\s*/, '')); i.value = ''; });
    $$('#tryChips button').forEach(b => b.addEventListener('click', () => track(b.textContent)));
    refresh();

    // Start one task on its own the first time the panel comes into view.
    if ('IntersectionObserver' in window) {
      const auto = new IntersectionObserver(([e]) => {
        if (e.isIntersecting) { auto.disconnect(); setTimeout(() => track('Fix the flaky CI build'), 700); }
      }, { threshold: .45 });
      auto.observe($('.try-panel'));
    }
  }

  /* ---------- Forms (FormSubmit → etaistudio2026@gmail.com) ---------- */
  async function send(form, msgEl, button, okText) {
    const label = button.textContent;
    button.disabled = true; button.textContent = 'Sending…';
    msgEl.className = 'form-msg'; msgEl.textContent = '';
    try {
      const res = await fetch(FORM_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form)))
      });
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
    send(waitlist, msg, $('button', waitlist), 'You’re on the list. We’ll be in touch when the beta opens.');
  });

  const contact = $('#contactForm');
  if (contact) contact.addEventListener('submit', e => {
    e.preventDefault();
    if (!contact.reportValidity()) return;
    send(contact, $('#contactMsg'), $('button', contact), 'Thanks! Your message is on its way. We’ll reply soon.');
  });

  /* ---------- Scroll loop ---------- */
  let ticking = false;
  const onScroll = () => {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => { onScrollHeader(); onScrollShot(); onScrollStory(); onScrollWhy(); ticking = false; });
  };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();
})();
