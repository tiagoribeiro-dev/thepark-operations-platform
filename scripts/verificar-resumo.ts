// Verificação do Resumo da manhã: npx tsx scripts/verificar-resumo.ts (não usa a base de dados nem envia nada)
import assert from 'node:assert'
import { somarFaturado } from '../src/lib/crm/faturacao'
import { emailResumo, type Resumo } from '../src/lib/crm/resumoManha'

const doc = (number: string, amount_gross: string, status = 'N') => ({ number, amount_gross, status, date: '2026-12-22' })
// O recibo é da fatura FT (já contou), o orçamento não é dinheiro e a anulada não conta
assert.deepStrictEqual(somarFaturado([doc('FR 01P/1', '100.10'), doc('FT 01P/2', '50.00'), doc('RG 01P/3', '50.00'), doc('NC 01P/4', '20.05'), doc('OT 01P/5', '500'), doc('FR 01P/6', '999', 'A'), doc('NC 01P/7', '999', 'A')]), { n: 2, centimos: 13005 })
assert.deepStrictEqual(somarFaturado([]), { n: 0, centimos: 0 })

const r: Resumo = {
  hoje: '2027-01-01',
  grupos: [{ hora: '14:15', nome: '<b>Ana</b>', tipo: 'kids_party', pessoas: 15, emFalta: 8500, provisoria: false }, { hora: '16:00', nome: 'Rui', tipo: 'experience', pessoas: 1, emFalta: 0, provisoria: true }],
  amanha: { grupos: 1, pessoas: 4 },
  faturado: { ontem: { n: 1, centimos: 6750 }, mes: 1519863 },
  novos: { pedidos: 1, reservas: 2, centimos: 32000 },
  pedidos: Array.from({ length: 8 }, (_, i) => ({ nome: `Pedido ${i}`, tipo: 'other', dias: i })),
  porLer: 1,
  atrasos: [{ nome: '<i>Sara', numero: 'BKN-1', data: '2027-01-20', falta: 16667 }],
}
const e = emailResumo(r, 'https://office.thepark.pt')
assert.strictEqual(e.assunto, 'Hoje no The Park: 2 grupos, 16 pessoas')
for (const x of [e.html, e.texto].map(s => s.replace(/\u00a0/g, ' '))) for (const y of ['falta pagar 85,00 €', 'por confirmar', '1 fatura', '15 198,63 €', 'em dezembro', '2 reservas (320,00 €)', 'E mais 2.', '1 resposta de cliente por ler', 'há 1 dia', 'https://office.thepark.pt/crm']) assert(x.toLowerCase().includes(y.toLowerCase()), y)
assert(e.html.includes('&lt;b&gt;Ana') && !e.html.includes('<b>Ana'), 'o nome vem de formulários públicos')
assert(!/jogo|jogador|encomenda/i.test(e.texto))
assert(e.html.includes('Pagamentos em atraso: 1') && e.html.includes('&lt;i&gt;Sara') && /BKN-1 · 166,67/.test(e.texto))

const vazio = emailResumo({ ...r, grupos: [], amanha: { grupos: 0, pessoas: 0 }, faturado: null, pedidos: [], porLer: 0, atrasos: [] }, '')
assert.strictEqual(vazio.assunto, 'Hoje no The Park: sem grupos marcados')
assert(!/em atraso/i.test(vazio.html + vazio.texto))
assert(vazio.html.includes('Não foi possível ler as faturas') && !/>0,00\s€/.test(vazio.html)) // nunca dizer 0 € quando não se sabe
console.log('ok')
