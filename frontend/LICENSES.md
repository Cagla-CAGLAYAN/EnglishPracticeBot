# Third-party files in frontend/

Everything the page loads is in this folder. Nothing is fetched from a CDN, a font service or a sound service at run time.

| File | What it is | Source | Licence |
|---|---|---|---|
| `vendor/gsap.min.js`, `vendor/MotionPathPlugin.min.js`, `vendor/CustomEase.min.js` | GSAP 3.12.7 core and two plugins (curved flights, the "pop" ease) | npm package `gsap@3.12.7` | GSAP Standard "No Charge" licence, https://gsap.com/standard-license |
| `vendor/lottie_light.min.js` | lottie-web 5.12.2, light SVG player | npm package `lottie-web@5.12.2` | MIT, see `vendor/LICENSE-lottie-web.md` |
| `vendor/canvas-confetti.browser.js` | canvas-confetti 1.9.3, confetti at the end of a lesson | npm package `canvas-confetti@1.9.3` | ISC, see `vendor/LICENSE-canvas-confetti.txt` |
| `assets/sounds/*.m4a` | Interface sounds: tap, mic open, mic close, key word, clean answer, fixes found, fold, polished, unlock, error, pop, tick, whoosh, your turn (bong). Converted from OGG to AAC, mono. | Kenney, Interface Sounds, https://kenney.nl/assets/interface-sounds | CC0 1.0, see `assets/sounds/LICENSE-Kenney-Interface-Sounds.txt` |
| `assets/sounds/fanfare.m4a`, `assets/sounds/lesson.m4a` | Lesson done fanfare and the short jingle when the finished lesson fills its dot | Kenney, Music Jingles, https://kenney.nl/assets/music-jingles | CC0 1.0, see `assets/sounds/LICENSE-Kenney-Music-Jingles.txt` |
| `assets/lottie/confetti-burst.json` | Confetti burst behind the "Lesson done!" title, recoloured to the app's palette | "Confetti" by Satyam on LottieFiles, https://lottiefiles.com/free-animation/confetti-xdN6khnHrC | Lottie Simple License, https://lottiefiles.com/page/license |
| `fonts/gabarito-latin*.woff2` | Gabarito, variable 400 to 900 (headings and buttons) | Google Fonts build of https://github.com/naipefoundry/gabarito | SIL Open Font License 1.1, see `fonts/OFL-Gabarito.txt` |
| `fonts/figtree-latin*.woff2` | Figtree, variable 300 to 900 (body text) | Google Fonts build of https://github.com/erikdkennedy/figtree | SIL Open Font License 1.1, see `fonts/OFL-Figtree.txt` |

## Made for SpeakUp

These carry no outside licence:

- Emma, Jake and Sarah (`chars.js`): SVG characters with mouth shapes, eyes, brows and a two-bone arm rig.
- The lesson pictures on the path and the icon sprite in `index.html`.
- `assets/sparkle.json`: the sparkle Lottie, recoloured at run time.
- The voice wave (`wave.js`) and the mic ring.
- Two synth sounds in `sfx.js` (the incoming call ring and the soft whoosh).
