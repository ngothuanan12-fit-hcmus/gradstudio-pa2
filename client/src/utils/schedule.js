import { fmtTime, toMinutes } from './time.js';

// Assigns non-overlapping visual lanes for blocks within a single resource row.
export function assignLanes(blocks) {
  const sorted = [...blocks].sort((a, b) => {
    const diff = toMinutes(a.from) - toMinutes(b.from);
    return diff !== 0 ? diff : toMinutes(a.to) - toMinutes(b.to);
  });
  const ends = [];
  const placed = sorted.map((block) => {
    const from = toMinutes(block.from);
    let lane = ends.findIndex((end) => end <= from);
    if (lane < 0) lane = ends.length;
    ends[lane] = toMinutes(block.to);
    return { ...block, lane };
  });
  return {
    blocks: placed,
    laneCount: Math.max(1, ends.length),
  };
}

export function addMinutesToTime(hhmm, deltaMinutes) {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm;
  const total = Math.max(0, Math.min(23 * 60 + 59, toMinutes(hhmm) + deltaMinutes));
  return fmtTime(total);
}

const HHMM_RE = /^\d{2}:\d{2}$/;

export function parseOpeningHours(openingHours) {
  const open = HHMM_RE.test(openingHours?.open || '') ? openingHours.open : '08:00';
  const close = HHMM_RE.test(openingHours?.close || '') ? openingHours.close : '18:00';
  const openMin = toMinutes(open);
  const closeMin = toMinutes(close);
  if (closeMin <= openMin) return { openMin: 8 * 60, closeMin: 18 * 60 };
  return { openMin, closeMin };
}

export function buildTimeOptions(startHour = 8, endHour = 18, stepMinutes = 60) {
  const options = [];
  for (let m = startHour * 60; m <= endHour * 60; m += stepMinutes) {
    const t = fmtTime(m);
    options.push({ value: t, label: t });
  }
  return options;
}

export function buildStartTimeOptions(openingHours, stepMinutes = 60, minDurationMinutes = 30) {
  const { openMin, closeMin } = parseOpeningHours(openingHours);
  const lastStart = closeMin - minDurationMinutes;
  const options = [];
  for (let m = openMin; m <= lastStart; m += stepMinutes) {
    const t = fmtTime(m);
    options.push({ value: t, label: t });
  }
  return options;
}

export function buildEndTimeOptions(fromTime, openingHoursOrCloseHour = 18, stepMinutes = 30) {
  const { openMin, closeMin } =
    typeof openingHoursOrCloseHour === 'number'
      ? { openMin: 8 * 60, closeMin: openingHoursOrCloseHour * 60 }
      : parseOpeningHours(openingHoursOrCloseHour);
  const start =
    fromTime && HHMM_RE.test(fromTime) ? Math.max(toMinutes(fromTime), openMin) + stepMinutes : openMin + stepMinutes;
  const options = [];
  for (let m = start; m <= closeMin; m += stepMinutes) {
    const t = fmtTime(m);
    options.push({ value: t, label: t });
  }
  return options;
}

export function clampEndTime(fromMin, durationMin, closeMin, stepMinutes = 30) {
  const minEnd = fromMin + stepMinutes;
  if (minEnd > closeMin) return fmtTime(closeMin);
  return fmtTime(Math.min(fromMin + Math.max(stepMinutes, durationMin), closeMin));
}

export function includeTimeOption(options, value) {
  if (!value || !HHMM_RE.test(value) || options.some((opt) => opt.value === value)) return options;
  return [...options, { value, label: value }].sort((a, b) => toMinutes(a.value) - toMinutes(b.value));
}

export const SCHEDULE_KINDS = {
  busy: { label: 'Bận', icon: 'square' },
  conflict: { label: 'Trùng lịch', icon: 'alert' },
  free: { label: 'Trống', icon: 'check' },
  proposed: { label: 'Đề xuất (chưa lưu)', icon: 'diamond' },
  confirmed: { label: 'Đã xác nhận', icon: 'done' },
};
