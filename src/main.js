import './styles/theme.css';
import { mountPortfolio, setPortfolioPage } from './ui/portfolio.js';
import { mountMinimap } from './ui/minimap.js';
import './styles/type-layout.css';
import './styles/camera.css';
mountPortfolio();

const $ = (selector) => document.querySelector(selector);
const canvas = $('#world');
let scene;
let engine;
let walking = false;
let busy = false;
let noticeTimer;
let hudFrame;
let audioContext;
let audioGain;
let soundEnabled = false;
let birdTimer;
let lastHudUpdate = 0;
const welcome = $('#welcome-note');
function visitCamp() {
  scene.visitCampsite();
  canvas.focus({ preventScroll: true });
}
const minimap = mountMinimap({ onOpen: id => {
  if (id === 'campsite') visitCamp();
  else openDialog(`${id}-dialog`);
} });
$('[data-camp-visit]').addEventListener('click', visitCamp);
const time = $('[data-camp-time]');
time.addEventListener('click', () => {
  const evening = time.classList.toggle('evening');
  time.querySelector('span').textContent = evening ? 'Daylight' : 'Dusk';
  scene.setTime(evening ? 'evening' : 'day');
});
document.addEventListener('portfolio-page-change', event => scene?.setPage?.(event.detail.kind,event.detail.index));
const motion = $('#motion-toggle');
motion.checked = !matchMedia('(prefers-reduced-motion: reduce)').matches;

function notify(message) {
  $('#notice').textContent = message;
  $('#notice').classList.add('show');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => $('#notice').classList.remove('show'), 5500);
}
function openDialog(id) {
  const dialog = document.getElementById(id);
  if (!dialog) return;
  document.querySelectorAll('dialog[open]').forEach(open => { if (open !== dialog) open.close(); });
  if (id === 'controls-dialog') $('#camera-status').textContent = '';
  stopTouch();
  scene?.setLookEnabled(false);
  if (document.pointerLockElement) document.exitPointerLock();
  if (!dialog.open) dialog.showModal();
}
document.querySelectorAll('[data-open]').forEach(button => button.addEventListener('click', () => openDialog(button.dataset.open)));
document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
document.querySelectorAll('dialog').forEach(dialog => {
  dialog.addEventListener('close', () => { const anotherOpen = Boolean(document.querySelector('dialog[open]')); scene?.setLookEnabled(!anotherOpen); if (walking && !anotherOpen) canvas.focus({ preventScroll: true }); });
  dialog.addEventListener('click', event => {
    const bounds = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) dialog.close();
  });
});

