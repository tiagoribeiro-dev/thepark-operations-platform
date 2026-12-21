import { randomBytes } from 'crypto'
import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Enquiry from '@/models/crm/Enquiry'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { registarHistorico, quem } from '@/lib/crm/historico'
import { podeMexerNaLead } from '@/lib/crm/acessoLeads'
import { mudancaDeFase, tituloEnquiry } from '@/lib/crm/enquiries'
import { ocupacao } from '@/lib/crm/disponibilidade'
import { enviarPreReserva, origemDoSite } from '@/lib/crm/preReserva'
import { arrumar, campoLivre, duracao, hhmm, lerCampos, minutos, preReservaNoCaminho, verHora } from '@/lib/crm/campos'
import { linhasDosItens } from '@/lib/crm/linhas'
import { totais } from '@/lib/crm/precos'

export const dynamic = 'force-dynamic'

type Ctx = { params: { id: string } }
const DATA = /^\d{4}-\d{2}-\d{2}$/
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/
const MAX_DIAS = 60

const resumo = (b: any) => (b ? `${b.data} ${b.hora}${b.minutos ? `–${hhmm(minutos(b.hora) + b.minutos)}` : ''}${b.campos?.length ? ` · campos ${b.campos.join(', ')}` : ''} · ${b.pessoas}p${b.linhas?.length ? ` · ${b.linhas.length} produtos, ${(totais(b).bruto / 100).toFixed(2)} €` : ''} · até ${new Date(b.ate).toLocaleString('pt-PT', { timeZone: 'Europe/Lisbon' })}` : null)
// Para ver se os produtos mudaram (e o cliente tem de confirmar outra vez)
const assinatura = (linhas: any[] = []) => JSON.stringify(linhas.map(l => [String(l.produto), l.quantidade, l.precoCentimos, l.descontoCentimos]))

// POST { data, hora, minutos, campos, pessoas, dias, itens, email, forcar } -> pré-reserva: bloqueia os campos durante "dias" e passa a lead a Slot blocked.
// itens = [{ produtoId, quantidade, descontoCentimos }]: o que o cliente vê com preços na página do botão do email.
// email = mandar ao cliente o email com o botão para aceitar. Devolve { ok, email: 'enviado' | 'falhou' | '' }.
// minutos = quanto tempo ficam ocupados (0 = 45 min por ronda); campos = quais (vazio = os que estiverem livres).
// Repetir muda a hora ou o prazo. 409 'fechado' se as horas estão fechadas; 409 'pre_reserva' se já há outra pré-reserva nessas horas; 409 'ocupado' se os campos não estão livres ou o grupo não cabe de uma vez (nestes dois, forcar = bloquear na mesma).
export async function POST(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  const b = await req.json().catch(() => null)
  const pessoas = Math.round(Number(b?.pessoas))
  const dias = Number(b?.dias)
  const dura = Number(b?.minutos ?? 0)
  if (!DATA.test(b?.data) || !HORA.test(b?.hora) || !(pessoas >= 1 && pessoas <= 10000) || !(dias > 0 && dias <= MAX_DIAS) || !(dura >= 0 && dura <= 720 && dura % 15 === 0)) {
    return NextResponse.json({ error: 'invalido' }, { status: 400 })
  }
  try {
    await ligarBD()
    const antes: any = await Enquiry.findById(params.id).lean()
    if (!antes || !(await podeMexerNaLead(sessao, params.id))) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    if (antes.booking) return NextResponse.json({ error: 'ja_reservada' }, { status: 409 })

    const doDia = (await ocupacao(b.data, b.data, params.id))[b.data] ?? []
    const campos = lerCampos(b.campos)
    const outra = preReservaNoCaminho(doDia, { hora: b.hora, pessoas, minutos: dura || undefined, campos })
    if (outra && (outra.fechado || b.forcar !== true)) return NextResponse.json({ error: outra.fechado ? 'fechado' : 'pre_reserva', nome: outra.nome }, { status: 409 })
    const { rondas, livres } = verHora(doDia, b.hora, pessoas, dura || undefined)
    const blocos = arrumar(doDia)
    const cabe = campos.length ? campos.every(c => campoLivre(blocos, c - 1, minutos(b.hora), duracao({ hora: b.hora, pessoas, minutos: dura, campos }))) : rondas === 1
    if (!cabe && b.forcar !== true) return NextResponse.json({ error: 'ocupado', livres }, { status: 409 })

    const autor = quem(sessao)
    const lidas = b.itens?.length ? await linhasDosItens(b.itens, autor) : []
    if (!lidas) return NextResponse.json({ error: 'invalido' }, { status: 400 })
    const linhas = lidas.map(({ produto, nome, quantidade, precoCentimos, taxaIva, descontoCentimos }) => ({ produto, nome, quantidade, precoCentimos, taxaIva, descontoCentimos }))
    // Mudar o dia, a hora, as pessoas ou os produtos obriga o cliente a confirmar outra vez; mudar só o prazo não
    const ja = antes.bloqueio
    const aceiteEm = ja && ja.data === b.data && ja.hora === b.hora && (ja.minutos ?? 0) === dura && ja.pessoas === pessoas && assinatura(ja.linhas) === assinatura(linhas) ? ja.aceiteEm : undefined
    const bloqueio = { token: ja?.token ?? randomBytes(16).toString('hex'), dias, ...(aceiteEm ? { aceiteEm } : {}), data: b.data, hora: b.hora, ...(dura ? { minutos: dura } : {}), ...(campos.length ? { campos } : {}), pessoas, ...(linhas.length ? { linhas } : {}), ate: new Date(Date.now() + dias * 86_400_000), utilizador: autor }
    const fase = mudancaDeFase(antes, 'slots_blocked')
    const novo = { dataPretendida: b.data, horaPretendida: b.hora, pessoas }
    await Enquiry.updateOne(
      { _id: params.id },
      { $set: { ...novo, ...fase, bloqueio, motivoPerda: '', motivoPerdaTexto: '', titulo: tituloEnquiry({ ...antes, ...novo }), ultimoMovimento: new Date() } },
    )
    await registarHistorico('enquiry', params.id, 'alterado', autor, [
      ...('fase' in fase ? [{ campo: 'fase', de: antes.fase, para: 'slots_blocked' }] : []),
      { campo: 'bloqueio', de: resumo(antes.bloqueio), para: resumo(bloqueio) },
    ])
    const email = b.email === true && antes.email
      ? await enviarPreReserva({ ...antes, ...novo, bloqueio }, autor, origemDoSite(req)).then(() => 'enviado', e => {
          console.error('Pré-reserva feita, mas o email não foi enviado:', e?.message ?? e)
          return 'falhou'
        })
      : ''
    return NextResponse.json({ ok: true, email })
  } catch (e) {
    console.error('Erro na pré-reserva:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// DELETE -> liberta as horas já (a fase não muda)
export async function DELETE(_req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  try {
    await ligarBD()
    if (!(await podeMexerNaLead(sessao, params.id))) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    const antes: any = await Enquiry.findOneAndUpdate({ _id: params.id }, { $unset: { bloqueio: 1 }, $set: { ultimoMovimento: new Date() } }).lean()
    if (!antes) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    if (antes.bloqueio) await registarHistorico('enquiry', params.id, 'alterado', quem(sessao), [{ campo: 'bloqueio', de: resumo(antes.bloqueio), para: null }])
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao libertar a pré-reserva:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
