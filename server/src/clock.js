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
