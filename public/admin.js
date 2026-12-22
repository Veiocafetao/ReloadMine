'use strict';
const testEnvironment = location.pathname === '/admin-test';
const altareEnvironment = location.pathname === '/admin-altare';
const apiPrefix = altareEnvironment
  ? '/api/admin-altare/'
  : testEnvironment
    ? '/api/admin-test/'
    : '/api/admin/';
const $ = (id) => document.getElementById(id);
let current = null,
  selected = '',
  kind = '',
  timer,
  requesting = false,
  actionInProgress = false;
let selectedSlot = null,
  selectedSignature = null,
  itemQuantity = 1,
  profileKey = '';
const gearNames = {
  Head: 'Cabeça',
  Chest: 'Peitoral',
  Legs: 'Pernas',
  Feet: 'Pés',
  Offhand: 'Mão secundária',
};
const skinViews = new Map();
const recentDeliveries = new Map();
let protectionKey = '';
let rosterKey = '',
  historyKey = '',
  chatKey = '',
  latestChat = null,
  unread = 0;
const environment = altareEnvironment
  ? 'Altare · Laboratório isolado'
  : testEnvironment
    ? 'MCFreeHost · Cópia de validação'
    : 'ReloadMine · Mundo principal';
$('accessWorld').textContent = environment;
const mobile = matchMedia('(max-width: 820px)');
const titles = {
  rosterView: 'Moderação',
  chatPanel: 'Chat',
  history: 'Histórico',
  protectionPanel: 'Proteção',
};
function showPassword(show) {
  $('password').type = show ? 'text' : 'password';
  $('seePassword').setAttribute('aria-pressed', String(show));
  $('seePassword').setAttribute(
    'aria-label',
    show ? 'Ocultar senha' : 'Mostrar senha',
  );
}
$('seePassword').onclick = () =>
  showPassword($('password').type === 'password');

