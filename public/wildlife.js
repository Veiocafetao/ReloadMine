'use strict';
// Small orthographic voxel renderer. Coordinates are local to each animal.
// Depth sorting lets the wings and fins cross the body as it turns.
function makeWildlife(canvas) {
  const c = canvas.getContext('2d', { alpha: true });
  const { sin, cos, PI } = Math;
  let w, h, scale;
  const hash = (i) => Math.abs(Math.sin(i * 42.15 + 18) * 7147.19) % 1;
  const unit = (x, y, z, angle) => [
    x,
    y * cos(angle) - z * sin(angle),
    y * sin(angle) + z * cos(angle),
  ];
  function model(x, y, size, turn, tilt, roll, build) {
    const queue = [];
    const project = (a, b, d) => {
      const u = a * cos(turn) + d * sin(turn),
        v = d * cos(turn) - a * sin(turn);
      const [, k, z] = unit(u, b, v, tilt);
      return [
        x + size * (u * cos(roll) - k * sin(roll)),
        y + size * (k * cos(roll) + u * sin(roll)),
        z,
      ];
    };
    function box(cx, cy, cz, sx, sy, sz, colors, wing = 0, hinge = 0) {
      const points = [];
      for (let i = 0; i < 8; i++) {
        const px = cx + sx * ((i & 1) - 0.5),
          py = cy + sy * (((i >> 1) & 1) - 0.5),
          pz = cz + sz * ((i >> 2) - 0.5);
        const [a, b, d] = unit(px, py - hinge, pz, wing);
        points.push(project(a, b + hinge, d));
      }
      for (const [idx, j] of [
        [[0, 2, 3, 1], 0],
        [[4, 5, 7, 6], 0],
        [[0, 1, 5, 4], 1],
        [[2, 6, 7, 3], 2],
        [[1, 3, 7, 5], 3],
        [[0, 4, 6, 2], 3],
      ]) {
        const quad = idx.map((i) => points[i]);
        const [a, b, d] = quad;
        if ((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) <= 0) continue;
        queue.push({
          z: quad.reduce((s, p) => s + p[2], 0),
          quad,
          color: typeof colors === 'string' ? colors : colors[j],
        });
      }
    }
    build(box);
    queue.sort((a, b) => a.z - b.z);
    c.lineWidth = 0.52;
    for (const { quad, color } of queue) {
      c.fillStyle = c.strokeStyle = color;
      c.beginPath();
      for (const p of quad) c.lineTo(p[0], p[1]);
      c.closePath();
      c.fill();
      c.stroke();
    }
  }
  function bee(x, y, size, t, sign) {
    c.save();
    c.translate(x, y);
    c.scale(sign, 1);
    model(
      0,
      0,
      size,
      -0.66 + 0.18 * sin(t * 1.4),
      0.26 + 0.13 * sin(t * 1.7),
      0.11 * sin(t * 2.7),
      (box) => {
        const dark = ['#522f19', '#925e29', '#311c16', '#392116'];
        const yellow = ['#ffb81d', '#ffed7b', '#c76b02', '#ffcf36'];
        for (const [x, s, col] of [
          [-4, 2, yellow],
          [-2, 2, dark],
          [0, 2, yellow],
          [2, 2, dark],
          [4, 2, yellow],
        ])
          box(x, 0, 0, s, 6, 6, col);
        box(-5.8, 0, 0, 1.6, 0.8, 0.8, '#412818');
        for (const side of [-1, 1]) {
          box(5.04, 0.15, side * 2, 0.16, 2, 1.5, '#17202a');
          box(5.13, -0.38, side * 2.2, 0.08, 0.71, 0.65, '#80d7fc');
          box(3.78, -3.73, side * 1.8, 0.65, 1.52, 0.67, dark);
          box(3.78, -4.42, side * 1.8, 1.1, 0.66, 0.97, dark);
          for (let i = 0; i < 3; i++) box(i * 2.1 - 2.1, 3.55, side * 1.8, 0.72, 1.3, 0.75, dark);
          const flap = side * (0.74 + 0.62 * sin(18 * t));
          box(
            -0.6,
            -3.2,
            side * 3,
            3.8,
            0.32,
            6,
            ['#a6ebffed', '#fcfff8ef', '#cbe3ecc9', '#9be0fcee'],
            flap,
            -3.1,
          );
        }
      },
    );
    c.restore();
  }
  function fish(x, y, size, t, dir, pitch = 0) {
    c.save();
    c.translate(x, y);
    c.scale(dir, 1);
    const swing = sin(6 * t);
    model(0, 0, size, 0.29 * sin(2 * t), 0.13, pitch + 0.12 * cos(2 * t), (box) => {
      const orange = ['#ff842b', '#ffd057', '#ae3613', '#ffad46'];
      for (const [x, s, col] of [
        [-3, 2, orange],
        [-1.5, 1, '#ffe8b8'],
        [0.5, 3, orange],
        [2.4, 0.8, '#fffce7'],
        [3.6, 1.6, orange],
      ])
        box(x, 0, 0, s, 3.9, 2.1, col);
      box(3.3, -0.35, 1.18, 0.82, 0.84, 0.4, '#151e2b');
      box(-5, 0, swing * 1.4, 2, 3.6, 0.45, orange);
      box(-4, 0, swing * 0.65, 1.1, 1.9, 0.7, '#e46420');
      box(0, -2.25, 0, 3, 0.8, 0.62, '#ff993f');
      box(0.2, 0.61, 1.4, 1.9, 1.18, 0.8, '#f45e16');
    });
    c.restore();
  }
  function gem(x, y, t, size) {
    const halo = c.createRadialGradient(x, y, 1, x, y, 10 * size);
    halo.addColorStop(0, '#61fffbb3');
    halo.addColorStop(1, '#31f6ff00');
    c.fillStyle = halo;
    c.fillRect(x - size * 10, y - size * 10, size * 20, size * 20);
    model(x, y, size, t * 0.92, 0.27, 0.14, (box) => {
      for (const [i, len] of [5, 7, 9, 11, 11, 9, 7, 5, 3, 1].entries()) {
        box(0, i - 4.5, 0, len, 1, Math.min(len, 4), ['#12dcda', '#edffff', '#066d88', '#0795b2']);
        box(-len / 2 + 0.45, i - 4.5, 0, 0.9, 1, Math.min(len, 4) + 0.12, '#89ffff');
        if (i < 4 && i > 0) box(-len / 2 + 1.5, i - 4.5, 2.12, 1, 1, 0.28, '#fff');
      }
    });
  }
  // Work in the coordinates of each painting, including its cover crop and the scrolling camera.
  const portrait = matchMedia('(max-aspect-ratio: 4/5)');
  const compact = matchMedia('(max-width: 800px)');
  const narrow = matchMedia('(max-width: 620px)');
  function inScene({ zoom, dx, dy, ax, ay }, width, height, align, draw) {
    const fit = Math.max(w / width, h / height);
    c.save();
    c.translate(
      dx + w * ax * (1 - zoom) + (w - width * fit) * align * zoom,
      dy + h * ay * (1 - zoom) + (h - height * fit) * 0.5 * zoom,
    );
    c.scale(fit * zoom, fit * zoom);
    draw();
    c.restore();
  }
  function glow(x, y, r, rgb, strength) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${strength})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function gleam(x, y, size, color) {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4,
        r = i % 2 ? size * 0.22 : size;
      c.lineTo(x + r * cos(a), y + r * sin(a) * 1.25);
    }
    c.closePath();
    c.fill();
  }
  function rays(x, y, length, t, alpha) {
    c.save();
    c.translate(x, y);
    const light = c.createLinearGradient(0, 0, 0, length);
    light.addColorStop(0, '#fffacd');
    light.addColorStop(1, 'rgba(178,251,255,0)');
    c.fillStyle = light;
    for (let i = 0; i < 7; i++) {
      const slope = -0.32 - i * 0.13 + 0.08 * sin(t * 0.57 + i * 0.4);
      c.globalAlpha = alpha * (0.66 + 0.34 * sin(t * 0.93 + i));
      c.beginPath();
      c.moveTo(-i * 4, 0);
      c.lineTo(length * slope, length);
      c.lineTo(length * (slope + 0.05 + hash(i) * 0.11), length);
      c.lineTo(-i * 4 + 4, 0);
      c.fill();
    }
    c.restore();
  }
  function falls(x, y, width, drop, t) {
    c.save();
    for (let i = 0; i < 32; i++) {
      const f = (hash(i * 8) + t * (0.73 + hash(i) * 0.75)) % 1;
      const xx = x + width * (hash(i * 13) - 0.5);
      c.fillStyle = i % 3 ? '#e6ffff' : '#8efaff';
      c.globalAlpha = sin(f * PI) * 0.68;
      c.fillRect(xx, y + f * drop, 0.45 + hash(i), 1 + f * drop * 0.16);
      const splash = (hash(i * 7) + t * 1.2) % 1;
      c.globalAlpha = (1 - splash) * 0.84;
      c.fillRect(
        xx + sin(i) * splash * width * 0.64,
        y + drop - 4 * splash * (1 - splash) * width * hash(i) * 0.64,
        1,
        1,
      );
    }
    c.restore();
  }
  function ripple(x, y, p, size) {
    c.save();
    c.globalAlpha = 0.88 * (1 - p);
    c.lineWidth = 0.8;
    c.strokeStyle = '#dfffff';
    c.beginPath();
    c.ellipse(x, y, size * p, size * p * 0.18, 0, 0, PI * 2);
    c.stroke();
    c.restore();
  }
  function lake(t, small, gentle) {
    const [width, waterline, depth] = small ? [203, 292, 72] : [520, 221, 57];
    if (small) {
      rays(174, 13, 179, t, 0.17);
      falls(46, 236, 11, 53, t);
    } else {
      rays(445, 8, 178, t, 0.21);
      falls(121, 150, 23, 67, t);
      falls(435, 95, 7, 22, t);
    }
    c.save();
    for (let i = 0; i < (small ? 65 : 155); i++) {
      const f = hash(i * 31 + 90);
      const x = (0.5 + (hash(i * 19) - 0.5) * (0.74 - 0.2 * f)) * width + sin(t * 1.47 + i) * 3;
      const y = waterline + f * depth + sin(i + t * 1.23) * 1.5;
      const flash = Math.max(0, sin(t * 2.25 + i * 12.3));
      c.globalAlpha = flash * 0.67;
      c.fillStyle = '#d8ffff';
      c.fillRect(x, y, (2 + 7 * f) * flash, 0.45 + f * 0.51);
      if (i % 9 === 0) gleam(x, y, flash * flash * 3.2, '#fffbd6');
    }
    c.restore();
    if (gentle) return;
    // A fish leaps between two expanding rings. Pitch follows the tangent to the arc.
    const cycle = t + 4.6;
    const dir = Math.floor(cycle / 5.6) % 2 ? -1 : 1;
    const phase = cycle % 5.6;
    const start = width * (dir === 1 ? 0.19 : 0.81);
    const base = waterline + depth * (small ? 1.12 : 0.42);
    const length = small ? 37 : 59;
    const lift = small ? 15 : 31;
    if (phase < 1.1) ripple(start, base, phase / 1.1, 15);
    const p = phase / 0.96;
    if (p < 1) {
      c.save();
      c.beginPath();
      c.rect(0, 0, width, base);
      c.clip();
      fish(
        start + p * length * dir,
        base + 3 - 4 * lift * p * (1 - p),
        small ? 0.97 : 1.37,
        t * 1.55,
        dir,
        Math.atan((4 * lift * (2 * p - 1)) / length),
      );
      c.restore();
    }
    if (phase > 0.92 && phase < 2.32) {
      const f = (phase - 0.92) / 1.4;
      const end = start + dir * length;
      ripple(end, base, f, 24);
      if (f > 0.15) ripple(end, base, (f - 0.15) / 0.85, 15);
      c.fillStyle = '#d6ffff';
      for (let i = 0; i < 11; i++) {
        const a = f * 2.5;
        if (a > 1) break;
        c.fillRect(
          end + sin(i * 5) * a * 16,
          base - 4 * a * (1 - a) * (3 + hash(i) * 8),
          1.1,
          1.35,
        );
      }
    }
  }
  function cavern(t) {
    for (const [x, y, r] of [
      [164, 83, 38],
      [228, 141, 16],
      [99, 203, 56],
      [502, 155, 30],
      [507, 62, 26],
    ]) {
      glow(x, y, r, '255,171,37', 0.31 + 0.11 * sin(t * 3 + x) + 0.05 * sin(t * 7 + y));
    }
    for (const [x, y] of [
      [41, 128],
      [67, 72],
      [109, 200],
      [61, 211],
      [86, 192],
      [167, 270],
      [126, 256],
      [70, 267],
    ]) {
      const shine = Math.max(0, cos(t * 1.57 + x)) ** 8;
      gleam(x, y, shine * 6, '#f2ffff');
    }
  }
  function water(top, t) {
    // The same ribbon covers the exact seam between the surface and reef.
    const s = Math.max(8, Math.round(w / 110));
    for (let i = 0; i * s < w; i++) {
      const x = i * s;
      const y = top + s * (0.44 * sin(i * 0.37 + t * 2) + 0.34 * cos(i * 0.15 - t * 1.9));
      c.fillStyle = '#9afaff73';
      c.fillRect(x, y - s * 1.6, s, 3 * s);
      c.fillStyle = '#33c6db';
      c.fillRect(x, y - s * 0.8, s, 2.2 * s);
      c.fillStyle = '#deffff';
      c.fillRect(x, y - s * 0.8, s, 3);
      c.fillStyle = '#038babcf';
      c.fillRect(x, y + s * 0.25, s, s * 1.48);
      c.fillStyle = '#0072918a';
      c.fillRect(x, y + s * 1.7, s, s * (1.5 + hash(i)));
      if (hash(i) > 0.45) {
        c.fillStyle = '#ddffffb3';
        c.fillRect(x, y - s * hash(i + 8) * 3, s * 0.66, 2);
      }
    }
  }
  // Build rocky cross-section once per viewport. Scroll moves the entire seam.
  const rock = document.createElement('canvas');
  function makeRocks() {
    const s = Math.max(26, Math.min(58, Math.round(w / 25), Math.floor(h * 0.065)));
    rock.width = w;
    rock.height = s * 5;
    const r = rock.getContext('2d');
    for (let j = 0; j < 5; j++)
      for (let i = 0; i * s < w; i++) {
        if ((j === 0 || j === 4) && hash(i + j * 93) < 0.55) continue;
        const x = i * s,
          y = j * s,
          seed = i * 23 + j * 331;
        const colors =
          j < 2
            ? ['#163d46', '#21515a', '#184852', '#22565a']
            : j === 2
              ? ['#192929', '#263333', '#1e2d2d', '#152424']
              : ['#37251e', '#472d20', '#39241c', '#33221c'];
        const ore = hash(seed) > 0.68;
        for (let b = 0; b < 8; b++)
          for (let a = 0; a < 8; a++) {
            const v = hash(seed + a * 11 + b * 63);
            r.fillStyle =
              ore && v > 0.89 ? (j < 3 ? '#46c7ca' : '#da9137') : colors[Math.floor(v * 4)];
            r.fillRect(x + (a * s) / 8, y + (b * s) / 8, s / 8 + 1, s / 8 + 1);
          }
        r.fillStyle = j < 2 ? '#99eaf739' : '#130c08a0';
        r.fillRect(x, y, s, 4);
        r.fillStyle = j < 3 ? '#06131d55' : '#ffac343a';
        r.fillRect(x, y + s - 4, s, 4);
      }
  }
  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    scale = Math.min(1.5, devicePixelRatio || 1);
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    c.setTransform(scale, 0, 0, scale, 0, 0);
    makeRocks();
  }
  function draw(t, surface, floor, scroll, px, py, frames, gentle) {
    c.clearRect(0, 0, w, h);
    if (gentle) t *= 0.66;
    const m = w < 700,
      size = Math.min(w, h);
    if (surface > 0) {
      c.save();
      c.beginPath();
      c.rect(0, 0, w, surface);
      c.clip();
      const small = portrait.matches;
      inScene(frames[0], small ? 203 : 520, small ? 430 : 293, 0.5, () => lake(t, small, gentle));
      // drifting leaves have independent depth and spin
      for (let i = 0; i < (gentle ? 0 : m ? 14 : 30); i++) {
        const f = hash(i + 9),
          p = (hash(i + 1) + t * (0.025 + f * 0.04)) % 1;
        const x = w * hash(i * 17) + sin(t * 0.79 + i) * 23 + px * f * 18;
        c.save();
        c.translate(x, p * h - scroll * (0.2 + f * 0.8));
        c.rotate(i + t * f * 2.6);
        c.fillStyle = i % 3 ? '#e8ff9acc' : '#7dc941de';
        c.fillRect(0, 0, 3 + f * 9, (2 + f * 5) * sin(t * 2 + i));
        c.restore();
      }
      const rise = Math.min(0, surface - h) * 0.68;
      const roam = gentle ? 0.36 : 1;
      const path = (m ? 0.1 : 0.078) * w * roam;
      bee(
        w * (m ? 0.153 : 0.175) + sin(t * 0.94) * path + px * 16,
        h * (m ? 0.445 : 0.54) + cos(t * 1.64) * h * (m ? 0.022 : 0.081) * roam + rise + py * 9,
        size * 0.0083,
        t,
        1,
      );
      bee(
        w * (m ? 0.78 : 0.815) + cos(t * 0.76) * path + px * 10,
        h * (m ? 0.168 : 0.34) + sin(t * 1.51) * h * (m ? 0.034 : 0.077) * roam + rise + py * 10,
        size * 0.0057,
        t + 5,
        -1,
      );
      c.restore();
    }
    if (surface < h && floor > 0) {
      c.save();
      c.beginPath();
      c.rect(0, surface, w, floor - surface);
      c.clip();
      inScene(frames[1], 520, 293, compact.matches ? 0.8 : 0.5, () => {
        rays(388, -5, 240, t, 0.22);
        for (const [x, y] of [
          [361, 107],
          [425, 83],
          [313, 164],
          [351, 173],
          [369, 240],
        ])
          glow(x, y, 24, '48,251,245', 0.21 + 0.17 * sin(t * 1.6 + x));
      });
      const delta = Math.max(0, surface) + Math.min(0, floor - h);
      for (let i = 0; i < 46; i++) {
        const seed = hash(i * 127),
          v = hash(i + 80);
        const x = (m ? 0.03 : 0.02) * w + w * 0.94 * seed + 15 * sin(i + t * 1.4),
          y = h * (1 - ((hash(i + 14) + t * (0.033 + v * 0.085) + (scroll / h) * v * 0.21) % 1));
        const r = 1 + v * v * 6;
        c.strokeStyle = '#9bffff5a';
        c.lineWidth = 1;
        c.beginPath();
        c.arc(x, y, r, 0, PI * 2);
        c.stroke();
        c.fillStyle = '#d7ffff99';
        c.fillRect(x - r * 0.56, y - r * 0.86, r * 0.6, r * 0.4);
      }
      for (let i = 0; i < 4; i++) {
        const phase = t * 0.66 + i * 0.255;
        const x =
          w * ((m ? 0.53 : 0.69) + (gentle ? 0.035 : m ? 0.32 : 0.18) * sin(phase) + 0.038 * i) -
          Math.min(w * 0.24, Math.max(0, (h - floor) * 0.4));
        // On phones the schools swim just above the text as it scrolls into view.
        const wave = sin(t * 1.3 + i * 4);
        const y = m
          ? frames[1].contentTop - 60 + i * 9 + wave * 8
          : h * (0.54 + wave * 0.041 + i * 0.047) + delta * 0.42;
        fish(x, y, (m ? 3.1 : 6.5) - i * 0.42, t + i, cos(phase) < 0 ? -1 : 1);
      }
      c.restore();
    }
    if (floor < h) {
      c.save();
      c.beginPath();
      c.rect(0, floor, w, h - floor);
      c.clip();
      inScene(frames[2], 520, 293, narrow.matches ? 0.18 : compact.matches ? 0.26 : 0.5, () =>
        cavern(t),
      );
      for (let i = 0; i < 42; i++) {
        const p = (hash(i) + t * (0.04 + hash(18 + i) * 0.12)) % 1;
        c.fillStyle = 'rgba(255,191,76,' + sin(p * PI) + ')';
        const s = 1 + hash(3 + i) * 3;
        c.fillRect(
          hash(55 + i) * w * 0.5 + sin(t + i) * 15,
          h * (1 - p) + Math.max(0, floor) * 0.43,
          s,
          s,
        );
      }
      const gx = (m ? 0.28 : 0.184) * w + px * 14;
      const gemBase = m ? frames[2].contentTop - 46 : h * 0.484 + Math.max(0, floor) * 0.71;
      const gy = gemBase + sin(2 * t) * 9;
      for (let i = 0; i < 11; i++) {
        const a = i * 2.4 + t * 1.56;
        const r = size * (0.048 + 0.023 * hash(i));
        gleam(
          gx + cos(a) * r,
          gy + sin(a) * r * 0.61,
          size * 0.006 * (1 + sin(i + t * 3)),
          '#cbfffc',
        );
      }
      gem(gx, gy, t, size * 0.0079);
      c.restore();
    }
    if (surface > (gentle ? 0 : -80) && surface < h + (gentle ? 0 : 80)) water(surface, t);
    if (floor > (gentle ? 0 : -rock.height) && floor < h + (gentle ? 0 : rock.height))
      c.drawImage(rock, 0, floor - rock.height * 0.5);
  }
  resize();
  return { draw, resize };
}
