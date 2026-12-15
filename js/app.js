import { AudioEngine, CHANNELS } from './audio.js';
import { FocusTimer, normalizeVolume, restoreSettings } from './state.js';
import { RoomScene } from './scene.js';

const $ = id => document.getElementById(id);
const STORAGE_KEY = 'little-pause-v1';
let rawSettings = null;
try { rawSettings = localStorage.getItem(STORAGE_KEY); } catch { /* Private browsing may disable storage. */ }
const settings = restoreSettings(rawSettings, CHANNELS.map(channel => channel.id));
const volumes = { ...settings.volumes };
const previousVolumes = Object.fromEntries(CHANNELS.map(channel => [channel.id, volumes[channel.id] || .45]));
const engine = new AudioEngine();
engine.setMasterVolume(settings.masterVolume);
const timer = new FocusTimer(settings.duration);
let audioStarted = false;
let toastTimeout;
let audioPromise = null;
let sceneReady = false;
let timerInterval = null;

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ volumes, duration: settings.duration, masterVolume: engine.masterVolume })); } catch { /* The app still works without storage. */ }
}
function notify(message) {
  $('toast').textContent = message;
  $('toast').classList.add('visible');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => $('toast').classList.remove('visible'), 3000);
}
function audioError(error) {
  const message = error instanceof Error ? error.message : 'Sound could not be started. Try tapping again.';
  $('audio-error').textContent = message;
  $('audio-error').hidden = false;
  notify(message);
}
async function ensureAudio() {
  // One in-flight unlock keeps multiple rapid taps from racing context setup.
  if (!audioPromise) {
    audioPromise = engine.unlock().then(() => {
      audioStarted = true;
      $('audio-error').hidden = true;
      syncAudio();
      updateUI();
    }).finally(() => { audioPromise = null; });
  }
  return audioPromise;
}
const scene = new RoomScene($('room'), {
  onEffect: kind => ensureAudio().then(() => engine.playEffect(kind)).catch(audioError),
  notify,
});
engine.onLightning = () => scene.lightning();
engine.onChange = updateUI;
engine.onError = audioError;
scene.load().then(() => { sceneReady = true; updateUI(); }).catch(error => {
  $('room').setAttribute('aria-busy', 'false');
  notify(error.message);
  const fallback = document.createElement('p');
  fallback.className = 'scene-load-error';
  fallback.textContent = error.message;
  $('room').append(fallback);
});

