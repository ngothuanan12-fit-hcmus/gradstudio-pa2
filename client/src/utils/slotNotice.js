// What a form that picks a slot (date, hours, staff, room) says about it: `check` is the answer of
// POST /api/schedule/check, `refusal` the 409 of the send or the save.
export function slotNotices({ check, refusal }) {
  return { notice: check, error: refusal };
}
