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
  function fish(x, y, size, t, dir) {
    c.save();
    c.translate(x, y);
    c.scale(dir, 1);
    const swing = sin(6 * t);
    model(0, 0, size, 0.29 * sin(2 * t), 0.13, 0.12 * cos(2 * t), (box) => {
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
  function draw(t, surface, floor, scroll, px, py, paused) {
    c.clearRect(0, 0, w, h);
    if (paused) return;
    const m = w < 700,
      size = Math.min(w, h);
    if (surface > 0) {
      c.save();
      c.beginPath();
      c.rect(0, 0, w, surface);
      c.clip();
      // drifting leaves have independent depth and spin
      for (let i = 0; i < (m ? 12 : 26); i++) {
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
      const rise = (surface - h) * 0.68;
      bee(
        w * (m ? 0.15 : 0.228) + sin(t * 0.84) * w * 0.034 + px * 16,
        h * (m ? 0.44 : 0.53) + cos(t * 1.7) * 12 + rise + py * 9,
        size * 0.0083,
        t,
        1,
      );
      bee(
        w * (m ? 0.8 : 0.77) + cos(t * 0.64) * w * 0.03 + px * 10,
        h * (m ? 0.132 : 0.32) + sin(t * 1.84) * 10 + rise + py * 10,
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
        const x =
          w * (0.7 + 0.115 * sin(t * 0.52 + i * 0.23) + 0.05 * i) -
          Math.min(w * 0.24, Math.max(0, (h - floor) * 0.4));
        const y =
          h * ((m ? 0.155 : 0.54) + sin(t * 1.3 + i * 4) * 0.041 + i * 0.047) + delta * 0.42;
        fish(x, y, (m ? 3.1 : 6.5) - i * 0.42, t + i, cos(t * 0.52 + i * 0.23) < 0 ? -1 : 1);
      }
      c.restore();
    }
    if (floor < h) {
      c.save();
      c.beginPath();
      c.rect(0, floor, w, h - floor);
      c.clip();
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
      gem(
        (m ? 0.28 : 0.184) * w + px * 14,
        h * (m ? 0.155 : 0.484) + sin(2 * t) * 9 + Math.max(0, floor) * 0.71,
        t,
        size * 0.0079,
      );
      c.restore();
    }
    if (surface > -80 && surface < h + 80) water(surface, t);
    if (floor > -rock.height && floor < h + rock.height)
      c.drawImage(rock, 0, floor - rock.height * 0.5);
  }
  resize();
  return { draw, resize };
}
