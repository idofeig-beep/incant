# Incant

A first-person wizard game for the browser. You cast spells by saying them.

Play: https://idofeig-beep.github.io/incant/

- Hold left click and say "Fireball" or "Lightning". Keys 1 and 2 also cast.
- WASD walk, Shift run, Space jump, Tab spellbook and player list, M mute your mic.
- Up to 8 players in a lobby, with proximity voice chat. Quick join finds or opens a lobby for you.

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
| Lobbies and links | `src/net.js`, `src/mqtt.js`, `src/menu.js` |

Lobby discovery uses free public MQTT relays. Everything else, including voice, goes directly between players over WebRTC.

## Credits

- three.js (MIT)
- Sky: Kloppenheim 06 (Pure Sky) by Poly Haven, CC0
- Body and hand base mesh: MakeHuman, CC0
- Keyword spotter: sherpa-onnx and the zipformer zh-en 3M model (Apache-2.0), packaged by sherpaw (Apache-2.0)
- Font: IM Fell English by Igino Marini (OFL)
- Sound effects generated with ElevenLabs
