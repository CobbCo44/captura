// Consent form rules shared by the customer form, the dashboard editor and the
// Netlify functions. Pure functions only: this file is bundled into both.

export const TATTOO_INDUSTRY = 'Tattoo & Piercing'
export const CONSENT_BUCKET = 'consent-records'
export const MIN_AGE = 18

// Starting point for a new shop. Every line is editable.
export const DEFAULT_CONSENT_CONTENT = {
  title: 'Tattoo Consent Form',
  intro: 'Please read everything carefully and answer honestly. Ask your artist about anything you are unsure of before you sign.',
  questions: [
    { id: 'artist', type: 'text', text: 'Who is your artist today?', required: true },
    { id: 'design', type: 'text', text: 'Describe the tattoo and where it is going', required: true },
    { id: 'emergency', type: 'text', text: 'Emergency contact name and phone', required: true },
    { id: 'conditions', type: 'yesno', text: 'Do you have any medical condition that could affect your tattoo or healing (for example diabetes, a heart condition, epilepsy, hemophilia or a skin condition)?', required: true },
    { id: 'allergies', type: 'yesno', text: 'Do you have any allergies (for example latex, inks, metals, soaps or adhesives)?', required: true },
    { id: 'medication', type: 'yesno', text: 'Are you taking blood thinners or any medication that affects bleeding or healing?', required: true },
    { id: 'pregnant', type: 'yesno', text: 'Are you pregnant or nursing?', required: true },
    { id: 'influence', type: 'yesno', text: 'Have you had alcohol or drugs in the last 24 hours?', required: true },
  ],
  statements: [
    { id: 'permanent', text: 'I understand a tattoo is permanent, and that removal is costly and may leave scarring.' },
    { id: 'risks', text: 'I understand the risks, including infection, allergic reaction, scarring and changes in how the tattoo looks over time.' },
    { id: 'approved', text: 'I have reviewed and approved the design, spelling and placement.' },
    { id: 'aftercare', text: 'I will follow the aftercare instructions I am given, and I understand that healing is my responsibility.' },
    { id: 'truth', text: 'My answers are true and complete, and I am choosing to get this tattoo of my own free will.' },
  ],
  closing: 'By signing, I confirm that I have read and understood this form and I consent to the tattoo procedure.',
}

export const ESIGN_TEXT = 'I agree to sign this form electronically, and that my electronic signature counts the same as one on paper.'

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

// Clean up a form sent by the editor. Returns { content } or { error }.
export function cleanContent(raw) {
  const seen = new Set()
  const idOf = (item, prefix, i) => {
    let id = str(item?.id, 40).replace(/[^a-zA-Z0-9_-]/g, '') || `${prefix}${i}`
    while (seen.has(id)) id += 'x'
    seen.add(id)
    return id
  }
  const content = {
    title: str(raw?.title, 80),
    intro: str(raw?.intro, 2000),
    closing: str(raw?.closing, 4000),
    questions: (Array.isArray(raw?.questions) ? raw.questions : []).slice(0, 60).map((q, i) => ({
      id: idOf(q, 'q', i),
      type: q?.type === 'text' ? 'text' : 'yesno',
      text: str(q?.text, 1000),
      required: q?.required !== false,
    })),
    statements: (Array.isArray(raw?.statements) ? raw.statements : []).slice(0, 60).map((s, i) => ({
      id: idOf(s, 's', i),
      text: str(s?.text, 3000),
    })),
  }
  if (!content.title) return { error: 'Give the form a title.' }
  if (!content.closing) return { error: 'Add the statement customers sign under.' }
  if (content.questions.some(q => !q.text)) return { error: 'One of the questions is blank. Fill it in or remove it.' }
  if (content.statements.some(s => !s.text)) return { error: 'One of the statements is blank. Fill it in or remove it.' }
  return { content }
}

export function ageOn(dob, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob || '')
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const date = new Date(Date.UTC(y, mo - 1, d))
  if (date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null
  const months = (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - mo) - (now.getDate() < d ? 1 : 0)
  return Math.floor(months / 12)
}

export function phoneDigits(phone) {
  const digits = String(phone || '').replace(/\D/g, '')
  return digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits
}

// First problem with each part of a filled-in form, or null when it's fine.
export function detailsProblem(d) {
  if (!str(d?.firstName, 80) || !str(d?.lastName, 80)) return 'Enter your first and last name as they appear on your ID.'
  const age = ageOn(d?.dob)
  if (age === null || age < 0 || age > 120) return 'Enter your date of birth.'
  if (age < MIN_AGE) return `You must be ${MIN_AGE} or older to sign this form. Please speak to the shop.`
  if (phoneDigits(d?.phone).length !== 10) return 'Enter a 10-digit phone number.'
  if (d?.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) return 'Check your email address.'
  return null
}

export function answersProblem(content, answers) {
  for (const q of content.questions) {
    const a = answers?.[q.id]
    if (q.type === 'yesno') {
      if (q.required && !['yes', 'no'].includes(a?.value)) return { id: q.id, text: 'Please answer every question.' }
      if (a?.value === 'yes' && !str(a.detail, 1000)) return { id: q.id, text: 'Please add a few details to the questions you answered yes.' }
    } else if (q.required && !str(a?.value, 1000)) return { id: q.id, text: 'Please answer every question.' }
  }
  return null
}

export function initialsProblem(content, initials) {
  const missing = content.statements.find(s => !str(initials?.[s.id], 5))
  return missing ? { id: missing.id, text: 'Please initial every statement.' } : null
}

// Keep only answers that belong to this version of the form
export function cleanAnswers(content, answers) {
  return Object.fromEntries(content.questions.map(q => {
    const a = answers?.[q.id] || {}
    return [q.id, q.type === 'yesno'
      ? { value: ['yes', 'no'].includes(a.value) ? a.value : '', detail: a.value === 'yes' ? str(a.detail, 1000) : '' }
      : { value: str(a.value, 1000) }]
  }))
}
export function cleanInitials(content, initials) {
  return Object.fromEntries(content.statements.map(s => [s.id, str(initials?.[s.id], 5).toUpperCase()]))
}
