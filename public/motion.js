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
  const motion = one('#motion'),
    reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (n) => Math.max(0, Math.min(1, n));
  let paused = false,
    anim = 0,
    last = 0,
    elapsed = 0;
  let pointerX = 0,
    pointerY = 0,
    px = 0,
    py = 0;
  let current = '',
    dirty = true;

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
  function paint() {
    const gentle = reduce.matches;
    const stillCamera = paused || gentle;
    const frames = [];
    const h = one('.journey').clientHeight;
    const a = shoreline.getBoundingClientRect().top;
    const b = cavern.getBoundingClientRect().top;
    const y = window.scrollY;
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
    logo.style.transform = stillCamera
      ? 'none'
      : 'translate3d(' +
        x * 11 +
        'px,' +
        (d * 8 - coastProgress * 85) +
        'px,0) rotate(' +
        x * 0.9 +
        'deg)';
    shoreline.querySelector('.report').style.transform = stillCamera
      ? 'none'
      : 'translate(' + -54 * (1 - coastProgress) + 'px,' + -52 * caveProgress + 'px)';
    cavern.querySelector('.guide').style.transform = stillCamera
      ? 'none'
      : 'translate(' + 44 * (1 - caveProgress) + 'px,' + 72 * (1 - caveProgress) + 'px)';
    wildlife.draw(elapsed, water, stone, y, x, d, frames, gentle, paused);
  }
  function tick(now) {
    anim = 0;
    if (document.hidden) return;
    if (dirty || now - last >= (reduce.matches ? 49 : 32)) {
      if (!paused) elapsed += Math.min(now - last, 75) / 1000;
      last = now;
      dirty = false;
      px += (pointerX - px) * 0.115;
      py += (pointerY - py) * 0.115;
      paint();
    }
    if (!paused) anim = requestAnimationFrame(tick);
  }
  function update() {
    dirty = true;
    if (!anim && !document.hidden) anim = requestAnimationFrame(tick);
  }
  function sync() {
    document.documentElement.classList.toggle('paused', paused);
    motion.title = paused ? 'Ativar animações' : 'Pausar animações';
    motion.setAttribute('aria-label', motion.title);
    motion.setAttribute('aria-pressed', String(paused));
    motion.querySelector('path').setAttribute('d', paused ? 'M6 4V20L19 12Z' : 'M8 5v14m8-14v14');
    update();
  }
  motion.onclick = () => {
    paused = !paused;
    sync();
  };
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
    if (paused || reduce.matches || !event.detail || event.target.closest('header, .dock, footer'))
      return;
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
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', () => {
    wildlife.resize();
    update();
  });
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(update);
    observer.observe(shoreline);
    observer.observe(one('.hero'));
  }
  one('.dock').hidden = false;
  document.documentElement.classList.add('animated');
  sync();
})();
