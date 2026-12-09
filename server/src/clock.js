// "Now" for the server. The brief's story is in October 2026, which is in the past when the course marks, so every
// comparison with today goes through now(config): APP_NOW when it is set, the clock otherwise.
export function now(config) {
  return config.appNow ? new Date(config.appNow) : new Date();
}
