// How far this device's clock is from the server's clock, in milliseconds.
// Time-in is stamped by the server, so timers must count with the server's clock too.
let offset = 0;
export const setClockOffset = (ms) => { if (Number.isFinite(ms)) offset = Math.round(ms); };
export const nowMs = () => Date.now() + offset;
