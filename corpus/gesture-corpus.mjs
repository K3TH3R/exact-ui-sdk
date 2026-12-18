import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('gesture-corpus.mjs');
const { pins, src, done } = upstreamTree('gesture', checkout);
const { createVelocityTracker, leastSquaresVelocity } = await import(src('foundation/motion/velocity.ts'));
const { projectDistance } = await import(src('foundation/motion/projection.ts'));
const { solveSpring, settleTime } = await import(src('foundation/motion/spring.ts'));
const { rubberBand } = await import(src('foundation/motion/rubber-band.ts'));
const { sectorOf } = await import(src('foundation/motion/sector.ts'));
done();

const { random, pick, chance, int } = seeded(20261130);
const cases = [];
const add = (fields, answer) => cases.push([fields.map(String).join('\u001f'), String(answer)]);
const samplesText = (samples) => samples.map(([t, x]) => `${t}:${x}`).join(',');
const DEFAULTS = [70, 40, 8, 20];

function tracked(options, samples, now) {
  const [horizon, staleAfter, maxSpeed, capacity] = options;
  const tracker = createVelocityTracker({ horizon, staleAfter, maxSpeed, capacity });
  for (const [t, x] of samples) tracker.add(t, x);
  return tracker.velocity(now);
}
const track = (options, samples, now) => add(['track', ...options, samplesText(samples), now], tracked(options, samples, now));
const added = (options, samples, now, resetAt) => {
  const [horizon, staleAfter, maxSpeed, capacity] = options;
  const tracker = createVelocityTracker({ horizon, staleAfter, maxSpeed, capacity });
  samples.forEach(([t, x], i) => { if (i === resetAt) tracker.reset(); tracker.add(t, x); });
  add(['add', ...options, samplesText(samples), now, resetAt], tracker.velocity(now));
};

const jitter = (index) => (((index * 7919) % 11) / 10 - 0.5) * 0.5;
const sampled = (position, rate, end) => {
  const interval = 1000 / rate;
  return Array.from({ length: Math.round(end / interval) + 1 }, (_, index) => [index * interval, position(index * interval) + jitter(index)]);
};
const flick = (t) => 200 * (t / 150) ** 3;
for (const rate of [60, 120, 240]) track(DEFAULTS, sampled(flick, rate, 150), 150);
track(DEFAULTS, sampled((t) => (t <= 600 ? 0.1 * t : 60 + 0.1 * (t - 600) + (1.9 / 100) * (t - 600) ** 2), 120, 650), 650);
const resting = Array.from({ length: 13 }, (_, i) => [i * 8, i * 16]);
track(DEFAULTS, resting, 150);
track(DEFAULTS, resting, 100);
track(DEFAULTS, [[0, 0], [8, 8], [8, 500], [16, 16]], 16);
track(DEFAULTS, Array.from({ length: 6 }, (_, i) => [i * 8, i * 160]), 40);
for (const rate of [60, 120, 240]) track(DEFAULTS, sampled((t) => t + jitter(Math.round(t * 3)) * 2, rate, 400), 400);
track(DEFAULTS, Array.from({ length: 51 }, (_, i) => [i * 8, i * 8 < 200 ? i * 24 : 600 + (i * 8 - 200)]), 400);
const tens = Array.from({ length: 6 }, (_, i) => [i * 10, i * 20]);
track(DEFAULTS, tens, 50);
track(DEFAULTS, tens, 200);

add(['fit', '0:0,10:5'], leastSquaresVelocity([0, 10], [0, 5]));
add(['fit', '0:430,1.3:315,9:200'], leastSquaresVelocity([0, 1.3, 9], [430, 315, 200]));
add(['fit', '0:1,0:2,0:3,0:4'], leastSquaresVelocity([0, 0, 0, 0], [1, 2, 3, 4]));
add(['fit', '5:3'], leastSquaresVelocity([5], [3]));

