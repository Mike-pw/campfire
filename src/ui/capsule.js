// Time capsules (capsule.js): seal a message now, open it on a date. In a group, members'
// phones release their key pieces after the date; in Personal it's a note to your future self.
import { appBar, el, page, richText, row } from './dom.js'

const longDate = (ms) =>
  new Date(ms).toLocaleDateString([], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

export function capsuleRow(c, onOpen, where = '') {
  const open = Date.now() >= c.opens
  return row({
    lead: el('span', { class: 'plan-icon', 'aria-hidden': 'true', text: open ? '💌' : '⏳' }),
    title: c.title,
    subtitle: [where, open ? `Opened ${longDate(c.opens)}` : `Opens ${longDate(c.opens)}`]
      .filter(Boolean)
      .join(' · '),
    label: `Time capsule: ${c.title}`,
    onclick: () => onOpen(c.key),
  })
}

export function renderCapsuleForm(root, { personal = false, onSave, onBack }) {
  const pad = (n) => String(n).padStart(2, '0')
  const inAYear = new Date()
  inAYear.setFullYear(inAYear.getFullYear() + 1)
  const title = el('input', {
    id: 'capsule-title',
    maxlength: '120',
    autocomplete: 'off',
    placeholder: personal ? 'Dear future me' : 'For our 10-year reunion',
  })
  const text = el('textarea', { id: 'capsule-text', rows: '8', maxlength: '4000' })
  const opens = el('input', {
    id: 'capsule-opens',
    type: 'date',
    value: `${inAYear.getFullYear()}-${pad(inAYear.getMonth() + 1)}-${pad(inAYear.getDate())}`,
  })
  const error = el('p', { class: 'error', role: 'alert' })
  const seal = el('button', { class: 'btn btn-small', type: 'button', text: 'Seal' })
  seal.addEventListener('click', async () => {
    error.textContent = ''
    const at = new Date(`${opens.value}T00:00`).getTime()
    if (Number.isNaN(at) || at <= Date.now())
      return (error.textContent = 'Pick a day in the future.')
    seal.disabled = true
    try {
      await onSave({
        title: title.value.trim() || (personal ? 'Dear future me' : 'Time capsule'),
        text: text.value,
        opens: at,
      })
    } catch (err) {
      error.textContent =
        err.message === 'Empty'
          ? 'Write something to seal.'
          : err.message === 'Too many'
            ? 'Time capsules work in groups of up to 30.'
            : "Couldn't seal it just now."
      seal.disabled = false
    }
  })
  const field = (label, input) =>
    el('label', { class: 'field' }, el('span', { text: label }), input)
  root.replaceChildren(
    appBar({ title: 'Time capsule', onBack, actions: [seal] }),
    page(
      el(
        'div',
        { class: 'compose-post plan-form' },
        field('Name', title),
        field('Message', text),
        field('Opens on', opens),
        el('p', {
          class: 'section-note',
          text: personal
            ? 'Only for you, kept on this phone. It stays sealed until that day.'
            : 'Sealed for everyone here. Nobody can read it before that day, not even you: after it, everyone’s phones open it together.',
        }),
        error,
      ),
    ),
  )
  title.focus()
}

// getCapsule() → the capsule; getText() → its text once open, else null.
export function renderCapsule(root, { me, getCapsule, getText, nameOf, onBack }) {
  const body = el('div', { class: 'plan-full' })
  let shown = ''
  const refresh = () => {
    const c = getCapsule()
    const text = getText()
    const sig = JSON.stringify([c?.key, c?.released?.length, text])
    if (sig === shown) return
    shown = sig
    if (!c) {
      body.replaceChildren(el('p', { class: 'muted', text: 'This capsule is no longer here.' }))
      return
    }
    const open = Date.now() >= c.opens
    body.replaceChildren(
      el('p', {
        class: 'post-meta',
        text: `Time capsule · by ${c.author === me ? 'you' : nameOf(c.author)}`,
      }),
      el('h2', { class: 'post-title big', text: `${open ? '💌' : '⏳'} ${c.title}` }),
      text
        ? richText('p', { class: 'post-body capsule-text' }, text)
        : el('p', {
            class: 'muted',
            text: !open
              ? `Sealed until ${longDate(c.opens)}.`
              : `Opening… ${c.released.length} of ${c.k} pieces so far. It opens as members’ phones come online.`,
          }),
    )
  }
  root.replaceChildren(appBar({ title: 'Time capsule', onBack }), page(body))
  refresh()
  return refresh
}
