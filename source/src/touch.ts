// В старом Safari второй тап по неинтерактивной области вызывает умное увеличение.
let lastTap = { time: -1000, x: 0, y: 0 };
document.addEventListener('touchend', (event) => {
  if (event.touches.length || event.changedTouches.length !== 1) return;
  const target = event.target;
  if (!(target instanceof Element) || target.closest('button, input, textarea, select, label, summary, a, [contenteditable], [role="button"]')) return;
  const { clientX: x, clientY: y } = event.changedTouches[0];
  const time = event.timeStamp;
  if (event.cancelable && time - lastTap.time < 320 && Math.hypot(x - lastTap.x, y - lastTap.y) < 32) event.preventDefault();
  lastTap = { time, x, y };
}, { passive: false });