const symbols = {
  online: 'M2 12h5l3-8 4 16 3-8h5',
  all: 'M3 20v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2 M13 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0 M17 4a3 3 0 0 1 0 6m1 4q4 1 4 6',
  blocked: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M6 6l12 12',
  muted: 'M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5',
  heart: 'M12 21 3.5 13C-2 7 6 0 12 6c6-6 14 1 8.5 7Z',
  level: 'm12 3 10 5-10 5L2 8ZM2 12l10 5 10-5M2 16l10 5 10-5',
  star: 'm12 2 3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z',
  next: 'm9 6 6 6-6 6',
  message:
    'M21 13a5 5 0 0 1-5 5H9l-6 3V8a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5ZM8 9h8m-8 4h4',
  bag: 'M5 9a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v12H5ZM8 21v-7h8v7M10 8h4',
  shield: 'm12 2 9 4v5q0 7-9 11-9-4-9-11V6ZM8 12l3 3 5-6',
};
function symbol(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', symbols[name]);
  svg.append(path);
  return svg;
}
function returnToPlayers() {
  $('dashboard').classList.remove('inspecting');
  if (mobile.matches) {
    const row = $('players').querySelector('.selected');
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: 'nearest' });
  }
}
$('playersBack').onclick = returnToPlayers;
const views = [...document.querySelectorAll('[data-view]')];
function showView(id) {
  $('dashboard').dataset.area = id;
  $('areaTitle').textContent = titles[id];
  if (id !== 'rosterView') $('dashboard').classList.remove('inspecting');
  for (const button of views) {
    const active = button.dataset.view === id;
    button.setAttribute('aria-pressed', String(active));
    $(button.dataset.view).hidden = !active;
  }
  if (id === 'chatPanel') {
    unread = 0;
    $('unread').hidden = true;
    $('chatFeed').scrollTop = $('chatFeed').scrollHeight;
  }
  if (id === 'history' && current) drawHistory();
  if (current) window.scrollTo({ top: 0, behavior: 'instant' });
}
for (const button of views) {
  button.setAttribute('aria-controls', button.dataset.view);
  button.onclick = () => {
    if (
      mobile.matches &&
      button.dataset.view === 'rosterView' &&
      $('dashboard').classList.contains('inspecting')
    )
      returnToPlayers();
    else showView(button.dataset.view);
  };
}
for (const button of document.querySelectorAll('[data-filter]')) {
  button.prepend(symbol(button.dataset.filter));
  button.onclick = () => {
    $('dashboard').classList.remove('inspecting');
    $('search').value = '';
    $('filter').value = button.dataset.filter;
    showView('rosterView');
    drawPlayers();
  };
}
function animateChange(node) {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    node.animate(
      [
        { opacity: 0.4, transform: 'translateY(6px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ],
      { duration: 230, easing: 'ease-out' },
    );
}

const enchantNames = {
  protection: 'Proteção',
  fire_protection: 'Proteção contra fogo',
  feather_falling: 'Peso-pena',
  blast_protection: 'Proteção contra explosões',
  projectile_protection: 'Proteção contra projéteis',
  respiration: 'Respiração',
  aqua_affinity: 'Afinidade aquática',
  thorns: 'Espinhos',
  depth_strider: 'Passos profundos',
  frost_walker: 'Passos gelados',
  binding: 'Maldição da ligação',
  binding_curse: 'Maldição da ligação',
  sharpness: 'Afiação',
  smite: 'Julgamento',
  bane_of_arthropods: 'Ruína dos artrópodes',
  knockback: 'Repulsão',
  fire_aspect: 'Aspecto flamejante',
  looting: 'Pilhagem',
  efficiency: 'Eficiência',
  silk_touch: 'Toque suave',
  unbreaking: 'Durabilidade',
  fortune: 'Fortuna',
  power: 'Força',
  punch: 'Impacto',
  flame: 'Chama',
  infinity: 'Infinidade',
  luck_of_the_sea: 'Sorte do mar',
  lure: 'Isca',
  loyalty: 'Lealdade',
  impaling: 'Penetração',
  riptide: 'Correnteza',
  channeling: 'Canalização',
  multishot: 'Tiro múltiplo',
  piercing: 'Perfuração',
  quick_charge: 'Carga rápida',
  mending: 'Remendo',
  vanishing: 'Maldição do desaparecimento',
  vanishing_curse: 'Maldição do desaparecimento',
  soul_speed: 'Velocidade das almas',
  swift_sneak: 'Passos furtivos',
  density: 'Densidade',
  breach: 'Ruptura',
  wind_burst: 'Rajada de vento',
  lunge: 'Investida (Lunge)',
};
function durabilityMeter(item) {
  const progress = element('progress', null, 'durability-meter');
  progress.max = Math.max(1, item.durability.max);
  progress.value = Math.max(0, item.durability.remaining);
  progress.setAttribute('aria-label', 'Durabilidade de ' + itemName(item));
  progress.title = item.durability.remaining + ' de ' + item.durability.max;
  return progress;
}
function playerFigure(player) {
  const figure = element('div', null, 'character-card');
  const stage = element('div', null, 'character-stage');
  const canvas = element('canvas');
  canvas.width = 192;
  canvas.height = 288;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute(
    'aria-label',
    player.skin
      ? 'Skin de corpo inteiro de ' + player.name
      : 'Personagem padrão · skin indisponível',
  );
  const equipment = element('div', null, 'character-equipment');
  for (const [key, name] of Object.entries(gearNames)) {
    const item = player.items?.find((item) => item.slot === key);
    equipment.append(slot(item, key, name, player));
  }
  stage.append(canvas, equipment);
  const view = skinViews.get(player.id) || {
    back: false,
    slim: player.skin?.model === 'slim',
  };
  skinViews.set(player.id, view);
  const source = player.skin?.png
    ? 'data:image/png;base64,' + player.skin.png
    : '/default-skin.png';
  const draw = () => renderPlayerSkin(canvas, source, view.back, view.slim);
  const buttons = element('div', null, 'character-views');
  for (const [label, back] of [
    ['Frente', false],
    ['Costas', true],
  ]) {
    const button = element('button', label);
    button.setAttribute('aria-pressed', String(view.back === back));
    button.onclick = () => {
      view.back = back;
      for (const item of buttons.children)
        item.setAttribute('aria-pressed', String(item === button));
      draw();
    };
    buttons.append(button);
  }
  const model = element('label', null, 'character-model');
  const input = element('input');
  input.type = 'checkbox';
  input.checked = view.slim;
  input.onchange = () => {
    view.slim = input.checked;
    draw();
  };
  model.append(input, element('span', 'Braços finos'));
  figure.append(stage, buttons, model);
  draw();
  return figure;
}
function itemName(item) {
  const id = item.id.replace(/^minecraft:/, '');
  return (
    item.label ||
    (Object.hasOwn(ITEM_NAMES, id) && ITEM_NAMES[id]) ||
    id.replaceAll('_', ' ')
  ).replace(/§./g, '');
}
function icon(item) {
  const key = item.id.replace(/^minecraft:/, '');
  const id = Object.hasOwn(ITEM_ICONS, key) ? ITEM_ICONS[key] : null;
  if (id) return element('span', null, 'item-sprite icon-' + id);
  const fallback = element('span', null, 'unknown-icon');
  fallback.title = 'Textura indisponível · ' + item.id;
  fallback.setAttribute('role', 'img');
  fallback.setAttribute('aria-label', fallback.title);
  fallback.append(symbol('bag'));
  return fallback;
}
function avatar(player) {
  const face = element('span', null, 'avatar skin-face');
  face.title = player.skin
    ? 'Skin ' +
      (player.skin.source === 'upload' ? 'importada' : 'encontrada no Geyser')
    : 'Skin indisponível · personagem padrão';
  for (const layer of ['skin-base', 'skin-hat']) {
    const image = element('img', null, layer);
    image.src = player.skin?.png
      ? 'data:image/png;base64,' + player.skin.png
      : '/default-skin.png';
    image.alt = layer === 'skin-base' ? 'Rosto da skin de ' + player.name : '';
    image.onerror = () => {
      image.onerror = null;
      image.src = '/default-skin.png';
    };
    face.append(image);
  }
  return face;
}
function element(tag, value, className) {
  const el = document.createElement(tag);
  if (value != null) el.textContent = value;
  if (className) el.className = className;
  return el;
}
let messageTimer;
function message(value) {
  clearTimeout(messageTimer);
  $('notice').hidden = !value;
  $('message').textContent = value || '';
  if (
    value === 'Ação confirmada pelo servidor.' ||
    value === 'Sessão encerrada.'
  )
    messageTimer = setTimeout(() => message(''), 4000);
}
$('dismiss').onclick = () => message('');
function time(value) {
  return Number.isFinite(value)
    ? new Date(value).toLocaleString('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'short',
      })
    : '—';
}
async function api(path, body) {
  const response = await fetch(apiPrefix + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers:
      body === undefined
        ? path === 'state' && current?.catalogReady
          ? { 'X-RM-Catalog-Version': current.catalogVersion || '' }
          : {}
        : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  const data = await response.json();
  if (!response.ok) {
    const error = Error(data.error || 'Falha ao acessar o painel');
    error.status = response.status;
    throw error;
  }
  return data;
}
let sessionRevision = 0;
function signOut() {
  sessionRevision++;
  message('');
  clearInterval(timer);
  current = null;
  selected = '';
  selectedSlot = null;
  selectedSignature = null;
  profileKey = '';
  skinViews.clear();
  recentDeliveries.clear();
  protectionKey = '';
  rosterKey = historyKey = chatKey = '';
  latestChat = null;
  unread = 0;
  $('unread').hidden = true;
  for (const dialog of document.querySelectorAll('dialog[open]'))
    dialog.close();
  $('chatRecipient').replaceChildren(new Option('Todos os jogadores', '*'));
  $('protectionBody').replaceChildren();
  $('cleanupPanel').hidden = true;
  delete $('cleanupForm').dataset.revision;
  showPassword(false);
  $('sections').hidden = true;
  $('dashboard').classList.remove('inspecting');
  $('login').hidden = false;
  $('dashboard').hidden = $('logout').hidden = true;
  $('password').value = '';
  $('search').value = $('eventSearch').value = '';
  $('filter').value = 'all';
  kind = '';
  for (const item of $('eventTabs').children)
    item.setAttribute('aria-pressed', String(item.dataset.kind === ''));
  showView('rosterView');
  for (const id of ['players', 'profile', 'events', 'chatFeed'])
    $(id).replaceChildren();
  $('chatMessage').value = '';
}
$('loginForm').onsubmit = async (event) => {
  event.preventDefault();
  message('');
  const username = $('username').value,
    password = $('password').value;
  $('password').value = '';
  try {
    await api('login', { username, password });
    await refresh();
    clearInterval(timer);
    timer = setInterval(refresh, 1500);
  } catch (error) {
    message(error.message);
  }
};
$('logout').onclick = async () => {
  try {
    await api('logout', {});
  } catch (error) {
    message(error.message);
    return;
  }
  signOut();
  message('Sessão encerrada.');
};
async function refresh() {
  if (requesting) return;
  requesting = true;
  const revision = sessionRevision;
  try {
    const update = await api('state');
    if (revision !== sessionRevision) return;
    current = { ...current, ...update };
    $('login').hidden = true;
    $('sections').hidden = false;
    $('dashboard').hidden = $('logout').hidden = false;
    $('worldMode').textContent =
      !altareEnvironment && !testEnvironment && current.mode === 'lab'
        ? 'Cópia de teste · ambiente isolado'
        : environment;
    $('dashboard').classList.toggle(
      'lab',
      altareEnvironment || testEnvironment || current.mode === 'lab',
    );
    $('connection').textContent = current.live
      ? 'Servidor conectado'
      : 'Monitor desconectado';
    $('connection').classList.toggle('online', current.live);
    $('total').textContent = current.live
      ? current.players.filter((p) => p.online).length
      : '—';
    $('known').textContent = current.players.length;
    $('banned').textContent = current.players.filter((p) => p.blocked).length;
    $('muted').textContent = current.players.filter((p) => p.muted).length;
    drawPlayers();
    if (!$('history').hidden) drawHistory();
    drawChat();
    drawCleanup();
    drawProtection();
  } catch (error) {
    if (revision !== sessionRevision) return;
    if (error.status === 401) signOut();
    else message(error.message);
  } finally {
    requesting = false;
  }
}
$('search').oninput = $('filter').onchange = () => {
  if (current) drawPlayers();
};
$('eventSearch').oninput = () => {
  if (current) drawHistory();
};
for (const button of $('eventTabs').querySelectorAll('button'))
  button.onclick = () => {
    kind = button.dataset.kind;
    for (const item of $('eventTabs').querySelectorAll('button'))
      item.setAttribute('aria-pressed', String(item === button));
    drawHistory();
  };
function drawPlayers() {
  const q = $('search').value.trim().toLowerCase(),
    filter = $('filter').value;
  for (const button of document.querySelectorAll('[data-filter]'))
    button.setAttribute(
      'aria-pressed',
      String(button.dataset.filter === filter),
    );
  const people = current.players
    .filter(
      (p) =>
        p.name.toLowerCase().includes(q) &&
        (filter === 'all' ||
          (filter === 'online' && p.online) ||
          (filter === 'blocked' && p.blocked) ||
          (filter === 'muted' && p.muted) ||
          (filter === 'operator' && p.role === 'operator')),
    )
    .sort(
      (a, b) =>
        Number(b.online) - Number(a.online) || a.name.localeCompare(b.name),
    );
  const p = people.find((p) => p.id === selected) || people[0];
  const roster = $('players');
  $('matched').textContent = people.length + ' de ' + current.players.length;
  const listKey = JSON.stringify([
    p?.id,
    people.map((v) => [v.id, v.name, v.online, v.blocked, v.skin?.at]),
  ]);
  if (listKey !== rosterKey) roster.replaceChildren();
  if (!p) {
    $('dashboard').classList.remove('inspecting');
    if (listKey === rosterKey) return;
    rosterKey = listKey;
    $('profile').replaceChildren(
      element('p', 'Nenhum jogador encontrado.', 'muted'),
    );
    roster.append(
      element(
        'p',
        current.players.length
          ? 'Nenhum resultado para esse filtro.'
          : 'Nenhum jogador registrado.',
        'muted',
      ),
    );
    profileKey = '';
    return;
  }
  if (selected !== p.id) {
    $('dashboard').classList.remove('inspecting');
    selectedSlot = null;
    selectedSignature = null;
  }
  selected = p.id;
  if (selectedSlot === null && p.items?.length) {
    selectedSlot = p.items[0].slot;
    selectedSignature = p.items[0].signature || null;
    itemQuantity = 1;
  }
  if (listKey !== rosterKey) {
    rosterKey = listKey;
    for (const player of people) {
      const btn = element(
        'button',
        null,
        'player' +
          (player.online ? ' online' : '') +
          (player.id === selected ? ' selected' : ''),
      );
      const info = element('div');
      info.append(
        element('strong', player.name),
        element(
          'span',
          player.blocked ? 'Bloqueado' : player.online ? 'Online' : 'Offline',
          'player-state',
        ),
      );
      btn.append(avatar(player), info, symbol('next'));
      btn.setAttribute('aria-pressed', String(player.id === selected));
      btn.onclick = () => {
        if (selected !== player.id) {
          selectedSlot = null;
          selectedSignature = null;
        }
        selected = player.id;
        drawPlayers();
        animateChange($('profile'));
        if (mobile.matches) {
          $('dashboard').classList.add('inspecting');
          $('playersBack').focus({ preventScroll: true });
        }
        window.scrollTo({ top: 0, behavior: 'instant' });
      };
      roster.append(btn);
    }
  }
  const key = JSON.stringify([
    p.id,
    p.online,
    p.hp,
    p.level,
    p.xp,
    p.xpProgress,
    p.dim,
    p.xyz,
    p.gamemode,
    p.items,
    p.role,
    p.blocked,
    p.muted,
    p.pending,
    p.skin?.at,
    p.lastJoinAt,
    p.lastLeaveAt,
    current.live,
    current.capabilities,
    actionInProgress,
    selectedSlot,
    selectedSignature,
  ]);
  if (key !== profileKey && document.activeElement?.id !== 'itemQuantity') {
    profileKey = key;
    const focused = $('profile').contains(document.activeElement)
      ? document.activeElement
      : null;
    drawProfile(p);
    if (focused) {
      const replacement = [
        ...$('profile').querySelectorAll('button,input'),
      ].find(
        (el) =>
          el.className === focused.className &&
          el.textContent === focused.textContent &&
          el.getAttribute('aria-label') === focused.getAttribute('aria-label'),
      );
      replacement?.focus({ preventScroll: true });
    }
  }
  const readAt = $('profileReadAt');
  if (readAt) readAt.textContent = 'Última leitura · ' + time(p.seen);
}
function dataRow(label, value) {
  const row = element('div', label + ' ');
  row.append(element('strong', value ?? '—'));
  return row;
}
function slot(item, key, name, player) {
  const box = element(
    'button',
    null,
    'slot' + (!item ? ' empty' : '') + (selectedSlot === key ? ' chosen' : ''),
  );
  box.type = 'button';
  box.setAttribute(
    'aria-label',
    name + (item ? ' · ' + itemName(item) + ' ×' + item.amount : ' vazio'),
  );
  box.setAttribute('aria-pressed', String(selectedSlot === key));
  if (typeof key === 'number')
    box.append(element('small', String(key + 1), 'slot-number'));
  if (item) {
    box.append(icon(item));
    if (item.enchantments?.length) box.classList.add('enchanted');
    if (item.durability) box.append(durabilityMeter(item));
    if (item.amount > 1)
      box.append(element('span', String(item.amount), 'amount'));
  }
  box.title = box.getAttribute('aria-label');
  box.onclick = () => {
    selectedSlot = key;
    selectedSignature = item?.signature || null;
    itemQuantity = 1;
    profileKey = '';
    drawPlayers();
    const detail = $('profile').querySelector('.detail');
    if (detail) {
      animateChange(detail);
      if (
        detail.getBoundingClientRect().bottom > innerHeight - 80 ||
        detail.getBoundingClientRect().top < 0
      )
        detail.scrollIntoView({ block: 'nearest' });
    }
  };
  return box;
}
function drawProfile(p) {
  const profile = $('profile');
  const expanded =
    profile.dataset.player === p.id &&
    profile.querySelector('.management')?.open;
  profile.dataset.player = p.id;
  profile.replaceChildren();
  const head = element('div', null, 'profile-header');
  const identity = element('div');
  identity.append(element('h3', p.name));
  const chips = element('div', null, 'chips');
  chips.append(
    element(
      'span',
      p.role === 'operator'
        ? 'Operador'
        : p.role === 'member'
          ? 'Membro'
          : 'Cargo desconhecido',
      'chip',
    ),
  );
  if (p.blocked) chips.append(element('span', 'Bloqueado', 'chip'));
  if (p.muted) chips.append(element('span', 'Silenciado', 'chip'));
  identity.append(chips);
  head.append(
    identity,
    element(
      'span',
      p.online ? 'Online' : 'Offline',
      'chip' + (p.online ? ' online' : ''),
    ),
  );
  const hero = element('div', null, 'profile-hero');
  const summary = element('div', null, 'profile-summary');
  const jump = element('button', 'Inventário', 'jump');
  jump.prepend(symbol('bag'));
  jump.onclick = () => heading.scrollIntoView({ block: 'start' });

  summary.append(head);
  const skinTools = element('div', null, 'skin-tools');
  skinTools.append(
    element(
      'span',
      p.skin
        ? p.skin.source === 'upload'
          ? 'Skin importada'
          : 'Skin encontrada no Geyser'
        : 'Skin não encontrada · importe o PNG para mostrar o rosto correto.',
      'muted',
    ),
  );
  const upload = element('input');
  upload.type = 'file';
  upload.accept = 'image/png';
  upload.className = 'skin-upload';
  upload.setAttribute('aria-label', 'Importar skin de ' + p.name);
  upload.disabled = actionInProgress || !current.live;
  upload.onchange = async () => {
    const file = upload.files[0];
    if (!file) return;
    if (file.size > 65000) {
      message('Use um PNG de até 65 KB.');
      return;
    }
    try {
      const image = await createImageBitmap(file);
      if (
        ![64, 128].includes(image.width) ||
        ![image.width, image.width / 2].includes(image.height)
      ) {
        image.close();
        throw Error('Use uma skin 64×64, 64×32, 128×128 ou 128×64.');
      }
      image.close();
      const bytes = new Uint8Array(await file.arrayBuffer());
      const png = btoa(
        Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''),
      );
      await runAction(p, 'setSkin', 'Importar skin para', { png });
    } catch (error) {
      message(error.message);
    }
  };
  const uploadLabel = element('label', 'Importar skin PNG', 'upload-label');
  uploadLabel.append(upload);
  skinTools.append(uploadLabel);

  const vitals = element('div', null, 'vitals');
  vitals.append(
    dataRow('Vida', p.hp),
    dataRow('Nível', p.level),
    dataRow(
      'XP total',
      Number.isFinite(p.xp) ? p.xp.toLocaleString('pt-BR') : '—',
    ),
  );
  ['heart', 'level', 'star'].forEach((name, i) =>
    vitals.children[i].prepend(symbol(name)),
  );
  summary.append(vitals);
  const info = element('div', null, 'profile-data');
  info.append(
    dataRow(
      'Dimensão',
      { overworld: 'Mundo normal', nether: 'Nether', the_end: 'The End' }[
        p.dim
      ] || p.dim,
    ),
    dataRow('Posição', Array.isArray(p.xyz) ? p.xyz.join(', ') : '—'),
    dataRow(
      'Modo',
      {
        survival: 'Sobrevivência',
        creative: 'Criativo',
        adventure: 'Aventura',
        spectator: 'Espectador',
      }[p.gamemode] || p.gamemode,
    ),
    dataRow('Última entrada', time(p.lastJoinAt)),
    dataRow('Última saída', time(p.lastLeaveAt)),
  );

  const reading = element('p', 'Última leitura · ' + time(p.seen), 'muted');
  reading.id = 'profileReadAt';

  const experience = element('div', null, 'experience-summary');
  if (Number.isFinite(p.xpProgress?.earned) && p.xpProgress.needed > 0) {
    const progress = element('progress', null, 'experience-progress');
    progress.max = p.xpProgress.needed;
    progress.value = p.xpProgress.earned;
    progress.setAttribute('aria-label', 'Progresso para o próximo nível');
    experience.append(
      progress,
      element(
        'span',
        p.xpProgress.earned +
          ' / ' +
          p.xpProgress.needed +
          ' XP para o próximo nível',
        'muted',
      ),
    );
  }
  const editXp = element('button', 'Editar XP', 'edit-xp-button');
  editXp.disabled =
    !current.live ||
    !p.online ||
    p.pending ||
    actionInProgress ||
    !Number.isFinite(p.xp);
  editXp.title = !p.online
    ? 'O jogador precisa estar online para editar a experiência.'
    : 'Definir o nível ou o XP total do jogador.';
  editXp.onclick = () => openExperienceEditor(p);
  experience.append(editXp);
  summary.append(experience);
  const controls = element('div', null, 'controls');
  const actions = [
    ['kick', 'Expulsar'],
    p.muted ? ['unmute', 'Reativar chat'] : ['mute', 'Silenciar'],
    p.blocked ? ['unblock', 'Desbloquear'] : ['block', 'Bloquear'],
  ];
  if (p.role === 'operator') actions.push(['demote', 'Tornar membro']);
  else if (p.role === 'member') actions.push(['promote', 'Tornar operador']);
  for (const [action, label] of actions) {
    const button = element(
      'button',
      label,
      action === 'block' || action === 'kick' ? 'danger' : '',
    );
    button.disabled =
      actionInProgress ||
      p.pending ||
      !current.live ||
      (['kick', 'promote', 'demote'].includes(action) && !p.online);
    button.onclick = () => runAction(p, action, label);
    controls.append(button);
  }
  const heading = element('div', null, 'inventory-heading');
  heading.append(
    element('h3', 'Inventário'),
    element(
      'span',
      current.live && p.online
        ? 'Leitura em tempo real'
        : 'Última leitura salva',
      'muted',
    ),
  );
  const dm = element('button', 'Mensagem', 'direct');
  dm.disabled = !current.live || !p.online;
  dm.onclick = () => {
    if (!current?.players.some((person) => person.id === p.id && person.online))
      return;
    $('chatRecipient').value = p.id;
    if ($('chatRecipient').value !== p.id) return;
    showView('chatPanel');
    drawChat();
    $('chatMessage').focus();
  };
  dm.prepend(symbol('message'));
  const quick = element('div', null, 'quick');
  quick.append(dm, jump);
  summary.append(quick);
  const manage = element('details', null, 'management');
  manage.open = Boolean(expanded);
  const toggle = element('summary', 'Dados e moderação');
  toggle.prepend(symbol('shield'));
  toggle.append(symbol('next'));
  manage.append(toggle, info, controls, skinTools, reading);
  const figure = playerFigure(p);
  skinTools.prepend(figure.querySelector('.character-model'));
  hero.append(summary, figure);
  profile.append(hero, manage, heading);
  const compare = element('button', 'Comparar', 'compare-button');
  compare.disabled = !p.previousInventory || !Array.isArray(p.items);
  compare.title = compare.disabled
    ? 'A comparação fica disponível depois da primeira mudança registrada.'
    : 'Ver a última mudança no inventário';
  compare.onclick = () => openInventoryComparison(p);
  heading.append(compare);
  const giveButton = element('button', '＋ Entregar item', 'primary');
  giveButton.disabled =
    !current.live || !p.online || p.pending || actionInProgress;
  giveButton.onclick = () => openGive(p);
  heading.append(giveButton);
  if (!Array.isArray(p.items)) {
    profile.append(element('p', 'Nenhuma leitura disponível.', 'muted'));
    return;
  }
  const items = new Map(p.items.map((i) => [i.slot, i]));
  const layout = element('div', null, 'inventory-layout');
  const area = element('div', null, 'bag-area');
  const bag = element('div', null, 'inventory'),
    hotbar = element('div', null, 'hotbar');
  for (let i = 9; i < 36; i++)
    bag.append(slot(items.get(i), i, 'Slot ' + (i + 1), p));
  for (let i = 0; i < 9; i++)
    hotbar.append(slot(items.get(i), i, 'Barra rápida · Slot ' + (i + 1), p));
  const gear = element('div', null, 'gear-row');
  for (const [key, label] of Object.entries(gearNames)) {
    const cell = element('div', null, 'gear-item');
    cell.append(slot(items.get(key), key, label, p), element('span', label));
    gear.append(cell);
  }
  area.append(bag, hotbar, gear);
  const detail = element('aside', null, 'detail');
  const item = items.get(selectedSlot);
  if (item) {
    const preview = element('div', null, 'detail-preview');
    preview.append(icon(item));
    const label =
      typeof selectedSlot === 'number'
        ? 'Slot ' + (selectedSlot + 1)
        : gearNames[selectedSlot];
    detail.append(
      preview,
      element('p', label, 'muted'),
      element('h3', itemName(item)),
      element('p', item.id, 'muted'),
    );
    const info = element('div', null, 'detail-info');
    info.append(element('p', 'Quantidade disponível · ' + item.amount));
    if (item.durability)
      info.append(
        durabilityMeter(item),
        element(
          'p',
          'Durabilidade · ' +
            item.durability.remaining +
            '/' +
            item.durability.max,
        ),
      );
    const enchantments = element('div', null, 'enchantment-list');
    for (const [name, level] of item.enchantments || []) {
      const key = name.replace(/^minecraft:/, '');
      enchantments.append(
        element(
          'span',
          (enchantNames[key] || key.replaceAll('_', ' ')) + ' ' + level,
          'enchantment',
        ),
      );
    }
    info.append(enchantments);
    detail.append(info);
    const controls = element('div', null, 'detail-controls');
    const input = element('input');
    input.id = 'itemQuantity';
    input.type = 'number';
    input.min = '1';
    input.max = String(item.amount);
    input.step = '1';
    input.value = String(Math.min(itemQuantity, item.amount));
    input.oninput = () => {
      itemQuantity = Number(input.value);
    };
    const field = element('label', 'Quantidade');
    field.append(input);
    const remove = element('button', 'Remover item', 'danger');
    remove.disabled =
      !current.live ||
      !p.online ||
      p.pending ||
      actionInProgress ||
      !item.signature ||
      selectedSignature !== item.signature;
    remove.onclick = () => {
      if (
        !input.reportValidity() ||
        !Number.isInteger(Number(input.value)) ||
        Number(input.value) < 1
      )
        return;
      const quantity = Number(input.value);
      runAction(
        p,
        'remove',
        'Remover ' + quantity + '× ' + itemName(item) + ' de',
        { slot: selectedSlot, quantity, signature: item.signature },
      );
    };
    controls.append(field, remove);
    detail.append(controls);
    const edit = element(
      'button',
      'Editar encantamentos',
      'edit-enchantment-button',
    );
    const id = item.id.includes(':') ? item.id : 'minecraft:' + item.id;
    edit.disabled =
      remove.disabled ||
      !(
        current.itemOptions?.[id]?.enchantments.length ||
        item.enchantments?.length
      );
    edit.onclick = () => openEditEnchantments(p, item);
    detail.append(edit);
    const material = id.match(
      /^minecraft:diamond_(sword|pickaxe|axe|shovel|hoe|boots|leggings|helmet|chestplate|spear)$/,
    );
    if (material && current.capabilities?.includes('upgrade')) {
      const upgrade = element('button', 'Upgrade para netherita', 'upgrade');
      upgrade.prepend(icon({ id: 'netherite_' + material[1] }));
      upgrade.disabled = remove.disabled;
      const armor = ['boots', 'leggings', 'helmet', 'chestplate'].includes(
        material[1],
      );
      upgrade.onclick = () =>
        runAction(
          p,
          'upgrade',
          (armor
            ? 'O acabamento decorativo da armadura pode ser perdido. '
            : '') +
            'Converter ' +
            itemName(item) +
            ' em netherita no mesmo slot de',
          { slot: item.slot, signature: item.signature },
        );
      detail.append(upgrade);
    }
    if (item.durability) {
      const repair = element(
        'button',
        item.durability.remaining >= item.durability.max
          ? 'Item já está a 100%'
          : 'Reparar a 100%',
        'repair-item-button',
      );
      repair.disabled =
        remove.disabled ||
        item.durability.remaining >= item.durability.max ||
        !current.capabilities?.includes('repair');
      repair.title = current.capabilities?.includes('repair')
        ? 'Preserva nome, encantamentos e outros dados do item'
        : 'Disponível após atualizar o monitor deste servidor';
      repair.onclick = () =>
        runAction(
          p,
          'repair',
          'Reparar ' + itemName(item) + ' de',
          { slot: item.slot, signature: item.signature },
          false,
        );
      detail.append(repair);
    }
    if (selectedSignature !== item.signature)
      detail.append(
        element('p', 'O slot mudou. Selecione novamente.', 'hint muted'),
      );
    else if (!p.online || !current.live)
      detail.append(
        element(
          'p',
          'O jogador precisa estar online para editar.',
          'hint muted',
        ),
      );
  } else {
    detail.append(
      element('h3', selectedSlot === null ? 'Inspecionar item' : 'Slot vazio'),
      element(
        'p',
        'Selecione um item para ver detalhes, quantidade e opções de moderação.',
        'muted',
      ),
    );
  }
  layout.append(area, detail);
  profile.append(layout);
}
function openExperienceEditor(player) {
  const dialog = element('dialog', null, 'give-dialog experience-dialog');
  const head = element('div', null, 'section-heading');
  const close = element('button', 'Fechar');
  close.onclick = () => dialog.close();
  head.append(element('h2', 'Editar experiência'), close);
  const baseline = { xp: player.xp, level: player.level };
  const actual = element(
    'p',
    player.name +
      ' · nível ' +
      baseline.level +
      ' · ' +
      baseline.xp +
      ' XP total',
    'muted',
  );
  const form = element('form', null, 'experience-form');
  const modeLabel = element('label', 'Alterar');
  const mode = element('select');
  mode.append(
    new Option('Nível do jogador', 'levels'),
    new Option('XP total em pontos', 'points'),
  );
  modeLabel.append(mode);
  const valueLabel = element('label', 'Novo nível');
  const input = element('input');
  input.type = 'number';
  input.min = '0';
  input.max = '16777216';
  input.step = '1';
  input.required = true;
  input.value = String(baseline.level);
  const caption = element('span', 'Novo nível');
  valueLabel.replaceChildren(caption, input);
  mode.onchange = () => {
    caption.textContent =
      mode.value === 'levels' ? 'Novo nível' : 'Novo XP total em pontos';
    input.value = String(
      mode.value === 'levels' ? baseline.level : baseline.xp,
    );
  };
  const save = element('button', 'Salvar experiência', 'primary');
  save.type = 'submit';
  const note = element(
    'p',
    'O jogador precisa estar online. A alteração será registrada no histórico de moderação.',
    'muted',
  );
  note.setAttribute('role', 'status');
  const reload = element('button', 'Atualizar valores');
  reload.type = 'button';
  reload.onclick = async () => {
    await refresh();
    const latest = current?.players.find((p) => p.id === player.id);
    if (!latest?.online || !Number.isFinite(latest.xp)) {
      note.textContent = 'Jogador offline ou leitura indisponível.';
      return;
    }
    baseline.xp = latest.xp;
    baseline.level = latest.level;
    actual.textContent =
      latest.name +
      ' · nível ' +
      baseline.level +
      ' · ' +
      baseline.xp +
      ' XP total';
    input.value = String(
      mode.value === 'levels' ? baseline.level : baseline.xp,
    );
    note.textContent = 'Valores atualizados.';
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (actionInProgress || !input.reportValidity()) return;
    const latest = current?.players.find((p) => p.id === player.id);
    if (!current?.live || !latest?.online) {
      note.textContent = 'Servidor ou jogador offline.';
      return;
    }
    if (latest.xp !== baseline.xp || latest.level !== baseline.level) {
      note.textContent = 'O XP mudou. Use Atualizar valores antes de salvar.';
      return;
    }
    save.disabled = true;
    reload.disabled = true;
    note.textContent = 'Aguardando confirmação do Minecraft…';
    const value = Number(input.value);
    const label =
      mode.value === 'levels'
        ? 'Definir nível ' + value + ' de'
        : 'Definir XP total ' + value + ' de';
    const success = await runAction(latest, 'xp', label, {
      mode: mode.value,
      value,
      expectedXp: baseline.xp,
      expectedLevel: baseline.level,
    });
    if (success) dialog.close();
    else {
      save.disabled = false;
      reload.disabled = false;
      note.textContent = $('message').textContent;
    }
  };
  form.append(modeLabel, valueLabel, save, reload, note);
  dialog.append(head, actual, form);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}
function openInventoryComparison(player) {
  const older = player.previousInventory;
  if (!older || !Array.isArray(player.items)) return;
  const changes = inventoryChanges(older.items, player.items);
  const changed = new Set(changes.map((change) => change.slot));
  const dialog = element('dialog', null, 'give-dialog comparison-dialog');
  const head = element('div', null, 'section-heading');
  const close = element('button', 'Fechar');
  close.onclick = () => dialog.close();
  head.append(element('h2', 'Comparação do inventário'), close);
  dialog.append(
    head,
    element(
      'p',
      player.name +
        ' · ' +
        changes.length +
        ' slot(s) alterado(s) na última mudança registrada.',
      'muted',
    ),
  );
  function tile(item, key) {
    const cell = element(
      'div',
      null,
      'slot snapshot-slot' +
        (!item ? ' empty' : '') +
        (changed.has(key) ? ' slot-changed' : ''),
    );
    cell.title =
      (typeof key === 'number' ? 'Slot ' + (key + 1) : gearNames[key]) +
      ' · ' +
      (item ? itemName(item) + ' ×' + item.amount : 'Vazio');
    cell.setAttribute('aria-label', cell.title);
    if (typeof key === 'number')
      cell.append(element('small', key + 1, 'slot-number'));
    if (item) {
      cell.append(icon(item));
      if (item.amount > 1) cell.append(element('span', item.amount, 'amount'));
    }
    return cell;
  }
  const snapshots = element('div', null, 'snapshot-pair');
  for (const [label, at, items] of [
    ['Leitura anterior', older.at, older.items],
    ['Leitura atual', player.seen, player.items],
  ]) {
    const section = element('section', null, 'snapshot');
    section.append(element('h3', label), element('p', time(at), 'muted'));
    const map = new Map(items.map((item) => [item.slot, item]));
    const bag = element('div', null, 'inventory');
    for (let i = 9; i < 36; i++) bag.append(tile(map.get(i), i));
    const hotbar = element('div', null, 'hotbar');
    for (let i = 0; i < 9; i++) hotbar.append(tile(map.get(i), i));
    const gear = element('div', null, 'gear-row');
    for (const [key, name] of Object.entries(gearNames)) {
      const cell = element('div', null, 'gear-item');
      cell.append(tile(map.get(key), key), element('span', name));
      gear.append(cell);
    }
    section.append(bag, hotbar, gear);
    snapshots.append(section);
  }
  const list = element('div', null, 'inventory-changes');
  list.append(element('h3', 'O que mudou'));
  for (const change of changes) {
    const row = element('div', null, 'inventory-change');
    row.append(
      element(
        'strong',
        typeof change.slot === 'number'
          ? 'Slot ' + (change.slot + 1)
          : gearNames[change.slot],
      ),
    );
    for (const [index, item] of [change.before, change.after].entries()) {
      if (index) row.append(element('span', '→', 'change-arrow'));
      const cell = element('div', null, 'change-item');
      if (item) cell.append(icon(item));
      cell.append(
        element('span', item ? itemName(item) + ' ×' + item.amount : 'Vazio'),
      );
      if (item?.durability)
        cell.append(
          element(
            'small',
            'Durabilidade ' +
              item.durability.remaining +
              '/' +
              item.durability.max,
          ),
        );
      if (item?.enchantments?.length)
        cell.append(
          element(
            'small',
            item.enchantments
              .map(
                ([name, level]) =>
                  (enchantNames[name.replace(/^minecraft:/, '')] ||
                    name.replaceAll('_', ' ')) +
                  ' ' +
                  level,
              )
              .join(' · '),
          ),
        );
      row.append(cell);
    }
    list.append(row);
  }
  dialog.append(snapshots, list);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}
function enchantmentEditor(itemId, initial = [], onChange = () => {}) {
  const id = itemId.includes(':') ? itemId : 'minecraft:' + itemId;
  const existing = new Map(
    initial.map(([id, level]) => [id.replace(/^minecraft:/, ''), level]),
  );
  const options = current.itemOptions?.[id];
  const allowed = new Set(
    (options?.enchantments || []).map((id) => id.replace(/^minecraft:/, '')),
  );
  const native = current.capabilities?.includes('nativeEnchantments');
  const compatible = (current.enchantmentTypes || []).filter(
    (type) =>
      allowed.has(type.id.replace(/^minecraft:/, '')) ||
      existing.has(type.id.replace(/^minecraft:/, '')),
  );
  const types =
    native && compatible.length ? [...current.enchantmentTypes] : compatible;
  for (const [name, level] of existing)
    if (!types.some((type) => type.id.replace(/^minecraft:/, '') === name))
      types.push({ id: name, maxLevel: level });
  const selected = new Map();
  const controls = new Map();
  const node = element('details', null, 'enchantment-editor');
  node.open = !!types.length;
  const title = element('summary', 'Encantamentos');
  const tools = element('div', null, 'enchantment-tools');
  const preset = element('button', '✦ Máximos compatíveis');
  const maximum = element(
    'button',
    native ? 'Máximo normal dos selecionados' : 'Maximizar selecionados',
  );
  const clear = element('button', 'Limpar');
  for (const button of [preset, maximum, clear]) button.type = 'button';
  tools.append(preset, maximum, clear);
  const notice = element('p', '', 'enchantment-notice muted');
  notice.setAttribute('role', 'status');
  const search = element('input');
  search.type = 'search';
  search.placeholder = 'Filtrar encantamentos';
  search.setAttribute('aria-label', 'Filtrar encantamentos');
  const list = element('div', null, 'enchantment-choices');
  node.append(title, tools, search, list, notice);
  const advanced = element('input');
  advanced.type = 'checkbox';
  advanced.checked = !!(
    native &&
    [...existing.keys()].some(
      (name, _, keys) =>
        !allowed.has(name) ||
        keys.some(
          (other) => name !== other && enchantmentsConflict(name, other),
        ),
    )
  );
  if (native && compatible.length) {
    const label = element('label', null, 'native-enchantment-toggle');
    label.append(
      advanced,
      element('span', 'Permitir encantamentos e combinações fora do padrão'),
    );
    const bulk = element('div', null, 'native-level-tools');
    const bulkLevel = element('input');
    bulkLevel.type = 'number';
    bulkLevel.min = '1';
    bulkLevel.max = '32767';
    bulkLevel.step = '1';
    bulkLevel.value = '10';
    bulkLevel.setAttribute('aria-label', 'Nível para todos os selecionados');
    const applyLevel = element('button', 'Aplicar aos selecionados');
    applyLevel.type = 'button';
    applyLevel.onclick = () => {
      if (
        !bulkLevel.reportValidity() ||
        !Number.isInteger(bulkLevel.valueAsNumber)
      )
        return;
      for (const control of controls.values()) {
        if (!control.checkbox.checked) continue;
        control.level.value = String(
          Math.min(Number(control.level.max), bulkLevel.valueAsNumber),
        );
        control.update();
      }
    };
    bulk.append(bulkLevel, applyLevel);
    node.insertBefore(label, tools);
    node.insertBefore(bulk, search);
  }
  for (const type of types) {
    const key = type.id.replace(/^minecraft:/, '');
    const row = element('div', null, 'enchantment-choice');
    const label = element('label');
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    checkbox.checked = existing.has(key);
    const name = enchantNames[key] || key.replaceAll('_', ' ');
    const boosted = type.maxLevel > type.nativeMax;
    label.append(
      checkbox,
      element(
        'span',
        native && boosted
          ? name + ' · normal ' + type.nativeMax
          : boosted
            ? name + ' · até X'
            : name,
      ),
    );
    const level = element('input');
    level.type = 'number';
    level.required = true;
    level.min = '1';
    level.max = String(type.maxLevel);
    level.step = '1';
    level.setAttribute('aria-label', 'Nível de ' + name);
    const initialLevel = existing.get(key);
    level.value = String(
      initialLevel ||
        (native ? (type.nativeMax ?? type.maxLevel) : type.maxLevel),
    );
    const update = () => {
      if (checkbox.checked && !advanced.checked) {
        const removed = [];
        for (const [otherKey, control] of controls) {
          if (control.checkbox.checked && enchantmentsConflict(key, otherKey)) {
            control.checkbox.checked = false;
            control.level.disabled = true;
            control.row.classList.remove('chosen-enchantment');
            selected.delete(control.id);
            removed.push(control.name);
          }
        }
        if (removed.length)
          notice.textContent =
            name +
            ' substituiu ' +
            removed.join(', ') +
            '. O Bedrock exige escolher uma opção dessa combinação.';
      }
      level.disabled = !checkbox.checked;
      row.classList.toggle('chosen-enchantment', checkbox.checked);
      if (checkbox.checked) selected.set(type.id, Number(level.value));
      else selected.delete(type.id);
      title.textContent =
        'Encantamentos' +
        (selected.size ? ' · ' + selected.size + ' selecionado(s)' : '');
      onChange(selected.size);
    };
    checkbox.onchange = level.oninput = update;
    controls.set(key, { checkbox, level, update, row, id: type.id, name });
    row.append(label, level);
    list.append(row);
    update();
  }
  const apply = (values, forceAdvanced = false) => {
    if (native && forceAdvanced) advanced.checked = true;
    for (const control of controls.values()) {
      const value = values.find(
        (e) =>
          e.id.replace(/^minecraft:/, '') ===
          control.id.replace(/^minecraft:/, ''),
      );
      control.checkbox.checked = !!value;
      if (value) control.level.value = String(value.level);
    }
    selected.clear();
    for (const control of controls.values()) control.update();
    filterRows();
  };
  preset.onclick = () => {
    const candidates = compatible.map((type) =>
      native ? { ...type, maxLevel: type.nativeMax ?? type.maxLevel } : type,
    );
    apply(recommendedEnchantments(candidates));
    notice.textContent =
      'Conjunto completo com os níveis máximos compatíveis. Ajuste o que quiser antes de aplicar.';
  };
  maximum.onclick = () => {
    for (const [key, control] of controls)
      if (control.checkbox.checked) {
        control.level.value = String(
          native
            ? types.find((t) => t.id.replace(/^minecraft:/, '') === key)
                .nativeMax ||
                types.find((t) => t.id.replace(/^minecraft:/, '') === key)
                  .maxLevel
            : types.find((t) => t.id.replace(/^minecraft:/, '') === key)
                .maxLevel,
        );
        control.update();
      }
  };
  clear.onclick = () => {
    apply([]);
    notice.textContent = 'Nenhum encantamento selecionado.';
  };
  function filterRows() {
    const query = search.value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    for (const [key, control] of controls)
      control.row.hidden =
        (!advanced.checked &&
          native &&
          !allowed.has(key) &&
          !existing.has(key)) ||
        !control.name
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .includes(query);
  }
  search.oninput = filterRows;
  advanced.onchange = () => {
    if (!advanced.checked) {
      for (const [key, control] of controls) {
        if (!allowed.has(key) && !existing.has(key))
          control.checkbox.checked = false;
        control.update();
      }
    }
    filterRows();
  };
  filterRows();
  if (!types.length)
    list.append(
      element(
        'p',
        options
          ? 'Este item não aceita encantamentos.'
          : 'As opções deste ID ainda não estão disponíveis. O servidor valida o item ao salvar.',
        'muted',
      ),
    );
  else
    list.append(
      element(
        'p',
        native
          ? 'Níveis nativos de 1 a 32767. Efeitos extremos dependem do próprio jogo e podem afetar o desempenho.'
          : types.some((type) => type.maxLevel > type.nativeMax)
            ? 'VI a X são bônus de dano do ReloadMine. No jogo, o item exibe o nível V e o bônus na descrição.'
            : 'Um toque seleciona o nível máximo compatível.',
        'muted',
      ),
    );
  return {
    node,
    values: () => [...selected].map(([id, level]) => ({ id, level })),
    advanced: () => advanced.checked,
    setValues: apply,
  };
}
function openEditEnchantments(player, item) {
  const dialog = element(
    'dialog',
    null,
    'give-dialog edit-enchantments-dialog',
  );
  const head = element('div', null, 'section-heading');
  const close = element('button', 'Fechar');
  close.onclick = () => dialog.close();
  head.append(element('h2', 'Editar encantamentos'), close);
  const preview = element('div', null, 'chosen-item');
  preview.append(
    icon(item),
    element('strong', itemName(item)),
    element(
      'small',
      player.name +
        ' · ' +
        (typeof item.slot === 'number'
          ? 'Slot ' + (item.slot + 1)
          : gearNames[item.slot]),
    ),
  );
  const editor = enchantmentEditor(item.id, item.enchantments || [], (count) =>
    preview.classList.toggle('enchanted-preview', count > 0),
  );
  if (current.capabilities?.includes('nativeEnchantments')) {
    editor.node.append(
      element(
        'p',
        'Edições avançadas preservam nome, descrição e durabilidade no mesmo slot. Acabamentos, cores e outros detalhes internos podem ser alterados.',
        'enchantment-notice muted',
      ),
    );
  }
  editor.node.open = true;
  const form = element('form', null, 'edit-enchantments-form');
  const save = element('button', 'Salvar encantamentos', 'primary');
  save.type = 'submit';
  const note = element(
    'p',
    'A alteração será aplicada ao item deste slot. Desmarque todos para remover os encantamentos.',
    'muted',
  );
  note.setAttribute('role', 'status');
  form.append(preview, editor.node, save, note);
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (actionInProgress) return;
    const target = current?.players.find((p) => p.id === player.id);
    const latest = target?.items?.find((i) => i.slot === item.slot);
    if (!current?.live || !target?.online) {
      note.textContent = 'Servidor ou jogador offline.';
      return;
    }
    if (!latest || latest.signature !== item.signature) {
      note.textContent =
        'O item mudou. Feche esta janela e selecione o slot novamente.';
      save.disabled = true;
      return;
    }
    const enchantments = editor.values();
    const description =
      enchantments
        .map(
          (e) =>
            (enchantNames[e.id.replace(/^minecraft:/, '')] || e.id) +
            ' ' +
            e.level,
        )
        .join(', ') || 'nenhum';
    save.disabled = true;
    note.textContent = 'Aguardando confirmação do servidor…';
    const success = await runAction(
      target,
      'enchant',
      'Salvar os encantamentos (' +
        description +
        ') de ' +
        itemName(item) +
        ' para',
      {
        slot: item.slot,
        signature: item.signature,
        enchantments,
        advanced: editor.advanced(),
      },
      enchantments.length === 0,
    );
    if (success) dialog.close();
    else {
      save.disabled = false;
      note.textContent = $('message').textContent;
    }
  };
  dialog.append(head, form);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}
