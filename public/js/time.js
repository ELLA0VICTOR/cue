export const motion = matchMedia("(prefers-reduced-motion: reduce)");

export function formatTime(minutes) {
  const day = ((minutes % 1440) + 1440) % 1440;
  const hour = Math.floor(day / 60);
  return `${hour % 12 || 12}:${String(day % 60).padStart(2, "0")} ${hour >= 12 ? "PM" : "AM"}`;
}
