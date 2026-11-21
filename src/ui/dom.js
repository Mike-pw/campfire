// Minimal element builder. Text is only ever set via textContent / text nodes, never as HTML,
// so user data can't become markup. Attribute names come from our own code, never from data.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value
    else if (key === 'text') node.textContent = value
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value)
    else node.setAttribute(key, value)
  }
  node.append(...children) // strings become text nodes
  return node
}

// The one back control: a small ← pinned top-left (styles.css .back), so it takes no row.
export const backButton = (onBack) =>
  el('button', { class: 'back', type: 'button', text: '←', 'aria-label': 'Back', onclick: onBack })
