// Confirma o Manual: ids únicos, imagens todas lá (com a medida certa e nenhuma a mais), botões Ajuda e procura.
// npx tsx scripts/verificar-manual.ts            confirma
// npx tsx scripts/verificar-manual.ts --medidas  escreve imagens.json a partir de public/manual (depois de trocar imagens)
import assert from 'node:assert'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { CAPITULOS, procurar } from '../src/app/manual/capitulos'
import { ajudaDaPagina } from '../src/lib/ajuda'

const PASTA = 'public/manual/', MEDIDAS = 'src/app/manual/imagens.json'

/** Largura e altura de um webp (com perdas: VP8; com transparência: VP8X) */
function medida(f: string): [number, number] {
  const b = readFileSync(f), tipo = b.toString('ascii', 12, 16)
  if (tipo === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]
  assert.equal(tipo, 'VP8X', `${f}: tipo de webp desconhecido`)
  return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1]
}

const naPasta = Object.fromEntries(readdirSync(PASTA).sort().map(f => [f.replace(/\.webp$/, ''), medida(PASTA + f)]))
if (process.argv.includes('--medidas')) {
  writeFileSync(MEDIDAS, `{\n${Object.entries(naPasta).map(([n, m]) => `  "${n}": [${m.join(', ')}]`).join(',\n')}\n}\n`)
}

const temas = CAPITULOS.flatMap(c => c.temas)
const ids = [...CAPITULOS.map(c => c.id), ...temas.map(t => t.id)]
assert.equal(new Set(ids).size, ids.length, 'há ids repetidos')

const usadas = temas.flatMap(t => (t.imagens ?? []).map(([nome]) => nome))
assert.deepEqual(Array.from(new Set(usadas)).sort(), Object.keys(naPasta).sort(), 'as imagens do texto e as da pasta não são as mesmas')
assert.deepEqual(JSON.parse(readFileSync(MEDIDAS, 'utf8')), naPasta, 'imagens.json desatualizado: correr com --medidas')

for (const p of ['/bookings', '/bookings/new', '/bookings/sell', '/bookings/calendar', '/bookings/list', '/bookings/codes', '/bookings/gift-cards', '/bookings/commissions', '/bookings/products', '/bookings/slots', '/bookings/caixa', '/bookings/abc', '/crm', '/crm/leads', '/crm/leads/new', '/crm/leads/abc']) {
  assert(ids.includes(ajudaDaPagina(p)), `Ajuda de ${p} aponta para ${ajudaDaPagina(p)}, que não existe`)
}

const primeiro = (q: string) => procurar(CAPITULOS, q)[0]?.tema.id
assert.equal(primeiro('fatura'), 'vender-fatura')
assert.equal(primeiro('fechar caixa'), 'vender-caixa')
assert.equal(primeiro('CANCELAR'), 'reserva-cancelar')
assert.equal(primeiro('comissoes'), 'comissoes-ver')
assert.equal(primeiro('calcular tempo'), 'reserva-tempo')
assert.equal(primeiro('gerir reservas'), 'reserva-tempo') // o nome antigo do quadrado
assert.equal(primeiro('horario'), primeiro('horário'))
assert.equal(procurar(CAPITULOS, 'xyzxyz').length, 0)

// Com as regras novas ligadas (página Códigos), os temas trocam de texto e a procura continua a dar com eles
const novos = CAPITULOS.map(c => ({ ...c, temas: c.temas.map(t => ({ ...t, ...t.novo })) }))
assert.equal(procurar(novos, 'cancelar')[0].tema.id, 'reserva-cancelar')
assert(!/nem damos vouchers/.test(JSON.stringify(novos.map(c => c.temas.map(({ novo: _, ...t }) => t)))), 'há uma regra antiga por trocar')

const texto = JSON.stringify(CAPITULOS)
assert(!/\bjog(o|os|ar|ador|adores)\b|encomenda/i.test(texto), 'diz jogo ou encomenda')
assert.equal((texto.match(/\*\*/g) ?? []).length % 2, 0, 'há um ** por fechar')

console.log(`OK: ${CAPITULOS.length} capítulos, ${temas.length} temas, ${usadas.length} imagens`)