const contourPaths = Array.from({ length: 15 }, (_, i) => {
  const r = 35 + i * 16;
  return `<ellipse cx="130" cy="310" rx="${r * .62}" ry="${r}" transform="rotate(-28 130 310)"/>`;
}).join('');
$('#trail-map').innerHTML = `<svg viewBox="0 0 460 510" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Illustrated trail overview: Adirondak Loj to a shared junction, west toward Algonquin Peak or east toward Marcy Dam, then south through Avalanche Pass, Avalanche Lake and Lake Colden. Not to scale.">
<rect width="460" height="510" fill="#e4e7d9"/><g fill="none" stroke="#cbd1ba" stroke-width=".65">${contourPaths}<ellipse cx="390" cy="300" rx="90" ry="155"/><ellipse cx="390" cy="300" rx="72" ry="135"/><ellipse cx="390" cy="300" rx="54" ry="115"/><ellipse cx="390" cy="300" rx="36" ry="95"/></g>
<path d="M65 112 Q82 105 91 125 Q99 149 81 155 Q58 146 65 112Z" fill="#a8bdba"/><path d="M291 328 Q311 335 302 363 Q291 370 285 350Z" fill="#9eb8b5"/><path d="M270 402 Q285 391 294 414 Q298 438 281 442 Q265 433 270 402Z" fill="#9eb8b5"/>
<g stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M127 95 144 137 164 164" stroke="#667b69" stroke-width="3"/><path d="M164 164 150 209 127 248 115 286 97 325" stroke="#587b96" stroke-width="3"/><path d="M127 248 87 259 63 289" stroke="#587b96" stroke-width="2" stroke-dasharray="4 5"/><path d="M164 164 204 176 224 213 268 230" stroke="#667b69" stroke-width="3"/><path d="M268 230 292 265 287 299 278 330 275 362 280 405" stroke="#ba9657" stroke-width="3"/></g>
<g fill="#e7eadd" stroke="#65775c" stroke-width="2"><circle cx="164" cy="164" r="4"/><circle cx="268" cy="230" r="5"/><circle cx="280" cy="405" r="5"/></g><circle cx="127" cy="95" r="10" fill="#ac7047" fill-opacity=".15"/><circle cx="127" cy="95" r="5" fill="#ac7047" stroke="#fff7e6" stroke-width="2"/>
<g font-family="sans-serif" fill="#40513e"><text x="148" y="87" font-size="14" font-weight="600">Adirondak Loj</text><text x="148" y="103" font-size="8" letter-spacing="1.4">YOU ARE HERE</text><text x="36" y="176" font-size="9" fill="#7c8a75">Heart Lake</text><text x="179" y="151" font-size="8" fill="#7c8a75">Trail junction</text><text x="281" y="229" font-size="12">Marcy Dam</text><text x="300" y="290" font-size="10">Avalanche Pass</text><text x="313" y="350" font-size="10">Avalanche Lake</text><text x="301" y="421" font-size="12">Lake Colden</text><text x="46" y="349" font-size="12">Algonquin Peak</text><text x="24" y="278" font-size="9">Wright Peak</text><text x="310" y="188" font-size="8" letter-spacing="1.5" fill="#9ba48c">HIGH PEAKS</text><text x="310" y="201" font-size="8" letter-spacing="1.5" fill="#9ba48c">WILDERNESS</text></g>
<path d="m97 317-5 9h10Zm-34-35-4 7h8Z" fill="#5c7055"/><g transform="translate(401 47)" fill="#60735b"><text x="0" y="0" font-size="9" text-anchor="middle">N</text><path d="M0 10v19" fill="none" stroke="#60735b" stroke-width="2"/></g><path d="M25 471h410" stroke="#bcc6ad"/><text x="25" y="492" font-family="sans-serif" font-size="8" fill="#7c8771" letter-spacing="1">ILLUSTRATED OVERVIEW · NOT TO SCALE</text></svg>`;

async function enterTrail() {
  if (busy || walking) return;
  busy = true;
  progress(1, 'Starting the trail…');
  $('#loading').hidden = false;
  $('#enter-button').disabled = true;
  try {
    if (!scene) {
      const [response, { createTrailScene }] = await Promise.all([
        fetch(`${import.meta.env.BASE_URL}assets/wasm/trail_core.wasm?v=${import.meta.env.TRAIL_CORE_HASH}`), import('./scene/index.js'),
      ]);
      if (!response.ok) throw new Error('The movement engine could not be loaded.');
      const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), {});
      engine = instance.exports;
      engine.reset();
      scene = await createTrailScene({ canvas, engine, onExplore: () => { welcome.hidden = true; }, onProgress: progress, onNotice: notify, onInteract: (id,index) => { if(index!==undefined)setPortfolioPage(id,index); openDialog(`${id}-dialog`); }, onPageChange: (kind,index) => setPortfolioPage(kind,index) });

    }
    if (!welcome.hidden) scene.reset();
    if (time.classList.contains('evening')) scene.setTime('evening');
    applyCamera();
    walking = true;
    canvas.inert = false; canvas.tabIndex = 0;
    document.body.classList.add('walking');
    $('.scene-hud').hidden = false;
    $('#footer-location').textContent = 'Adirondak Loj';
    $('#footer-note').textContent = '3D recreation';
    window.scrollTo(0, 0);
    scene.start(); scene.resize(); scene.setLookEnabled(!document.querySelector('dialog[open]'));
    canvas.focus({ preventScroll: true });
    updateHud();
  } catch (error) {
    console.error(error);
    notify('The 3D trail could not start on this browser. Try a browser with WebGL 2 enabled; the trail map and photos are still available.');
  } finally {
    document.body.classList.remove('booting');
    $('#loading').hidden = true;
    $('#enter-button').disabled = false;
    busy = false;
  }
}
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  exitTrail();
  scene?.dispose(); scene = null;
  $('#hdr').checked = false;
  welcome.hidden = false;
  $('#controls-dialog').close();
  notify('The graphics connection was interrupted. You can enter the trail again.');
});

