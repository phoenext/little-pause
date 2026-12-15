export const CHANNELS = [
  { id: 'rain', name: 'Light Rain & Lightning', subtitle: 'A window, a little weather', icon: '☂' },
  { id: 'storm', name: 'Heavy Rain', subtitle: 'Let the world wash away', icon: '☔' },
  { id: 'fire', name: 'Fireplace', subtitle: 'A warm, unhurried crackle', icon: '♨' },
  { id: 'lofi', name: 'LoFi Study Beats', subtitle: 'First Snow · Holizna', icon: '♫' },
  { id: 'cafe', name: 'Coffee Shop', subtitle: 'A table by the window', icon: '☕' },
  { id: 'waves', name: 'Sea Waves', subtitle: 'Nowhere but the shoreline', icon: '≈' },
  { id: 'waterfall', name: 'Waterfall', subtitle: 'A little closer to nature', icon: '♧' },
  { id: 'train', name: 'Train', subtitle: 'Watching the world go by', icon: '↔' },
  { id: 'noise', name: 'White Noise', subtitle: 'Space for a quiet thought', icon: '≋' },
];
const clamp = value => Number.isFinite(Number(value)) ? Math.max(0, Math.min(1, Number(value))) : 0;
const EFFECTS = new Set(['purr', 'meow', 'yarn', 'box', 'bag', 'feather', 'mouse', 'thunder']);

class Graph {
  constructor(engine, destination) {
    this.ctx = engine.ctx;
    this.output = this.ctx.createGain();
    this.output.connect(destination);
    this.nodes = new Set([this.output]);
    this.sources = new Set();
    this.timers = new Set();
    this.dead = false;
  }
  sample(buffer, { loop = false, volume = 1, delay = 0, fade = .025, duration = buffer.duration } = {}) {
    if (this.dead) return;
    const source = this.ctx.createBufferSource();
    const envelope = this.ctx.createGain();
    source.buffer = buffer; source.loop = loop;
    source.connect(envelope); envelope.connect(this.output);
    this.sources.add(source); this.nodes.add(source); this.nodes.add(envelope);
    const now = this.ctx.currentTime + delay;
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(volume, now + Math.min(fade, duration / 3));
    if (!loop) {
      envelope.gain.setValueAtTime(volume, now + Math.max(fade, duration - fade));
      envelope.gain.linearRampToValueAtTime(0, now + duration);
    }
    source.onended = () => {
      source.disconnect(); envelope.disconnect();
      this.sources.delete(source); this.nodes.delete(source); this.nodes.delete(envelope);
    };
    source.start(now);
    if (!loop) source.stop(now + duration + .005);
  }
  every(callback, ms) {
    const timer = setInterval(() => { if (!this.dead && this.ctx.state === 'running') callback(); }, ms);
    this.timers.add(timer);
  }
  dispose() {
    if (this.dead) return;
    this.dead = true;
    for (const timer of this.timers) clearInterval(timer);
    this.timers.clear();
    for (const source of this.sources) { source.onended = null; try { source.stop(); } catch { /* already stopped */ } }
    for (const node of this.nodes) node.disconnect();
    this.sources.clear(); this.nodes.clear();
  }
}

