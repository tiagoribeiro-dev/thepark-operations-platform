import { NextResponse } from 'next/server'
import Reservation from '@/models/Reservation'
import Cliente from '@/models/crm/Cliente'
import { ligarBD } from '@/lib/ligarBD'
import { exigirGestorCrm } from '@/lib/permissoesServidor'
import { diaLisboa, somarDias, dozeMeses } from '@/lib/crm/estatisticas'

export const dynamic = 'force-dynamic'

const POR_PAGINA = 50
const FAIXAS = [0, 8, 13, 18, 25, 35, 50]

type Grupo = { id: string; nome: string; dia: string; hora: string; tipo: string; esperadas: number; pessoas: { nome: string; email: string; telefone: string; nascimento: string; cidade: string }[] }
type Pessoa = { chave: string; nome: string; email: string; telefone: string; nascimento: string; cidade: string; visitas: Set<string>; primeira: string; ultima: string; tipo: string }

const arrumar = (v: unknown) => String(v ?? '').trim()
const titulo = (v: string) => v.toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase())

/** "insta", "Tik Tok"... escritos à mão pela equipa -> o mesmo nome */
function fonte(v: string) {
  const s = v.toLowerCase().replace(/\s/g, '')
  if (s.includes('tiktok')) return 'TikTok'
  if (s.includes('insta')) return 'Instagram'
  if (s.includes('google')) return 'Google'
  if (s.includes('face')) return 'Facebook'
  if (s.includes('amigo') || s.includes('fam')) return 'Amigos ou família'
  return titulo(v)
}

const ordenar = (m: Map<string, number>, max = 10) => Array.from(m, ([nome, valor]) => ({ nome, valor })).sort((a, b) => b.valor - a.valor).slice(0, max)
const mais = (m: Map<string, number>, k: string) => { if (k) m.set(k, (m.get(k) ?? 0) + 1) }

