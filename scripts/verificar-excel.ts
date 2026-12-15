// Verificação dos ficheiros Excel: npx tsx scripts/verificar-excel.ts (não usa a base de dados)
import assert from 'node:assert'
import * as XLSX from 'xlsx'
import { dia, dinheiro, doEcra, fazerFolha, lerTudo, percentagem } from '../src/lib/excel'

// O que está no ecrã passa a número, escrito como o site o escreve
const pt = (n: number, o?: Intl.NumberFormatOptions) => n.toLocaleString('pt-PT', o)
const euro = { style: 'currency', currency: 'EUR' } as const
assert.equal(doEcra('12'), 12)
assert.equal(doEcra(pt(1234.5)), 1234.5)
assert.equal(doEcra(pt(1234567)), 1234567)
assert.deepEqual(doEcra(pt(803.84, euro)), dinheiro(80384))
assert.deepEqual(doEcra(pt(-12345.6, euro)), dinheiro(-1234560))
assert.deepEqual(doEcra('7,5%'), percentagem(7.5))
assert.equal(doEcra('—'), null)
assert.equal(doEcra('·'), 0)
for (const texto of ['912 345 678', '007', '3 dias', 'BKN-0000000019', '15/12/2026', '1.234', '']) assert.equal(doEcra(texto), texto)
assert.equal(doEcra(`12\n${pt(345, euro)}`), `12 · ${pt(345, euro)}`) // duas linhas na célula: nunca juntar os dois números

// Escrever o ficheiro e voltar a lê-lo
const livro = XLSX.utils.book_new()
XLSX.utils.book_append_sheet(livro, fazerFolha(XLSX, [['Nome', 'Dia', 'Valor', 'Nota'], ['=1+1', '2026-12-15', dinheiro(80384), ''], ['Ana', '2026-13-45', null, undefined]]), 'Teste')
const f = XLSX.read(XLSX.write(livro, { type: 'buffer', bookType: 'xlsx' })).Sheets.Teste
assert.equal(f.A2.t, 's') // um nome a começar por "=" é texto, nunca uma fórmula
assert.equal(f.A2.f, undefined)
assert.deepEqual(XLSX.SSF.parse_date_code(f.B2.v).d, 15)
assert.equal(f.B2.w, '15/12/2026')
assert.equal(f.B3.v, '2026-13-45') // não é uma data: fica o que lá estava
assert.equal(f.C2.v, 803.84)
assert.equal(f.D2, undefined) // vazio mesmo, para o filtro "(Em branco)"
assert.equal(f['!autofilter']?.ref, 'A1:D3')
assert.equal(dia('2026-12-15T23:30:00Z'), '2026-12-15')
assert.equal(dia('2026-07-15T23:30:00Z'), '2026-07-16') // hora de Lisboa no verão
assert.equal(dia(undefined), '')

// Lê todas as páginas, e dá erro em vez de entregar um ficheiro a meio
async function main() {
  const pedidos: string[] = []
  global.fetch = (async (u: string) => {
    pedidos.push(u)
    const pagina = Number(new URL(u, 'http://x').searchParams.get('pagina'))
    return u.startsWith('/mau') && pagina === 2 ? new Response('', { status: 500 }) : Response.json({ linhas: [pagina * 10, pagina * 10 + 1], paginas: 3 })
  }) as typeof fetch
  assert.deepEqual(await lerTudo('/bom?q=a', 'linhas'), [10, 11, 20, 21, 30, 31])
  assert.equal(pedidos[0], '/bom?q=a&por=1000&pagina=1')
  await assert.rejects(lerTudo('/mau?q=a', 'linhas'))
  console.log('Excel: tudo certo')
}
main()
