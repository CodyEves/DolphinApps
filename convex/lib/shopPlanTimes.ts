// Arrival times for shop plans. Pure helpers shared by Convex and the web app.

/** Default start when there's no schedule for that weekday. */
export const DEFAULT_SHOP_START = 15 * 60;
/** Latest arrival time people can pick. */
const LAST_ARRIVAL = 21 * 60;
const STEP = 30;

/** "3:00 PM" */
export function formatMinutes(minutes: number) {
  const hours24 = Math.floor(minutes / 60) % 24;
  const mins = minutes % 60;
  const suffix = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;

  return `${hours12}:${String(mins).padStart(2, "0")} ${suffix}`;
}

/** "4:30" (no AM/PM), for tight spaces like the shop-today image. */
export function formatShort(minutes: number) {
  const hours12 = Math.floor(minutes / 60) % 12 || 12;
  return `${hours12}:${String(minutes % 60).padStart(2, "0")}`;
}

/** Times someone can say they'll arrive: opening, then every 30 minutes until 9:00 PM. */
export function arrivalOptions(startMinutes: number) {
  const options = [{ minutes: startMinutes, label: `${formatMinutes(startMinutes)} (opening)` }];
  let next = Math.ceil((startMinutes + 1) / STEP) * STEP;

  while (next <= Math.max(LAST_ARRIVAL, startMinutes)) {
    options.push({ minutes: next, label: formatMinutes(next) });
    next += STEP;
  }

  return options;
}

export function isValidArrival(startMinutes: number, minutes: number) {
  return arrivalOptions(startMinutes).some((option) => option.minutes === minutes);
}
