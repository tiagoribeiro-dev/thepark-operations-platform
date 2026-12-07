// Verificação do que se manda à IA dos relatórios: npx tsx scripts/verificar-relatorios.ts
import assert from 'node:assert'
import { paraIA } from '../src/lib/crm/relatorios'
import { lerFiltros } from '../src/lib/crm/dadosDashboards'

// Cêntimos passam a euros; contagens e taxas ficam
assert.deepStrictEqual(JSON.parse(paraIA({ resumo: { n: 3, valor: 22550, conversao: 1 / 3, ticket: null }, antes: { n: 2 }, vendas: { n: 1, valor: 400, antes: 250 }, meses: [{ mes: '2026-12', vendas: 1234 }] })),
  { resumo: { n: 3, valor: 225.5, conversao: 0.3333, ticket: null }, antes: { n: 2 }, vendas: { n: 1, valor: 4, antes: 2.5 }, meses: [{ mes: '2026-12', vendas: 12.34 }] })

const filtros = (x: Record<string, unknown>) => lerFiltros(nome => x[nome])
assert.equal(filtros({ de: '2026-12-10', ate: '2026-12-01' }), null)
assert.equal(filtros({ de: '2026-13-01', ate: '2026-13-31' }), null)
assert.equal(filtros({ de: { $gt: '' }, ate: '2026-12-01' }), null)
assert.equal(filtros({ de: '2020-01-01', ate: '2026-12-01' }), null)
assert.deepStrictEqual(filtros({ de: '2026-12-01', ate: '2026-12-31', tipoCliente: '', origem: 'meta', tipo: 'inventado' }),
  { de: '2026-12-01', ate: '2026-12-31', tipoCliente: undefined, origem: 'meta', tipo: undefined, responsavel: undefined })
console.log('ok')
