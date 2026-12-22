// "Now" for the server. The brief's story is in October 2026, which is in the past when the course marks, so every
// comparison with today goes through now(config): APP_NOW when it is set, the clock otherwise.
export function now(config) {
  return config.appNow ? new Date(config.appNow) : new Date();
}

// The moment written on something new (a chat message): with APP_NOW it moves on from that moment as the server runs,
// so later messages are later; without it, the clock.
export function stamp(config) {
  return config.appNow ? new Date(Date.parse(config.appNow) + process.uptime() * 1000) : new Date();
}

// GET /api/clock (02-catalogue.md): now(config) to the second, written in Vietnam's time (+07:00, no daylight saving),
// and its date there, so the client's calendars start on the server's today.
export function studioClock(config) {
  const local = new Date(Math.floor(now(config).getTime() / 1000) * 1000 + 7 * 3600 * 1000).toISOString().slice(0, 19);
  return { now: `${local}+07:00`, today: local.slice(0, 10) };
}

//   probe   bad   spacing
const   probeFormat  =   1 ;
