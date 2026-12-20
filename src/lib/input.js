// Keyboard + virtual (touch) input merged into one state object.
export function createInput(bindings) {
  const state = {};
  const virtual = {};
  const justPressed = new Set();
  const axis = { x: 0, y: 0 };
  const codeToName = {};
  for (const [name, codes] of Object.entries(bindings)) {
    state[name] = false;
    for (const c of codes) codeToName[c] = name;
  }

  function down(e) {
    const name = codeToName[e.code];
    if (!name) return;
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    e.preventDefault();
    if (!state[name]) justPressed.add(name);
    state[name] = true;
  }
  function up(e) {
    const name = codeToName[e.code];
    if (!name) return;
    state[name] = false;
  }
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);

  return {
    axis,
    isDown(name) { return !!state[name] || !!virtual[name]; },
    // True once per press, for actions like attack or jump.
    pressed(name) {
      if (justPressed.has(name)) { justPressed.delete(name); return true; }
      return false;
    },
    setVirtual(name, on) {
      if (on && !virtual[name]) justPressed.add(name);
      virtual[name] = on;
    },
    clearPressed() { justPressed.clear(); },
    attach() {
      window.addEventListener('keydown', down);
      window.addEventListener('keyup', up);
    },
    destroy() {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    },
  };
}
