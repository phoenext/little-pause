import { CatState } from './cat-state.js';
const SVG_NS = 'http://www.w3.org/2000/svg';
const MOOD_DETAILS = {
  content: ['Quietly content', 'A tiny purr. A very big thank you.'],
  happy: ['A happy little cat', 'A tiny purr. You made this little day brighter.'],
  affectionate: ['Feeling affectionate', 'A little cheek rub, just for you.'],
  playful: ['Feeling playful', 'A soft paw and a little mischief.'],
  curious: ['Feeling curious', 'What could that little sound be?'],
  surprised: ['A little surprised', 'Oh! A tiny, harmless surprise.'],
  shy: ['Feeling shy', 'A little blush. A very small hello.'],
  sleepy: ['Getting sleepy', 'Heavy eyelids. A nap might be lovely.'],
};

export class RoomScene {
  constructor(container, { onEffect, notify }) {
    this.container = container;
    this.onEffect = onEffect;
    this.notify = notify;
    this.catStep = 0;
    this.catState = new CatState();
    this.visibilityHandler = () => this.updateCat();
    this.timers = new Map();
    this.animations = new Map();
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
  }
  async load() {
    const response = await fetch('./assets/room.svg');
    if (!response.ok) throw new Error('The room illustration could not be loaded. Please reload the page.');
    const document = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
    if (document.querySelector('parsererror')) throw new Error('The room illustration is unavailable.');
    this.svg = this.container.ownerDocument.importNode(document.documentElement, true);
    this.container.replaceChildren(this.svg);
    this.container.setAttribute('aria-busy', 'false');
    this.svg.querySelectorAll('.hotspot').forEach(element => {
      const play = () => element.id === 'cat' ? this.petCat() : this.playToy(element.dataset.toy);
      element.addEventListener('click', play);
      element.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); play(); }
      });
    });
    this.resize = new ResizeObserver(() => this.frame());
    this.resize.observe(this.container);
    this.frame();
    this.renderCat();
    this.catInterval = setInterval(() => this.updateCat(), 1000);
    document.addEventListener('visibilitychange', this.visibilityHandler);
  }
  updateCat() {
    if (this.catState.tick()) this.renderCat();
  }
  renderCat() {
    if (!this.svg) return;
    const { mood, sleeping } = this.catState;
    const cat = this.svg.getElementById('cat');
    cat.dataset.mood = mood;
    cat.dataset.sleep = sleeping ? 'asleep' : 'awake';
    cat.setAttribute('aria-label', sleeping ? 'Wake the sleeping tabby cat' : `Pet the tabby cat — ${mood}`);
    this.svg.dataset.catMood = mood;
    this.svg.dataset.catSleep = sleeping ? 'asleep' : 'awake';
    const status = this.svg.getElementById('cat-mood-label');
    if (status) status.textContent = sleeping ? 'dreaming of little things' : MOOD_DETAILS[mood][0].toLowerCase();
    if (sleeping) {
      const previous = this.animations.get('cat');
      if (previous) cat.classList.remove(previous);
      this.animations.delete('cat');
      clearTimeout(this.timers.get('animation-cat'));
    }
  }
  frame() {
    // On portrait screens, crop the left shelving but keep the entire playable
    // floor in view. A taller viewBox adds calm wall space above the room.
    const { width, height } = this.container.getBoundingClientRect();
    if (width / height < .9) {
      const boxWidth = Math.max(680, 1600 * width / height);
      const boxHeight = boxWidth * height / width;
      this.svg.setAttribute('viewBox', `${1080 - boxWidth / 2} ${1140 - boxHeight} ${boxWidth} ${boxHeight}`);
    } else {
      const boxWidth = Math.max(1600, 1000 * width / height);
      const boxHeight = boxWidth * height / width;
      this.svg.setAttribute('viewBox', `${(1600 - boxWidth) / 2} ${1100 - boxHeight} ${boxWidth} ${boxHeight}`);
    }
    const hint = document.getElementById('cat-hint');
    const matrix = this.svg.getScreenCTM();
    if (hint && matrix) {
      const point = new DOMPoint(885, 590).matrixTransform(matrix);
      const bounds = this.container.getBoundingClientRect();
      hint.style.left = `${point.x - bounds.left}px`;
      hint.style.top = `${point.y - bounds.top}px`;
      hint.style.right = 'auto';
    }
  }
  later(key, callback, delay) {
    clearTimeout(this.timers.get(key));
    this.timers.set(key, setTimeout(() => { this.timers.delete(key); callback(); }, delay));
  }
  animate(id, className, duration) {
    const element = this.svg.getElementById(id);
    if (!element) return;
    const previous = this.animations.get(id);
    if (previous) element.classList.remove(previous);
    element.classList.remove(className);
    // Restart CSS animation without accumulating WAAPI effects or listeners.
    void element.getBoundingClientRect();
    element.classList.add(className);
    this.animations.set(id, className);
    this.later(`animation-${id}`, () => {
      element.classList.remove(className); this.animations.delete(id);
    }, duration);
  }
  hearts(x = 1030, y = 651, symbol = '♡') {
    if (this.motion.matches) return;
    const particles = this.svg.getElementById('particles');
    while (particles.childElementCount > 8) particles.firstElementChild.remove();
    for (let i = 0; i < 3; i++) {
      const particle = document.createElementNS(SVG_NS, 'text');
      particle.setAttribute('x', x - 23 + i * 22);
      particle.setAttribute('y', y - (i % 2) * 17);
      particle.setAttribute('class', 'scene-particle');
      particle.style.animationDelay = `${i * .12}s`;
      particle.textContent = i === 1 ? symbol : '✧';
      particles.append(particle);
      particle.addEventListener('animationend', () => particle.remove(), { once: true });
    }
    // Also clear particles when a reduced-motion preference changes mid-animation.
    this.later('particles', () => particles.replaceChildren(), 2600);
  }
  petCat() {
    document.getElementById('cat-hint')?.classList.add('dismissed');
    const actions = [
      ['is-purring', 'purr', 'A tiny purr. A very big thank you.'],
      ['is-batting', 'meow', 'This yarn is definitely up to something.'],
      ['is-peeking', 'box', 'If it fits, it is absolutely a cat bed.'],
      ['is-swatting', 'feather', 'A feather! The afternoon has plans.'],
      ['is-chasing', 'mouse', 'A very serious mouse investigation.'],
    ];
    const woke = this.catState.interact();
    this.renderCat();
    if (woke) {
      this.animate('cat', 'is-waking', 2000);
      this.hearts(1040, 625, '☀');
      this.onEffect('meow');
      this.notify('A little stretch… hello again, sleepy friend.');
      return;
    }
    const [animation, sound] = actions[this.catStep++ % actions.length];
    const message = MOOD_DETAILS[this.catState.mood][1];
    this.animate('cat', animation, 2400);
    if (animation === 'is-batting') this.animate('yarn-shape', 'toy-bounce', 2100);
    if (animation === 'is-peeking') this.animate('box-shape', 'toy-crinkle', 1700);
    if (animation === 'is-swatting') this.animate('feather-shape', 'toy-flutter', 2100);
    if (animation === 'is-chasing') this.animate('mouse-shape', 'toy-squeak', 1600);
    this.hearts(1030, 651, sound === 'purr' ? '♡' : '♪');
    this.onEffect(sound);
    this.notify(message);
    this.svg.dataset.catAction = animation;
  }
  playToy(toy) {
    const toys = {
      yarn: ['yarn-shape', 'toy-bounce', 2100, 'A little bounce, a little bell.', 932, 805],
      box: ['box-shape', 'toy-crinkle', 1700, 'The finest cardboard real estate.', 899, 700],
      feather: ['feather-shape', 'toy-flutter', 2100, 'A tiny flutter of possibility.', 1235, 770],
      bag: ['bag-shape', 'toy-crinkle', 1700, 'Crinkle, crinkle. Someone is curious.', 1251, 675],
      mouse: ['mouse-shape', 'toy-squeak', 1600, 'Squeak! A little adventure.', 1100, 850],
    };
    if (!toys[toy]) return;
    const [id, animation, duration, message, x, y] = toys[toy];
    const toyMoods = { yarn:'playful', box:'shy', feather:'happy', bag:'surprised', mouse:'curious' };
    const woke = this.catState.interact(toyMoods[toy]);
    this.renderCat();
    if (woke) this.animate('cat', 'is-waking', 2000);
    this.animate(id, animation, duration);
    this.hearts(x, y, '♪');
    this.onEffect(toy);
    this.notify(message);
  }
  atmosphere(volumes, muted) {
    if (!this.svg) return;
    const rain = muted ? 0 : Math.max(volumes.rain || 0, volumes.storm || 0);
    const rainElement = this.svg.getElementById('window-rain');
    rainElement.style.opacity = String(rain * .75);
    rainElement.classList.toggle('active', rain > 0);
    const fire = muted ? 0 : volumes.fire || 0;
    this.svg.getElementById('hearth-glow').style.opacity = String(fire * .65);
    const flames = this.svg.getElementById('flames');
    flames.style.opacity = String(.25 + fire * .7);
    flames.classList.toggle('active', fire > 0);
  }
  lightning() {
    if (!this.svg || this.motion.matches) return;
    this.animate('lightning', 'flash', 900);
  }
  dispose() {
    this.resize?.disconnect();
    clearInterval(this.catInterval);
    document.removeEventListener('visibilitychange', this.visibilityHandler);
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }
}
