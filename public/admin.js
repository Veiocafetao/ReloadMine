'use strict';
const $ = (id) => document.getElementById(id);
let current = null,
  selected = '',
  kind = '',
  timer,
  requesting = false,
  actionInProgress = false;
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
    ? new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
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
  $('login').hidden = false;
  $('dashboard').hidden = $('logout').hidden = true;
  $('password').value = '';
  for (const id of ['players', 'profile', 'events']) $(id).replaceChildren();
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
      current.mode === 'lab' ? 'Cópia de teste · ambiente isolado' : 'ReloadMine · Mundo principal';
    $('connection').textContent = current.live ? 'Servidor conectado' : 'Monitor desconectado';
    $('connection').classList.toggle('online', current.live);
    $('total').textContent = current.live ? current.players.filter((p) => p.online).length : '—';
    $('known').textContent = current.players.length;
    $('banned').textContent = current.players.filter((p) => p.blocked).length;
    $('muted').textContent = current.players.filter((p) => p.muted).length;
    drawPlayers();
    drawHistory();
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
    .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
  const p = people.find((p) => p.id === selected) || people[0];
  const roster = $('players');
  roster.replaceChildren();
  if (!p) {
    $('profile').replaceChildren(element('p', 'Nenhum jogador encontrado.', 'muted'));
    roster.append(element('p', 'Nenhum jogador registrado.', 'muted'));
    return;
  }
  selected = p.id;
  for (const player of people) {
    const btn = element(
      'button',
      null,
      'player' + (player.online ? ' online' : '') + (player.id === selected ? ' selected' : ''),
    );
    btn.append(
      element('strong', player.name),
      element('span', player.blocked ? 'Bloqueado' : player.online ? 'Online' : 'Offline'),
    );
    btn.onclick = () => {
      selected = player.id;
      drawPlayers();
    };
    roster.append(btn);
  }
  drawProfile(p);
}
function dataRow(label, value) {
  const row = element('div', label + ' ');
  row.append(element('strong', value ?? '—'));
  return row;
}
function slot(item, name) {
  const box = element('div', null, 'slot' + (!item ? ' empty' : ''));
  box.append(element('small', name));
  if (item) {
    box.append(
      element('span', item.label || item.id.replaceAll('_', ' ')),
      element('span', '×' + item.amount, 'amount'),
    );
    box.title = item.id;
  }
  return box;
}
function drawProfile(p) {
  const profile = $('profile');
  profile.replaceChildren();
  const head = element('div', null, 'profile-header');
  head.append(
    element('h3', p.name),
    element('span', p.online ? 'Online' : 'Offline', 'chip' + (p.online ? ' online' : '')),
  );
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
  profile.append(head, chips);
  const info = element('div', null, 'profile-data');
  info.append(
    dataRow('Vida', p.hp),
    dataRow('Nível', p.level),
    dataRow('Dimensão', p.dim),
    dataRow('Posição', Array.isArray(p.xyz) ? p.xyz.join(', ') : '—'),
    dataRow('Modo', p.gamemode),
    dataRow('Última leitura', time(p.seen)),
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
    const button = element('button', label, action === 'block' || action === 'kick' ? 'danger' : '');
    button.disabled =
      actionInProgress ||
      p.pending ||
      !current.live ||
      (['kick', 'promote', 'demote'].includes(action) && !p.online);
    button.onclick = () => runAction(p, action, label);
    controls.append(button);
  }
  profile.append(controls, element('h3', 'Inventário'));
  if (!Array.isArray(p.items)) {
    profile.append(element('p', 'Nenhuma leitura disponível.', 'muted'));
    return;
  }
  const items = new Map(p.items.map((i) => [i.slot, i]));
  const bag = element('div', null, 'inventory');
  for (let i = 0; i < 36; i++) bag.append(slot(items.get(i), 'Slot ' + (i + 1)));
  profile.append(bag, element('h3', 'Equipamentos'));
  const gear = element('div', null, 'equipment');
  for (const [key, label] of Object.entries({
    Head: 'Cabeça',
    Chest: 'Peitoral',
    Legs: 'Pernas',
    Feet: 'Pés',
    Offhand: 'Mão secundária',
  }))
    gear.append(slot(items.get(key), label));
  profile.append(gear);
}
async function runAction(player, action, label) {
  const note = action === 'promote' ? ' Isso concede comandos de operador no Minecraft.' : '';
  if (!confirm(label + ' ' + player.name + '?' + note)) return;
  actionInProgress = true;
  drawPlayers();
  message('Aguardando confirmação do Bedrock…');
  try {
    const command = await api('action', { id: player.id, action });
    const end = Date.now() + 22000;
    while (Date.now() < end) {
      const result = await api('result/' + command.id);
      if (result.status === 'done') {
        if (!result.ok) throw Error(result.error || 'Ação recusada');
        message(result.warning || 'Ação confirmada pelo servidor.');
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 1300));
    }
    message('Sem confirmação. Consulte o histórico antes de tentar novamente.');
  } catch (error) {
    message(error.message);
  } finally {
    actionInProgress = false;
    await refresh();
  }
}
function drawHistory() {
  if (!current) return;
  const q = $('eventSearch').value.trim().toLowerCase(),
    box = $('events');
  const entries = current.entries
    .filter(
      (e) =>
        (!kind || e.type === kind) && (String(e.name) + ' ' + String(e.text)).toLowerCase().includes(q),
    )
    .slice(-300)
    .reverse();
  const frag = document.createDocumentFragment();
  for (const e of entries) {
    const row = element('div', null, 'event ' + e.type);
    row.append(element('time', time(e.at)), element('strong', e.name), element('p', e.text));
    frag.append(row);
  }
  if (!entries.length) frag.append(element('p', 'Nenhum evento encontrado.', 'muted'));
  box.replaceChildren(frag);
}
refresh().then(() => {
  if (current) timer = setInterval(refresh, 4000);
});
