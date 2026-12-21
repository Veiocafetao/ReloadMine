'use strict';
const el = (id) => document.getElementById(id);
const text = (id, value) => {
  el(id).textContent = value;
};
const host = el('host').textContent,
  port = el('port').textContent;
let toastTimer;
function show(message) {
  text('toast', message);
  el('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el('toast').hidden = true), 3200);
}
for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', async () => {
    const key = button.dataset.copy;
    const value = { host, port, both: host + ':' + port }[key];
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const input = document.createElement('textarea');
      input.value = value;
      document.body.append(input);
      input.select();
      let copied = false;
      try {
        copied = document.execCommand('copy');
      } catch {}
      input.remove();
      if (!copied) return show('Copie manualmente o endereço e a porta apresentados acima.');
    }
    show({ host: 'Endereço copiado', port: 'Porta copiada', both: 'IP e porta copiados' }[key]);
  });
}
for (const id of ['play', 'save'])
  el(id).addEventListener('click', () => {
    el('fallback').hidden = false;
  });
const tabs = [...el('tabs').children];
function device(pc) {
  tabs.forEach((button, i) => button.setAttribute('aria-pressed', String(i === Number(pc))));
  text(
    'device',
    pc
      ? 'Abra o Minecraft for Windows (Bedrock) e clique em Jogar.'
      : 'Abra o Minecraft no Android ou iPhone e toque em Jogar.',
  );
}
tabs.forEach((button, i) => (button.onclick = () => device(i)));
device(!matchMedia('(pointer:coarse)').matches);

const samples = [];
let sampleRoute, sampleTime;
function chart(ping, route, updatedAt) {
  if (route !== sampleRoute) {
    samples.length = 0;
    sampleRoute = route;
  } else if (updatedAt && sampleTime === updatedAt) return;
  sampleTime = updatedAt;
  samples.push(ping);
  if (samples.length > 24) samples.shift();
  const valid = samples.filter(Number.isFinite);
  const max = Math.max(50, ...valid) * 1.15;
  text(
    'avg',
    valid.length ? Math.round(valid.reduce((sum, x) => sum + x, 0) / valid.length) + ' ms' : '—',
  );
  text('min', valid.length ? Math.min(...valid) + ' ms' : '—');
  let line = '',
    last;
  samples.forEach((n, i) => {
    if (n == null) {
      last = null;
      return;
    }
    const x = 5 + ((24 - samples.length + i) * 350) / 23,
      y = 45 - (40 * n) / max;
    line += (last ? 'L' : 'M') + x + ' ' + y;
    last = { x, y };
  });
  el('line').setAttribute('d', line);
  el('tip').toggleAttribute('hidden', !last);
  if (last) {
    el('tip').setAttribute('cx', last.x);
    el('tip').setAttribute('cy', last.y);
  }
}
function duration(s) {
  if (!Number.isFinite(s)) return '—';
  const h = Math.floor(s / 3600),
    m = Math.floor(s / 60) % 60;
  return h ? h + 'h ' + m + 'm' : m ? m + ' min' : '< 1 min';
}
const labels = {
  online: 'Online',
  starting: 'Iniciando',
  offline: 'Offline',
  unknown: 'Sem confirmação',
};
function render(data) {
  const { state, playersOnline: n, tunnelPingMs: ping, source, playerNames: names = [] } = data;
  document.body.dataset.state = state;
  if (el('state').textContent !== labels[state]) text('state', labels[state]);
  text(
    'time',
    data.updatedAt
      ? 'Atualizado às ' + new Date(data.updatedAt).toLocaleTimeString('pt-BR')
      : 'Monitor indisponível',
  );
  text('count', n ?? '—');
  text('cap', '/ ' + (data.maxPlayers || 30));
  text('uptime', state === 'online' ? duration(data.uptimeSeconds) : '—');
  text('ping', ping == null ? '—' : ping + ' ms');
  text(
    'source',
    source === 'heartbeat'
      ? 'Servidor → túnel'
      : source === 'probe'
        ? 'Site → servidor'
        : 'Sem sinal',
  );
  text(
    'note',
    ping == null
      ? 'Sem medição disponível agora.'
      : source === 'heartbeat'
        ? 'Ping entre o servidor e o túnel de conexão. O seu ping no jogo pode variar.'
        : 'Tempo de resposta do servidor ao site. O seu ping no jogo pode variar.',
  );
  chart(ping, source, data.updatedAt);
  text('web', Number.isFinite(data.webMs) ? data.webMs + ' ms' : '—');
  text('playersN', n == null ? '' : String(n));
  const players = el('players');
  if (names.length) {
    if (
      players.children.length === names.length &&
      names.every((name, i) => players.children[i].textContent === name)
    )
      return;
    players.replaceChildren();
    for (const name of names) {
      const chip = document.createElement('span');
      chip.textContent = name;
      players.append(chip);
    }
  } else {
    if (players.children.length) players.replaceChildren();
    const emptyMessage = {
      offline: 'Servidor desligado.',
      starting: 'O mundo está carregando.',
      unknown: 'Não foi possível consultar a lista agora.',
      online:
        n === 0
          ? 'Ninguém jogando agora. Que tal entrar?'
          : 'O servidor confirmou a contagem. Nomes indisponíveis.',
    }[state];
    if (players.textContent !== emptyMessage) text('players', emptyMessage);
  }
}
async function refresh() {
  if (el('refresh').disabled) return;
  el('refresh').disabled = true;
  const start = performance.now();
  try {
    const res = await fetch('/api/status', {
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw Error();
    const data = await res.json();
    render({ ...data, webMs: Math.round(performance.now() - start) });
  } catch {
    render({ state: 'unknown' });
  } finally {
    el('refresh').disabled = false;
  }
}
el('refresh').onclick = async () => {
  el('refresh').classList.add('busy');
  setTimeout(() => el('refresh').classList.remove('busy'), 600);
  await refresh();
  show(
    document.body.dataset.state === 'unknown' ? 'Sem resposta do servidor' : 'Status atualizado',
  );
};
refresh();
setInterval(() => {
  if (!document.hidden) refresh();
}, 5000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh();
});