function openGive(player) {
  const dialog = element('dialog', null, 'give-dialog delivery-dialog');
  const head = element('div', null, 'section-heading');
  const close = element('button', 'Fechar');
  close.onclick = () => dialog.close();
  head.append(element('h2', 'Entregar item'), close);
  const recipient = element('p', 'Para ' + player.name, 'muted');
  const search = element('input');
  search.type = 'search';
  search.placeholder =
    'Buscar por nome ou ID, como espada ou minecraft:diamond…';
  search.setAttribute('aria-label', 'Buscar no catálogo do servidor');
  const grid = element('div', null, 'catalog-grid');
  const pagination = element('div', null, 'catalog-pagination');
  const previous = element('button', '← Anterior');
  const next = element('button', 'Próxima →');
  const count = element('span', null, 'muted');
  previous.type = next.type = 'button';
  pagination.append(previous, count, next);
  const form = element('form', null, 'give-form');
  const chosen = element(
    'div',
    'Selecione um item ou informe o ID.',
    'chosen-item',
  );
  const idLabel = element('label', 'ID do item', 'item-id-label');
  const idInput = element('input');
  idInput.placeholder = 'minecraft:diamond_sword';
  idInput.pattern = String.raw`[a-z0-9_.\-]+:[a-z0-9_.\/\-]+`;
  idInput.maxLength = 160;
  idInput.required = true;
  idInput.autocomplete = 'off';
  idLabel.append(idInput);
  const quantity = element('input');
  quantity.type = 'number';
  quantity.min = '1';
  quantity.max = '64';
  quantity.step = '1';
  quantity.value = '1';
  quantity.required = true;
  const quantityLabel = element('label', 'Quantidade');
  quantityLabel.append(quantity);
  const quantityShortcuts = element('div', null, 'quantity-shortcuts');
  for (const value of [1, 16, 32, 64]) {
    const button = element('button', String(value));
    button.type = 'button';
    button.onclick = () => {
      quantity.value = String(Math.min(value, Number(quantity.max)));
    };
    quantityShortcuts.append(button);
  }
  quantityLabel.append(quantityShortcuts);
  const enchantmentContainer = element('div', null, 'enchantment-container');
  let editor = enchantmentEditor('');
  enchantmentContainer.append(editor.node);
  const send = element('button', 'Entregar ao jogador', 'primary');
  send.type = 'submit';
  send.disabled = true;
  const note = element(
    'p',
    'A entrega respeita o espaço do inventário e os limites do item e dos encantamentos.',
    'muted',
  );
  note.setAttribute('role', 'status');
  const keepOpenLabel = element('label', 'Continuar entregando', 'keep-giving');
  const keepOpen = element('input');
  keepOpen.type = 'checkbox';
  keepOpen.checked = true;
  keepOpenLabel.prepend(keepOpen);
  const recent = element('button', 'Usar última seleção', 'recent-delivery');
  recent.type = 'button';
  recent.hidden = !recentDeliveries.has(player.id);
  recent.onclick = () => {
    const previous = recentDeliveries.get(player.id);
    if (!previous) return;
    idInput.value = previous.itemId;
    selectItem(previous.itemId);
    quantity.value = String(previous.quantity);
    editor.setValues(previous.enchantments, previous.advanced);
    draw();
  };
  let chosenId = '',
    page = 0;
  function selectItem(value) {
    const id = value.trim();
    if (chosenId === id) return;
    chosenId = id;
    chosen.classList.remove('enchanted-preview');
    chosen.replaceChildren();
    send.disabled = !/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(id);
    if (send.disabled) {
      chosen.textContent = 'Informe o ID completo ou selecione um item.';
      editor = enchantmentEditor('');
      enchantmentContainer.replaceChildren(editor.node);
      return;
    }
    chosen.append(
      icon({ id }),
      element('strong', itemName({ id })),
      element('small', id),
    );
    const options = current.itemOptions?.[id];
    quantity.max = String(Math.min(64, options?.maxAmount || 64));
    quantity.value = String(
      Math.min(Number(quantity.value) || 1, Number(quantity.max)),
    );
    editor = enchantmentEditor(id, [], (count) =>
      chosen.classList.toggle('enchanted-preview', count > 0),
    );
    enchantmentContainer.replaceChildren(editor.node);
  }
  function draw() {
    const normalize = (value) =>
      value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const query = normalize(search.value.trim());
    const catalog = current.catalog?.length
      ? current.catalog
      : ITEM_CATALOG.map((id) => 'minecraft:' + id);
    const matches = catalog.filter((id) =>
      normalize(id + ' ' + itemName({ id })).includes(query),
    );
    const pageCount = Math.max(1, Math.ceil(matches.length / 60));
    page = Math.min(page, pageCount - 1);
    previous.disabled = page === 0;
    next.disabled = page >= pageCount - 1;
    count.textContent =
      matches.length + ' itens · Página ' + (page + 1) + ' de ' + pageCount;
    grid.replaceChildren();
    for (const id of matches.slice(page * 60, (page + 1) * 60)) {
      const button = element(
        'button',
        null,
        'catalog-item' + (id === chosenId ? ' selected' : ''),
      );
      button.type = 'button';
      button.append(icon({ id }), element('span', itemName({ id })));
      button.title = id;
      button.setAttribute('aria-pressed', String(id === chosenId));
      button.onclick = () => {
        idInput.value = id;
        selectItem(id);
        draw();
      };
      grid.append(button);
    }
    if (!matches.length)
      grid.append(
        element(
          'p',
          'Nenhum resultado. Você também pode informar o ID completo abaixo.',
          'muted',
        ),
      );
  }
  previous.onclick = () => {
    page--;
    draw();
    grid.scrollTop = 0;
  };
  next.onclick = () => {
    page++;
    draw();
    grid.scrollTop = 0;
  };
  search.oninput = () => {
    page = 0;
    draw();
  };
  idInput.oninput = () => {
    selectItem(idInput.value);
  };
  form.append(
    chosen,
    quantityLabel,
    idLabel,
    enchantmentContainer,
    keepOpenLabel,
    send,
    note,
  );
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (actionInProgress) return;
    const target = current?.players.find((p) => p.id === player.id);
    if (!target?.online || !current.live) {
      note.textContent = 'Jogador offline.';
      return;
    }
    if (!idInput.reportValidity() || !quantity.reportValidity() || !chosenId)
      return;
    send.disabled = true;
    const enchantments = editor.values();
    const description = enchantments
      .map(
        (entry) =>
          (enchantNames[entry.id.replace(/^minecraft:/, '')] || entry.id) +
          ' ' +
          entry.level,
      )
      .join(', ');
    note.textContent = 'Aguardando confirmação do servidor…';
    const delivery = {
      itemId: chosenId,
      quantity: Number(quantity.value),
      enchantments,
      advanced: editor.advanced(),
    };
    const delivered = await runAction(
      target,
      'give',
      'Entregar ' +
        quantity.value +
        '× ' +
        itemName({ id: chosenId }) +
        (description ? ' com ' + description : '') +
        ' para',
      delivery,
      false,
    );
    if (delivered) {
      recentDeliveries.set(player.id, delivery);
      recent.hidden = false;
      if (!keepOpen.checked) dialog.close();
      else {
        send.disabled = false;
        note.textContent =
          delivery.quantity +
          '× ' +
          itemName({ id: delivery.itemId }) +
          ' entregue a ' +
          player.name +
          '. Pronto para a próxima entrega.';
      }
    } else {
      send.disabled = false;
      note.textContent = $('message').textContent;
    }
  };
  const catalogPane = element('div', null, 'catalog-pane');
  catalogPane.append(search, grid, pagination);
  dialog.append(head, recipient, recent, catalogPane, form);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  draw();
  dialog.showModal();
  search.focus();
}
async function runAction(player, action, label, payload, confirmAction = true) {
  if (actionInProgress) return false;
  const note =
    action === 'promote'
      ? ' Isso concede comandos de operador no Minecraft.'
      : '';
  if (confirmAction && !confirm(label + ' ' + player.name + '?' + note))
    return false;
  actionInProgress = true;
  drawPlayers();
  message('Aguardando confirmação do Bedrock…');
  try {
    const command = await api('action', { id: player.id, action, payload });
    const end = Date.now() + 22000;
    while (Date.now() < end) {
      const result = await api('result/' + command.id);
      if (result.status === 'done') {
        if (!result.ok) throw Error(result.error || 'Ação recusada');
        message(
          result.warning ||
            (action === 'cleanupNow'
              ? 'Limpeza iniciada. Confira o resultado em Proteção.'
              : 'Ação confirmada pelo servidor.'),
        );
        return true;
      }
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
    message('Sem confirmação. Consulte o histórico antes de tentar novamente.');
  } catch (error) {
    message(error.message);
  } finally {
    actionInProgress = false;
    profileKey = '';
    await refresh();
  }
  return false;
}

function protectionPeople() {
  return [
    ...new Map(
      [
        ...current.players,
        ...(current.security?.claims || []).flatMap((c) => [
          c.owner,
          ...c.members,
        ]),
      ].map((p) => [p.id, p]),
    ).values(),
  ];
}
function drawCleanup() {
  const state = current.cleanup;
  $('cleanupPanel').hidden = !state;
  if (!state) return;
  const form = $('cleanupForm');
  if (form.dataset.revision !== state.revision) {
    form.dataset.revision = state.revision;
    $('cleanupMinutes').value = state.intervalMs / 60000;
    $('cleanupEnabled').checked = state.enabled;
  }
  const busy = !current.live || actionInProgress || state.phase !== 'waiting';
  $('cleanupNow').disabled = busy;
  form.querySelector('button').disabled = busy;
  const remaining = Math.max(0, Math.ceil(state.remainingMs / 1000));
  const countdown =
    Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0');
  const labels = {
    waiting: state.enabled
      ? 'Próxima limpeza em ' + countdown
      : 'Limpeza automática pausada',
    warning: 'Aviso enviado · remoção em ' + remaining + ' s',
    collecting: 'Verificando itens no chão…',
    clearing: 'Removendo itens…',
  };
  $('cleanupPhase').textContent = current.live
    ? labels[state.phase]
    : 'Monitor desconectado';
  const result = state.lastResult;
  $('cleanupResult').textContent = result
    ? 'Última execução · ' +
      time(result.at) +
      ' · ' +
      (result.error
        ? 'Interrompida'
        : result.stacks +
          ' pilha(s) removida(s)' +
          (result.failed ? ' · ' + result.failed + ' falha(s)' : ''))
    : '';
}
$('cleanupForm').onsubmit = (event) => {
  event.preventDefault();
  const enabled = $('cleanupEnabled').checked;
  const minutes = $('cleanupMinutes').valueAsNumber;
  runAction(
    { id: '*', name: 'do mundo' },
    'cleanupConfig',
    enabled
      ? 'Reiniciar o ciclo de ' + minutes + ' min da limpeza'
      : 'Pausar a limpeza automática',
    { revision: $('cleanupForm').dataset.revision, enabled, minutes },
  );
};
$('cleanupNow').onclick = () =>
  runAction(
    { id: '*', name: 'do mundo' },
    'cleanupNow',
    'Avisar o chat e remover em 10 segundos os itens soltos, inclusive os valiosos, das áreas carregadas',
    { revision: $('cleanupForm').dataset.revision },
  );

function drawProtection() {
  const area = $('protectionBody');
  const state = current.security;
  const key = JSON.stringify([state, current.live]);
  if (key === protectionKey) return;
  protectionKey = key;
  area.replaceChildren();
  const head = element('div', null, 'section-heading');
  head.append(element('h2', 'Proteção de casas e baús'));
  area.append(head);
  if (!state) {
    const text = element(
      'p',
      'O monitor ainda não enviou as regras de proteção deste mundo.',
      'muted',
    );

    area.append(text);
    return;
  }
  if (!state.ready) {
    area.append(element('p', state.error || 'Módulo indisponível', 'message'));
    return;
  }
  const create = element('button', '＋ Proteger terreno', 'primary');
  create.disabled = !current.live;
  create.onclick = () => openClaimEditor();
  head.append(create);
  area.append(
    element(
      'p',
      state.claims.length
        ? state.claims.length +
            ' terreno(s) cadastrado(s). Só o dono e os moradores autorizados podem construir, quebrar blocos e abrir baús nessas áreas.'
        : 'Ainda não há terrenos cadastrados. Cadastre as casas existentes para começar a protegê-las.',
      'muted',
    ),
  );
  const form = element('form', null, 'protection-settings');
  const inputs = {};
  for (const [name, text] of [
    ['enabled', 'Ativar proteção dos terrenos'],
    ['explosions', 'Preservar blocos em explosões nas áreas'],
    ['preventFireSpread', 'Bloquear propagação de fogo no mundo'],
    ['inventoryAlerts', 'Alertar sobre aumentos rápidos de diamantes e ouro'],
  ]) {
    const label = element('label');
    const input = element('input');
    input.type = 'checkbox';
    input.checked = !!state.settings[name];
    inputs[name] = input;
    label.append(input, element('span', text));
    form.append(label);
  }
  const save = element('button', 'Salvar regras');
  save.type = 'submit';
  save.disabled = !current.live;
  form.append(save);
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (actionInProgress) return;
    save.disabled = true;
    const settings = Object.fromEntries(
      Object.entries(inputs).map(([k, input]) => [k, input.checked]),
    );
    await runAction(
      { id: '*', name: 'do mundo' },
      'securityConfig',
      'Atualizar regras de proteção',
      { revision: state.revision, settings },
    );
    protectionKey = '';
    drawProtection();
  };
  area.append(form);
  area.append(
    element(
      'p',
      'As áreas cobrem toda a altura e bloqueiam combate entre jogadores. Funis e pistões já instalados na divisa exigem revisão: nem toda transferência automática é bloqueada. Alertas de inventário exigem análise e não geram punição automática.',
      'protection-limits muted',
    ),
  );
  const cards = element('div', null, 'claim-list');
  for (const claim of state.claims) {
    const card = element('article', null, 'claim-card');
    card.append(
      element('h3', claim.name),
      element('p', 'Dono · ' + claim.owner.name),
      element(
        'p',
        claim.dimension +
          ' · X ' +
          claim.minX +
          ' a ' +
          claim.maxX +
          ' · Z ' +
          claim.minZ +
          ' a ' +
          claim.maxZ,
        'muted',
      ),
      element(
        'p',
        'Moradores · ' +
          (claim.members.map((p) => p.name).join(', ') || 'somente o dono'),
        'muted',
      ),
    );
    const actions = element('div', null, 'claim-actions');
    const edit = element('button', 'Editar área e moradores');
    edit.disabled = !current.live;
    edit.onclick = () => openClaimEditor(claim);
    const remove = element('button', 'Remover proteção', 'danger');
    remove.disabled = !current.live;
    remove.onclick = () =>
      runAction(
        { id: '*', name: claim.name },
        'claimDelete',
        'Remover a proteção do terreno',
        { revision: state.revision, claimId: claim.id },
      );
    actions.append(edit, remove);
    card.append(actions);
    cards.append(card);
  }
  area.append(cards);
}
function openClaimEditor(claim) {
  const state = current.security,
    people = protectionPeople();
  const dialog = element('dialog', null, 'give-dialog claim-dialog');
  const head = element('div', null, 'section-heading');
  const close = element('button', 'Fechar');
  close.onclick = () => dialog.close();
  head.append(
    element('h2', claim ? 'Editar terreno protegido' : 'Proteger uma casa'),
    close,
  );
  const form = element('form', null, 'claim-form');
  const name = element('input');
  name.required = true;
  name.maxLength = 48;
  name.value = claim?.name || '';
  const owner = element('select');
  owner.required = true;
  for (const p of people) owner.append(new Option(p.name, p.id));
  owner.value =
    claim?.owner.id ||
    selected ||
    people.find((p) => p.name.toLowerCase() === 'iulian205')?.id ||
    people[0]?.id ||
    '';
  const dimension = element('select');
  for (const [id, label] of [
    ['overworld', 'Mundo normal'],
    ['nether', 'Nether'],
    ['the_end', 'The End'],
  ])
    dimension.append(new Option(label, id));
  const fields = {};
  const field = (labelText, input) => {
    const label = element('label', labelText);
    label.append(input);
    return label;
  };
  form.append(
    field('Nome da área', name),
    field('Dono', owner),
    field('Dimensão', dimension),
  );
  const coordinates = element('div', null, 'claim-coordinates');
  for (const [key, label] of [
    ['minX', 'X inicial'],
    ['maxX', 'X final'],
    ['minZ', 'Z inicial'],
    ['maxZ', 'Z final'],
  ]) {
    const input = element('input');
    input.type = 'number';
    input.step = '1';
    input.required = true;
    input.min = '-29999984';
    input.max = '29999984';
    input.value = String(claim?.[key] || 0);
    fields[key] = input;
    coordinates.append(field(label, input));
  }
  const radius = element('input');
  radius.type = 'number';
  radius.min = '4';
  radius.max = '127';
  radius.step = '1';
  radius.value = '16';
  const usePosition = element('button', 'Usar posição salva do dono');
  usePosition.type = 'button';
  const note = element(
    'p',
    'Confira os limites antes de salvar. Inclua a casa, os baús e os anexos. As coordenadas são inclusivas e protegem toda a altura.',
    'muted',
  );
  note.setAttribute('role', 'status');
  usePosition.onclick = () => {
    const p = current.players.find((p) => p.id === owner.value);
    if (!p?.xyz || !radius.reportValidity()) {
      note.textContent = 'Sem posição disponível para esse jogador.';
      return;
    }
    const n = Number(radius.value),
      [x, , z] = p.xyz;
    fields.minX.value = String(x - n);
    fields.maxX.value = String(x + n);
    fields.minZ.value = String(z - n);
    fields.maxZ.value = String(z + n);
    dimension.value = p.dim;
    if (!name.value) name.value = 'Casa de ' + p.name;
    note.textContent =
      'Área preenchida com a posição lida em ' +
      time(p.seen) +
      '. Confira se ela corresponde à casa.';
  };
  dimension.value = claim?.dimension || 'overworld';
  const members = element('fieldset', null, 'claim-members');
  members.append(element('legend', 'Moradores autorizados'));
  const memberInputs = new Map();
  for (const p of people) {
    const label = element('label');
    const input = element('input');
    input.type = 'checkbox';
    input.checked = !!claim?.members.some((m) => m.id === p.id);
    memberInputs.set(p.id, input);
    label.append(input, element('span', p.name));
    members.append(label);
  }
  const save = element('button', 'Salvar proteção', 'primary');
  save.type = 'submit';
  form.append(
    field('Raio a partir da posição do dono', radius),
    usePosition,
    coordinates,
    members,
    note,
    save,
  );
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (actionInProgress || !form.reportValidity()) return;
    const payload = {
      revision: state.revision,
      name: name.value.trim(),
      ownerId: owner.value,
      dimension: dimension.value,
      ...Object.fromEntries(
        Object.entries(fields).map(([k, input]) => [k, Number(input.value)]),
      ),
      members: [...memberInputs]
        .filter(([id, input]) => input.checked && id !== owner.value)
        .map(([id]) => id),
      ...(claim ? { claimId: claim.id } : {}),
    };
    save.disabled = true;
    note.textContent = 'Aguardando confirmação do mundo…';
    const ok = await runAction(
      { id: '*', name: 'do mundo' },
      claim ? 'claimUpdate' : 'claimCreate',
      'Salvar terreno protegido',
      payload,
      false,
    );
    if (ok) dialog.close();
    else {
      save.disabled = false;
      note.textContent = $('message').textContent;
    }
  };
  dialog.append(head, form);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}
