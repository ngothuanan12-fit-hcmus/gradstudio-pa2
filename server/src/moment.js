// Dates as the contract writes them: the studio's time, GMT+7, without milliseconds.
const VN_OFFSET_MS = 7 * 3600_000;

const shifted = (date) => new Date(date.getTime() + VN_OFFSET_MS).toISOString();

// 2026-10-23T14:00:00+07:00, or null.
export const isoVn = (date) => (date ? `${shifted(date).slice(0, 19)}+07:00` : null);
// 20261023140000, as VNPay writes moments.
export const compactVn = (date) => shifted(date).replace(/[-:T]/g, '').slice(0, 14);
// 23/10/2026 from a YYYY-MM-DD date.
export const vnDate = (day) => day.split('-').reverse().join('/');