const randomSamples = (count) => {
  const out = [];
  let t = int(0, 3000) + (chance(0.3) ? random() : 0);
  let x = int(-400, 400);
  const speed = pick([0.05, 0.4, 1.5, 4, 12, -0.3, -2, -9]);
  const accel = pick([0, 0, 0.01, -0.01, 0.05, -0.04]);
  for (let i = 0; i < count; i += 1) {
    out.push([Number(t.toFixed(3)), Number(x.toFixed(3))]);
    const dt = chance(0.1) ? 0 : chance(0.08) ? -int(1, 5) : pick([1000 / 60, 1000 / 120, 1000 / 240, 8, 16, 4, 33, int(1, 60)]);
    t += dt;
    x += (speed + accel * i * dt) * dt + (chance(0.5) ? (random() - 0.5) * pick([0, 0.5, 2]) : 0);
  }
  return out;
};
const randomOptions = () => (chance(0.6) ? DEFAULTS : [pick([70, 40, 100, 150, 10]), pick([40, 20, 60, 100]), pick([8, 4, 2, 20]), pick([20, 5, 8, 40, 3])]);
const nowAfter = (samples) => (samples.length ? samples.reduce((m, [t]) => Math.max(m, t), -Infinity) : 0) + pick([0, 0, 1, 8, 16, 39, 40, 41, 60]);
while (cases.length < 260) {
  const samples = randomSamples(pick([0, 1, 2, 3, 4, 5, 8, 12, 20, 30, 60]));
  track(randomOptions(), samples, nowAfter(samples));
}
for (let n = 0; n < 120; n += 1) {
  const samples = randomSamples(int(0, 8));
  added(randomOptions(), samples, nowAfter(samples), chance(0.25) ? int(0, Math.max(0, samples.length - 1)) : -1);
}
while (cases.length < 420) {
  const samples = randomSamples(int(2, 9));
  add(['fit', samplesText(samples)], leastSquaresVelocity(samples.map(([t]) => t), samples.map(([, x]) => x)));
}

add(['project', 1, 0.998], projectDistance(1, 0.998));
add(['project', 1, 0.99], projectDistance(1, 0.99));
add(['project', 2, 0.998], projectDistance(2, 0.998));
for (let n = 0; n < 60; n += 1) {
  const v = pick([0, 0.1, -0.1, 1, -2.5, 4, 8, -8]) + (random() - 0.5);
  const rate = pick([0.998, 0.99, 0.994, 0.95, 0.5, 0.999]);
  add(['project', v, rate], projectDistance(v, rate));
}

const springAnswer = (response, zeta, x0, v0, times) => {
  const spring = solveSpring(response, zeta, x0, v0);
  return times.map((t) => `${spring.position(t)},${spring.velocity(t)}`).join(';');
};
const spring = (response, zeta, x0, v0, times) => add(['spring', response, zeta, x0, v0, times.join(',')], springAnswer(response, zeta, x0, v0, times));
for (const zeta of [0.6, 1, 1.4]) {
  spring(0.4, zeta, 200, -3, [0]);
  spring(0.4, zeta, 200, -3, [9.999, 10, 10.001, 119.999, 120, 120.001, 332.999, 333, 333.001]);
}
spring(0.3, 1, 100, 0, [0, 2000]);
const rest = (response, zeta, x0, v0, limit) => add(['rest', response, zeta, x0, v0, limit], settleTime(solveSpring(response, zeta, x0, v0), { limit }));
const lowest = (response, zeta, x0, v0, count) => {
  const s = solveSpring(response, zeta, x0, v0);
  add(['min', response, zeta, x0, v0, count], Math.min(...Array.from({ length: count }, (_, t) => s.position(t))));
};
rest(0.5, 1, 500, 0, 3000);
lowest(0.5, 0.7, 500, 0, 1000);
lowest(0.5, 1, 500, 0, 1000);
rest(0.4, 0.8, -0.6, 0.004, 1000);
rest(0.35, 1, 120, 1.5, 1000);
for (let n = 0; n < 24; n += 1) rest(pick([0.3, 0.35, 0.4, 0.5, 0.8]), pick([0.5, 0.8, 1, 1.2, 2]), int(-600, 600), pick([0, 0.5, -1.5, 3, -6]), pick([1000, 3000]));
for (let n = 0; n < 6; n += 1) lowest(pick([0.3, 0.5]), pick([0.4, 0.7, 1, 1.5]), int(-500, 500), pick([0, 2, -2]), 1000);
for (let n = 0; n < 160; n += 1) {
  const zeta = pick([0.1, 0.3, 0.6, 0.8, 0.88, 0.95, 0.9999995, 1, 1.0000004, 1.05, 1.4, 2, 5, 0.5, 0.7]);
  const times = Array.from({ length: int(1, 6) }, () => pick([0, 1, 16, 100, 250, 500, 1000, 2500, 6000, int(0, 3000) + random()]));
  spring(pick([0.2, 0.3, 0.34, 0.35, 0.4, 0.5, 0.8, 1.2]), zeta, pick([0, 1, -1, 0.5, 48, 300, -300, int(-2000, 2000) + random()]), pick([0, 0.2, -1, 2, -4, 8, (random() - 0.5) * 10]), times);
}