function exitTrail() {
  walking = false;
  canvas.inert = true; canvas.tabIndex = -1;
  scene?.stop();
  cancelAnimationFrame(hudFrame);
  document.body.classList.remove('walking', 'immersive');
  $('.scene-hud').hidden = true;
  $('#footer-location').textContent = 'Lake Colden, looking toward Avalanche Pass';
  $('#footer-note').textContent = 'Photo by Thomas Piaget';
  $('#enter-button').focus({ preventScroll: true });
}
function updateHud(now = performance.now()) {
  if (!walking) return;
  hudFrame = requestAnimationFrame(updateHud);
  if (!welcome.hidden || now - lastHudUpdate < 65 || document.querySelector('dialog[open]')) return;
  lastHudUpdate = now;
  $('#walk-distance').textContent = Math.floor(engine.get_distance());
  const interaction = scene.getInteraction?.();
  $('#interact-button').hidden = !interaction;
  if (interaction) $('#interaction-label').textContent = interaction.label;
  minimap.update({ x: engine.get_x(), z: engine.get_z(), yaw: engine.get_yaw() });
}
$('#enter-button').addEventListener('click', enterTrail);
$('#exit-button').addEventListener('click', exitTrail);
$('#experience-button').addEventListener('click', () => walking ? resetView() : enterTrail());
$('#wander-button').addEventListener('click', () => {
  canvas.focus({ preventScroll: true });
  scene.explore();
  scene.lockMouse();
});
function resetView() {
  $('#interact-button').hidden = true;
  welcome.hidden = false;
  scene.reset();
}
$('#reset-button').addEventListener('click', resetView);
$('#interact-button').addEventListener('click', () => scene?.interact());
function progress(step, message) {
  $('#load-progress').value = step;
  $('#loading small').textContent = message;
}
const panel = $('#controls-dialog');
let resumeLocked = false;
panel.querySelector('.primary-button').addEventListener('click', () => {
  if (resumeLocked) scene.lockMouse();
});
const hdr = $('#hdr');
const highRange = matchMedia('(dynamic-range: high)');
const fullscreen = $('#fullscreen');
function applyCamera() {
  const exposure = $('#exposure').valueAsNumber;
  $('#stops').textContent = `${exposure > 0 ? '+' : ''}${exposure} EV`;
  $('#torch-button').setAttribute('aria-pressed', String($('#torch').checked));
  scene.configure({
    exposure, lens: $('#lens').valueAsNumber, movement: $('#movement').valueAsNumber,
    sharpness: $('#sharpness').valueAsNumber, quality: $('#quality').value,
    torch: $('#torch').checked, gi: $('#gi').checked, shafts: $('#shafts').checked,
    reflections: $('#reflections').checked, motion: motion.checked
  });
  showDimensions();
}
function showDimensions() {
  $('#dimensions').textContent = `${canvas.width} × ${canvas.height} · JPEG`;
}
window.addEventListener('resize', () => requestAnimationFrame(showDimensions));
panel.addEventListener('input', event => {
  if (event.target === hdr) return;
  if (event.target.id === 'sound') toggleSound();
  else applyCamera();
});
$('#torch-button').addEventListener('click', () => $('#torch').click());
$('#restart').addEventListener('click', () => { resetView(); panel.close(); });
$('#still').addEventListener('click', () => {
  scene.saveStill(blob => {
    if (!blob) {
      $('#camera-status').textContent = 'Could not save the image. Try a lower quality setting.';
      return;
    }
    const link = document.createElement('a');
    link.download = `adirondak-loj-${Date.now()}.jpg`;
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    $('#camera-status').textContent = 'Still captured without controls.';
  });
});
fullscreen.hidden = !document.fullscreenEnabled;
async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    if (panel.open) $('#camera-status').textContent = 'Full screen unavailable.';
    else notify('Full screen unavailable.');
  }
}
fullscreen.addEventListener('click', toggleFullscreen);
document.addEventListener('fullscreenchange', () => {
  fullscreen.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
});
function checkDisplay() {
  hdr.disabled = !highRange.matches || !navigator.gpu;
  if (hdr.disabled && hdr.checked) {
    hdr.checked = false;
    scene?.setHDR(null);
  }
  $('#display').textContent = hdr.disabled ? 'SDR output only' : hdr.checked ? 'Extended range' : 'HDR display';
}
checkDisplay();
highRange.addEventListener('change', checkDisplay);
hdr.addEventListener('change', async () => {
  if (!hdr.checked) {
    scene.setHDR(null);
    checkDisplay();
    return;
  }
  const current = scene;
  hdr.disabled = true;
  function fallback() {
    if (scene !== current) return;
    current.setHDR(null);
    hdr.checked = false;
    hdr.disabled = true;
    $('#display').textContent = 'HDR unavailable';
  }
  try {
    const { createHDR } = await import('./scene/hdr.js');
    const view = await createHDR(canvas, fallback);
    if (scene === current && hdr.checked) current.setHDR(view);
    else view.dispose();
    checkDisplay();
  } catch { fallback(); }
});
document.addEventListener('pointerlockchange', () => {
  resumeLocked = !document.pointerLockElement && document.body.classList.contains('immersive');
  document.body.classList.toggle('immersive', document.pointerLockElement === canvas);
  if (walking && !document.pointerLockElement && !document.querySelector('dialog[open]')) openDialog(panel.id);
});
window.addEventListener('keydown', event => {
  if (!walking || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
      document.querySelector('dialog[open]') || event.target.closest?.('input,textarea,select')) return;
  if (event.code === 'Escape') {
    event.preventDefault();
    openDialog(panel.id);
  } else if (event.code === 'KeyF') {
    if (event.shiftKey) toggleFullscreen();
    else $('#torch').click();
  } else if (event.code === 'KeyG') {
    $('#gi').click();
    notify($('#gi').checked ? 'Bounced light on.' : 'Bounced light off.');
  }
});
panel.addEventListener('close', () => { resumeLocked = false; });
$('#register-map').addEventListener('click', () => { $('#register-dialog').close(); openDialog('map-dialog'); });

