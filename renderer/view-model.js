// The popup's logic, kept apart from the drawing so it can be tested.
(() => {
  const MINUTE = 60e3;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;

  function visibleItems(items, query, filter) {
    const q = query.toLowerCase();
    const wanted = {
      all: () => true,
      text: (i) => i.type === 'text',
      images: (i) => i.type === 'image',
      pinned: (i) => i.pinned,
    }[filter];
    return items
      .filter((i) => wanted(i) && i.text.toLowerCase().includes(q))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.time - a.time);
  }

  function timeAgo(time, now) {
    const age = now - time;
    if (age < MINUTE) return 'just now';
    if (age < HOUR) return `${Math.floor(age / MINUTE)} min ago`;
    if (age < DAY) return `${Math.floor(age / HOUR)} hr ago`;
    if (age < 2 * DAY) return 'yesterday';
    return `${Math.floor(age / DAY)} days ago`;
  }

  // What a key press means, or null to leave it alone.
  function keyAction(e) {
    if (e.isComposing || e.ctrlKey || e.altKey) return null;
    if (e.metaKey) {
      if (/^[1-9]$/.test(e.key)) return { type: 'pick', index: Number(e.key) - 1 };
      if (e.key.toLowerCase() === 'p') return { type: 'pin' };
      if (e.key === 'Backspace') return { type: 'delete' };
      return null;
    }
    if (e.key === 'ArrowDown') return { type: 'move', delta: 1 };
    if (e.key === 'ArrowUp') return { type: 'move', delta: -1 };
    if (e.key === 'Escape') return { type: 'close' };
    // A focused button handles Enter itself.
    if (e.key === 'Enter' && !e.repeat && e.target?.tagName !== 'BUTTON') return { type: 'copy' };
    return null;
  }

  // Wraps an async function so that only the latest call gets its result.
  function latestOnly(fn) {
    let latest = 0;
    return async (arg) => {
      const mine = ++latest;
      const result = await fn(arg);
      return mine === latest ? result : undefined;
    };
  }

  const api = { visibleItems, timeAgo, keyAction, latestOnly };
  if (typeof module !== 'undefined') module.exports = api;
  else window.viewModel = api;
})();