add(['band', 100, 800, '-'], rubberBand(100, 800));
add(['band', 200, 800, '-'], rubberBand(200, 800));
add(['band', 400, 800, '-'], rubberBand(400, 800));
add(['band', 1e9, 800, '-'], rubberBand(1e9, 800));
for (let n = 0; n < 80; n += 1) {
  const overshoot = pick([0, -5, 0.5, 10, 48, 120, 400, 3000]) + (chance(0.5) ? random() * 20 : 0);
  const dimension = pick([800, 600, 320, 200, 48, 1]);
  const coefficient = chance(0.7) ? '-' : pick([0.55, 0.3, 1, 0.8]);
  add(['band', overshoot, dimension, coefficient], coefficient === '-' ? rubberBand(overshoot, dimension) : rubberBand(overshoot, dimension, coefficient));
}

const sector = (dx, dy, count, deadZone = '-', start = '-') => {
  const options = {};
  if (deadZone !== '-') options.deadZone = deadZone;
  if (start !== '-') options.start = start;
  add(['sector', dx, dy, count, deadZone, start], sectorOf(dx, dy, count, options));
};
sector(0, -40, 4);
sector(40, 2, 4);
sector(0, 40, 4);
sector(-40, 0, 4);
sector(30, -30, 8);
sector(3, 4, 8);
sector(3, 4, 8, 2);
for (const [dx, dy] of [[30, -30], [-30, -30], [30, 30], [-30, 30], [40, 0], [0, 0], [18, 0], [17.99, 0], [0, -18], [12, 13], [-24, 0.5]]) {
  for (const count of [1, 2, 3, 4, 6, 8]) sector(dx, dy, count, pick(['-', 24, 0, 18]), pick(['-', 1 / 12, 0.125, -0.25]));
}
while (cases.length < 1100) {
  const angle = random() * 2 * Math.PI;
  const radius = pick([5, 18, 20, 24, 40, 72, 150]) + (chance(0.5) ? random() * 10 : 0);
  const round = chance(0.5);
  const dx = round ? Math.round(Math.sin(angle) * radius) : Math.sin(angle) * radius;
  const dy = round ? Math.round(-Math.cos(angle) * radius) : -Math.cos(angle) * radius;
  const deadZone = pick(['-', '-', 24, 10, 0]);
  if (Math.abs(Math.hypot(dx, dy) - (deadZone === '-' ? 18 : deadZone)) < 1e-6) continue;
  sector(dx, dy, pick([4, 6, 8, 3, 12, 0]), deadZone, pick(['-', '-', 1 / 12, 0.5, 0.25, -0.1]));
}

for (const x of [0, -1, 1, -0.5, 0.3465, -0.3466, -1e-12, -700, -699.9, -1.5, -10, -100.25, -745]) add(['exp', x], Math.exp(x));
for (let n = 0; n < 120; n += 1) {
  const x = -pick([0.001, 0.1, 1, 5, 20, 60, 150, 400, 690]) * random();
  add(['exp', x], Math.exp(x));
}
for (const x of [1, 10, 100.5, 300, 500, 700, 709, 709.43, 709.44, 709.5, 709.7, 709.78, 709.79, 710, 750, 1000, 1e6]) add(['exp', x], Math.exp(x));
for (let n = 0; n < 40; n += 1) {
  const x = pick([1, 20, 150, 400, 709.78]) * random();
  add(['exp', x], Math.exp(x));
}

writeCorpus(mode, 'test/gesture/gesture-corpus.json', { upstream: pins.upstream, columns: ['inputs: a kind and its fields, joined by U+001F. track and add: horizon, staleAfter, maxSpeed, capacity, samples t:x, now (add: and the sample before which reset runs, -1 for none); fit: samples t:x; project: velocity, rate; spring: response, damping ratio, displacement, velocity, times; rest: response, damping ratio, displacement, velocity, limit; min: the same with a count of milliseconds; band: overshoot, dimension, coefficient (- for the default); sector: dx, dy, count, deadZone and start (- for the default); exp: x', 'answer: upstream\'s velocity, leastSquaresVelocity, projectDistance, position,velocity at each time, settleTime, lowest position, rubberBand, sectorOf, or Math.exp'], cases }, 'gesture:update');
console.log(`${cases.length} cases, answered by upstream's gesture functions`);
