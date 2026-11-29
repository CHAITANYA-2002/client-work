// App store: holds the sim state, runs the clock, persists to localStorage.

import { createState, advance, isSettled } from "./engine/sim.js";
import { SIM_START, DAY } from "./engine/clock.js";

const KEY = "flowops-sim-v2";
const TICK_MS = 600;
export const SPEEDS = { "1×": 1, "4×": 4, "12×": 12 };
export const HORIZON_DAYS = 16;

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    return s && s.version === 2 ? s : null;
  } catch (err) {
    console.warn("FlowOps: could not restore the saved run, starting fresh.", err);
    return null;
  }
}

let saveTimer = null;
function save(s) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch (err) {
      console.warn("FlowOps: could not save the run (storage full or blocked).", err);
    }
  }, 300);
}

let state = load() || createState();
let running = false;
let waiting = false; // paused because only human approvals can move the run forward
let speed = "4×";
let timer = null;
const listeners = new Set();

function emit(prev, meta) {
  listeners.forEach((fn) => fn(state, prev, meta));
}

export const store = {
  get: () => state,
  isRunning: () => running,
  speed: () => speed,
  started: () => state.now > SIM_START,
  waiting: () => waiting,
  finished: () =>
    state.now > SIM_START && ((isSettled(state) && !state.approvals.length) || state.now >= SIM_START + HORIZON_DAYS * DAY),
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  set(next, meta = {}) {
    if (next === state) return;
    const prev = state;
    state = next;
    save(state);
    emit(prev, meta);
    if (waiting && !running && !isSettled(state)) store.run();
  },
  run() {
    if (running) return;
    if (store.finished()) return;
    if (isSettled(state) && state.approvals.length) {
      // Only a human can move things forward; don't burn sim time.
      waiting = true;
      emit(state, { control: true, waiting: true });
      return;
    }
    running = true;
    waiting = false;
    timer = setInterval(() => {
      store.set(advance(state, SPEEDS[speed]), { tick: true });
      if (store.finished()) store.pause({ done: true });
      else if (isSettled(state) && state.approvals.length) store.pause({ waiting: true });
    }, TICK_MS);
    emit(state, { control: true });
  },
  pause(meta = {}) {
    running = false;
    waiting = Boolean(meta.waiting);
    clearInterval(timer);
    emit(state, { control: true, ...meta });
  },
  step(hours) {
    store.set(advance(state, hours), { tick: true });
  },
  setSpeed(label) {
    if (!SPEEDS[label]) return;
    speed = label;
    emit(state, { control: true });
  },
  reset() {
    store.pause();
    store.set(createState(), { reset: true });
  },
};
