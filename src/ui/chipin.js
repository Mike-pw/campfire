// Chip in (CAMPFIRE_V1.md 5.4 `chip` / `pledge`): a goal people put money toward together, like a
// small fundraiser among friends. Campfire never moves money: people send it however they already
// do (e-transfer, cash) and tick "sent". Pledges are shown by name.
import { appBar, el, page, row } from './dom.js'

// A sensible default currency from the phone's region; people can change it.
const REGION_CURRENCY = {
  CA: 'CAD',
  US: 'USD',
  GB: 'GBP',
  AU: 'AUD',
  NZ: 'NZD',
  IE: 'EUR',
  DE: 'EUR',
  FR: 'EUR',
  ES: 'EUR',
  IT: 'EUR',
  NL: 'EUR',
  BE: 'EUR',
  AT: 'EUR',
  PT: 'EUR',
  FI: 'EUR',
}
const CURRENCIES = ['CAD', 'USD', 'EUR', 'GBP', 'AUD', 'NZD']
export const defaultCurrency = (lang = globalThis.navigator?.language ?? '') =>
  REGION_CURRENCY[lang.split('-')[1]?.toUpperCase()] ?? 'USD'

export function money(cents, cur) {
  try {
    return new Intl.NumberFormat([], {
      style: 'currency',
      currency: cur || 'USD',
      maximumFractionDigits: cents % 100 ? 2 : 0,
    }).format(cents / 100)
  } catch {
    return (cents / 100).toFixed(2)
  }
}

// "12.50" or "12,50" → 1250 cents; null if it isn't an amount.
export function parseMoney(text) {
  const clean = String(text)
    .trim()
    .replace(/[^\d.,]/g, '')
    .replace(',', '.')
  if (!/^\d{1,7}(\.\d{0,2})?$/.test(clean)) return null
  return Math.round(Number(clean) * 100)
}

export function chipRow(c, onOpen, where = '') {
  return row({
    lead: el('span', { class: 'plan-icon', 'aria-hidden': 'true', text: '🪙' }),
    title: c.title,
    subtitle: [
      where,
      `${money(c.total, c.cur)} of ${money(c.goal, c.cur)}`,
      c.closed ? 'closed' : '',
    ]
      .filter(Boolean)
      .join(' · '),
    label: `Chip in: ${c.title}`,
    onclick: () => onOpen(c.key),
  })
}

export function renderChipForm(root, { onSave, onBack }) {
  const title = el('input', {
    id: 'chip-title',
    maxlength: '120',
    autocomplete: 'off',
    placeholder: 'Gift for Linda, cabin groceries…',
  })
  const goal = el('input', {
    id: 'chip-goal',
    inputmode: 'decimal',
    autocomplete: 'off',
    placeholder: '200',
  })
  const cur = el(
    'select',
    { id: 'chip-cur', class: 'row-select' },
    ...CURRENCIES.map((c) => el('option', { value: c, text: c })),
  )
  cur.value = defaultCurrency()
  const error = el('p', { class: 'error', role: 'alert' })
  const share = el('button', { class: 'btn btn-small', type: 'button', text: 'Share' })
  share.addEventListener('click', async () => {
    error.textContent = ''
    const cents = parseMoney(goal.value)
    if (!cents) return (error.textContent = 'How much is the goal? A number, like 200.')
    share.disabled = true
    try {
      await onSave({ title: title.value, goal: cents, cur: cur.value })
    } catch (err) {
      error.textContent =
        err.message === 'Title needed' ? 'What is it for?' : "Couldn't share that just now."
      share.disabled = false
    }
  })
  const field = (label, input) =>
    el('label', { class: 'field' }, el('span', { text: label }), input)
  root.replaceChildren(
    appBar({ title: 'Chip in', onBack, actions: [share] }),
    page(
      el(
        'div',
        { class: 'compose-post plan-form' },
        field('What for', title),
        el('div', { class: 'field-row' }, field('Goal', goal), field('Currency', cur)),
        el('p', {
          class: 'section-note',
          text: 'People say what they’ll put in and tick “sent” once they’ve sent it, however they usually do. Campfire never touches the money.',
        }),
        error,
      ),
    ),
  )
  title.focus()
}

export function renderChip(root, { me, getChip, nameOf, onPledge, onClose, onBack }) {
  const body = el('div', { class: 'plan-full' })
  const amount = el('input', {
    id: 'pledge-amount',
    inputmode: 'decimal',
    autocomplete: 'off',
    placeholder: 'Amount',
    'aria-label': 'How much you’ll put in',
  })
  const sent = el('input', { id: 'pledge-sent', type: 'checkbox', class: 'switch', role: 'switch' })
  const error = el('p', { class: 'error', role: 'alert' })
  const save = el('button', { class: 'btn btn-small', type: 'submit', text: 'Save' })
  const form = el(
    'form',
    { class: 'pledge-form' },
    amount,
    el('label', { class: 'todo-toggle', for: 'pledge-sent' }, sent, el('span', { text: 'Sent' })),
    save,
  )
  form.addEventListener('submit', (e) => {
    e.preventDefault()
    error.textContent = ''
    const cents = amount.value.trim() === '' ? 0 : parseMoney(amount.value)
    if (cents === null) return (error.textContent = 'Use a number, like 25 or 12.50.')
    onPledge(cents, sent.checked).catch(() => (error.textContent = "Couldn't save that just now."))
  })
  const bar = el('div', { class: 'chip-bar' }, el('div', { class: 'chip-fill' }))
  let shown = ''
  let filled = false
  const refresh = () => {
    const c = getChip()
    const sig = JSON.stringify(c)
    if (sig === shown) return
    shown = sig
    if (!c) {
      body.replaceChildren(el('p', { class: 'muted', text: 'This is no longer here.' }))
      return
    }
    if (!filled && c.mine) {
      amount.value = (c.mine.amount / 100).toString()
      sent.checked = c.mine.paid
      filled = true
    }
    // Width through the CSSOM (inline style attributes aren't allowed by the security policy).
    bar.firstChild.style.width = `${Math.min(100, Math.round((c.total / c.goal) * 100))}%`
    body.replaceChildren(
      el('p', {
        class: 'post-meta',
        text: `Chip in · by ${c.author === me ? 'you' : nameOf(c.author)}${c.closed ? ' · closed' : ''}`,
      }),
      el('h2', { class: 'post-title big', text: c.title }),
      el('p', {
        class: 'plan-when',
        text: `${money(c.total, c.cur)} of ${money(c.goal, c.cur)} · ${money(c.paid, c.cur)} sent`,
      }),
      bar,
      c.closed ? '' : form,
      error,
      c.pledges.length
        ? el(
            'ul',
            { class: 'list card' },
            ...c.pledges.map((p) =>
              el(
                'li',
                { class: 'row' },
                el(
                  'div',
                  { class: 'row-main' },
                  el('p', { class: 'row-title', text: p.userId === me ? 'You' : nameOf(p.userId) }),
                  el('p', { class: 'row-sub', text: p.paid ? 'Sent ✓' : 'Not sent yet' }),
                ),
                el('span', { class: 'row-meta', text: money(p.amount, c.cur) }),
              ),
            ),
          )
        : el('p', { class: 'section-note', text: 'Nobody has chipped in yet.' }),
      c.author === me && !c.closed
        ? el('button', {
            class: 'btn btn-quiet',
            type: 'button',
            text: 'Close it',
            onclick: () => onClose(c).catch(() => {}),
          })
        : '',
    )
  }
  root.replaceChildren(appBar({ title: 'Chip in', onBack }), page(body))
  refresh()
  return refresh
}
