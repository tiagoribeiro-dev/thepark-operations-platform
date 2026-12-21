// npx tsx scripts/verificar-desconto.ts — o parágrafo do desconto no email da reserva por concluir
import assert from 'node:assert/strict'
import { comDesconto, aoCalhas } from '../src/lib/crm/codigos'

const D = 'Use o código VOLTA-ABC.'
// Com {{desconto}} no modelo: fica ali
assert.equal(comDesconto('Olá\n\n{{desconto}}\n\n{{botao}}', D), `Olá\n\n${D}\n\n{{botao}}`)
// Sem {{desconto}}: antes do botão
assert.equal(comDesconto('Olá\n\n{{botao}}\n\nAté breve', D), `Olá\n\n${D}\n\n{{botao}}\n\nAté breve`)
// Sem botão nem {{desconto}}: no fim
assert.equal(comDesconto('Olá', D), `Olá\n\n${D}`)
// Sem desconto: o {{desconto}} desaparece sem deixar linhas a mais
assert.equal(comDesconto('Olá\n\n{{desconto}}\n\n{{botao}}', ''), 'Olá\n\n{{botao}}')
assert.equal(comDesconto('Olá\n\n{{botao}}', ''), 'Olá\n\n{{botao}}')
// Códigos sem letras que se confundem
assert.match(aoCalhas(6), /^[A-HJ-NP-Z2-9]{6}$/)
console.log('ok')
