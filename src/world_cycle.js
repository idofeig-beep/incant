// Day and night. A handful of moments are described here and everything between them is mixed:
// two skies at most, the light, the haze and the glow. Nothing is compiled or allocated while it runs.
const A = 18;                                            // where the sun sets
// haze rows: all round + density, away from the light, wide glow, tight glow
const GOLD = { sky: 0, off: A, gain: 1, drift: 1, sun: [4.5, 3.05, 1.50], amb: [.54, .62, .76], haze: [.44, .50, .62, 1, .30, .27, .20, 1.15, .62, .20, 2.3, .95, .15], glow: [.55, .28, .07, 2.6, 1.35, .42], night: 0, env: [1, 1, 1, 1] };
const DAY = { sky: 1, off: 108, gain: 1, drift: .8, sun: [4.7, 4.15, 3.25], amb: [.66, .80, 1.04], haze: [.62, .71, .92, .72, -.10, -.14, -.16, .45, .45, .50, .30, .25, .2], glow: [.18, .16, .12, .6, .5, .4], night: 0, env: [.93, 1, 1.10, 1.12] };
const DUSK = { sky: 2, off: A, gain: .78, drift: 1, sun: [.95, .40, .34], amb: [.33, .31, .47], haze: [.21, .185, .28, 1.1, .0, .0, .02, .75, .34, .26, .45, .16, .10], glow: [.16, .06, .05, .3, .12, .08], night: .25, env: [.96, .84, 1.12, .52] };
const NIGHT = { sky: 3, off: 75, gain: .105, drift: 0, sun: [.58, .78, 1.12], amb: [.058, .082, .140], haze: [.0165, .031, .060, 1.05, .0, .0, .0, .030, .048, .085, .05, .075, .12], glow: [.012, .018, .032, 0, 0, 0], night: 1, env: [.50, .72, 1.32, .115] };
const v = (k, o) => ({ ...k, ...o }), M = A + 180;       // mornings use the same skies, turned to the east
const BLACK = [0, 0, 0], GLOAM = { ...DUSK, gain: .5, sun: BLACK, amb: [.20, .20, .32], night: .5, env: [.9, .85, 1.15, .34], haze: DUSK.haze.map((x, i) => i === 3 ? x : i > 6 ? 0 : x * .70), glow: [0, 0, 0, 0, 0, 0] };   // the minute when neither sun nor moon gives light
const KEYS = [
  [0, NIGHT], [.125, v(NIGHT, { off: 79 })], [.158, v(GLOAM, { off: M })], [.185, v(DUSK, { off: M })], [.225, v(GOLD, { off: M })], [.255, v(GOLD, { off: M })],
  [.320, v(DAY, { off: 122 })], [.490, v(DAY, { off: 94 })], [.560, GOLD], [.735, GOLD], [.795, DUSK], [.815, DUSK], [.845, GLOAM], [.885, v(NIGHT, { off: 71 })], [1, NIGHT],
].map(([t, k]) => ({ t, ...k }));
const rad = Math.PI / 180, mix = (a, b, s) => a + (b - a) * s, ease = (x) => x * x * (3 - 2 * x);
// azimuth and height of the light through the day
const SUN = [[.158, M, 1.5], [.185, M, 3.5], [.225, M - 2, 9], [.255, M - 4, 13], [.320, 125, 46], [.405, 108, 52], [.490, 91, 46], [.560, A, 11.5], [.735, A, 11.5], [.795, A, 4], [.845, A, 1.5]];
const MOON = [[.845, -44, 15], [1, -14, 33], [1.158, 20, 24]];
function track(list, t, out) { let i = 0; while (i < list.length - 2 && t >= list[i + 1][0]) i++; const a = list[i], b = list[i + 1], s = ease(Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])))), az = mix(a[1], b[1], s) * rad, el = mix(a[2], b[2], s) * rad, c = Math.cos(el); out.set(Math.sin(az) * c, Math.sin(el), -Math.cos(az) * c); }
export function createCycle({ shared, skyU, world, moon }) {
  const H = shared.uHaze.value, set3 = (c, a, b, s, o = 0) => { c.r = mix(a[o], b[o], s); c.g = mix(a[o + 1], b[o + 1], s); c.b = mix(a[o + 2], b[o + 2], s); };
  const apply = (T, textures) => {
    T -= Math.floor(T); let i = 0; while (i < KEYS.length - 2 && T >= KEYS[i + 1].t) i++; const a = KEYS[i], b = KEYS[i + 1], s = ease((T - a.t) / (b.t - a.t));
    set3(shared.uSunCol.value, a.sun, b.sun, s); set3(shared.uAmb.value, a.amb, b.amb, s); const ha = a.haze, hb = b.haze;
    for (let r = 0, o = 0; r < 4; r++) { H[r].x = mix(ha[o], hb[o], s); o++; H[r].y = mix(ha[o], hb[o], s); o++; H[r].z = mix(ha[o], hb[o], s); o++; if (!r) { H[0].w = mix(ha[3], hb[3], s); o++; } }
    set3(skyU.uGlowA.value, a.glow, b.glow, s); set3(skyU.uGlowB.value, a.glow, b.glow, s, 3);
    // the same sky turning slowly needs no second picture
    const same = a.sky === b.sky, A_ = skyU.uSkyA.value, B_ = skyU.uSkyB.value; skyU.uSky.value = textures[a.sky]; skyU.uSky2.value = textures[b.sky]; const off = same ? mix(a.off, b.off, (T - a.t) / (b.t - a.t)) : a.off;
    A_.set(off * rad, same ? mix(a.gain, b.gain, s) : a.gain, a.drift, same ? 0 : s); B_.set(b.off * rad, b.gain, b.drift, 0);
    world.night = mix(a.night, b.night, s); shared.uNight.value = world.night; set3(world.envTint, a.env, b.env, s); world.envIntensity = mix(a.env[3], b.env[3], s);
    track(MOON, T < .5 ? T + 1 : T, moon); if (T < .158 || T >= .845) world.sunDir.copy(moon); else track(SUN, T, world.sunDir);
  };
  return { apply, GOLDEN: .65 };
}
