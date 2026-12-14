const $ = (selector) => document.querySelector(selector);

const elements = {
  form: $('#search-form'),
  input: $('#username'),
  error: $('#error'),
  loader: $('#loader'),
  content: $('#profile-content'),
  lower: $('#lower-content'),
  body: $('#body-render'),
  avatar: $('#avatar'),
  displayName: $('#display-name'),
  username: $('#username-value'),
  uuid: $('#uuid-value'),
  activeCape: $('#active-cape'),
  model: $('#model'),
  lastChecked: $('#last-checked'),
  capeCount: $('#cape-count'),
  nameCount: $('#name-count'),
  skinCount: $('#skin-count'),
  capeSummary: $('#cape-summary'),
  capeThumb: $('#cape-thumb'),
  nameHistory: $('#name-history'),
  historyCount: $('#history-count'),
  donut: $('#donut-content'),
  nameMc: $('#namemc-link'),
  downloadSkin: $('#download-skin'),
  dialog: $('#cape-dialog'),
  capeGrid: $('#cape-grid'),
  dialogTitle: $('#cape-dialog-title'),
  toast: $('#toast')
};

let currentProfile = null;
let toastTimer;

function asArray(value) {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function safeDate(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

function formatDate(value) {
  const date = safeDate(value);
  if (!date) return 'Not publicly recorded';
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric', month: 'short', year: 'numeric'
  }).format(date);
}


function formatNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return String(value ?? '—');
  return new Intl.NumberFormat(undefined, { notation: Math.abs(number) >= 1000000 ? 'compact' : 'standard', maximumFractionDigits: 2 }).format(number);
}


function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => elements.toast.classList.remove('show'), 1800);
}

async function copyValue(value, label) {
  try {
    await navigator.clipboard.writeText(value);
    showToast(`${label} copied`);
  } catch {
    showToast('Could not copy automatically');
  }
}

function showLoading() {
  elements.error.hidden = true;
  elements.loader.hidden = false;
  elements.content.hidden = true;
  elements.lower.hidden = true;
}

function showError(message) {
  elements.loader.hidden = true;
  elements.content.hidden = true;
  elements.lower.hidden = true;
  elements.error.textContent = message;
  elements.error.hidden = false;
}

function makeTimeline(profile) {
  const history = asArray(profile.usernameHistory)
    .filter((entry) => entry?.username)
    .sort((a, b) => (safeDate(b.observedAt)?.getTime() || 0) - (safeDate(a.observedAt)?.getTime() || 0));

  elements.nameHistory.replaceChildren();
  elements.historyCount.textContent = `${history.length} public record${history.length === 1 ? '' : 's'}`;

  if (!history.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = 'No previous names have been observed in the public data set.';
    elements.nameHistory.append(empty);
    return;
  }

  history.forEach((entry, index) => {
    const row = document.createElement('div');
    row.className = 'timeline-item';

    const dot = document.createElement('span');
    dot.className = 'timeline-dot';
    dot.textContent = index === 0 ? 'NOW' : String(history.length - index).padStart(2, '0');

    const name = document.createElement('b');
    name.textContent = entry.username;

    const date = document.createElement('small');
    date.textContent = formatDate(entry.observedAt || entry.changedAt);
    row.append(dot, name, date);
    elements.nameHistory.append(row);
  });
}

function drawCape(canvas, url) {
  canvas.width = 320;
  canvas.height = 512;
  const texture = new Image();
  texture.onload = () => {
    if (canvas.dataset.texture !== url) return;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    // Minecraft's visible cape panel occupies 10 by 16 pixels on a 64 by 32 atlas.
    const x = texture.naturalWidth / 64;
    const y = texture.naturalHeight / 32;
    ctx.drawImage(texture, x, y, 10 * x, 16 * y, 0, 0, canvas.width, canvas.height);
  };
  canvas.dataset.texture = url;
  texture.src = url;
}

