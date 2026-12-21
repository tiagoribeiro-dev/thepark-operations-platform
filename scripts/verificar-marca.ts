// npx tsx scripts/verificar-marca.ts — todos os emails levam o logótipo e o rodapé dos modelos (uma vez só)
import assert from 'node:assert/strict'
import { comMarca, textoComMarca, LOGO_EMAIL } from '../src/lib/crm/templates'

const h = comMarca('<p>Olá Ana,</p><p>Obrigado!</p>')
assert(h.indexOf(LOGO_EMAIL) < h.indexOf('Olá Ana'), 'o logótipo vem antes do texto')
for (const s of ['Rua D. João I, 316', '4450-162 Matosinhos', '+351 922 219 649', 'mailto:porto@thepark.pt', 'https://thepark.pt', 'instagram.com/theparkvr_porto', 'facebook.com', 'linkedin.com/company/the-park-vr-porto', 'Google Maps'])
  assert(h.includes(s), s)
assert(h.indexOf('Obrigado!') < h.indexOf('Rua D. João I'), 'o rodapé vem depois do texto')
assert(!h.includes('theparkplayground'), 'o site é o novo')
assert.equal(comMarca(h), h, 'não repete')
// Um modelo do Salesforce já com logótipo e rodapé fica igual
const modelo = '<img src="https://office.thepark.pt/email/logo-the-park.png"><p>Olá</p><p>Rua D. João I, 316 · Matosinhos</p>'
assert.equal(comMarca(modelo), modelo)
// Só com rodapé: põe só o logótipo; só com logótipo: põe só o rodapé
assert.equal(comMarca('<p>Rua D. João I, 316</p>').split(LOGO_EMAIL).length, 2)
assert.equal(comMarca(`<img src="${LOGO_EMAIL}"><p>x</p>`).split(LOGO_EMAIL).length, 2)
assert(comMarca(`<img src="${LOGO_EMAIL}"><p>x</p>`).includes('Rua D. João I'))
// O texto simples também leva o rodapé (uma vez)
const t = textoComMarca('Olá Ana,\n\nAté breve')
assert(t.startsWith('Olá Ana,\n\nAté breve\n\n--\nThe Park VR Porto') && t.includes('Rua D. João I, 316') && t.includes('https://thepark.pt'))
assert.equal(textoComMarca(t), t)
console.log('ok')
