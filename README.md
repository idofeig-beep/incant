# Incant

A first-person wizard game for the browser. You cast spells by saying them.

Play: https://idofeig-beep.github.io/incant/

- Hold left click and say "Fireball" or "Lightning". Keys 1 and 2 also cast.
- WASD walk, Shift run, Space jump, Tab spellbook and player list, M turns your voice chat on or off. Spells still hear you when it is off.
- On a phone: left thumb walks, right thumb looks, hold Speak to cast.
- Up to 8 players in a lobby, with proximity voice chat. Quick join finds or opens a lobby for you.
- Spells hurt and throw other wizards. Your health shows when you are hit, theirs shows above their head until they are back to full.
- "Playtest with bots": two wizards cast at the same ring every four seconds, two more just stand there to be hit.
- Settings has a day and night cycle. One day lasts 12 minutes and everyone in a lobby sees the same hour.

## How it is built

Plain ES modules, no build step. Serve the folder with any static server and open `index.html`.

| Part | Files |
| --- | --- |
| Game loop and input | `src/main.js`, `src/player.js`, `src/perf.js` |
| Spells and effects | `src/spells.js`, `src/particles.js`, `src/bolts.js` |
| Spell words | `src/spell-list.js` (add a spell's pronunciations here) |
| Voice recognition | `src/voice.js`, `src/voice-worker.js`, runs on your own computer |
| Grass, sky, simulation | `src/world*.js`, `src/post.js` |
| Hands and book | `src/view.js` |
| Wizards | `src/avatar.js`, `src/players.js` |
| Health, hits and bots | `src/combat.js`, `src/hitfx.js`, `src/bots.js` |
| Phone controls | `src/touch.js` |
| Lobbies and links | `src/net.js`, `src/mqtt.js`, `src/menu.js` |

Lobby discovery uses free public MQTT relays. Everything else, including voice, goes directly between players over WebRTC.

## Credits

- three.js (MIT)
- Sky: Kloppenheim 06 (Pure Sky) by Poly Haven, CC0
- Body and hand base mesh: MakeHuman, CC0
- Keyword spotter: sherpa-onnx and the zipformer zh-en 3M model (Apache-2.0), packaged by sherpaw (Apache-2.0)
- Voice chat noise removal: RNNoise (BSD) through @sapphi-red/web-noise-suppressor (MIT)
- Font: IM Fell English by Igino Marini (OFL)
- Sound effects generated with ElevenLabs