// Source recordings are bundled locally with per-file licensing and measured
// preparation metadata in assets/audio/manifest.json. No fake ambient fallback.
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.channels = new Map();
    this.desired = new Map();
    this.pending = new Map();
    this.errors = new Map();
    this.cache = new Map();
    this.loads = new Map();
    this.controllers = new Set();
    this.retiring = new Set();
    this.effectGraphs = new Set();
    this.pendingEffects = 0;
    this.muted = false;
    this.masterVolume = .8;
    this.disposed = false;
    this.generation = 0;
    this.onLightning = null;
    this.onChange = null;
    this.onError = null;
  }
  changed() { this.onChange?.(); }
  async unlock() {
    if (this.disposed) throw new Error('Audio has been closed. Reload this little room to play sounds.');
    if (!this.ctx) {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Context) throw new Error('This browser does not support Web Audio. You can still enjoy the room and focus timer.');
      this.ctx = new Context();
      this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : this.masterVolume;
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -10; this.compressor.knee.value = 12;
      this.compressor.ratio.value = 12; this.compressor.attack.value = .003; this.compressor.release.value = .2;
      this.master.connect(this.compressor);
      this.analyser = this.ctx.createAnalyser(); this.analyser.fftSize = 2048;
      this.compressor.connect(this.analyser); this.analyser.connect(this.ctx.destination);
      this.effectsGain = this.ctx.createGain(); this.effectsGain.gain.value = .5; this.effectsGain.connect(this.master);
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    if (this.ctx.state !== 'running') throw new Error('Sound is paused by your browser. Tap again to enable audio.');
  }
  async load(id) {
    if (this.cache.has(id)) return this.cache.get(id);
    if (this.loads.has(id)) return this.loads.get(id);
    const ctx = this.ctx, generation = this.generation;
    const controller = new AbortController(); this.controllers.add(controller);
    const promise = (async () => {
      const response = await fetch(new URL(`../assets/audio/${id}.flac`, import.meta.url), { signal: controller.signal });
      if (!response.ok) throw new Error(`${id}: recording unavailable (HTTP ${response.status}).`);
      const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      if (this.disposed || generation !== this.generation) throw new Error('Audio load cancelled.');
      if (buffer.duration < .1) throw new Error(`${id}: recording is empty.`);
      this.cache.set(id, buffer);
      return buffer;
    })();
    this.loads.set(id, promise);
    try { return await promise; }
    finally { this.loads.delete(id); this.controllers.delete(controller); }
  }
  setChannel(id, volume) {
    if (!this.ctx || this.disposed || !CHANNELS.some(channel => channel.id === id)) return;
    volume = clamp(volume);
    const previous = this.desired.get(id) || 0;
    this.desired.set(id, volume);
    if (volume === 0) {
      const changed = this.pending.delete(id) || this.errors.has(id) || this.channels.has(id);
      this.errors.delete(id);
      const graph = this.channels.get(id);
      if (graph) {
        this.channels.delete(id);
        graph.output.gain.setTargetAtTime(0, this.ctx.currentTime, .035);
        for (const timer of graph.timers) clearInterval(timer);
        graph.timers.clear();
        const retirement = { graph, timer: null };
        retirement.timer = setTimeout(() => { graph.dispose(); this.retiring.delete(retirement); this.changed(); }, 240);
        this.retiring.add(retirement);
      }
      if (changed) this.changed();
      return;
    }
    const graph = this.channels.get(id);
    if (graph) { graph.output.gain.setTargetAtTime(volume, this.ctx.currentTime, .055); return; }
    if (this.pending.has(id)) return;
    if (this.errors.has(id) && previous > 0) return; // explicit retry, not an endless fetch loop
    this.errors.delete(id);
    const token = Symbol(id); this.pending.set(id, token); this.changed();
    this.startChannel(id, token);
  }
  retryChannel(id) {
    const volume = this.desired.get(id) || .45;
    this.errors.delete(id); this.desired.set(id, 0); this.setChannel(id, volume);
  }
  async startChannel(id, token) {
    try {
      const buffer = id === 'noise' ? this.whiteNoise() : await this.load(id);
      if (this.disposed || this.pending.get(id) !== token || !this.desired.get(id)) return;
      const graph = new Graph(this, this.master);
      graph.output.gain.value = 0;
      graph.sample(buffer, { loop: true });
      graph.output.gain.setTargetAtTime(this.desired.get(id), this.ctx.currentTime, .08);
      this.channels.set(id, graph); this.pending.delete(id);
      if (id === 'rain') this.scheduleThunder(graph);
      this.changed();
    } catch (error) {
      if (this.disposed || this.pending.get(id) !== token) return;
      this.pending.delete(id); this.errors.set(id, error.message);
      this.changed(); this.onError?.(new Error(`Could not load ${CHANNELS.find(c => c.id === id).name}. Tap its retry button. ${error.message}`));
    }
  }
  whiteNoise() {
    if (this.cache.has('noise')) return this.cache.get('noise');
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 4, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * .20;
    this.cache.set('noise', buffer); return buffer;
  }
  scheduleThunder(graph) {
    let next = this.ctx.currentTime + 14;
    graph.every(async () => {
      if (this.ctx.currentTime < next || graph.thunderLoading) return;
      next = this.ctx.currentTime + 35 + Math.random() * 25;
      graph.thunderLoading = true;
      try {
        const buffer = await this.load('thunder');
        if (graph.dead || !this.channels.has('rain')) return;
        if (!this.muted) this.onLightning?.();
        graph.sample(buffer, { volume: .6, delay: .65, fade: .15 });
      } catch (error) { if (!this.disposed && !graph.dead) this.onError?.(error); }
      finally { graph.thunderLoading = false; }
    }, 500);
  }
  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, this.ctx.currentTime, .025);
    this.changed();
  }
  setMasterVolume(value) {
    this.masterVolume = clamp(value);
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, this.ctx.currentTime, .04);
    this.changed();
  }
  async playEffect(kind) {
    if (!this.ctx || this.ctx.state !== 'running' || this.disposed || this.effectGraphs.size + this.pendingEffects >= 6) return;
    this.pendingEffects++;
    try {
      const buffer = kind === 'complete' ? this.chime() : EFFECTS.has(kind) ? await this.load(kind) : null;
      if (!buffer || this.disposed) return;
      const graph = new Graph(this, this.effectsGain);
      this.effectGraphs.add(graph);
      graph.sample(buffer, { volume: kind === 'yarn' ? .6 : 1 });
      graph.cleanupTimer = setTimeout(() => { graph.dispose(); this.effectGraphs.delete(graph); }, (buffer.duration + .05) * 1000);
    } catch (error) { if (!this.disposed) this.onError?.(new Error(`Could not play ${kind}. ${error.message}`)); }
    finally { this.pendingEffects--; }
  }
  chime() {
    if (this.cache.has('complete')) return this.cache.get('complete');
    const rate = this.ctx.sampleRate, buffer = this.ctx.createBuffer(1, rate * 2.2, rate), data = buffer.getChannelData(0);
    [523.25, 659.25, 783.99].forEach((frequency, note) => {
      for (let i = 0; i < rate * 1.4; i++) {
        const t = i / rate, index = i + Math.floor(note * .3 * rate);
        data[index] += Math.sin(2 * Math.PI * frequency * t) * Math.min(1, t / .012) * Math.exp(-t * 4) * .12;
      }
    });
    this.cache.set('complete', buffer); return buffer;
  }
  measureOutput() {
    if (!this.analyser) return { rms:0, peak:0 };
    const data = new Float32Array(this.analyser.fftSize); this.analyser.getFloatTimeDomainData(data);
    let sum = 0, peak = 0;
    for (const sample of data) { sum += sample*sample; peak = Math.max(peak, Math.abs(sample)); }
    return { rms:Math.sqrt(sum/data.length), peak };
  }
  getDebugState() {
    return {
      contextState: this.ctx?.state ?? 'not-created', activeChannels:[...this.channels.keys()],
      loadingChannels:[...this.pending.keys()], errors:Object.fromEntries(this.errors),
      loadedSamples:[...this.cache.keys()], muted:this.muted, masterVolume:this.masterVolume,
      sampleFormats:Object.fromEntries([...this.cache].map(([id,buffer])=>[id,{sampleRate:buffer.sampleRate,channels:buffer.numberOfChannels}])),
      channelNodes:[...this.channels.values()].reduce((sum,g)=>sum+g.nodes.size,0),
      effectGraphs:this.effectGraphs.size, pendingEffects:this.pendingEffects,
      retiringChannels:this.retiring.size, output:this.measureOutput(),
    };
  }
  async dispose() {
    this.disposed = true; this.generation++;
    for (const controller of this.controllers) controller.abort();
    this.controllers.clear(); this.pending.clear(); this.desired.clear();
    for (const graph of this.channels.values()) graph.dispose(); this.channels.clear();
    for (const { graph, timer } of this.retiring) { clearTimeout(timer); graph.dispose(); } this.retiring.clear();
    for (const graph of this.effectGraphs) { clearTimeout(graph.cleanupTimer); graph.dispose(); } this.effectGraphs.clear();
    this.cache.clear();
    if (this.ctx && this.ctx.state !== 'closed') await this.ctx.close();
    this.ctx = null;
  }
}