function drawChat() {
  const feed = $('chatFeed');
  const previousScroll = feed.scrollTop;
  const atEnd = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 35;
  const entries = current.entries.filter((e) => e.type === 'chat').slice(-150);
  if (latestChat !== null && $('chatPanel').hidden) {
    unread += entries.filter((e) => e.at > latestChat).length;
    $('unread').textContent = String(unread);
    $('unread').hidden = unread === 0;
  }
  latestChat = entries.at(-1)?.at || 0;
  const key = JSON.stringify([
    entries,
    current.players.map((p) => [p.name, p.skin?.at]),
  ]);
  if (key !== chatKey) {
    chatKey = key;
    const fragment = document.createDocumentFragment();
    const senders = new Map(current.players.map((p) => [p.name, p]));
    for (const e of entries) {
      const row = element('div', null, 'chat-entry');
      row.append(
        avatar(senders.get(e.name) || { name: e.name }),
        element('strong', e.name),
        element('time', time(e.at)),
        element('p', e.text),
      );
      fragment.append(row);
    }
    if (!entries.length)
      fragment.append(
        element('p', 'Nenhuma mensagem pública registrada.', 'muted'),
      );
    feed.replaceChildren(fragment);
    if (atEnd) feed.scrollTop = feed.scrollHeight;
    else feed.scrollTop = previousScroll;
  }
  const select = $('chatRecipient'),
    value = select.value;
  if (document.activeElement !== select) {
    const previousText = select.selectedOptions[0]?.textContent;
    select.replaceChildren(new Option('Todos os jogadores', '*'));
    for (const p of current.players.filter((p) => p.online))
      select.append(new Option('Privado · ' + p.name, p.id));
    if (
      value !== '*' &&
      ![...select.options].some((option) => option.value === value)
    )
      select.append(
        new Option(
          (previousText || 'Jogador') +
            (previousText?.endsWith(' (offline)') ? '' : ' (offline)'),
          value,
        ),
      );
    select.value = value;
  }
  const available =
    select.value === '*' ||
    current.players.some((p) => p.id === select.value && p.online);
  $('sendChat').disabled =
    !current.live ||
    !available ||
    !current.players.some((p) => p.online) ||
    actionInProgress;
  $('chatPanel').querySelector('.live-mark').textContent = current.live
    ? '● Ao vivo'
    : '● Desconectado';
  $('chatNotice').textContent = current.live
    ? available
      ? 'O envio aparece no jogo e é registrado na moderação.'
      : 'O destinatário saiu do mundo. Selecione outro jogador.'
    : 'Monitor desconectado.';
}
$('chatRecipient').onchange = () => {
  if (current) drawChat();
};
$('chatForm').onsubmit = async (event) => {
  event.preventDefault();
  if (!current?.live || actionInProgress) return;
  const id = $('chatRecipient').value,
    input = $('chatMessage'),
    message = input.value.trim();
  const player =
    id === '*'
      ? { id, name: 'todos os jogadores' }
      : current.players.find((p) => p.id === id && p.online);
  if (!player || !message) return;
  $('sendChat').disabled = true;
  if (
    await runAction(
      player,
      id === '*' ? 'broadcast' : 'privateMessage',
      'Enviar mensagem para',
      { message },
      false,
    )
  ) {
    if (input.value.trim() === message) input.value = '';
  }
};
function drawHistory() {
  if (!current) return;
  const q = $('eventSearch').value.trim().toLowerCase(),
    box = $('events');
  const entries = current.entries
    .filter(
      (e) =>
        (!kind || e.type === kind) &&
        (String(e.name) + ' ' + String(e.text)).toLowerCase().includes(q),
    )
    .slice(-300)
    .reverse();
  const key = JSON.stringify(entries);
  if (historyKey === key) return;
  historyKey = key;
  const frag = document.createDocumentFragment();
  for (const e of entries) {
    const row = element('div', null, 'event ' + e.type);
    row.append(
      element('time', time(e.at)),
      element('strong', e.name),
      element('p', e.text),
    );
    frag.append(row);
  }
  if (!entries.length)
    frag.append(element('p', 'Nenhum evento encontrado.', 'muted'));
  box.replaceChildren(frag);
}
refresh().then(() => {
  if (current) timer = setInterval(refresh, 1500);
});
