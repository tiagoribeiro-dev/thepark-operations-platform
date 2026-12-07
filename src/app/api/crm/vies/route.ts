import { NextResponse } from 'next/server'
import { exigirQuadrado } from '@/lib/permissoesServidor'

export const dynamic = 'force-dynamic'

// GET ?pais=PT&nif=123456789 -> confirma o NIF de uma empresa no VIES (União Europeia) e traz o nome e a morada
export async function GET(req: Request) {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const p = new URL(req.url).searchParams
  const pais = (p.get('pais') ?? 'PT').toUpperCase().replace('GR', 'EL')
  const nif = (p.get('nif') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(new RegExp(`^${pais}`), '')
  if (!/^[A-Z]{2}$/.test(pais) || !/^[A-Z0-9]{2,14}$/.test(nif)) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  try {
    const r = await fetch(`https://ec.europa.eu/taxation_customs/vies/rest-api/ms/${pais}/vat/${nif}`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) })
    const j = await r.json()
    if (j.userError && !['VALID', 'INVALID'].includes(j.userError)) return NextResponse.json({ error: 'indisponivel' }, { status: 502 })
    const limpo = (v: unknown) => (typeof v === 'string' && v !== '---' ? v.trim() : '')
    const linhas = limpo(j.address).split(/\n+/).map(x => x.trim()).filter(Boolean)
    // Em Portugal a última linha é "4450-001 MATOSINHOS"
    const cp = linhas.length > 1 ? /^(\d{4}-\d{3})\s+(.+)$/.exec(linhas[linhas.length - 1]) : null
    return NextResponse.json({ valido: j.isValid === true, nome: limpo(j.name), morada: (cp ? linhas.slice(0, -1) : linhas).join(', '), codigoPostal: cp?.[1] ?? '', cidade: cp?.[2] ?? '' })
  } catch (e) {
    console.error('Erro no VIES:', e)
    return NextResponse.json({ error: 'indisponivel' }, { status: 502 })
  }
}