function makeCapeGallery(profile) {
  const capes = asArray(profile.capes);
  elements.capeGrid.replaceChildren();
  elements.dialogTitle.textContent = `${profile.username}'s cape library`;

  if (!capes.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = 'No capes were found for this player.';
    elements.capeGrid.append(empty);
    return;
  }

  capes.forEach((cape, index) => {
    const card = document.createElement('div');
    card.className = `cape-item${cape.isCurrentlyEquipped ? ' equipped' : ''}`;
    const image = document.createElement('canvas');
    image.setAttribute('aria-hidden', 'true');
    drawCape(image, cape.url);
    const name = document.createElement('b');
    name.textContent = cape.knownCapeName || `Unknown cape ${index + 1}`;
    const status = document.createElement('small');
    status.textContent = cape.isCurrentlyEquipped ? 'Currently equipped' : `${cape.ownershipConfidence || 'Observed'} ownership`;
    card.append(image, name, status);
    elements.capeGrid.append(card);
  });
}

function findStat(data, keys) {
  const queue = [data];
  const wanted = keys.map((key) => key.toLowerCase());
  while (queue.length) {
    const item = queue.shift();
    if (!item || typeof item !== 'object') continue;
    for (const [key, value] of Object.entries(item)) {
      if (wanted.includes(key.toLowerCase()) && (typeof value === 'string' || typeof value === 'number')) return value;
      if (value && typeof value === 'object') queue.push(value);
    }
  }
  return null;
}

function makeDonutPanel(donut) {
  elements.donut.replaceChildren();
  if (!donut?.available) {
    const state = document.createElement('div');
    state.className = 'donut-state';
    const icon = document.createElement('div');
    icon.className = 'lock';
    icon.textContent = donut?.configured ? '○' : '⌁';
    const title = document.createElement('h4');
    title.textContent = donut?.configured ? 'No DonutSMP record found' : 'DonutSMP connection needed';
    const text = document.createElement('p');
    text.textContent = donut?.message || 'Live DonutSMP data is not available for this player.';
    state.append(icon, title, text);
    elements.donut.append(state);
    return;
  }

  const definitions = [
    ['Money', ['money', 'balance']],
    ['Shards', ['shards']],
    ['Kills', ['kills']],
    ['Deaths', ['deaths']],
    ['K/D ratio', ['kdr', 'kd', 'killDeathRatio']],
    ['Playtime', ['playtime', 'playTime']]
  ];
  const grid = document.createElement('div');
  grid.className = 'donut-stats';
  definitions.forEach(([label, keys]) => {
    const value = findStat(donut.data, keys);
    const item = document.createElement('div');
    item.className = 'donut-stat';
    const name = document.createElement('small');
    name.textContent = label;
    const stat = document.createElement('strong');
    stat.textContent = value === null ? '—' : formatNumber(value);
    item.append(name, stat);
    grid.append(item);
  });
  elements.donut.append(grid);
}

function renderProfile(payload) {
  const profile = payload.profile;
  const uuid = profile.uuid.replaceAll('-', '');
  const capes = asArray(profile.capes);
  const names = asArray(profile.usernameHistory);
  const skins = asArray(profile.skinHistory);
  const activeCape = capes.find((cape) => cape.isCurrentlyEquipped) || capes.find((cape) => cape.url === profile.textures?.capeUrl);

  currentProfile = profile;
  elements.displayName.textContent = profile.username;
  elements.username.textContent = profile.username;
  elements.uuid.textContent = profile.uuid;
  elements.activeCape.textContent = activeCape?.knownCapeName || (profile.textures?.capeUrl ? 'Equipped cape' : 'None equipped');
  elements.model.textContent = `${profile.textures?.modelType === 'slim' ? 'Slim' : 'Classic'} model`;
  elements.capeCount.textContent = capes.length;
  elements.nameCount.textContent = names.length;
  elements.skinCount.textContent = skins.length;
  elements.capeSummary.textContent = `${capes.length} known cape${capes.length === 1 ? '' : 's'}`;
  elements.lastChecked.textContent = payload.cached ? 'Recently cached' : 'Checked just now';

  elements.body.src = `https://mc-heads.net/body/${uuid}/right`;
  elements.body.alt = `${profile.username}'s Minecraft skin`;
  elements.avatar.src = `https://mc-heads.net/avatar/${uuid}/100`;
  elements.avatar.alt = `${profile.username}'s avatar`;
  elements.nameMc.href = `https://namemc.com/profile/${encodeURIComponent(profile.username)}`;

  if (activeCape?.url) {
    drawCape(elements.capeThumb, activeCape.url);
    elements.capeThumb.hidden = false;
  } else {
    delete elements.capeThumb.dataset.texture;
    elements.capeThumb.hidden = true;
  }

  makeTimeline(profile);
  makeCapeGallery(profile);
  makeDonutPanel(payload.donut);
  const money = findStat(payload.donut?.data, ['money', 'balance']);
  $('#donut-money').textContent = money == null ? 'Unavailable' : '$' + formatNumber(money);
  elements.error.hidden = true;
  elements.loader.hidden = true;
  elements.content.hidden = false;
  elements.lower.hidden = false;
  setupViewer(profile);
  document.title = `${profile.username} — UserDB`;
}

