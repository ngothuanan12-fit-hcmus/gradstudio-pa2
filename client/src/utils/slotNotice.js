// What a form that picks a slot (date, hours, staff, room) says about it: `check` is the answer of
// POST /api/schedule/check, `refusal` the 409 of the send or the save. A refusal is about the slot object that was
// sent (`refusal.slot`): once another one is picked, it has nothing more to say.
// The API runs the same check again before it writes, so a refused clash takes the place of the check's answer, in the
// same shape.
export function slotNotices({ slot, check, refusal }) {
  const standing = refusal && refusal.slot === slot ? refusal : null;
  if (standing?.details?.conflicts) {
    const { message, details } = standing;
    const { conflicts, freeTime } = details;
    return { notice: { available: false, refused: true, message, conflicts, freeTime }, error: null };
  }
  return { notice: check, error: standing };
}
