'use strict';
(() => {
  const one = (selector) => document.querySelector(selector);
  const header = one('header'),
    menu = one('#menu'),
    links = [...document.querySelectorAll('#links a[href^="#"]')];
  const surface = one('.shore'),
    reef = one('.reef'),
    mine = one('.mine');
  const shoreline = one('#servidor'),
    cavern = one('#guia'),
    logo = one('h1');
  const wildlife = makeWildlife(one('#wildlife'));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (n) => Math.max(0, Math.min(1, n));
  let anim = 0,
    last = 0,
    elapsed = 0;
  let pointerX = 0,
    pointerY = 0,
    px = 0,
    py = 0;
  let current = '',
    dirty = true;

  const emblem = one('.emblem');
  const brandName = one('.brand-name');
  const compactLogo = one('.brand-crest');
  const intro = [...document.querySelectorAll('.tagline, .live, .actions .cta, .address, .dive')];
  let introRows = [];
  let logoProgress;
  const smooth = (value) => {
    const p = clamp(value);
    return p * p * (3 - 2 * p);
  };

  // Layout boxes never move with their children. Read these first so a transform
  // cannot change its own progress or force repeated layout during a frame.
  let layoutDirty = true;
  let pieces = [];
  let reportTop, guideTop;
  function documentTop(element) {
    let top = 0;
    for (let parent = element; parent; parent = parent.offsetParent) top += parent.offsetTop;
    return top;
  }
  function measureContent() {
    reportTop = documentTop(one('.report'));
    guideTop = documentTop(one('.guide'));
    const selectors = [
      '.report > :not(.stats)',
      '#players > span',
      '.stats > div',
      '.guide h2',
      '#tabs button',
      '.guide li',
      '.fields button',
      '.launch',
      'footer > *',
    ];
    const candidates = [...document.querySelectorAll(selectors.join(','))].filter(
      (node) => node.id !== 'players' || !node.childElementCount,
    );
    const playerList = one('#players');
    if (playerList.childElementCount) playerList.classList.remove('story-piece');
    pieces = candidates.map((element) => ({
      element,
      top: documentTop(element),
      height: element.offsetHeight,
      isAction: element.matches('.next, .launch'),
      delay: 0,
    }));
    introRows = intro.map((element) => ({ element, top: documentTop(element) }));
    // Stagger neighbours in a row, then start over when a row wraps on mobile.
    let column = 0;
    for (let i = 0; i < pieces.length; i++) {
      const item = pieces[i];
      column = i && Math.abs(pieces[i - 1].top - item.top) < 6 ? column + 1 : 0;
      item.delay = Math.min(column, 4) * 0.034;
      item.element.classList.add('story-piece');
    }
    layoutDirty = false;
  }
  function revealContent(y, h) {
    const end = document.documentElement.scrollHeight - h;
    const distance = Math.min(248, h * 0.26);
    for (const { element, top } of introRows) {
      const fade = smooth((y - top + Math.min(245, h * 0.38)) / Math.min(174, h * 0.27));
      element.style.setProperty('--leaving', fade.toFixed(3));
    }
    for (const item of pieces) {
      const { element, top, height, delay } = item;
      // Make the last action readable when a menu link lands on its chapter.
      const span = item.isAction ? Math.min(distance, height + 44) : distance;
      const finish = Math.min(top - h + span + h * delay, end - 8);
      const start = Math.min(top - h + h * delay, finish - 48);
      const progress = smooth((y - start) / (finish - start));
      const leaving = smooth((y - top - height + 126) / 108);
      const value = Math.max(1 - progress, leaving);
      const key = value === 0 ? '0' : (leaving ? -value : value).toFixed(3);
      if (key === item.key) continue;
      item.key = key;
      element.style.setProperty('--arrive', key);
      element.style.setProperty('--reveal', (1 - value).toFixed(3));
    }
  }

  function moveLogo(box, target, y, h, x, d, gentle, delta) {
    const travel = Math.max(120, Math.min(h * 0.5, box.top + y + box.height - 55));
    const goal = clamp(y / travel);
    // Ease wheel steps, limiting the lag so the mark stays clear of the slogan.
    if (logoProgress == null || gentle || Math.abs(goal - logoProgress) > 0.5) {
      logoProgress = goal;
    } else {
      const lag = Math.min(0.15, 38 / travel);
      const gap = (logoProgress - goal) * Math.exp(-delta / 48);
      logoProgress = goal + Math.max(-lag, Math.min(lag, gap));
      if (Math.abs(gap) < 0.001) logoProgress = goal;
    }
    const phase = logoProgress;
    // Ease into the fixed copy only over the last few pixels to avoid flicker.
    const dock = gentle ? smooth((phase - 0.38) / 0.4) : smooth((phase - 0.94) / 0.06);
    brandName.style.opacity = 1 - smooth((phase - 0.34) / 0.34);
    compactLogo.style.opacity = dock;
    emblem.style.opacity = 1 - (gentle ? smooth((phase - 0.09) / 0.6) : dock);
    if (phase >= 1 || !box.width) return;
    const shiftX = target.left + target.width / 2 - box.left - box.width / 2;
    const shiftY = target.top + target.height / 2 - box.top - box.height / 2;
    const remaining = 1 - phase;
    const arc = Math.sin(phase * Math.PI);
    const scale = gentle
      ? 1 - phase * 0.22
      : 1 + (target.width / box.width - 1) * (1 - remaining ** 1.7);
    const tx = gentle ? 0 : shiftX * smooth(phase) + x * 9 * remaining;
    const ty = gentle ? 0 : y + (shiftY - y) * smooth(phase) + d * 7 * remaining;
    const roll = gentle ? 0 : -4 * arc + x * remaining;
    const tilt = gentle ? 0 : 13 * arc - d * 4 * remaining;
    emblem.style.transform = `translate3d(${tx}px,${ty}px,0) perspective(1100px) rotateX(${tilt}deg) rotateZ(${roll}deg) scale(${scale})`;
    emblem.style.filter = `brightness(${1 + arc * 0.19}) drop-shadow(0 0 ${arc * 16}px rgba(255,191,59,${arc * 0.52}))`;
  }

  function setOpen(open) {
    header.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
  }
  menu.onclick = (e) => {
    const open = !header.classList.contains('open');
    setOpen(open);
    if (open && e.detail === 0) links[0].focus();
  };
  document.addEventListener('click', (e) => {
    if (!menu.contains(e.target)) setOpen(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && header.classList.contains('open')) {
      setOpen(false);
      menu.focus();
    }
  });
  header.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !header.contains(e.relatedTarget)) setOpen(false);
  });
  function paint(scrollChanged, delta) {
    const gentle = reduce.matches;
    const stillCamera = gentle;
    const frames = [];
    const h = one('.journey').clientHeight;
    const a = shoreline.getBoundingClientRect().top;
    const b = cavern.getBoundingClientRect().top;
    const y = Math.max(0, window.scrollY);
    if (layoutDirty) measureContent();
    const box = logo.getBoundingClientRect();
    const target = compactLogo.getBoundingClientRect();
    if (scrollChanged) revealContent(y, h);
    const coastProgress = clamp(1 - a / h),
      caveProgress = clamp(1 - b / h);
    // Accelerate the edges just outside the viewport, leaving each chapter at rest.
    const line = (top, overscan) => (stillCamera ? top : top + (2 * clamp(top / h) - 1) * overscan);
    const water = line(a, 84),
      stone = line(b, Math.min(164, Math.max(100, h * 0.22)));
    const section = b <= h * 0.49 ? '#guia' : a <= h * 0.49 ? '#servidor' : '#inicio';
    if (current !== section) {
      current = section;
      for (const link of links) {
        if (link.hash === current) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      }
    }
    header.classList.toggle('away', y > 60);
    reef.style.clipPath = 'inset(' + Math.max(0, water) + 'px 0 0)';
    mine.style.clipPath = 'inset(' + Math.max(0, stone) + 'px 0 0)';
    const x = stillCamera ? 0 : px,
      d = stillCamera ? 0 : py;
    const camera = (layer, depth, ax, ay, move) => {
      const zoom = stillCamera ? 1 : 1.045 + depth;
      const dx = stillCamera ? 0 : -x * 5;
      const dy = stillCamera ? 0 : move - d * 4;
      frames.push({ zoom, dx, dy, ax: ax / 100, ay: ay / 100 });
      layer.firstElementChild.style.transform = `translate3d(${dx}px,${dy}px,0) scale(${zoom})`;
      layer.firstElementChild.style.transformOrigin = ax + '% ' + ay + '%';
    };
    camera(surface, 0.35 * coastProgress, 50, 78, Math.min(0, water - h) * 0.81);
    camera(
      reef,
      0.21 * (1 - coastProgress) + 0.3 * caveProgress,
      71,
      62,
      Math.max(0, water) * 0.76 + Math.min(0, stone - h) * 0.58,
    );
    camera(mine, 0.31 * (1 - caveProgress), 26, 56, Math.max(0, stone) * 0.58);
    frames[1].contentTop = reportTop - y;
    frames[2].contentTop = guideTop - y;
    moveLogo(box, target, y, h, x, d, gentle, delta);
    wildlife.draw(elapsed, water, stone, y, x, d, frames, gentle);
  }
  function tick(now) {
    anim = 0;
    if (document.hidden) return;
    if (dirty || now - last >= (reduce.matches ? 49 : 32)) {
      const delta = Math.min(now - last, 75);
      elapsed += delta / 1000;
      last = now;
      px += (pointerX - px) * 0.115;
      py += (pointerY - py) * 0.115;
      paint(dirty, delta);
      dirty = false;
    }
    anim = requestAnimationFrame(tick);
  }
  function update() {
    dirty = true;
    if (!anim && !document.hidden) anim = requestAnimationFrame(tick);
  }
  reduce.addEventListener('change', update);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(anim);
      anim = 0;
      return;
    }
    last = performance.now();
    update();
  });
  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      pointerX = (e.clientX / innerWidth) * 2 - 1;
      pointerY = (e.clientY / innerHeight) * 2 - 1;
    },
    { passive: true },
  );
  document.addEventListener('click', (event) => {
    if (reduce.matches || !event.detail || event.target.closest('header, footer')) return;
    if (!Element.prototype.animate) return;
    const tones = current === '#servidor' ? ['#5fe9ff', '#c7fff9'] : ['#ffba32', '#fffacf'];
    for (let i = 0; i < 9; i++) {
      const spark = document.createElement('span');
      spark.className = 'spark';
      spark.style.background = tones[i % 2];
      spark.style.left = event.clientX + 'px';
      spark.style.top = event.clientY + 'px';
      document.body.append(spark);
      const a = (i * 2 * Math.PI) / 9;
      const reach = 34 + Math.random() * 38;
      const x = Math.cos(a) * reach,
        y = Math.sin(a) * reach;
      const flight = spark.animate(
        [
          { transform: 'translate(0,0) scale(.55)' },
          { transform: `translate(${x * 0.75}px,${y * 0.75 - 10}px) rotate(80deg)`, offset: 0.48 },
          { transform: `translate(${x}px,${y + 15}px) rotate(160deg) scale(0)`, opacity: 0 },
        ],
        { duration: 510 + Math.random() * 210, easing: 'ease-out' },
      );
      flight.onfinish = () => spark.remove();
    }
  });
  function reflow() {
    layoutDirty = true;
    update();
  }
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', () => {
    wildlife.resize();
    reflow();
  });
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(reflow);
    for (const node of document.querySelectorAll(
      '.chapter, .report, .guide, #players, .hero-copy, footer',
    ))
      observer.observe(node);
  }
  if (window.MutationObserver) {
    new MutationObserver(reflow).observe(one('#players'), { childList: true });
  }
  if (document.fonts) {
    document.fonts.ready.then(reflow);
  }
  document.documentElement.classList.add('animated');
  update();
})();
