// Tiny DOM builder. Text always goes in as text nodes, never as HTML, so
// imported cards cannot inject markup.
export function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...kids.flat().filter((k) => k != null && k !== false));
  return node;
}

let toastTimer;
export function toast(message, ms = 3200) {
  const box = document.getElementById('toast');
  box.textContent = message;
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), ms);
}

// A button that asks for a second tap before doing something destructive.
export function confirmButton(label, confirmLabel, className, action) {
  let armed = false, timer;
  const btn = el('button', {
    type: 'button', class: className,
    onclick: () => {
      clearTimeout(timer);
      if (armed) return action();
      armed = true;
      btn.textContent = confirmLabel;
      timer = setTimeout(() => { armed = false; btn.textContent = label; }, 3000);
    },
  }, label);
  return btn;
}
