/* A house rule with several answers at once: each is a bit in one number. "All" stands for every one of them. */

export const allOf = ({ choices }) => choices.reduce((sum, [, bit]) => sum + bit, 0);

/* With everything on, a tap picks only that one. With nothing left, everything is on again. */
export function toggled(option, value, bit) {
  const all = allOf(option);
  if (!bit || value === all) return bit || all;
  return (value ^ bit) || all;
}

/* What the buttons show: [text, bit, pressed], "All" first. */
export function manyButtons(option, value) {
  const all = allOf(option);
  return [['All', 0, value === all], ...option.choices.map(([label, bit]) => [label, bit, value !== all && !!(value & bit)])];
}