function syncAudio() {
  if (!audioStarted) return;
  for (const { id } of CHANNELS) engine.setChannel(id, volumes[id]);
}
function updateUI() {
  const state = engine.getDebugState();
  const selected = CHANNELS.filter(channel => volumes[channel.id] > 0);
  const active = CHANNELS.filter(channel => state.activeChannels.includes(channel.id));
  for (const { id } of CHANNELS) {
    const value = Math.round(volumes[id] * 100);
    const row = $(`channel-${id}`);
    row.classList.toggle('active', value > 0);
    const slider = $(`volume-${id}`);
    slider.value = String(value);
    slider.style.setProperty('--level', `${value}%`);
    $(`level-${id}`).value = `${value}%`;
    const toggle = row.querySelector('.channel-toggle');
    toggle.setAttribute('aria-pressed', String(value > 0));
    const loading = state.loadingChannels.includes(id);
    const failed = Boolean(state.errors[id]);
    row.classList.toggle('loading', loading);
    row.classList.toggle('failed', failed);
    row.setAttribute('aria-busy', String(loading));
    row.querySelector('.channel-state').textContent = failed ? 'Could not load · tap ↻ to retry' : loading ? 'Loading recording…' : active.some(channel => channel.id === id) ? 'Playing' : '';
    toggle.textContent = failed ? '↻' : loading ? '…' : value > 0 ? 'Ⅱ' : '▷';
    toggle.setAttribute('aria-label', `${failed ? 'Retry' : value > 0 ? 'Turn off' : 'Turn on'} ${CHANNELS.find(channel => channel.id === id).name}`);
  }
  const masterPercent = Math.round(engine.masterVolume * 100);
  $('master-volume').value = String(masterPercent);
  $('master-volume').style.setProperty('--level', `${masterPercent}%`);
  $('master-level').value = `${masterPercent}%`;
  document.body.classList.toggle('has-sound', audioStarted && active.length > 0 && masterPercent > 0);
  document.body.classList.toggle('is-muted', engine.muted);
  $('master-mute').setAttribute('aria-pressed', String(engine.muted));
  $('master-mute').setAttribute('aria-label', engine.muted ? 'Unmute all sound' : 'Mute all sound');
  $('sound-status').textContent = engine.muted ? 'A moment of silence' : state.loadingChannels.length ? 'Loading your soundscape…' : Object.keys(state.errors).length ? 'A sound needs a retry' : selected.length && !audioStarted ? 'Saved mix · tap a sound to play' : active.length ? `${active.length} soft ${active.length === 1 ? 'sound' : 'sounds'} playing` : 'Find your quiet';
  $('mix-description').textContent = state.loadingChannels.length ? 'Bringing a little atmosphere in…' : active.length ? `${active.length} ${active.length === 1 ? 'layer' : 'layers'} of a slower afternoon${engine.muted ? ' · muted' : ''}.` : 'Layer a few sounds. Leave the world outside.';
  const playingVolumes = Object.fromEntries(active.map(channel => [channel.id, volumes[channel.id]]));
  if (sceneReady) scene.atmosphere(playingVolumes, engine.muted || engine.masterVolume === 0);
}
function setVolume(id, value) {
  volumes[id] = normalizeVolume(value);
  if (volumes[id] > 0) previousVolumes[id] = volumes[id];
  syncAudio();
  updateUI();
  save();
  clearPresetSelection();
}
function clearPresetSelection() {
  document.querySelectorAll('[data-preset]').forEach(button => button.setAttribute('aria-pressed', 'false'));
}
for (const channel of CHANNELS) {
  const row = document.createElement('article');
  row.className = 'channel'; row.id = `channel-${channel.id}`;
  // All interpolated values are local, fixed channel definitions, never user input.
  row.innerHTML = `<div class="channel-top"><span class="channel-icon" aria-hidden="true">${channel.icon}</span><button class="channel-toggle" aria-pressed="false" aria-label="Turn on ${channel.name}">▷</button></div><h3 id="name-${channel.id}">${channel.name}</h3><p>${channel.subtitle}</p><div class="channel-volume"><input id="volume-${channel.id}" type="range" min="0" max="100" value="0" aria-labelledby="name-${channel.id}" aria-describedby="level-${channel.id}"><output id="level-${channel.id}" for="volume-${channel.id}">0%</output></div><span class="channel-state" aria-live="polite"></span>`;
  $('channels').append(row);
  row.querySelector('.channel-toggle').addEventListener('click', async () => {
    if (engine.getDebugState().errors[channel.id]) {
      $('audio-error').hidden = true;
      try { await ensureAudio(); engine.retryChannel(channel.id); } catch (error) { audioError(error); }
      return;
    }
    setVolume(channel.id, volumes[channel.id] ? 0 : previousVolumes[channel.id]);
    try { await ensureAudio(); updateUI(); } catch (error) { audioError(error); }
  });
  row.querySelector('input').addEventListener('input', async event => {
    setVolume(channel.id, Number(event.target.value) / 100);
    try { await ensureAudio(); updateUI(); } catch (error) { audioError(error); }
  });
}
const presets = {
  rainy: { rain: .55, fire: .35 },
  study: { lofi: .45, rain: .25, cafe: .18 },
  coast: { waves: .65, waterfall: .12 },
};
document.querySelectorAll('[data-preset]').forEach(button => {
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('click', async () => {
    for (const { id } of CHANNELS) {
      volumes[id] = presets[button.dataset.preset][id] || 0;
      if (volumes[id]) previousVolumes[id] = volumes[id];
    }
    syncAudio(); updateUI(); save(); clearPresetSelection();
    button.setAttribute('aria-pressed', 'true');
    try { await ensureAudio(); updateUI(); } catch (error) { audioError(error); }
  });
});
$('reset-mix').addEventListener('click', () => {
  for (const { id } of CHANNELS) volumes[id] = 0;
  syncAudio(); updateUI(); save(); clearPresetSelection();
});
$('master-volume').addEventListener('input', event => {
  engine.setMasterVolume(Number(event.target.value) / 100);
  save();
});
$('master-mute').addEventListener('click', async () => {
  engine.setMuted(!engine.muted);
  updateUI();
  if (!engine.muted) {
    try { await ensureAudio(); updateUI(); } catch (error) { audioError(error); }
  }
});