let latestLookup = 0;

async function lookup(username, { updateHistory = true } = {}) {
  const requestId = ++latestLookup;
  const clean = username.trim();
  if (!/^[A-Za-z0-9_]{2,16}$/.test(clean)) {
    showError('Enter a valid Java username: 2–16 letters, numbers, or underscores.');
    return;
  }

  showLoading();
  elements.input.value = clean;
  try {
    const response = await fetch(`/api/player/${encodeURIComponent(clean)}`);
    const data = await response.json();
    if (requestId !== latestLookup) return;
    if (!response.ok) throw new Error(data.error || 'The player lookup failed.');
    renderProfile(data);
    const url = new URL(location.href);
    if (updateHistory || url.pathname !== '/' || url.searchParams.has('player')) {
      url.pathname = '/' + encodeURIComponent(data.profile.username);
      url.searchParams.delete('player');
      if (url.href !== location.href) {
        if (updateHistory) history.pushState(null, '', url);
        else history.replaceState(null, '', url);
      }
    }
  } catch (error) {
    if (requestId !== latestLookup) return;
    showError(error.message || 'Something went wrong while loading this player.');
  }
}

elements.downloadSkin.addEventListener('click', async () => {
  const profile = currentProfile;
  if (!profile) return;
  elements.downloadSkin.disabled = true;
  try {
    const source = profile.textures?.skinUrl || `https://mc-heads.net/skin/${profile.uuid}`;
    const response = await fetch(source.replace(/^http:/, 'https:'), { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error('Skin unavailable');
    const data = await response.arrayBuffer();
    if (new DataView(data).getUint32(0) !== 0x89504e47) throw new Error('Invalid skin');
    const url = URL.createObjectURL(new Blob([data], { type: 'image/png' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = profile.username + '-skin.png';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch {
    showToast('Could not download this skin. Please try again.');
  } finally {
    elements.downloadSkin.disabled = false;
  }
});

elements.form.addEventListener('submit', (event) => {
  event.preventDefault();
  lookup(elements.input.value);
});

$('#copy-username').addEventListener('click', () => currentProfile && copyValue(currentProfile.username, 'Username'));
$('#copy-uuid').addEventListener('click', () => currentProfile && copyValue(currentProfile.uuid, 'UUID'));
$('#gallery-button').addEventListener('click', () => elements.dialog.showModal());
$('#close-dialog').addEventListener('click', () => elements.dialog.close());
elements.dialog.addEventListener('click', (event) => {
  const rect = elements.dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) elements.dialog.close();
});


document.addEventListener('keydown', (event) => {
  if (event.key === '/' && document.activeElement !== elements.input) {
    event.preventDefault();
    elements.input.focus();
  }
  if (event.key === 'Escape' && elements.dialog.open) elements.dialog.close();
});

function loadCurrentProfile() {
  const player = location.pathname.replace(/^\/|\/$/g, '') || new URLSearchParams(location.search).get('player') || 'jeb_';
  lookup(player, { updateHistory: false });
}

window.addEventListener('popstate', loadCurrentProfile);
loadCurrentProfile();
