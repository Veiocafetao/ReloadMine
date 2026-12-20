const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { inventoryChanges } = require('./public/admin-player');
const {
  recommendedEnchantments,
  enchantmentsConflict,
} = require('./public/admin-player');

test('Atalho máximo respeita conflitos e preserva encantamentos úteis', () => {
  const types = [
    'protection',
    'fire_protection',
    'blast_protection',
    'unbreaking',
    'mending',
    'infinity',
    'binding_curse',
  ].map((id) => ({ id, maxLevel: id === 'protection' ? 4 : 1 }));
  const result = recommendedEnchantments(types);
  assert.ok(result.some((e) => e.id === 'protection' && e.level === 4));
  assert.ok(result.some((e) => e.id === 'unbreaking'));
  assert.ok(result.some((e) => e.id === 'mending'));
  assert.ok(
    !result.some((e) =>
      [
        'fire_protection',
        'blast_protection',
        'infinity',
        'binding_curse',
      ].includes(e.id),
    ),
  );
  for (const a of result)
    for (const b of result)
      assert.equal(enchantmentsConflict(a.id, b.id), false);
});

test('Inventory comparison catches quantity, equipment and metadata changes', () => {
  const before = [
    { slot: 0, id: 'diamond', amount: 10, signature: 'a' },
    { slot: 'Head', id: 'iron_helmet', amount: 1, signature: 'b' },
    { slot: 2, id: 'bow', amount: 1, signature: 'c' },
  ];
  const after = [
    { slot: 0, id: 'diamond', amount: 7, signature: 'd' },
    { slot: 3, id: 'bow', amount: 1, signature: 'c' },
    { slot: 'Head', id: 'iron_helmet', amount: 1, signature: 'e' },
  ];
  assert.deepEqual(
    inventoryChanges(before, after).map((c) => c.slot),
    [0, 'Head', 2, 3],
  );
  assert.deepEqual(inventoryChanges(before, [...before].reverse()), []);
  assert.equal(
    inventoryChanges(
      [
        {
          slot: 0,
          id: 'bow',
          amount: 1,
          durability: { remaining: 10, max: 20 },
        },
      ],
      [
        {
          slot: 0,
          id: 'bow',
          amount: 1,
          durability: { remaining: 9, max: 20 },
        },
      ],
    ).length,
    1,
  );
  assert.deepEqual(inventoryChanges([], []), []);
});

test('Skin rendering supports front, back, slim and legacy PNG dimensions', () => {
  const script = fs.readFileSync(
    path.join(__dirname, 'public/admin-player.js'),
    'utf8',
  );
  for (const [width, height, back, slim] of [
    [64, 64, false, false],
    [128, 128, true, true],
    [64, 32, false, true],
    [128, 64, true, false],
  ]) {
    const calls = [];
    const context = {
      clearRect() {},
      save() {},
      restore() {},
      translate() {},
      scale() {},
      drawImage(...args) {
        calls.push(args);
      },
    };
    const canvas = {
      width: 192,
      height: 288,
      getContext: () => context,
      setAttribute() {},
    };
    const fixture = {
      render: null,
      Image: class {
        constructor() {
          this.naturalWidth = width;
          this.naturalHeight = height;
        }
        set src(value) {
          this.onload();
        }
      },
    };
    vm.runInNewContext(script + ';render=renderPlayerSkin;', fixture);
    fixture.render(canvas, 'fixture.png', back, slim);
    assert.equal(context.imageSmoothingEnabled, false);
    assert.equal(calls.length, height === width ? 12 : 7);
    for (const [, x, y, w, h] of calls) {
      assert.ok(x >= 0 && y >= 0 && x + w <= width && y + h <= height);
    }
    const scale = width / 64;
    assert.deepEqual(calls[0].slice(1, 5), [
      back ? 24 * scale : 8 * scale,
      8 * scale,
      8 * scale,
      8 * scale,
    ]);
    assert.equal(calls[2][3], (slim && height === width ? 3 : 4) * scale);
  }
});
