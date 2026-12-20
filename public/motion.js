'use strict';
(() => {
  const header = document.querySelector('header');
  const menu = document.getElementById('menu');
  const links = [...document.querySelectorAll('#links a[href^="#"]')];
  const scene = document.querySelector('.scene img');
  const motion = document.getElementById('motion');
  const canvas = document.querySelector('.scene canvas');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduce.matches;
  function toggle(open) {
    header.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
  }
  menu.onclick = (e) => {
    const open = !header.classList.contains('open');
    toggle(open);
    if (open && e.detail === 0) links[0].focus();
  };
  document.addEventListener('click', (e) => {
    if (!menu.contains(e.target)) toggle(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && header.classList.contains('open')) {
      toggle(false);
      menu.focus();
    }
  });
  header.addEventListener('focusout', (e) => {
    if (!header.contains(e.relatedTarget)) toggle(false);
  });
  let queued = false;
  function update() {
    queued = false;
    header.classList.toggle('scrolled', scrollY > 16);
    const end = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    const current =
      end || document.getElementById('guia').getBoundingClientRect().top < innerHeight * 0.44
        ? '#guia'
        : document.getElementById('servidor').getBoundingClientRect().top < innerHeight * 0.44
          ? '#servidor'
          : '#inicio';
    for (const link of links) {
      if (link.hash === current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    scene.style.transform =
      'translateY(' + (paused ? 0 : Math.min(115, Math.max(0, scrollY) * 0.16)) + 'px)';
  }
  function enqueue() {
    if (!queued) {
      queued = true;
      requestAnimationFrame(update);
    }
  }
  addEventListener('scroll', enqueue, { passive: true });
  update();

  const ctx = canvas.getContext('2d');
  const sparks = Array.from({ length: 52 }, (_, i) => ({
    x: Math.random(),
    phase: Math.random(),
    life: 5000 + Math.random() * 6500,
    size: 1 + Math.random() * 2.5,
    color: i % 4 ? '#ffca76' : '#fff0b8',
  }));
  let active = true,
    frame = 0,
    last = 0;
  function draw(t) {
    frame = requestAnimationFrame(draw);
    if (t - last < 32) return;
    last = t;
    const { width: w, height: h } = canvas;
    ctx.clearRect(0, 0, w, h);
    for (const s of sparks.slice(0, w < 700 ? 22 : 52)) {
      const p = (s.phase + t / s.life) % 1;
      const x = s.x * w + Math.sin(p * 4 + s.phase * 15) * 27;
      const y = h * (1 - p * 0.9);
      ctx.globalAlpha = 0.85 * Math.sin(p * Math.PI) ** 2;
      ctx.fillStyle = s.color;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 6;
      ctx.fillRect(x, y, s.size, s.size);
    }
  }
  function sync() {
    cancelAnimationFrame(frame);
    document.documentElement.classList.toggle('paused', paused);
    const label = paused ? 'Ativar animações' : 'Pausar animações';
    motion.title = label;
    motion.setAttribute('aria-label', label);
    motion.setAttribute('aria-pressed', String(paused));
    if (!paused && active && !document.hidden && ctx) frame = requestAnimationFrame(draw);
    else ctx?.clearRect(0, 0, canvas.width, canvas.height);
    update();
  }
  function resize() {
    canvas.width = canvas.clientWidth;
    canvas.height = canvas.clientHeight;
    enqueue();
  }
  resize();
  addEventListener('resize', resize);
  motion.hidden = false;
  motion.onclick = () => {
    paused = !paused;
    sync();
  };
  reduce.addEventListener('change', () => {
    paused = reduce.matches;
    sync();
  });
  document.addEventListener('visibilitychange', sync);
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === canvas) {
          active = entry.isIntersecting;
          sync();
        } else if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          observer.unobserve(entry.target);
        }
      }
    });
    observer.observe(canvas);
    document.querySelectorAll('[data-reveal]').forEach((e) => observer.observe(e));
  }
  sync();
})();