const pad = $('.touch-controls');
let finger = null;
function moveTouch(event) {
  if (finger !== event.pointerId) return;
  const bounds = pad.getBoundingClientRect();
  const x = event.clientX - bounds.left - bounds.width / 2;
  const y = event.clientY - bounds.top - bounds.height / 2;
  const scale = Math.max(36, Math.hypot(x, y));
  pad.style.setProperty('--x', `${x / scale * 28}px`);
  pad.style.setProperty('--y', `${y / scale * 28}px`);
  scene.setMovement(-y / scale, x / scale);
}
function stopTouch() {
  finger = null;
  pad.style.removeProperty('--x');
  pad.style.removeProperty('--y');
  scene?.setMovement(0, 0);
}
pad.addEventListener('pointerdown', event => {
  if (finger !== null) return;
  event.preventDefault();
  finger = event.pointerId;
  pad.setPointerCapture(finger);
  moveTouch(event);
});
pad.addEventListener('pointermove', moveTouch);
pad.addEventListener('lostpointercapture', stopTouch);
window.addEventListener('blur', stopTouch);

function showEntry(entry) {
  const saved = $('#saved-entry');
  saved.replaceChildren();
  const heading = document.createElement('h3'); heading.textContent = `Good to see you, ${entry.name}.`;
  const destination = document.createElement('p'); destination.textContent = `${entry.destination} · ${new Date(entry.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
  const note = document.createElement('p'); note.textContent = entry.note;
  const edit = document.createElement('button'); edit.className = 'text-link'; edit.textContent = 'Write a new entry';
  edit.addEventListener('click', () => { saved.hidden = true; $('#register-form').hidden = false; $('#visitor-name').focus(); });
  const clear = document.createElement('button'); clear.className = 'text-link clear-entry'; clear.textContent = 'Clear this entry';
  clear.addEventListener('click', () => { try { localStorage.removeItem('loj-trail-register'); } catch { /* In-memory entry can still be cleared. */ } saved.hidden = true; saved.replaceChildren(); $('#register-form').hidden = false; $('#register-form').reset(); notify('Your local register entry has been cleared.'); });
  saved.append(heading, destination, note, edit, clear); saved.hidden = false; $('#register-form').hidden = true;
}
try { const entry = JSON.parse(localStorage.getItem('loj-trail-register')); if (entry && typeof entry.name === 'string' && typeof entry.note === 'string' && typeof entry.destination === 'string' && Number.isFinite(Date.parse(entry.date))) showEntry(entry); } catch { /* Storage may be unavailable in private browsers. */ }
$('#register-form').addEventListener('submit', event => {
  event.preventDefault();
  const name = $('#visitor-name').value.trim();
  if (!name) { $('#visitor-name').setCustomValidity('Please leave a name for your entry.'); $('#visitor-name').reportValidity(); return; }
  const entry = { name, destination: $('#destination').value, note: $('#visitor-note').value.trim(), date: new Date().toISOString() };
  let stored = true;
  try { localStorage.setItem('loj-trail-register', JSON.stringify(entry)); } catch { stored = false; }
  showEntry(entry);
  notify(stored ? 'Your note is saved in this browser.' : 'Your note is here for this visit. Browser storage is unavailable.');
});
$('#visitor-name').addEventListener('input', () => $('#visitor-name').setCustomValidity(''));

// Quiet synthesized wind and birds. Audio starts only in response to a click.
function bird() {
  if (!audioContext || !soundEnabled || document.hidden) return;
  const t = audioContext.currentTime;
  const voice = audioContext.createOscillator(), envelope = audioContext.createGain();
  voice.type = 'sine'; voice.frequency.setValueAtTime(1950 + Math.random() * 800, t);
  voice.frequency.exponentialRampToValueAtTime(3100, t + .09); voice.frequency.exponentialRampToValueAtTime(1800, t + .21);
  envelope.gain.setValueAtTime(0, t); envelope.gain.linearRampToValueAtTime(.018, t + .025); envelope.gain.exponentialRampToValueAtTime(.0001, t + .3);
  voice.connect(envelope); envelope.connect(audioGain); voice.start(t); voice.stop(t + .32);
  voice.onended = () => { voice.disconnect(); envelope.disconnect(); };
}
async function toggleSound() {
  try {
    if (!audioContext) {
      audioContext = new AudioContext();
      audioGain = audioContext.createGain(); audioGain.gain.value = 0; audioGain.connect(audioContext.destination);
      const buffer = audioContext.createBuffer(1, audioContext.sampleRate * 4, audioContext.sampleRate), data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) { last = (last + (Math.random() * 2 - 1) * .02) / 1.02; data[i] = last * 3.5; }
      const wind = audioContext.createBufferSource(), filter = audioContext.createBiquadFilter();
      wind.buffer = buffer; wind.loop = true; filter.type = 'lowpass'; filter.frequency.value = 650;
      wind.connect(filter); filter.connect(audioGain); wind.start();
    }
    await audioContext.resume(); soundEnabled = !soundEnabled;
    audioGain.gain.setTargetAtTime(soundEnabled ? .3 : 0, audioContext.currentTime, .3);
    $('#sound-button').setAttribute('aria-pressed', String(soundEnabled));
    $('#sound-button').setAttribute('aria-label', soundEnabled ? 'Mute ambient sound' : 'Enable ambient sound');
    $('#sound-waves').setAttribute('d', soundEnabled ? 'M17 8q4 4 0 8m3-11q7 7 0 14' : 'm17 9 5 6m0-6-5 6');
    clearInterval(birdTimer); if (soundEnabled) { bird(); birdTimer = setInterval(bird, 4300); }
  } catch {
    if (panel.open) $('#camera-status').textContent = 'Sound is unavailable in this browser.';
    else notify('Sound is unavailable in this browser.');
  }
  $('#sound').checked = soundEnabled;
}
$('#sound-button').addEventListener('click', toggleSound);
document.addEventListener('visibilitychange', () => {
  if (!audioContext) return;
  if (document.hidden) audioContext.suspend().catch(() => {});
  else if (soundEnabled) audioContext.resume().catch(() => {});
});

window.addEventListener('pagehide', event => {
  scene?.stop(); cancelAnimationFrame(hudFrame); clearInterval(birdTimer);
  if (event.persisted) audioContext?.suspend().catch(() => {});
  else audioContext?.close().catch(() => {});
});
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  if (walking) { scene?.start(); updateHud(); }
  if (soundEnabled) {
    audioContext?.resume().catch(() => {});
    birdTimer = setInterval(bird, 4300);
  }
});

// The personal trailhead is the home page; the photographic view is optional.
enterTrail();
