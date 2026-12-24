// The booking request a customer fills in on the chat pages: its fields in the API's names (docs/api/03-conversations.md),
// its checks, and whether it is empty, unfinished ("đang soạn") or attached to the message.

export const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const EMPTY_REQUEST = {
  'request.serviceId': '',
  'request.packageId': '',
  'request.date': '',
  'request.time': '',
  'request.people': '1',
  picked: {},
  costumeId: '',
  'request.extras': '',
  costumeSizes: {},
};

const KEYS = Object.keys(EMPTY_REQUEST);

// The request's own fields out of the form's values.
export function requestOf(v) {
  return Object.fromEntries(KEYS.map((k) => [k, v[k]]));
}

function keysWhere(object, test) {
  return Object.keys(object)
    .filter((k) => test(object[k]))
    .sort();
}

// What the customer chose, whatever way they got there: a box ticked and unticked again, or a size put back to 0, is
// nothing chosen.
function choicesOf(v) {
  const costume = Boolean(v.costumeId && v.picked[v.costumeId]);
  return JSON.stringify([
    v['request.serviceId'],
    v['request.packageId'],
    v['request.date'],
    v['request.time'],
    v['request.people'],
    keysWhere(v.picked, Boolean),
    costume ? v['request.extras'] : '',
    costume ? keysWhere(v.costumeSizes, (n) => Number(n) > 0).map((size) => [size, Number(v.costumeSizes[size])]) : [],
  ]);
}

// `attached` holds the request as it was when "Xong" put it on the message. It goes with the message only while the
// form still says the same: once something is changed it is unfinished again, until the next "Xong".
export function isAttached(v) {
  return Boolean(v.attached) && choicesOf(v) === choicesOf(v.attached);
}

// Whether anything is filled in.
export function hasRequest(v) {
  return choicesOf(v) !== choicesOf(EMPTY_REQUEST);
}

// The checks of POST /api/conversations, made before sending, and on "Xong" too. Field names are the API's, so a 400
// from the API lands on the same fields.
export function validateRequest(v) {
  const errors = {};
  if (!v['request.serviceId']) errors['request.serviceId'] = 'Chọn dịch vụ.';
  if (!DATE.test(v['request.date'])) errors['request.date'] = 'Chọn ngày muốn chụp.';
  if (!TIME.test(v['request.time'])) errors['request.time'] = 'Chọn giờ muốn chụp.';
  const people = Number(v['request.people']);
  if (!Number.isInteger(people) || people < 1 || people > 200) errors['request.people'] = 'Số người từ 1 đến 200.';
  if (v.costumeId && v.picked[v.costumeId]) {
    // The costume (docs/api/03-conversations.md): one model; how many of each size, 0 to 200 here (0 = none), at
    // least one costume, and no more costumes than people (the team's rule; fewer is fine).
    const counts = Object.values(v.costumeSizes).map((n) => (n === '' ? 0 : Number(n)));
    const total = counts.reduce((a, b) => a + b, 0);
    if (!v['request.extras']) errors['request.extras'] = 'Chọn mẫu trang phục.';
    else if (counts.some((n) => !Number.isInteger(n) || n < 0 || n > 200))
      errors.costumeSizes = 'Số áo mỗi size từ 0 đến 200.';
    else if (total < 1) errors.costumeSizes = 'Chọn số áo cho ít nhất một size.';
    else if (Number.isInteger(people) && total > people) errors.costumeSizes = 'Tổng số áo không quá số người.';
  }
  return errors;
}

// The line under "Đặt lịch đang soạn": the service, then what is still missing, then what is filled in but wrong.
const NAMES = {
  'request.serviceId': 'dịch vụ',
  'request.date': 'ngày',
  'request.time': 'giờ',
  'request.people': 'số người',
  'request.extras': 'mẫu trang phục',
  costumeSizes: 'số áo',
};
export function draftLine(v, serviceName) {
  const missing = [];
  const wrong = [];
  for (const key of Object.keys(validateRequest(v))) {
    const filled =
      key === 'request.people'
        ? v[key].trim() !== ''
        : key === 'costumeSizes' && Object.values(v.costumeSizes).some((n) => n !== '' && Number(n) !== 0);
    (filled ? wrong : missing).push(NAMES[key]);
  }
  const line = [
    serviceName,
    missing.length ? `thiếu ${missing.join(', ')}` : null,
    wrong.length ? `cần sửa ${wrong.join(', ')}` : null,
    missing.length || wrong.length ? null : 'đủ thông tin, chưa gửi',
  ]
    .filter(Boolean)
    .join(' · ');
  return line.charAt(0).toUpperCase() + line.slice(1);
}
