export function normalizeVolume(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(1, Math.max(0, number)) : 0;
}

export function restoreSettings(raw, ids) {
  const defaults = { volumes: Object.fromEntries(ids.map(id => [id, 0])), duration: 25, masterVolume: .8 };
  try {
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object') return defaults;
    for (const id of ids) defaults.volumes[id] = normalizeVolume(saved.volumes?.[id] ?? 0);
    if ([15, 25, 45, 60].includes(saved.duration)) defaults.duration = saved.duration;
    if (typeof saved.masterVolume === 'number') defaults.masterVolume = normalizeVolume(saved.masterVolume);
  } catch { /* Invalid or unavailable storage should never prevent a quiet room. */ }
  return defaults;
}

export class FocusTimer {
  constructor(minutes = 25, clock = () => Date.now()) {
    this.clock = clock;
    this.duration = minutes * 60000;
    this.remaining = this.duration;
    this.deadline = null;
    this.completed = false;
  }
  get running() { return this.deadline !== null; }
  get milliseconds() { return this.running ? Math.max(0, this.deadline - this.clock()) : this.remaining; }
  start() {
    if (this.running) return;
    if (this.remaining <= 0) this.reset();
    this.completed = false;
    this.deadline = this.clock() + this.remaining;
  }
  pause() {
    this.remaining = this.milliseconds;
    this.deadline = null;
  }
  reset(minutes) {
    if (minutes !== undefined) this.duration = minutes * 60000;
    this.deadline = null;
    this.remaining = this.duration;
    this.completed = false;
  }
  tick() {
    if (this.running && this.milliseconds === 0) {
      this.remaining = 0;
      this.deadline = null;
      this.completed = true;
      return true;
    }
    return false;
  }
  get label() {
    const seconds = Math.ceil(this.milliseconds / 1000);
    return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  }
}
