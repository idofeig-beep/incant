# Incant

A first-person wizard game for the browser. You cast spells by saying them.

Play: https://idofeig-beep.github.io/incant/

- Hold left click and say a spell: Fireball, Lightning, Freeze, Meteor, Shield, Silence, Blink, Fly, Heal, Arise, Chain, Copy or Cloak (“Invisible” works too). Spells only work by voice. Turn the pages of the book with the mouse wheel, or with 2 (on) and 1 (back). In Settings the game can also listen all the time.
- The listener runs on your own computer and ignores the speakers and other people's voices.
- Look at somebody, or close to them, and the spell locks on when it leaves your hand. They can still step aside.
- Every spell rests for a while after you cast it. Your book counts down: the ring around the spell fills, and the small signs at the foot of the pages show all fourteen.
- WASD walk, Shift run, Space jump, Tab spellbook and player list, M turns your voice chat on or off. Spells still hear you when it is off.
- On a phone: left thumb walks, right thumb looks, hold Speak to cast.
- Up to 8 players in a lobby, with proximity voice chat. Walls muffle voices, halls echo.

Modes:

- **Free field**: no score.
- **Soulbound**: two teams, each with a crystal in its own castle. Break the other team's crystal to win, and keep yours standing. After ten minutes the crystal with more left wins. Whoever falls leaves a soul. A friend who looks at it and says "Arise" brings them back; after 15 seconds the fallen may also return alone. Play it 1v1, 2v2, 3v3 or 4v4, with people or bots.
- **Waves**: ten waves of monsters want the ward in the ring of stones. Hold it alone, with bots or with friends.
- **Playtest with bots**: two wizards cast at the same ring every four seconds (Tab lets you choose what), two more just stand there to be hit.

Health does not come back by itself: cast Heal.

The land has a ruined castle, a burnt village, a wizard's tower, a lake, a river and a wood. Most of it breaks if you insist. Matches give experience, and levels open new things to wear.

## How it is built

Plain ES modules, no build step. Serve the folder with any static server and open `index.html`.

| Part | Files |
| --- | --- |
| Game loop and input | `src/main.js`, `src/player.js`, `src/perf.js` |
| Spells and effects | `src/spells.js`, `src/wonders.js`, `src/walls.js`, `src/particles.js`, `src/bolts.js` |
| Spell words | `src/spell-list.js` (add a spell's pronunciations here) |
| Voice recognition | `src/voice.js`, `src/voice-worker.js`, `src/ear.js`, `src/spell-match.js`, runs on your own computer |
| The map | `src/map*.js`, `assets/map` |
| What is solid | `src/solid.js` |
| Grass, sky, simulation | `src/world*.js`, `src/post.js` |
| Hands and book | `src/view.js` |
| Wizards | `src/avatar.js`, `src/players.js` |
| Health and hits | `src/combat.js`, `src/hitfx.js` |
| Copies, bots, playtest | `src/bodies.js`, `src/playtest.js` |
| Modes, score, levels | `src/match.js`, `src/progress.js` |
| Monsters | `src/horde.js`, `src/monsters.js` |
| Phone controls | `src/touch.js` |
| Lobbies and links | `src/net.js`, `src/mqtt.js`, `src/menu.js` |

Lobby discovery uses free public MQTT relays. Everything else, including voice, goes directly between players over WebRTC.

## Credits

- three.js (MIT)
- Sky: Kloppenheim 06 (Pure Sky) by Poly Haven, CC0
- Body and hand base mesh: MakeHuman, CC0
- Speech sounds: sherpa-onnx and the zipformer zh-en 3M model (Apache-2.0), packaged by sherpaw (Apache-2.0)
- Voice chat noise removal: RNNoise (BSD) through @sapphi-red/web-noise-suppressor (MIT)
- Font: IM Fell English by Igino Marini (OFL)
- Sound effects generated with ElevenLabs
