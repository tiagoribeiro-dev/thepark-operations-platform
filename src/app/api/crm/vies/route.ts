import { NextResponse } from 'next/server'
import Booking from '@/models/crm/Booking'
import Cliente from '@/models/crm/Cliente'
import Empresa from '@/models/crm/Empresa'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'

export const dynamic = 'force-dynamic'

const CAMPOS = ['nome', 'morada', 'codigoPostal', 'cidade', 'email'] as const
type Achado = Record<(typeof CAMPOS)[number], string>

/** Nome e morada de uma empresa no VIES (União Europeia); null se não está lá. */
async function noVies(pais: string, nif: string) {
  const r = await fetch(`https://ec.europa.eu/taxation_customs/vies/rest-api/ms/${pais}/vat/${nif}`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) })
  const j = await r.json()
  if (j.userError && !['VALID', 'INVALID'].includes(j.userError)) throw new Error(`VIES: ${j.userError}`)
  if (j.isValid !== true) return null
  const limpo = (v: unknown) => (typeof v === 'string' && v !== '---' ? v.trim() : '')
  const linhas = limpo(j.address).split(/\n+/).map(x => x.trim()).filter(Boolean)
  // Em Portugal a última linha é "4450-001 MATOSINHOS"
  const cp = linhas.length > 1 ? /^(\d{4}-\d{3})\s+(.+)$/.exec(linhas[linhas.length - 1]) : null
  return { nome: limpo(j.name), morada: (cp ? linhas.slice(0, -1) : linhas).join(', '), codigoPostal: cp?.[1] ?? '', cidade: cp?.[2] ?? '' }
}

// GET ?pais=PT&nif=123456789 -> { achados }: de quem é o NIF. Primeiro o que já temos (empresas, contas, reservas); se faltar a morada, o VIES.
export async function GET(req: Request) {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const p = new URL(req.url).searchParams
  const pais = (p.get('pais') ?? 'PT').toUpperCase().replace('GR', 'EL')
  const escrito = (p.get('nif') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  const nif = escrito.startsWith(pais) ? escrito.slice(pais.length) : escrito
  if (!/^[A-Z]{2}$/.test(pais) || !/^[A-Z0-9]{2,14}$/.test(nif)) return NextResponse.json({ error: 'invalido' }, { status: 400 })

  const achados: Achado[] = []
  // O mesmo nome só aparece uma vez, com o que se souber de cada lado
  const juntar = (x: any) => {
    const novo = Object.fromEntries(CAMPOS.map(k => [k, x?.[k] ?? ''])) as Achado
    const igual = achados.find(a => a.nome.toLowerCase() === novo.nome.toLowerCase())
    if (igual) CAMPOS.forEach(k => { igual[k] ||= novo[k] })
    else if (novo.nome) achados.push(novo)
  }
  try {
    await ligarBD()
    const mesmo = [nif, pais + nif]
    const [empresas, contas, reservas] = await Promise.all([
      Empresa.find({ nif: { $in: mesmo } }).limit(5).lean<any[]>(),
      Cliente.find({ $or: [{ nif: { $in: mesmo } }, { 'empresa.nif': { $in: mesmo } }] }).limit(5).lean<any[]>(),
      Booking.find({ 'empresa.nif': { $in: mesmo } }).sort({ createdAt: -1 }).limit(5).select('empresa').lean<any[]>(),
    ])
    empresas.forEach(juntar)
    contas.forEach(c => juntar(mesmo.includes(c.nif) ? { ...c, nome: [c.nome, c.apelido].filter(Boolean).join(' ') } : c.empresa))
    reservas.forEach(b => juntar(b.empresa))
    if (!achados.some(a => a.morada)) juntar(await noVies(pais, nif))
  } catch (e) {
    console.error('Erro a procurar o NIF:', e)
    if (!achados.length) return NextResponse.json({ error: 'indisponivel' }, { status: 502 })
  }
  return NextResponse.json({ achados })
}