let previouslyFocused;
function openMixer() {
  previouslyFocused = document.activeElement;
  closeFocus(false);
  $('help').hidden = true;
  $('help-toggle').setAttribute('aria-expanded', 'false');
  $('mixer').hidden = false;
  $('drawer-backdrop').hidden = false;
  $('mixer-toggle').setAttribute('aria-expanded', 'true');
  // The dialog and its backdrop remain active; every other sibling is inert.
  for (const child of $('app').children) {
    if (child !== $('mixer') && child !== $('drawer-backdrop')) child.inert = true;
  }
  $('mixer-close').focus();
}
function closeMixer() {
  if ($('mixer').hidden) return;
  $('mixer').hidden = true;
  $('drawer-backdrop').hidden = true;
  $('mixer-toggle').setAttribute('aria-expanded', 'false');
  for (const child of $('app').children) child.inert = false;
  (previouslyFocused || $('mixer-toggle')).focus();
}
$('mixer-toggle').addEventListener('click', openMixer);
$('mixer-close').addEventListener('click', closeMixer);
$('drawer-backdrop').addEventListener('click', closeMixer);
$('mixer').addEventListener('keydown', event => {
  if (event.key !== 'Tab') return;
  const focusable = [...$('mixer').querySelectorAll('button,input,select,a[href],[tabindex="0"]')].filter(element => !element.disabled && !element.hidden);
  const first = focusable[0], last = focusable.at(-1);
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
});

function closeFocus(restore = true) {
  $('focus-panel').hidden = true;
  $('focus-toggle').setAttribute('aria-expanded', 'false');
  if (restore) $('focus-toggle').focus();
}
$('focus-toggle').addEventListener('click', () => {
  const open = $('focus-panel').hidden;
  $('focus-panel').hidden = !open;
  $('focus-toggle').setAttribute('aria-expanded', String(open));
  if (open) { $('help').hidden = true; $('help-toggle').setAttribute('aria-expanded', 'false'); $('timer-start').focus(); }
});
$('focus-close').addEventListener('click', () => closeFocus());
$('focus-duration').value = String(settings.duration);
function renderTimer() {
  const completed = timer.tick();
  $('timer-display').textContent = timer.label;
  $('timer-display').setAttribute('aria-label', `${Math.ceil(timer.milliseconds / 60000)} minutes remaining`);
  $('dock-time').textContent = timer.label;
  $('timer-start').textContent = timer.running ? 'Pause for a moment  Ⅱ' : timer.completed ? 'Another little focus  ↗' : timer.milliseconds < timer.duration ? 'Continue your focus  ↗' : 'Begin a little focus  ↗';
  $('focus-duration').disabled = timer.running;
  if (completed) {
    notify('A little focus, beautifully done. Time to stretch.');
    engine.playEffect('complete');
    clearInterval(timerInterval); timerInterval = null;
  }
}
$('timer-start').addEventListener('click', () => {
  if (timer.running) {
    timer.pause(); clearInterval(timerInterval); timerInterval = null;
  } else {
    timer.start();
    if (!timerInterval) timerInterval = setInterval(renderTimer, 250);
    ensureAudio().catch(audioError);
  }
  renderTimer();
});
$('timer-reset').addEventListener('click', () => {
  timer.reset(); clearInterval(timerInterval); timerInterval = null; renderTimer();
});
$('focus-duration').addEventListener('change', event => {
  const minutes = Number(event.target.value);
  if (![15, 25, 45, 60].includes(minutes)) return;
  settings.duration = minutes;
  timer.reset(minutes); renderTimer(); save();
});
document.addEventListener('visibilitychange', renderTimer);
$('help-toggle').addEventListener('click', () => {
  const open = $('help').hidden;
  closeFocus(false);
  $('help').hidden = !open;
  $('help-toggle').setAttribute('aria-expanded', String(open));
  if (open) $('help-close').focus();
});
$('help-close').addEventListener('click', () => {
  $('help').hidden = true;
  $('help-toggle').setAttribute('aria-expanded', 'false');
  $('help-toggle').focus();
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (!$('mixer').hidden) closeMixer();
  else if (!$('focus-panel').hidden) closeFocus();
  else if (!$('help').hidden) $('help-close').click();
});
// Read-only diagnostics for browser verification; no hidden autoplay/test mode.
Object.defineProperty(window, '__littlePause', { value: Object.freeze({
  get audio() { return engine.getDebugState(); },
  get mix() { return { ...volumes }; },
  get cat() { return scene.catState.snapshot; },
  get timer() { return { running: timer.running, remaining: timer.milliseconds, label: timer.label }; },
}) });
updateUI(); renderTimer();
