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
    audio = one('#audio'),
    reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (n) => Math.max(0, Math.min(1, n));
  let paused = reduce.matches,
    anim = 0,
    last = 0,
    elapsed = 0;
  let pointerX = 0,
    pointerY = 0,
    px = 0,
    py = 0;
  let current = '',
    dirty = true;
  const sound = createSound();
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
  function createSound() {
    let ctx, master, low, wind;
    function mix(scene) {
      if (!ctx) return;
      const target = scene === '#servidor' ? 190 : scene === '#guia' ? 670 : 1250;
      low.frequency.setTargetAtTime(target, ctx.currentTime, 0.26);
      wind.frequency.setTargetAtTime(
        scene === '#servidor' ? 84 : scene === '#guia' ? 110 : 220,
        ctx.currentTime,
        0.33,
      );
    }
    async function toggle() {
      if (!ctx) {
        ctx = new AudioContext();
        const sound = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
        const samples = sound.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        const source = ctx.createBufferSource();
        source.buffer = sound;
        source.loop = true;
        low = ctx.createBiquadFilter();
        low.type = 'lowpass';
        low.Q.value = 0.28;
        const high = ctx.createBiquadFilter();
        high.type = 'highpass';
        high.frequency.value = 85;
        master = ctx.createGain();
        master.gain.value = 0;
        source.connect(high).connect(low).connect(master).connect(ctx.destination);
        source.start();
        wind = ctx.createOscillator();
        wind.type = 'sine';
        const gain = ctx.createGain();
        gain.gain.value = 0.04;
        const tide = ctx.createOscillator(),
          depth = ctx.createGain();
        tide.frequency.value = 0.135;
        depth.gain.value = 0.032;
        tide.connect(depth).connect(gain.gain);
        wind.connect(gain).connect(master);
        wind.start();
        tide.start();
        mix(current);
      }
      const on = audio.getAttribute('aria-pressed') !== 'true';
      if (on) await ctx.resume();
      master.gain.setTargetAtTime(on ? 0.19 : 0, ctx.currentTime, 0.12);
      audio.setAttribute('aria-pressed', String(on));
      audio.title = on ? 'Silenciar ambiente' : 'Ativar som ambiente';
      audio.setAttribute('aria-label', audio.title);
    }
    return {
      mix,
      toggle,
      visibility() {
        if (!ctx) return;
        if (document.hidden) ctx.suspend();
        else if (audio.getAttribute('aria-pressed') === 'true') ctx.resume();
      },
    };
  }
  if (!window.AudioContext) audio.hidden = true;
  audio.onclick = () => sound.toggle().catch(() => show('O navegador não liberou o áudio.'));
  function paint() {
    const h = one('.journey').clientHeight;
    const a = shoreline.getBoundingClientRect().top;
    const b = cavern.getBoundingClientRect().top;
    const y = window.scrollY;
    const coastProgress = clamp(1 - a / h),
      caveProgress = clamp(1 - b / h);
    // Accelerate the edges just outside the viewport, leaving each chapter at rest.
    const line = (top, overscan) => (paused ? top : top + (2 * clamp(top / h) - 1) * overscan);
    const water = line(a, 84),
      stone = line(b, Math.min(164, Math.max(100, h * 0.22)));
    const section = b <= h * 0.49 ? '#guia' : a <= h * 0.49 ? '#servidor' : '#inicio';
    if (current !== section) {
      current = section;
      sound.mix(section);
      for (const link of links) {
        if (link.hash === current) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      }
    }
    header.classList.toggle('away', y > 60);
    reef.style.clipPath = 'inset(' + Math.max(0, water) + 'px 0 0)';
    mine.style.clipPath = 'inset(' + Math.max(0, stone) + 'px 0 0)';
    const x = paused ? 0 : px,
      d = paused ? 0 : py;
    const camera = (layer, depth, ax, ay, move) => {
      layer.firstElementChild.style.transform = paused
        ? 'none'
        : 'translate3d(' + -x * 5 + 'px,' + (move - d * 4) + 'px,0) scale(' + (1.045 + depth) + ')';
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
    logo.style.transform = paused
      ? 'none'
      : 'translate3d(' +
        x * 11 +
        'px,' +
        (d * 8 - coastProgress * 85) +
        'px,0) rotate(' +
        x * 0.9 +
        'deg)';
    shoreline.querySelector('.report').style.transform = paused
      ? 'none'
      : 'translate(' + -54 * (1 - coastProgress) + 'px,' + -52 * caveProgress + 'px)';
    cavern.querySelector('.guide').style.transform = paused
      ? 'none'
      : 'translate(' + 44 * (1 - caveProgress) + 'px,' + 72 * (1 - caveProgress) + 'px)';
    wildlife.draw(elapsed, water, stone, y, x, d, paused);
  }
  function tick(now) {
    anim = 0;
    if (document.hidden) return;
    if (dirty || now - last >= 32) {
      elapsed += paused ? 0 : Math.min(now - last, 75) / 1000;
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
  reduce.addEventListener('change', () => {
    paused = reduce.matches;
    sync();
  });
  document.addEventListener('visibilitychange', () => {
    sound.visibility();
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
