import { NextResponse } from 'next/server'
import CodigoPromo from '@/models/crm/CodigoPromo'
import { ligarBD } from '@/lib/ligarBD'
import { chaveCerta } from '@/lib/crm/segredo'
import { codigoNaoServe, usosDosCodigos, opcoesCodigos, type Motivo } from '@/lib/crm/codigos'
import { CATALOGO_SITE, OFERTAS_SITE, PRODUTOS_WOO, tipoDaOferta } from '@/lib/crm/catalogoSite'

export const dynamic = 'force-dynamic'

const DIA = /^\d{4}-\d{2}-\d{2}$/
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/
// O que o cliente lê no carrinho quando o código não serve
const MOTIVOS: Record<Motivo, string> = {
  prazo: 'Este código já não é válido.',
  esgotado: 'Este código já foi usado as vezes todas.',
  dia: 'Este código não vale para o dia escolhido.',
  hora: 'Este código não vale para a hora escolhida.',
  onde: 'Este código só pode ser usado na receção.',
}
// Tipo de reserva da oferta -> categoria dos Products (as categorias que o código escolhe)
const CATEGORIA: Record<string, string> = { experience: 'experience', kids_party: 'party', teambuilding: 'teambuilding', school: 'school', room_rental: 'room' }

// GET ?codigo=X&data=AAAA-MM-DD&hora=HH:MM -> o código de desconto do Office, para o site o usar como cupão (o plugin The Park CRM).
// motivo = porque não serve para esta visita (o site mostra-o). ofertas/produtos = onde se aplica (null = em tudo menos cartões presente).
export async function GET(req: Request) {
  if (!chaveCerta(req.headers.get('x-thepark-secret'), process.env.WORDPRESS_WEBHOOK_SECRET)) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }
  const p = new URL(req.url).searchParams
  const codigo = (p.get('codigo') ?? '').trim().toUpperCase().slice(0, 30)
  const [hoje, agora] = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Lisbon' }).split(' ')
  const data = DIA.test(p.get('data') ?? '') ? p.get('data')! : hoje
  const hora = HORA.test(p.get('hora') ?? '') ? p.get('hora')! : agora.slice(0, 5)
  if (!codigo) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  try {
    await ligarBD()
    const c: any = await CodigoPromo.findOne({ codigo }).lean()
    if (!c) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    const usos = (await usosDosCodigos([codigo]))[codigo] ?? 0
    // Desligado na página Códigos: nenhum código do Office vale no site
    const desligado = (await opcoesCodigos())?.site === false
    const motivo = codigoNaoServe(c, { hoje, data, hora, usos, onde: 'site' })
    const cats: string[] = c.categorias ?? []
    const daOferta = (o: string) => CATEGORIA[tipoDaOferta(o, 1).tipo]
    return NextResponse.json({
      codigo: c.codigo, emPercentagem: c.emPercentagem, valor: c.valor, maxDescontoCentimos: c.maxDescontoCentimos ?? null,
      motivo: desligado ? 'Os códigos de desconto não estão disponíveis de momento.' : motivo ? MOTIVOS[motivo] : null,
      ofertas: cats.length ? [...Object.keys(OFERTAS_SITE), 'visitas-estudo', 'eventos'].filter(o => cats.includes(daOferta(o))) : null,
      produtos: cats.length ? Object.entries(PRODUTOS_WOO).filter(([, cod]) => cats.includes(CATALOGO_SITE.find(i => i.codigo === cod)?.categoria ?? '')).map(([id]) => Number(id)) : null,
    })
  } catch (e) {
    console.error('Erro no código para o site:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
