// Where the list of a picker goes (Select, TimeListbox): under its button, or above when it does not fit below and there
// is more room above; and how tall it may be there, so no part of it lies outside the screen. It scrolls inside then
// (`--room` in the stylesheet). `wanted` is the list's own height. 12 px stay free at the screen's edge.
const FREE = 12;
const LEAST = 120;
export default function listRoom(button, wanted) {
  const { top, bottom } = button.getBoundingClientRect();
  const below = window.innerHeight - bottom;
  const above = below < wanted + FREE && top > below;
  return { above, room: Math.max(LEAST, Math.floor((above ? top : below) - FREE)) };
}
