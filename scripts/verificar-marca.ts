// npx tsx scripts/verificar-marca.ts — todos os emails levam o logótipo e o rodapé dos modelos (uma vez só)
import assert from 'node:assert/strict'
import { comMarca, textoComMarca, textoParaHtml, tituloDoAssunto, LOGO_EMAIL } from '../src/lib/crm/templates'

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
// O título grande vem do assunto; uma resposta, um modelo já com logótipo ou um email com <h1> não levam outro
for (const [assunto, titulo] of [
  ['Pré-reserva no The Park: 16/01/2027, 15:00–17:00 [ENQ-000001]', 'Pré-reserva no The Park'], ['Recebemos o teu pedido - The Park VR Porto [ENQ-000001]', 'Recebemos o teu pedido'],
  ['Proposta de team building | The Park VR Porto', 'Proposta de team building'], ['Pré-reserva aceite: Ana Silva, 16/01/2027, 15:00', 'Pré-reserva aceite: Ana Silva'],
  ['Como correu a tua visita ao The Park?', 'Como correu a tua visita ao The Park?'], ['Re: Orçamento [ENQ-000001]', ''],
]) assert.equal(tituloDoAssunto(assunto), titulo)
assert(comMarca('<p>x</p>', 'A <b>').includes('>A &lt;b&gt;</h1>') && !comMarca('<p>x</p>').includes('<h1'))
assert(!comMarca(modelo, 'A').includes('<h1') && comMarca('<h1>Bom dia!</h1>', 'A').split('<h1').length === 2)
// Texto simples: parágrafos, tabela com os dados, lista e links; o que o cliente escreve nunca vira código
const x = textoParaHtml('Olá <b>,\n\nDia: 16/01/2027\nHora: 15:00\n\nO que reservaste:\n- 4x A\n- 1x B\nTotal: 90,00 €\nEstá tudo pago.\n\nVê em https://thepark.pt/a?b=1&c=2.\nAté breve,\nAna')
assert(x.includes('Olá &lt;b&gt;,</div>') && x.split('<tr>').length === 3 && x.split('<li>').length === 3 && x.includes('>O que reservaste:</strong>'))
assert(x.includes('Total: 90,00 €<br>Está tudo pago.') && x.includes('href="https://thepark.pt/a?b=1&amp;c=2"') && x.includes('</a>.<br>Até breve,<br>Ana</div>'))
console.log('ok')
