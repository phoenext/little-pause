export const MOODS = ['content','happy','affectionate','playful','curious','surprised','shy','sleepy'];
export const DROWSY_AFTER = 45000;
export const SLEEP_AFTER = 75000;

export class CatState {
  constructor(clock = () => Date.now()) {
    this.clock = clock;
    this.lastInteraction = clock();
    this.lastMoodChange = clock();
    this.mood = 'content';
    this.sleeping = false;
    this.nextMood = 1;
  }
  interact(mood) {
    const woke = this.sleeping;
    this.sleeping = false;
    this.lastInteraction = this.clock();
    this.lastMoodChange = this.clock();
    if (woke) this.mood = 'curious';
    else if (MOODS.includes(mood)) this.mood = mood;
    else { this.mood = MOODS[this.nextMood % MOODS.length]; this.nextMood++; }
    return woke;
  }
  tick() {
    const elapsed = this.clock() - this.lastInteraction;
    const before = `${this.mood}:${this.sleeping}`;
    if (elapsed >= SLEEP_AFTER) { this.sleeping = true; this.mood = 'sleepy'; }
    else if (elapsed >= DROWSY_AFTER) this.mood = 'sleepy';
    else if (this.clock() - this.lastMoodChange >= 10000 && this.mood !== 'content') this.mood = 'content';
    return before !== `${this.mood}:${this.sleeping}`;
  }
  get snapshot() { return { mood:this.mood, sleeping:this.sleeping, idleMilliseconds:Math.max(0,this.clock()-this.lastInteraction) }; }
}
