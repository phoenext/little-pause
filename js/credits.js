import { CHANNELS } from './audio.js';
const container = document.getElementById('audio-previews');
const names = { ...Object.fromEntries(CHANNELS.map(channel => [channel.id, channel.name])), thunder: 'Distant thunder · light-rain effect' };
function link(label, url) {
  const a = document.createElement('a'); a.textContent = label; a.href = url;
  a.target = '_blank'; a.rel = 'noopener noreferrer'; return a;
}
try {
  const response = await fetch('./assets/audio/manifest.json');
  if (!response.ok) throw new Error('Credits could not be loaded. Please reload.');
  const { assets } = await response.json();
  container.replaceChildren();
  for (const asset of assets) {
    const article = document.createElement('article'); article.className = 'audio-credit';
    const title = document.createElement('h2'); title.textContent = names[asset.id] || `Cat / toy effect: ${asset.id}`;
    const credit = document.createElement('p');
    credit.append(link(asset.title, asset.source), ` — ${asset.creator} · `, link(asset.license, asset.licenseUrl));
    const audio = document.createElement('audio'); audio.controls = true; audio.preload = 'none';
    audio.src = `./${asset.file}`; audio.volume = .5;
    audio.setAttribute('aria-label', `Preview ${title.textContent}`);
    audio.addEventListener('play', () => {
      container.querySelectorAll('audio').forEach(other => { if (other !== audio) other.pause(); });
    });
    const measurements = document.createElement('p'); measurements.className = 'small-note';
    measurements.textContent = `${asset.measurements.duration.toFixed(1)} sec · ${asset.measurements.sampleRate / 1000} kHz · ${asset.measurements.channels === 2 ? 'stereo' : 'mono'} · lossless FLAC · ${asset.loop ? 'crossfaded loop' : 'one-shot'} · RMS ${asset.measurements.rms.toFixed(3)} · peak ${asset.measurements.peak.toFixed(3)}`;
    const details = document.createElement('details');
    const summary = document.createElement('summary'); summary.textContent = 'Adaptation & provenance';
    const edits = document.createElement('p'); edits.textContent = asset.edits;
    const hash = document.createElement('p'); hash.className = 'asset-hash'; hash.textContent = `SHA-256 ${asset.sha256}`;
    details.append(summary, edits, link('Pinned recording download', asset.download), hash);
    article.append(title, credit, audio, measurements, details); container.append(article);
  }
} catch (error) { container.textContent = error.message; }
