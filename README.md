# Little Pause

A little room for a quieter mind: an original illustrated tabby-cat living room, interactive toys, nine mixable sound layers with real, openly licensed recordings, and a gentle focus timer.

## Start

Requires Node.js 20 or newer. No runtime packages, API keys, account, or external assets are needed.

From the parent directory:

```bash
npm --prefix cozy-cat start
```

Or, inside this folder:

```bash
npm start
```

Open **http://127.0.0.1:4173**. Stop with Ctrl+C. The server binds to localhost only. Set the `PORT` environment variable to use another port.

Use the local server rather than opening `index.html` directly: the app uses JavaScript modules and loads its local SVG illustration with `fetch`.

## Make yourself at home

- **Tap the cat** to discover eight distinct expressions: content, happy, affectionate, playful, curious, surprised, shy, and sleepy. Big reflective eyes, heart eyes, winks, head tilts, blushes, and drowsy eyelids distinguish them. The original five playful action animations still accompany taps.
- **Automatic naps:** after 45 seconds without a cat/toy interaction the cat becomes drowsy; after 75 seconds it curls up and sleeps. Tap the cat or a toy to wake it with a stretch. Mixer/timer use does not disturb its nap. Expressions settle back to content after 10 seconds; no sleep button or unsolicited sound.
- **Tap each toy** for a unique animation and recorded/adapted foley: a bell, paper handling/crumple, fabric swish, and slide-whistle squeak. Cat purrs and meows are recordings too.
- Open **Soundscape** from the floating pill. Toggle a channel and adjust its independent volume, or choose Rainy afternoon, Soft focus, or By the sea.
- All nine channels can play together: Light Rain & Lightning, Heavy Rain, Fireplace, LoFi Study Beats, Coffee Shop, Sea Waves, Waterfall, Train, and White Noise.
- **Overall volume** in the mixer changes all ambience and cat/toy effects together, while preserving each channel's slider. Its level is saved locally. The speaker button temporarily mutes everything and restores your chosen overall level when unmuted. Clear mix stops all ambient channels.
- Rain channels add subtle window streaks. Light rain occasionally triggers a distant thunder/flash event. Fireplace volume warms the hearth glow.
- The timer button opens focus controls: 15, 25, 45, or 60 minutes, with start, pause, reset, and a soft completion cue.
- Tab navigates room hotspots and controls; Enter or Space activates cat/toys. Escape closes panels. The mixer traps keyboard focus and returns focus when closed.

## Privacy, accessibility, and limitations

- **Nothing autoplays.** Sound starts only after a sound, timer-start, cat, or toy gesture. Browser sound policies may require another tap after the device sleeps or switches apps.
- Volume preferences and selected timer duration are saved in this browser's local storage. Reloading restores preferences but does not resume audio or an in-progress focus session. Storage failures do not prevent use.
- The timer uses elapsed wall-clock time rather than interval counts. Its display catches up when the browser returns from the background. A suspended browser cannot guarantee a completion sound while the app is backgrounded or the device is asleep.
- Reduced-motion preferences disable scene animations and lightning flashes. Hit areas, focus outlines, labeled sliders, and live feedback support keyboard/screen-reader interaction.
- This is **original vector artwork**, not an AI-generated image or a hand-painted Ghibli production. All illustration assets ship locally.
- Eight ambient channels use **bundled recordings/music**, including Holizna's CC0 track “First Snow.” The café recording includes real background chatter. White noise is mathematically generated, and the completion chime is synthesized.
- **Listen and see credits:** http://127.0.0.1:4173/audio-credits.html. Full source, creator, license, adaptation notes, and hashes are in [AUDIO-CREDITS.md](AUDIO-CREDITS.md) and `assets/audio/manifest.json`; license texts are in `licenses/audio/`.
- CC0/public-domain and CC BY 3.0/4.0 recordings are used. Preserve credits when redistributing. Toy foley is adapted from the accurately named sources, not claimed to be literal recordings of each illustrated toy.
- Recordings load only when requested, display loading/retry states, and never silently fall back to synthetic ambience. Lossless FLAC files retain source stereo and sample rate up to 48 kHz without fake upsampling. Measured gain adjustment, stereo-linked look-ahead transient control with resampling headroom, edge fades, and tail/head crossfades preserve detail while keeping headroom. Most recordings are 44.1/48 kHz stereo; the train source is 24 kHz. Original MP3/OGG compression cannot be undone by lossless packaging.
- Begin at a low device volume. Tests check decoded files, actual signal levels, clipping headroom, slider/mute response and load races. Automated measurements cannot establish subjective listening quality; audition the previews.
- No analytics, accounts, network audio streams, webfonts, or runtime third-party requests.

## Tests

Install development/test dependencies first with `npm install` (the running website still has no runtime dependencies). Node tests include FFmpeg-based lossless asset verification:

```bash
npm test
```

Browser tests require development dependencies and a Chromium browser:

```bash
npm install
npx playwright install chromium
npm run test:browser
```

The browser suite launches its own local server (or reuses an existing one at port 4173). It covers desktop, phone, short-phone, and tablet framing; unobstructed cat/toy hit areas; real pointer and keyboard interaction; all nine channel graphs; independent sliders; presets; mute; channel cleanup; saved preferences without autoplay; modal focus and Escape/backdrop dismissal; timer pause/reset/completion; reduced motion; and disabled audio/storage fallbacks.

Screenshots are written to `test-results/`, including `desktop.png`, `phone.png`, `small-phone.png`, `tablet.png`, `mixer.png`, and `phone-mixer.png`. Browser audio output is muted during headless tests; listen manually to evaluate the mix.

## Audio preparation and audit

`node tools/prepare-audio.mjs` is an optional development-only rebuild: it downloads pinned individual recordings into separate temporary directories, probes and decodes them with the development-only FFmpeg/FFprobe binaries, writes source-rate stereo lossless FLAC loops and one-shots, and records provenance/hashes. It never runs downloaded code. The shipped audio files need no rebuild to run the app. Preparation preserves the music track rather than cutting a short repeating beat. `npm test` audits asset hashes, PCM data, levels, silence and loop junctions; browser audio tests verify actual output and failure/race handling.

## Files

- `index.html`, `styles.css`: responsive room UI and drawer.
- `assets/room.svg`: original room and accessible interactive cat/toy groups.
- `js/scene.js`: responsive SVG framing, bounded effects, interaction animations, atmosphere.
- `js/audio.js`: lazy Web Audio engine, owned/cleaned-up node graphs, nine channels and foley.
- `js/state.js`: sanitized preferences and deadline-based timer logic.
- `js/app.js`: controls, persistence, audio gestures, focus management.
- `server.mjs`: localhost-only static server with MIME mapping, public-file allowlist, traversal/symlink containment checks, and security headers.

The parent directory's gateway utilities are not used or modified.
