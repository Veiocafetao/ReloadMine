'use strict';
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
function itemName(item) {
  return (
    item.label ||
    (Object.hasOwn(ITEM_NAMES, item.id) && ITEM_NAMES[item.id]) ||
    item.id.replaceAll('_', ' ')
  ).replace(/§./g, '');
}
function icon(item) {
  const id = Object.hasOwn(ITEM_ICONS, item.id) ? ITEM_ICONS[item.id] : null;
  return element(
    'span',
    id ? null : '?',
    id ? 'item-sprite icon-' + id : 'unknown-icon',
  );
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
function message(value) {
  $('message').hidden = !value;
  $('message').textContent = value || '';
}
function time(value) {
  return Number.isFinite(value)
    ? new Date(value).toLocaleString('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'short',
      })
    : '—';
}
async function api(path, body) {
  const response = await fetch('/api/admin/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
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
function signOut() {
  clearInterval(timer);
  current = null;
  selected = '';
  selectedSlot = null;
  selectedSignature = null;
  profileKey = '';
  $('login').hidden = false;
  $('dashboard').hidden = $('logout').hidden = true;
  $('password').value = '';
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
    timer = setInterval(refresh, 4000);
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
  try {
    current = await api('state');
    $('login').hidden = true;
    $('dashboard').hidden = $('logout').hidden = false;
    $('worldMode').textContent =
      current.mode === 'lab'
        ? 'Cópia de teste · ambiente isolado'
        : 'ReloadMine · Mundo principal';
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
    drawHistory();
    drawChat();
  } catch (error) {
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
  const people = current.players
    .filter(
      (p) =>
        p.name.toLowerCase().includes(q) &&
        (filter === 'all' ||
          (filter === 'online' && p.online) ||
          (filter === 'blocked' && p.blocked) ||
          (filter === 'operator' && p.role === 'operator')),
    )
    .sort(
      (a, b) =>
        Number(b.online) - Number(a.online) || a.name.localeCompare(b.name),
    );
  const p = people.find((p) => p.id === selected) || people[0];
  const roster = $('players');
  roster.replaceChildren();
  if (!p) {
    $('profile').replaceChildren(
      element('p', 'Nenhum jogador encontrado.', 'muted'),
    );
    roster.append(element('p', 'Nenhum jogador registrado.', 'muted'));
    profileKey = '';
    return;
  }
  if (selected !== p.id) {
    selectedSlot = null;
    selectedSignature = null;
  }
  selected = p.id;
  if (selectedSlot === null && p.items?.length) {
    selectedSlot = p.items[0].slot;
    selectedSignature = p.items[0].signature || null;
    itemQuantity = 1;
  }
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
    btn.append(avatar(player), info);
    btn.onclick = () => {
      if (selected !== player.id) {
        selectedSlot = null;
        selectedSignature = null;
      }
      selected = player.id;
      drawPlayers();
    };
    roster.append(btn);
  }
  const key = JSON.stringify([
    p.id,
    p.online,
    p.hp,
    p.level,
    p.dim,
    p.xyz,
    p.gamemode,
    p.items,
    p.role,
    p.blocked,
    p.muted,
    p.pending,
    p.skin?.at,
    current.live,
    actionInProgress,
    selectedSlot,
    selectedSignature,
  ]);
  if (key !== profileKey && document.activeElement?.id !== 'itemQuantity') {
    profileKey = key;
    drawProfile(p);
  }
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
    if (item.amount > 1)
      box.append(element('span', String(item.amount), 'amount'));
  }
  box.title = box.getAttribute('aria-label');
  box.onclick = () => {
    selectedSlot = key;
    selectedSignature = item?.signature || null;
    itemQuantity = 1;
    profileKey = '';
    drawProfile(current.players.find((p) => p.id === player.id) || player);
  };
  return box;
}
function drawProfile(p) {
  const profile = $('profile');
  profile.replaceChildren();
  const head = element('div', null, 'profile-header');
  const identity = element('div');
  identity.append(element('h3', p.name));
  const chips = element('div', null, 'chips');
  chips.append(
    element(
      'span',
      p.role === 'operator'
        ? 'Operador (moderação)'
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
    avatar(p),
    identity,
    element(
      'span',
      p.online ? 'Online' : 'Offline',
      'chip' + (p.online ? ' online' : ''),
    ),
  );
  profile.append(head);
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
  profile.append(skinTools);
  const info = element('div', null, 'profile-data');
  info.append(
    dataRow('Vida', p.hp),
    dataRow('Nível', p.level),
    dataRow('Dimensão', p.dim),
    dataRow('Posição', Array.isArray(p.xyz) ? p.xyz.join(', ') : '—'),
    dataRow('Modo', p.gamemode),
  );
  profile.append(info);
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
    element('h3', 'Inventário do jogador'),
    element(
      'span',
      p.online ? 'Leitura em tempo real' : 'Última leitura salva',
      'muted',
    ),
  );
  profile.append(controls, heading);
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
        element(
          'p',
          'Durabilidade · ' +
            item.durability.remaining +
            '/' +
            item.durability.max,
        ),
      );
    for (const [name, level] of item.enchantments || [])
      info.append(element('p', name.replaceAll('_', ' ') + ' ' + level));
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
function openGive(player) {
  const dialog = element('dialog', null, 'give-dialog');
  const head = element('div', null, 'section-heading');
  const close = element('button', 'Fechar');
  close.onclick = () => dialog.close();
  head.append(element('h2', 'Entregar item'), close);
  const recipient = element('p', 'Para ' + player.name, 'muted');
  const search = element('input');
  search.type = 'search';
  search.placeholder = 'Buscar item por nome ou ID…';
  search.setAttribute('aria-label', 'Buscar item para entregar');
  const grid = element('div', null, 'catalog-grid');
  const form = element('form', null, 'give-form');
  const chosen = element('div', 'Selecione um item acima.', 'chosen-item');
  const quantity = element('input');
  quantity.type = 'number';
  quantity.min = '1';
  quantity.max = '64';
  quantity.step = '1';
  quantity.value = '1';
  quantity.required = true;
  const label = element('label', 'Quantidade');
  label.append(quantity);
  const send = element('button', 'Entregar ao jogador', 'primary');
  send.type = 'submit';
  send.disabled = true;
  const note = element(
    'p',
    'A entrega respeita o limite da pilha e o espaço disponível no inventário.',
    'muted',
  );
  let chosenId = '';
  function draw() {
    const query = search.value.trim().toLocaleLowerCase('pt-BR');
    const matches = ITEM_CATALOG.filter((id) =>
      (id + ' ' + itemName({ id })).toLocaleLowerCase('pt-BR').includes(query),
    );
    grid.replaceChildren();
    for (const id of matches.slice(0, 90)) {
      const button = element(
        'button',
        null,
        'catalog-item' + (id === chosenId ? ' selected' : ''),
      );
      button.type = 'button';
      button.append(icon({ id }), element('span', itemName({ id })));
      button.title = 'minecraft:' + id;
      button.setAttribute('aria-pressed', String(id === chosenId));
      button.onclick = () => {
        chosenId = id;
        chosen.replaceChildren(
          icon({ id }),
          element('strong', itemName({ id })),
          element('small', 'minecraft:' + id),
        );
        send.disabled = false;
        draw();
      };
      grid.append(button);
    }
    if (!matches.length)
      grid.append(element('p', 'Nenhum item encontrado.', 'muted'));
  }
  search.oninput = draw;
  form.append(chosen, label, send, note);
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (actionInProgress) return;
    const target = current?.players.find((p) => p.id === player.id);
    if (!target?.online || !current.live) {
      message('Jogador offline.');
      return;
    }
    if (!chosenId || !quantity.reportValidity()) return;
    send.disabled = true;
    note.textContent = 'Aguardando confirmação do servidor…';
    const delivered = await runAction(
      target,
      'give',
      'Entregar ' +
        quantity.value +
        '× ' +
        itemName({ id: chosenId }) +
        ' para',
      { itemId: 'minecraft:' + chosenId, quantity: Number(quantity.value) },
    );
    if (delivered) dialog.close();
    else {
      send.disabled = false;
      note.textContent = $('message').textContent;
    }
  };
  dialog.append(head, recipient, search, grid, form);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  draw();
  dialog.showModal();
  search.focus();
}
async function runAction(player, action, label, payload, confirmAction = true) {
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
        message(result.warning || 'Ação confirmada pelo servidor.');
        return true;
      }
      await new Promise((resolve) => setTimeout(resolve, 1300));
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
function drawChat() {
  const feed = $('chatFeed');
  const previousScroll = feed.scrollTop;
  const atEnd = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 35;
  const entries = current.entries.filter((e) => e.type === 'chat').slice(-150);
  const fragment = document.createDocumentFragment();
  for (const e of entries) {
    const row = element('div', null, 'chat-entry');
    row.append(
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
  if (current) timer = setInterval(refresh, 4000);
});
