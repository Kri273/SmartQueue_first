export function setHoverOrigin(event) {
  const element = event.currentTarget;
  const bounds = element.getBoundingClientRect();
  const x = event.clientX - bounds.left;
  const y = event.clientY - bounds.top;
  const radius = Math.hypot(Math.max(x, bounds.width - x), Math.max(y, bounds.height - y));
  element.style.setProperty("--reveal-origin-x", `${x}px`);
  element.style.setProperty("--reveal-origin-y", `${y}px`);
  element.style.setProperty("--reveal-full-radius", `${Math.ceil(radius)}px`);
}
