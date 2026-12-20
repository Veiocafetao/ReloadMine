'use strict';
function renderPlayerSkin(canvas, source, back = false, slim = false) {
  const context = canvas.getContext('2d');
  const image = new Image();
  const draw = () => {
    const scale = image.naturalWidth / 64;
    const modern = image.naturalHeight >= image.naturalWidth;
    const arm = slim && modern ? 3 : 4;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingEnabled = false;
    const unit = canvas.width / 24;
    function part(x, y, w, h, dx, dy, mirror = false) {
      context.save();
      context.translate(dx * unit, dy * unit);
      if (mirror) {
        context.translate(w * unit, 0);
        context.scale(-1, 1);
      }
      context.drawImage(
        image,
        x * scale,
        y * scale,
        w * scale,
        h * scale,
        0,
        0,
        w * unit,
        h * unit,
      );
      context.restore();
    }
    const left = back ? 12 : 8,
      right = back ? 8 : 12;
    part(back ? 24 : 8, 8, 8, 8, 8, 1);
    part(back ? 32 : 20, 20, 8, 12, 8, 9);
    part(back ? 48 + arm : 44, 20, arm, 12, back ? 16 : 8 - arm, 9);
    if (modern) part(back ? 40 + arm : 36, 52, arm, 12, back ? 8 - arm : 16, 9);
    else part(back ? 52 : 44, 20, 4, 12, back ? 4 : 16, 9, true);
    part(back ? 12 : 4, 20, 4, 12, left, 21);
    if (modern) part(back ? 28 : 20, 52, 4, 12, right, 21);
    else part(back ? 12 : 4, 20, 4, 12, right, 21, true);
    part(back ? 56 : 40, 8, 8, 8, 8, 1);
    if (modern) {
      part(back ? 32 : 20, 36, 8, 12, 8, 9);
      part(back ? 48 + arm : 44, 36, arm, 12, back ? 16 : 8 - arm, 9);
      part(back ? 56 + arm : 52, 52, arm, 12, back ? 8 - arm : 16, 9);
      part(back ? 12 : 4, 36, 4, 12, left, 21);
      part(back ? 12 : 4, 52, 4, 12, right, 21);
    }
  };
  image.onload = draw;
  image.onerror = () => {
    image.onerror = null;
    image.src = '/default-skin.png';
    canvas.setAttribute(
      'aria-label',
      'Personagem padrão · não foi possível carregar a skin',
    );
  };
  image.src = source;
}
function inventoryChanges(before, after) {
  const older = new Map(before.map((item) => [item.slot, item]));
  const newer = new Map(after.map((item) => [item.slot, item]));
  const slots = [...new Set([...older.keys(), ...newer.keys()])];
  return slots.flatMap((slot) => {
    const a = older.get(slot),
      b = newer.get(slot);
    const unchanged =
      a &&
      b &&
      (a.signature && b.signature
        ? a.signature === b.signature
        : JSON.stringify(a) === JSON.stringify(b));
    return unchanged ? [] : [{ slot, before: a, after: b }];
  });
}
const enchantmentConflictGroups = [
  [
    'protection',
    'fire_protection',
    'blast_protection',
    'projectile_protection',
  ],
  ['sharpness', 'smite', 'bane_of_arthropods', 'density', 'breach'],
  ['fortune', 'silk_touch'],
  ['depth_strider', 'frost_walker'],
  ['mending', 'infinity'],
  ['multishot', 'piercing'],
  ['riptide', 'loyalty'],
  ['riptide', 'channeling'],
];
function enchantmentsConflict(a, b) {
  a = a.replace(/^minecraft:/, '');
  b = b.replace(/^minecraft:/, '');
  return (
    a !== b &&
    enchantmentConflictGroups.some(
      (group) => group.includes(a) && group.includes(b),
    )
  );
}
function recommendedEnchantments(types) {
  const preferred = [
    'protection',
    'sharpness',
    'density',
    'fortune',
    'depth_strider',
    'mending',
    'multishot',
    'loyalty',
    'channeling',
  ];
  const entries = types
    .filter((type) => !/curse|binding|vanishing/.test(type.id))
    .slice();
  entries.sort((a, b) => {
    const rank = (id) => {
      const n = preferred.indexOf(id.replace(/^minecraft:/, ''));
      return n < 0 ? 100 : n;
    };
    return rank(a.id) - rank(b.id);
  });
  const result = [];
  for (const type of entries)
    if (!result.some((e) => enchantmentsConflict(e.id, type.id)))
      result.push({ id: type.id, level: type.maxLevel });
  return result;
}
if (typeof module !== 'undefined')
  module.exports = {
    inventoryChanges,
    renderPlayerSkin,
    enchantmentsConflict,
    recommendedEnchantments,
  };
