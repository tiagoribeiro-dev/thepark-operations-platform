// Verifica como um pedido do Facebook vira lead: npx tsx scripts/verificar-meta.ts
import assert from 'node:assert/strict'
import { dataEscrita, leadDoPedido, type PedidoMeta } from '../src/lib/crm/meta'
import { validarEnquiry } from '../src/lib/crm/enquiries'

const em = '2026-12-20'
for (const [texto, certo] of [
  ['02-01-2027', '2027-01-02'], ['16/1/2027', '2027-01-16'], ['26/12', '2026-12-26'], ['12-12', '2027-12-12'],
  ['13 de janeiro', '2027-01-13'], ['9 janeiro', '2027-01-09'], ['6. de Abril', '2027-04-06'], ['21 dezembro', '2026-12-21'], ['1 de março de 2027', '2027-03-01'],
  ['Data flexível', ''], ['Próximo mês', ''], ['Daqui a 2-3 meses', ''], ['45/12', ''], ['', ''],
]) assert.equal(dataEscrita(texto, em), certo, texto)

const pedido = (campos: Record<string, string>, created_time = '2026-12-20T23:30:00+0000'): PedidoMeta =>
  ({ id: '1', created_time, field_data: Object.entries(campos).map(([name, v]) => ({ name, values: [v] })) })
// Como a Meta manda: perguntas e respostas de escolha com "_" no lugar dos espaços
const festa = leadDoPedido(pedido({
  'qual_o_tipo_de_evento_ou_atividade_que_pretendes_organizar?': 'festa_de_aniversário', 'qual_é_o_número_de_participantes?': 'Até 10',
  'qual_a_data_pretendida?': '9 janeiro', 'qual_é_o_horário_pretendido?': '16h', email: 'ana_silva@exemplo.pt', full_name: 'Ana Maria Silva', phone_number: '+351351912345678',
}), 'Formulário 15.06')
assert.deepEqual([festa.nome, festa.apelido, festa.email, festa.telefone, festa.tipoEvento, festa.tipoCliente, festa.origem], ['Ana', 'Maria Silva', 'ana_silva@exemplo.pt', '+351912345678', 'kids_party', 'B2C', 'meta'])
assert.deepEqual([festa.pessoas, festa.dataPretendida, festa.horaPretendida, festa.dataPrimeiroContacto], [10, '2027-01-09', '16:00', '2026-12-20'])
assert.match(festa.comentario, /organizar\?: festa de aniversário\n/)
assert.match(festa.comentario, /email: ana_silva@exemplo\.pt/)
assert.ok(validarEnquiry(festa).dados)

const tipo = (t: string) => leadDoPedido(pedido({ 'qual_o_tipo_de_evento_ou_atividade_que_pretendes_organizar?': t, full_name: 'Rui' }), 'F').tipoEvento
assert.deepEqual(['Team Building', 'Atividade para Amigos/Família', 'Outro', 'Festas_de_Aniversário'].map(tipo), ['teambuilding', 'experience', 'other', 'kids_party'])
// Formulários sem a pergunta do tipo: o das empresas e o dos aniversários
const empresa = leadDoPedido(pedido({ 'qual_é_o_objetivo_principal_do_evento_da_tua_empresa?': 'outro', 'qual_é_o_número_de_participantes?': '20-50', 'qual_é_o_horário_pretendido?': '4:00', full_name: 'Rui', email: 'mal escrito', phone_number: '+351912345678' }), 'Natal')
assert.deepEqual([empresa.tipoEvento, empresa.tipoCliente, empresa.pessoas, empresa.horaPretendida, empresa.email], ['teambuilding', 'B2B', 0, '', ''])
assert.ok(validarEnquiry(empresa).dados, 'um email mal escrito não faz perder o pedido')
assert.equal(leadDoPedido(pedido({ 'para_quem_é_a_festa_de_aniversário?': 'criança', 'em_que_dia_pretendes_celebrar?': '26/12', full_name: 'Rui' }), 'A').dataPretendida, '2026-12-26')
assert.equal(leadDoPedido(pedido({ 'para_quem_é_a_festa_de_aniversário?': 'criança', full_name: 'Rui' }), 'A').tipoEvento, 'kids_party')
console.log('Pedidos do Facebook: tudo certo')
process.exit()
