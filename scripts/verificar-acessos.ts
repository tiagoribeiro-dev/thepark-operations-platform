// Verificação dos acessos: npx tsx scripts/verificar-acessos.ts (não liga à base de dados)
import assert from 'node:assert'
import { readdirSync, readFileSync } from 'node:fs'
import { podeVer } from '../src/lib/permissoes'
import { doAgendador } from '../src/lib/crm/segredo'

// O Marketing tem o CRM mas não as reservas: não pode chegar às vendas, aos pagamentos, às faturas nem à caixa
assert(podeVer('marketing', [], 'crm') && !podeVer('marketing', ['crm', 'marketing'], 'bookings'))

// As únicas rotas abertas a quem só tem o CRM: as que uma lead usa (horas livres, pré-reserva, NIF e escolher produtos).
// Uma rota nova das reservas fica só com 'bookings'; se uma lead precisar dela, junta-se aqui.
const DAS_LEADS = ['codigos/usar', 'comissao', 'disponibilidade', 'faturacao', 'pre-reservas', 'produtos', 'produtos/stock', 'vies']
const rotas = readdirSync('src/app/api', { recursive: true }).map(f => String(f).replace(/\\/g, '/')).filter(f => f.endsWith('route.ts'))
const ler = (f: string) => readFileSync(`src/app/api/${f}`, 'utf8')
const abertas = rotas.filter(f => /\[\s*'(bookings|crm)',\s*'(bookings|crm)'\s*\]/.test(ler(f)))
assert.deepEqual(abertas.sort(), DAS_LEADS.map(r => `crm/${r}/route.ts`))
for (const f of rotas.filter(f => /^crm\/(bookings|vendas|caixa|cartoes)\//.test(f))) assert(!/exigir\w+\(\[?'crm'/.test(ler(f)), f)

// A Gestão Financeira (vendas, despesas, IVA) é só dos admins: todas as funções de todas as rotas
const financas = rotas.filter(f => f.startsWith('crm/financas/')).map(ler)
assert(financas.length === 2 && financas.every(s => s.match(/export async function (GET|POST|PATCH|DELETE)/g)!.length === s.match(/= await exigirAdmin\(\)\r?\n  if \(erro\) return erro/g)?.length))
assert(/financeira.*!== 'admin'\) return NextResponse\.redirect/.test(readFileSync('src/middleware.ts', 'utf8')))

// Tarefas automáticas: sem a chave configurada ou com a errada, não correm
const pedido = (chave?: string) => new Request('https://exemplo.pt', { headers: chave ? { authorization: chave } : {} })
delete process.env.CRON_SECRET
for (const x of [undefined, 'Bearer undefined', 'Bearer ']) assert(!doAgendador(pedido(x)), String(x))
process.env.CRON_SECRET = 'segredo-de-teste'
for (const x of [undefined, 'segredo-de-teste', 'Bearer outro', 'Bearer ']) assert(!doAgendador(pedido(x)), String(x))
assert(doAgendador(pedido('Bearer segredo-de-teste')))
const tarefas = Object.values<{ path: string }>(JSON.parse(readFileSync('vercel.json', 'utf8')).schedules)
for (const { path } of tarefas) assert(/export async function POST\([^)]*\) \{\s*if \(!doAgendador\(req\)\) return/.test(ler(`${path.replace('/api/', '')}/route.ts`)), path)
console.log('ok')