// GET ?dias=30 (0 = sempre)&q=&pagina=&por=50&vista=pessoas&ordem=visitas -> os grupos que vieram (quem marcou e as pessoas que trouxe)
// ou, com vista=pessoas, quem fez check-in sem pessoas repetidas (uma por email); e os números
export async function GET(req: Request) {
  const { erro } = await exigirGestorCrm()
  if (erro) return erro
  const p = new URL(req.url).searchParams
  const dias = Math.max(0, Math.min(3650, parseInt(p.get('dias') ?? '0') || 0))
  const q = arrumar(p.get('q')).toLowerCase().slice(0, 100)
  const porPessoa = p.get('vista') === 'pessoas'
  const pagina = Math.max(1, parseInt(p.get('pagina') ?? '1') || 1)
  const por = Math.max(1, Math.min(1000, parseInt(p.get('por') ?? '') || POR_PAGINA))
  const hoje = diaLisboa(new Date())
  const desde = dias ? somarDias(hoje, 1 - dias) : ''
  try {
    await ligarBD()
    const reservas = await Reservation.find({ $or: [{ 'clients.0': { $exists: true } }, { marketingSource: { $gt: '' } }] })
      .select('date datetime startTime eventType customerName people adults children marketingSource clients').lean<any[]>()

    const pessoas = new Map<string, Pessoa>()
    const grupos: Grupo[] = []
    const fontes = new Map<string, number>()
    const trouxe = new Map<string, Set<string>>()
    const meses = new Map(dozeMeses(hoje).map(m => [m, 0]))
    let checkins = 0, comCheckin = 0
    for (const r of reservas) {
      const dia = arrumar(r.date || r.datetime).slice(0, 10)
      const noPeriodo = dia >= desde
      if (noPeriodo && r.marketingSource) mais(fontes, fonte(arrumar(r.marketingSource)))
      const presentes = new Set<string>()
      const doGrupo: Grupo['pessoas'] = [] // aqui contam todas, mesmo as que usaram o mesmo email (pais e filhos)
      for (const c of r.clients ?? []) {
        const email = arrumar(c.email).toLowerCase()
        const nome = titulo([arrumar(c.firstName), arrumar(c.lastName)].filter(Boolean).join(' '))
        const chave = email || `${nome}|${arrumar(c.phone)}`
        if (!nome) continue
        presentes.add(chave)
        if (!doGrupo.some(x => x.nome === nome && x.email === email)) doGrupo.push({ nome, email, telefone: arrumar(c.phone), nascimento: arrumar(c.dob), cidade: titulo(arrumar(c.city)) })
        const quando = dia || diaLisboa(c.checkInTime ?? Date.now())
        const x = pessoas.get(chave) ?? { chave, nome, email, telefone: '', nascimento: '', cidade: '', visitas: new Set<string>(), primeira: quando, ultima: '', tipo: '' }
        x.visitas.add(String(r._id))
        if (quando < x.primeira) x.primeira = quando
        if (quando >= x.ultima) Object.assign(x, { ultima: quando, tipo: r.eventType ?? '', nome, telefone: arrumar(c.phone) || x.telefone, nascimento: arrumar(c.dob) || x.nascimento, cidade: titulo(arrumar(c.city)) || x.cidade })
        pessoas.set(chave, x)
      }
      if (!presentes.size) continue
      if (meses.has(dia.slice(0, 7))) meses.set(dia.slice(0, 7), meses.get(dia.slice(0, 7))! + presentes.size)
      if (!noPeriodo) continue
      checkins += presentes.size
      comCheckin++
      const quem = titulo(arrumar(r.customerName))
      grupos.push({ id: String(r._id), nome: quem || doGrupo[0].nome, dia, hora: r.startTime || arrumar(r.datetime).slice(11, 16), tipo: r.eventType ?? '', esperadas: r.people || (r.adults ?? 0) + (r.children ?? 0), pessoas: doGrupo })
      if (quem) trouxe.set(quem, new Set([...Array.from(trouxe.get(quem) ?? []), ...Array.from(presentes)]))
    }

    const doPeriodo = Array.from(pessoas.values()).filter(x => x.ultima >= desde)
    const cidades = new Map<string, number>()
    const idades = FAIXAS.map((de, i) => ({ nome: FAIXAS[i + 1] ? `${de}–${FAIXAS[i + 1] - 1}` : `${de}+`, de, valor: 0 }))
    for (const x of doPeriodo) {
      if (!/^n[aã]o informado$/i.test(x.cidade)) mais(cidades, x.cidade)
      const idade = Math.floor((Date.parse(x.ultima) - Date.parse(x.nascimento)) / 31_557_600_000)
      if (idade >= 0 && idade < 120) idades.filter(f => idade >= f.de).pop()!.valor++
    }

    const bate = (...textos: string[]) => !q || q.split(/\s+/).every(s => textos.join(' ').toLowerCase().includes(s))
    const lista = doPeriodo.filter(x => bate(x.nome, x.email, x.telefone))
      .sort((a, b) => (p.get('ordem') === 'visitas' ? b.visitas.size - a.visitas.size : 0) || b.ultima.localeCompare(a.ultima))
    const listaGrupos = grupos.filter(g => bate(g.nome, ...g.pessoas.flatMap(x => [x.nome, x.email, x.telefone])))
      .sort((a, b) => `${b.dia} ${b.hora}`.localeCompare(`${a.dia} ${a.hora}`))
    const daPagina = <T,>(l: T[]) => l.slice((pagina - 1) * por, pagina * por)
    const pessoasDaPagina = porPessoa ? daPagina(lista) : []
    const gruposDaPagina = porPessoa ? [] : daPagina(listaGrupos)
    const total = porPessoa ? lista.length : listaGrupos.length
    const contas = await Cliente.find({ email: { $in: [...pessoasDaPagina, ...gruposDaPagina.flatMap(g => g.pessoas)].map(x => x.email).filter(Boolean) } }).select('email').lean<any[]>()
    const conta = new Map(contas.map(c => [c.email, String(c._id)]))

    return NextResponse.json({
      numeros: {
        pessoas: doPeriodo.length, checkins, novas: doPeriodo.filter(x => x.primeira >= desde).length,
        voltaram: doPeriodo.filter(x => x.visitas.size > 1).length, porReserva: comCheckin ? checkins / comCheckin : null,
      },
      cidades: ordenar(cidades), fontes: ordenar(fontes), idades: idades.map(({ nome, valor }) => ({ nome, valor })),
      trouxe: ordenar(new Map(Array.from(trouxe, ([k, s]) => [k, s.size]))),
      meses: Array.from(meses, ([mes, n]) => ({ mes, n })),
      grupos: gruposDaPagina.map(g => ({ ...g, pessoas: g.pessoas.map(x => ({ ...x, conta: conta.get(x.email) ?? '' })) })),
      pessoas: pessoasDaPagina.map(({ visitas, ...x }) => ({ ...x, visitas: visitas.size, conta: conta.get(x.email) ?? '' })),
      total, pagina, paginas: Math.max(1, Math.ceil(total / por)),
    })
  } catch (e) {
    console.error('Erro no check-in do CRM:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
