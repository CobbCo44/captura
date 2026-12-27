// A signed consent form as a PDF, for the customer's copy and the shop's.
// The license photo is deliberately left out: a PDF gets emailed and saved
// in places the private storage can't protect.

export async function downloadConsentPdf({ shopName, record, signatureDataUrl }) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'pt', format: 'letter' })
  const form = record.form_snapshot
  const left = 54, width = 504, bottom = 738
  let y = 60

  const room = (h) => { if (y + h > bottom) { doc.addPage(); y = 60 } }
  const write = (text, { size = 10, bold = false, color = 40, gap = 4, indent = 0 } = {}) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(size)
    doc.setTextColor(color)
    const lineH = size * 1.4
    for (const line of doc.splitTextToSize(String(text || ''), width - indent)) {
      room(lineH)
      doc.text(line, left + indent, y)
      y += lineH
    }
    y += gap
  }
  const heading = (text) => {
    y += 10
    room(50)
    write(text, { size: 12, bold: true, color: 0, gap: 2 })
    doc.setDrawColor(200)
    doc.line(left, y - 8, left + width, y - 8)
    y += 8
  }

  write(shopName, { size: 10, color: 110, gap: 12 })
  write(form.title, { size: 18, bold: true, color: 0, gap: 6 })
  if (form.intro) write(form.intro, { color: 80 })

  heading('Customer')
  write(`Name: ${record.first_name} ${record.last_name}`)
  write(`Date of birth: ${formatDate(record.date_of_birth)}`)
  write(`Phone: ${formatPhone(record.phone)}`)
  if (record.email) write(`Email: ${record.email}`)

  if (form.questions.length) {
    heading('Questions')
    for (const q of form.questions) {
      const a = record.answers[q.id] || {}
      room(34)
      write(q.text, { bold: true, gap: 0 })
      write(answerText(q, a), { gap: 8 })
    }
  }
  if (form.statements.length) {
    heading('Initialed statements')
    for (const s of form.statements) {
      room(30)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10)
      doc.setTextColor(0)
      doc.text(record.initials[s.id] || '', left, y)
      write(s.text, { indent: 48, gap: 8 })
    }
  }

  heading('Signature')
  write(form.closing)
  if (form.esign) write(form.esign, { color: 80 })
  if (signatureDataUrl) {
    room(100)
    const { width: w, height: h } = doc.getImageProperties(signatureDataUrl)
    const scale = Math.min(230 / w, 84 / h)
    doc.addImage(signatureDataUrl, 'PNG', left, y, w * scale, h * scale, undefined, 'FAST')
    y += h * scale + 16
  }
  write(record.signature_name, { bold: true, gap: 0 })
  write(`Signed ${new Date(record.signed_at).toLocaleString()}`)
  if (record.id_checked_at) write(`ID checked by ${record.id_checked_by}, ${new Date(record.id_checked_at).toLocaleString()}`)
  write(`Record ${record.id} · form version ${record.form_version}`, { size: 8, color: 130 })

  const safe = `${record.first_name}-${record.last_name}`.replace(/[^\p{L}\p{N}-]+/gu, '-')
  doc.save(`consent-${safe}-${new Date(record.signed_at).toLocaleDateString('en-CA')}.pdf`)
}

export function answerText(q, a) {
  if (q.type === 'text') return a?.value || 'Not answered'
  if (a?.value === 'yes') return `Yes: ${a.detail}`
  return a?.value === 'no' ? 'No' : 'Not answered'
}

// yyyy-mm-dd without a timezone shift
export function formatDate(d) {
  const [y, m, day] = String(d).slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, day).toLocaleDateString()
}

export function formatPhone(p) {
  return /^\d{10}$/.test(p || '') ? `(${p.slice(0, 3)}) ${p.slice(3, 6)}-${p.slice(6)}` : p
}
