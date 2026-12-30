'use client'
import Link from '@/app/components/LinkLista'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useParams, useRouter } from 'next/navigation'
import {
  TrashIcon, PencilSquareIcon, UserGroupIcon, BanknotesIcon, ExclamationCircleIcon, CheckCircleIcon, CheckBadgeIcon,
  CakeIcon, BriefcaseIcon, AcademicCapIcon, SparklesIcon, BuildingOffice2Icon, TicketIcon,
  ChatBubbleLeftEllipsisIcon, StarIcon, ShoppingBagIcon, MinusIcon, PlusIcon, QrCodeIcon,
} from '@heroicons/react/24/outline'
import { StarIcon as StarSolido } from '@heroicons/react/24/solid'
import { useSession } from 'next-auth/react'
import { useLanguage } from '@/context/LanguageContext'
import { eGestor, podeVer } from '@/lib/permissoes'
import { Confirmar, EscolherImpressora, METODOS, Partes, postJSON, emitirFatura, impressoraEscolhida, valorDasPartes, type Parte } from '../Loja'
import { imprimirJa } from '@/app/components/Impressora'
import ModalCheckin from '@/app/components/ModalCheckin'
import JuntarProdutos from './JuntarProdutos'
import EnviarDocumento, { type DocParaEnviar } from './EnviarDocumento'
import PainelConta, { CancelarReserva, ForaDoPrazo, UsarVoucher, type Regras } from './PainelConta'
import PainelEquipa, { PainelInquerito, type Inquerito, type Pessoa, type Contacto } from './PainelEquipa'
import { textoDivisao } from '@/lib/crm/responsaveis'
import PainelPacks from './PainelPacks'
import Codigos, { criarCodigos, type CartaoVisto } from '../Codigos'
import type { Packs } from '@/lib/crm/packs'
import Ocorrencias from '../Ocorrencias'
import FormBooking, { bookingVazia, eFesta, mensagemErroBooking, type ValoresBooking } from '../FormBooking'
import Voltar from '@/app/components/Voltar'
import { autores } from '@/lib/crm/autores'
import { eFatura, semEspacos } from '@/lib/crm/documentos'
import { emitidoEmVouchers, emVoucher as pagoComVoucher, precisaNif } from '@/lib/crm/regras'
import { nomePais } from '@/lib/crm/paises'
import { useTextosBooking, euros, corEstado, dataPT, horaFim, COR_TIPO, linhaAutores, type TextosBooking } from '../textos'

const ICONE: Record<string, typeof CakeIcon> = {
  experience: SparklesIcon, kids_party: CakeIcon, teambuilding: BriefcaseIcon,
  school: AcademicCapIcon, room_rental: BuildingOffice2Icon, other: TicketIcon,
}

type LinhaB = { _id: string; nome: string; quantidade: number; precoCentimos: number; taxaIva: number; descontoCentimos?: number; hora?: string; utilizador?: { nome?: string } }
type Pagamento = { _id: string; valorCentimos: number; metodo: string; data: string; nota?: string; fatura?: string; voucher?: string; emissao?: boolean; utilizador?: { nome?: string } }
type Mensagem = { _id: string; texto: string; tipo: 'equipa' | 'cliente' | 'sistema'; importante: boolean; data: string; utilizador?: { id?: string; nome?: string } }
type Encomenda = {
  id?: number; numero?: string; estado?: string; metodoPagamento?: string; totalCentimos?: number
  notaCliente?: string; criadaEm?: string; pagaEm?: string; oferta?: string
}
type Booking = ValoresBooking & {
  _id: string; numero: string; linhas: LinhaB[]; pagamentos: Pagamento[]; mensagens?: Mensagem[]; encomenda?: Encomenda
  cliente?: { _id: string; nome: string; apelido?: string }; enquiry?: { _id: string; numero: string }; reservaDe?: { _id: string; numero: string; nomeCliente: string }
  responsavel?: { nome?: string }; partilha?: { id: string; nome: string }[]; criadoPor?: { id?: string; nome?: string }; criouLead?: { id?: string; nome?: string }; dataCancelamento?: string; equipa?: Pessoa[]; contactos?: Contacto[]; inquerito?: Inquerito
  createdAt?: string; updatedAt?: string; referenciaExterna?: string
  barAbertoInicio?: string; barAbertoMinutos?: number; barAbertoPausa?: string; barAbertoFim?: string; barAbertoPausadoMs?: number
  bebidasPacks?: Parameters<typeof PainelPacks>[0]['bebidas']
  documentos?: string[] // nºs dos feitos no Cloudware e juntados à mão
}
type Fatura = { id?: number; modo: string; numero?: string; pagamentos?: string[]; totalCentimos?: number; data?: string; utilizador?: { nome?: string } }
type Checkin = { nome: string; hora: string | null; email: string; telefone: string; conta: string; grupo: number }
type Totais = { subtotal: number; desconto: number; bruto: number; liquido: number; iva: number; pago: number; emFalta: number; porTaxa: { taxa: number; base: number; iva: number }[] }
type Historico = { _id: string; acao: string; createdAt: string; utilizador?: { nome?: string }; alteracoes: { campo: string; de: unknown; para: unknown }[] }
type VendaLigada = { _id: string; numero: string; hora: string; descricao: string; vendedor: string; total: number; fatura: string }
type Presentes = { cartoes: CartaoVisto[]; porCriar: number } // cartões presente vendidos aqui: os códigos feitos e quantos faltam
type PorFaturar = { bruto: number; emFalta: number; linhas: string[] } // o que ainda não está em nenhuma fatura
type Participantes = { de: number; para: number; emFalta: number; sobram: number; semProdutos: boolean; campos: number; foraDoPrazo?: boolean; saldo?: number }
type Conta = { fatura: number; credito: number; recibo: number; erro: string } | null // conta-corrente: o que falta emitir, em cêntimos

const caixa = 'px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500'
const campo = `w-full ${caixa}`

export default function PaginaBooking() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const t = useTextosBooking()
  const eu = useSession().data?.user
  const contas = eGestor(eu?.role) && podeVer(eu?.role, eu?.permissions, 'crm')
  const { language } = useLanguage()
  const local = language === 'en' ? 'en-GB' : 'pt-PT'
  const [b, setB] = useState<Booking | null>(null)
  const [tot, setTot] = useState<Totais | null>(null)
  const [historico, setHistorico] = useState<Historico[]>([])
  const [faturas, setFaturas] = useState<Fatura[]>([])
  const [porFaturar, setPorFaturar] = useState<PorFaturar>({ bruto: 0, emFalta: 0, linhas: [] })
  const [conta, setConta] = useState<Conta>(null)
  const [regras, setRegras] = useState<Regras | null>(null)
  const [aCancelar, setACancelar] = useState(false)
  const [foraDoPrazo, setForaDoPrazo] = useState<null | { qual: 'prazo' | 'prazo_dia'; avancar: (extra: object) => void }>(null)
  const [mudanca, setMudanca] = useState<Participantes | null>(null) // o que aconteceu ao mudar o nº de pessoas
  const [semEspaco, setSemEspaco] = useState<null | { texto: string; sim: () => void }>(null) // hora sem campos livres ou com pré-reserva: guardar na mesma?
  const [checkins, setCheckins] = useState(0)
  const [tarefasAbertas, setTarefasAbertas] = useState(0)
  const [packs, setPacks] = useState<Packs>({})
  const [vendas, setVendas] = useState<VendaLigada[]>([])
  const [presentes, setPresentes] = useState<Presentes>({ cartoes: [], porCriar: 0 })
  const [listaCheckins, setListaCheckins] = useState<Checkin[]>([])
  const [checkin, setCheckin] = useState<{ id: string; fonte: string; notas: string } | null>(null)
  const [aFazerCheckin, setAFazerCheckin] = useState(false)
  const [estadoPagina, setEstadoPagina] = useState<'a_carregar' | 'ok' | 'nao_encontrada'>('a_carregar')
  const [aEditar, setAEditar] = useState(false)
  const [erro, setErro] = useState('')

  const carregar = useCallback(async () => {
    const r = await fetch(`/api/crm/bookings/${id}`)
    if (!r.ok) return setEstadoPagina('nao_encontrada')
    const j = await r.json()
    setB(j.booking)
    setTot(j.totais)
    setFaturas(j.faturas)
    setPorFaturar(j.porFaturar)
    setConta(j.conta)
    setRegras(j.regras)
    setHistorico(j.historico)
    setCheckins(j.checkins)
    setTarefasAbertas(j.tarefasAbertas ?? 0)
    setPacks(j.packs ?? {})
    setVendas(j.vendas)
    setPresentes({ cartoes: j.cartoes, porCriar: j.cartoesPorCriar })
    setListaCheckins(j.listaCheckins ?? [])
    setCheckin(j.checkin)
    setEstadoPagina('ok')
  }, [id])
  useEffect(() => { carregar() }, [carregar])

  if (estadoPagina === 'a_carregar') return <p className="text-center text-gray-400 py-10">{t.a_carregar}</p>
  if (estadoPagina === 'nao_encontrada' || !b || !tot || !regras) return <p className="text-center text-gray-500 py-10">{t.nao_encontrada}</p>

  const avisoLugar = (j: any, sim: () => void) => {
    if (!['sem_espaco', 'pre_reserva'].includes(j?.error)) return false
    setSemEspaco({ texto: j.error === 'sem_espaco' ? t.sem_espaco : t.k_bloqueada.replace('{n}', j.nome), sim })
    return true
  }
  const avisoPrazo = (j: any, avancar: (extra: object) => void) => {
    if (!['prazo', 'prazo_dia'].includes(j?.error)) return false
    setForaDoPrazo({ qual: j.error, avancar })
    return true
  }

  // extra = o que se respondeu aos avisos (guardar sem lugar, exceção às 48 horas...)
  const guardar = async (v: ValoresBooking, extra: object = {}): Promise<{ erro?: string }> => {
    const r = await fetch(`/api/crm/bookings/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...v, ...extra }) })
    const j = await r.json().catch(() => ({}))
    avisoLugar(j, () => { guardar(v, { ...extra, forcar: true }) })
    avisoPrazo(j, mais => { guardar(v, { ...extra, ...mais }) })
    if (!r.ok) return { erro: j.error ?? 'erro' }
    setAEditar(false)
    if (j.participantes) setMudanca(j.participantes)
    await carregar()
    return {}
  }

  const mudarPessoas = async (pessoas: number, extra: object = {}) => {
    setErro('')
    const r = await fetch(`/api/crm/bookings/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pessoas, ...extra }) }).catch(() => null)
    const j = await r?.json().catch(() => null)
    if (avisoLugar(j, () => { mudarPessoas(pessoas, { ...extra, forcar: true }) }) || avisoPrazo(j, mais => { mudarPessoas(pessoas, { ...extra, ...mais }) })) return
    if (r?.ok) setMudanca(j?.participantes ?? null)
    else setErro(mensagemErroBooking(t, j?.error))
    await carregar()
  }

  const mudarEstado = async (estado: string, forcar = false) => {
    setErro('')
    if (estado === 'cancelled' && regras.ligadas) return setACancelar(true)
    const r = await fetch(`/api/crm/bookings/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estado, ...(forcar ? { forcar } : {}) }) })
    const j = await r.json().catch(() => null)
    if (avisoLugar(j, () => { mudarEstado(estado, true) })) return
    if (!r.ok) setErro(mensagemErroBooking(t, j?.error))
    await carregar()
  }

  const apagar = async () => {
    if (!confirm(t.apagar_confirmar)) return
    const r = await fetch(`/api/crm/bookings/${id}`, { method: 'DELETE' })
    if (!r.ok) {
      const j = await r.json().catch(() => ({}))
      return setErro(r.status === 409 ? t.faturada : typeof j.error === 'string' && r.status === 403 ? j.error : t.erro)
    }
    router.push('/bookings')
  }

  // Free Try Out: tudo a 0 €, não há pagamento nem fatura para mostrar
  const gratis = b.linhas.length > 0 && b.linhas.every(l => !l.precoCentimos) && !b.pagamentos.length && !faturas.length && !b.documentos?.length
  const cor = COR_TIPO[b.tipo] ?? COR_TIPO.other
  const Icone = ICONE[b.tipo] ?? TicketIcon

  const valoresForm: ValoresBooking = {
    ...bookingVazia(),
    ...Object.fromEntries(Object.keys(bookingVazia()).map(k => [k, (b as any)[k] ?? (bookingVazia() as any)[k]])),
    festa: { ...bookingVazia().festa, ...b.festa },
    empresa: { ...bookingVazia().empresa, ...b.empresa },
  }

  return (
    <div className="space-y-4">
      {/* Cabeçalho: tipo, cliente, data e o essencial em cartões */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className={`h-2 ${cor.faixa}`} />
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start gap-4">
            <Voltar className="p-2 -ml-2 rounded-full text-gray-400 hover:text-park-700 hover:bg-park-50" />
            <span className={`h-14 w-14 rounded-2xl flex items-center justify-center shrink-0 ${cor.fundo} ${cor.texto}`}>
              <Icone className="h-7 w-7" />
            </span>
            <div className="mr-auto min-w-0">
              <p className={`text-sm font-medium ${cor.texto}`}>{t.tipos[b.tipo]} · <span className="text-gray-400">{b.numero}</span></p>
              <h1 className="text-2xl font-bold text-gray-900 break-words">{b.nomeCliente}</h1>
              <p className="text-gray-600 first-letter:uppercase">
                {new Date(`${b.data}T12:00:00`).toLocaleDateString(local, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                {' · '}<span className="font-semibold text-gray-900">{b.hora}{horaFim(b.hora, b.horas) ? ` – ${horaFim(b.hora, b.horas)}` : ''}</span>
              </p>
              {b.descricao && <p className="text-sm text-gray-500 mt-0.5">{b.descricao}</p>}
              <p className="text-sm text-gray-500 mt-0.5">{linhaAutores(t, autores(b))}</p>
            </div>
            {!aEditar && (
              <div className="flex items-center gap-2">
                <select
                  value={b.estado}
                  onChange={e => mudarEstado(e.target.value)}
                  className={`text-sm font-semibold rounded-full pl-3 pr-8 py-1.5 border-0 focus:ring-2 focus:ring-park-500 ${corEstado(b.estado)}`}
                  title={t.estado}
                >
                  {Object.entries(t.estados).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
                </select>
                {checkin && !['cancelled', 'no_show'].includes(b.estado) && (
                  <button onClick={() => setAFazerCheckin(true)} className="flex items-center gap-2 px-5 py-2.5 font-bold rounded-full bg-park-amarelo text-park-navy shadow hover:brightness-95">
                    <QrCodeIcon className="h-5 w-5" />
                    Check-in
                  </button>
                )}
                <Ocorrencias reserva={{ id: b._id, numero: b.numero, nome: b.nomeCliente }} />
                <button onClick={() => setAEditar(true)} className="flex items-center gap-1 px-3 py-1.5 text-sm rounded-full border border-gray-200 hover:bg-gray-50">
                  <PencilSquareIcon className="h-4 w-4" />
                  {t.editar}
                </button>
                <button onClick={apagar} className="p-2 rounded-full text-gray-300 hover:text-red-600 hover:bg-red-50" title={t.apagar}>
                  <TrashIcon className="h-5 w-5" />
                </button>
              </div>
            )}
          </div>
          {erro && <p className="mt-3 text-sm text-red-700">{erro}</p>}
          <dl className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-3">
            <NumeroPessoas key={b.pessoas} pessoas={b.pessoas || 0} aoGuardar={mudarPessoas} />
            {!gratis && <Destaque rotulo={t.bruto} valor={euros(tot.bruto)} icone={BanknotesIcon} />}
            {!gratis && b.estado === 'cancelled' && <Destaque rotulo={t.sec_financeiro} valor={t.r_estados[regras.conta.estado]} icone={BanknotesIcon} />}
            {!gratis && b.estado !== 'cancelled' && <Destaque rotulo={t.emFalta} valor={tot.emFalta > 0 ? euros(tot.emFalta) : t.pago_tudo} icone={tot.emFalta > 0 ? ExclamationCircleIcon : CheckCircleIcon} vermelho={tot.emFalta > 0} verde={tot.emFalta <= 0 && tot.bruto > 0} />}
            <Destaque rotulo={t.checkins} valor={`${checkins} / ${b.pessoas || 0}`} icone={CheckBadgeIcon} />
          </dl>
          {mudanca && <AvisoPessoas m={{ ...mudanca, emFalta: tot.emFalta }} conta={conta} aoFechar={() => setMudanca(null)} />}
          {checkin && aFazerCheckin && (
            <ModalCheckin
              id={checkin.id} nome={b.nomeCliente} quando={`${dataPT(b.data)} · ${b.hora}`} pessoas={b.pessoas || 0}
              inscritos={listaCheckins.map(c => c.nome || '—')} fonte={checkin.fonte} notas={checkin.notas}
              aoGuardar={(fonte, notas) => setCheckin({ ...checkin, fonte, notas })}
              aoFechar={() => { setAFazerCheckin(false); carregar() }}
            />
          )}
          {aCancelar && <CancelarReserva id={id} b={b} tot={tot} regras={regras} gestor={eGestor(eu?.role)} aoSair={() => setACancelar(false)} aoMudar={carregar} />}
          {foraDoPrazo && <ForaDoPrazo b={b} qual={foraDoPrazo.qual} gestor={eGestor(eu?.role)} aoSair={() => setForaDoPrazo(null)} aoAvancar={extra => { setForaDoPrazo(null); foraDoPrazo.avancar(extra) }} />}
          {semEspaco && <Confirmar texto={semEspaco.texto} aoNao={() => setSemEspaco(null)} aoSim={() => { setSemEspaco(null); semEspaco.sim() }} />}
        </div>
      </div>

      {aEditar ? (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 sm:p-7">
          <FormBooking inicial={valoresForm} aoGuardar={guardar} aoCancelar={() => setAEditar(false)} />
        </div>
      ) : (
        <>
        <PainelMensagens id={id} mensagens={b.mensagens ?? []} aoMudar={carregar} />
        {!['cancelled', 'no_show'].includes(b.estado) && <PainelPacks id={id} packs={packs} barEstado={{ inicio: b.barAbertoInicio, minutos: b.barAbertoMinutos, pausa: b.barAbertoPausa, fim: b.barAbertoFim, pausadoMs: b.barAbertoPausadoMs }} bebidas={b.bebidasPacks ?? []} aoMudar={carregar} />}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-4">
            {b.encomenda?.id ? <PainelEncomenda e={b.encomenda} /> : null}
            <Secao titulo={t.sec_detalhes}>
              <Grelha>
                <Item rotulo={t.nomeCliente} valor={b.nomeCliente} />
                <Item rotulo={t.cliente} valor={b.cliente && contas ? <Link href={`/crm/accounts/${b.cliente._id}`} className="text-park-700 hover:underline">{[b.cliente.nome, b.cliente.apelido].filter(Boolean).join(' ')}</Link> : ''} />
                <Item rotulo={t.emailCliente} valor={b.emailCliente} />
                <Item rotulo={t.telefoneCliente} valor={b.telefoneCliente} />
                <Item rotulo={t.tipoCliente} valor={b.tipoCliente} />
                <Item rotulo={t.origem} valor={t.origens[b.origem]} />
                <Item rotulo={t.data} valor={dataPT(b.data)} />
                <Item rotulo={t.hora} valor={b.hora} />
                <Item rotulo={t.horas} valor={String(b.horas)} />
                {b.campos?.length > 0 && <Item rotulo={t.camposJogo} valor={b.campos.join(', ')} />}
                <Item rotulo={t.pessoas} valor={String(b.pessoas)} />
                <Item rotulo={t.codigoPromocional} valor={b.codigoPromocional} />
                <Item rotulo={t.enquiry} valor={b.enquiry ? <Link href={`/crm/leads/${b.enquiry._id}`} className="text-park-700 hover:underline">{b.enquiry.numero}</Link> : ''} />
                {b.reservaDe && <Item rotulo={t.pa_da} valor={<Link href={`/bookings/${b.reservaDe._id}`} className="text-park-700 hover:underline">{b.reservaDe.numero} · {b.reservaDe.nomeCliente}</Link>} />}
                <Item rotulo={t.responsavel} valor={b.responsavel?.nome} />
                {divisao(b) && <Item rotulo={t.k_dividida} valor={divisao(b)} />}
                {b.estado === 'cancelled' && <Item rotulo={t.motivoCancelamento} valor={b.motivoCancelamento} />}
                <Item rotulo={t.descricao} valor={b.descricao} largo />
                <Item rotulo={t.notas} valor={b.notas} largo />
              </Grelha>
            </Secao>
            <PainelEquipa id={id} equipa={b.equipa ?? []} contactos={b.contactos ?? []} aoMudar={carregar} />
            {(b.inquerito?.enviadoEm || (b.emailCliente && !['sale', 'room_rental'].includes(b.tipo))) && <PainelInquerito id={id} inquerito={b.inquerito ?? {}} tarefasAbertas={tarefasAbertas} aoMudar={carregar} />}

            {(eFesta(b.tipo) || b.festa?.aniversariante) && (
              <Secao titulo={t.sec_festa}>
                <Grelha>
                  <Item rotulo={t.aniversariante} valor={b.festa?.aniversariante} />
                  <Item rotulo={t.idade} valor={b.festa?.idade ? String(b.festa.idade) : ''} />
                  <Item rotulo={t.horaChegada} valor={b.festa?.horaChegada} />
                  <Item rotulo={t.comida} valor={b.festa?.comida} />
                  <Item rotulo={t.dietas} valor={b.festa?.dietas} />
                  <Item rotulo={t.extras} valor={b.festa?.extras} />
                </Grelha>
              </Secao>
            )}

            {(b.tipoCliente === 'B2B' || b.empresa?.nome || b.empresa?.nif || b.empresa?.po) && (
              <Secao titulo={t.sec_empresa}>
                <Grelha>
                  <Item rotulo={t.empresaNome} valor={b.empresa?.nome} />
                  <Item rotulo={t.empresaEmail} valor={b.empresa?.email} />
                  <Item rotulo={t.empresaMorada} valor={[b.empresa?.morada, b.empresa?.codigoPostal, b.empresa?.cidade].filter(Boolean).join(', ')} largo />
                  <Item rotulo={t.k_pais} valor={nomePais(b.empresa?.pais, language)} />
                  <Item rotulo={t.empresaNif} valor={b.empresa?.nif} />
                  <Item rotulo={t.empresaPo} valor={b.empresa?.po} />
                </Grelha>
              </Secao>
            )}
          </div>

          <div className="space-y-4">
            <PainelProdutos id={id} b={b} vendas={vendas} presentes={presentes} emFalta={tot.emFalta} aoMudar={carregar} />
            {!gratis && <><PainelConta
              id={id} b={b} tot={tot} regras={regras} gestor={eGestor(eu?.role)} aoExcecao={() => setACancelar(true)} aoMudar={carregar}
              aMao={!!b.documentos?.some(eFatura) || b.pagamentos.some(p => p.fatura)}
            />
            <div id="pagamentos" className="scroll-mt-4"><PainelPagamentos conta={conta} id={id} b={b} emFalta={tot.emFalta} faturas={faturas} comVouchers={regras.ligadas} aoMudar={carregar} /></div>
            <PainelFatura id={id} b={b} tot={tot} faturas={faturas} resto={porFaturar} conta={conta} regras={regras} aoMudar={carregar} /></>}
            <Secao titulo={`${t.sec_checkins} (${listaCheckins.length} / ${b.pessoas || 0})`}>
              {listaCheckins.length === 0 ? (
                <p className="text-sm text-gray-400">{t.sem_checkins}</p>
              ) : (
                <ul className="divide-y divide-gray-100 text-sm">
                  {listaCheckins.map((c, i) => (
                    <li key={i} className="py-2 flex justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-gray-900">
                          {contas && c.conta ? <Link href={`/crm/accounts/${c.conta}`} className="text-park-700 hover:underline">{c.nome || '—'}</Link> : c.nome || '—'}
                          {c.grupo > 0 && <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-park-100 text-park-800">{t.grupo} {c.grupo}</span>}
                        </p>
                        {c.email && <p className="text-gray-500 break-all">{c.email}</p>}
                        {c.telefone && <p className="text-gray-500">{c.telefone}</p>}
                      </div>
                      <span className="text-gray-500 shrink-0">{c.hora ? new Date(c.hora).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' }) : ''}</span>
                    </li>
                  ))}
                </ul>
              )}
              {checkin && (b.pessoas || 0) > 1 && podeVer(eu?.role, eu?.permissions, 'checkin') && (
                <Link href={`/portal/checkin/grupos/${checkin.id}`} className="mt-3 inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-full border border-park-600 text-park-700 hover:bg-park-50">
                  <UserGroupIcon className="h-5 w-5" />{t.dividir_grupos}
                </Link>
              )}
            </Secao>
            <Secao titulo={t.sec_registo}>
              <Grelha>
                <Item rotulo={t.criada_em} valor={b.createdAt ? new Date(b.createdAt).toLocaleString('pt-PT') : ''} />
                <Item rotulo={t.criada_por} valor={b.criadoPor?.nome || t.origens[b.origem]} />
                <Item rotulo={t.alterada_em} valor={b.updatedAt ? new Date(b.updatedAt).toLocaleString('pt-PT') : ''} />
                {b.dataCancelamento && <Item rotulo={t.cancelada_em} valor={new Date(b.dataCancelamento).toLocaleString('pt-PT')} />}
              </Grelha>
            </Secao>
            <Secao titulo={t.sec_historico}>
              {historico.length === 0 ? (
                <p className="text-sm text-gray-400">{t.sem_historico}</p>
              ) : (
                <ul className="space-y-3 text-sm">
                  {historico.map(h => {
                    const u = h.utilizador?.nome || '—'
                    return (
                      <li key={h._id} className="border-l-2 border-park-200 pl-3">
                        <p className="text-xs text-gray-500">{new Date(h.createdAt).toLocaleString('pt-PT')}</p>
                        <p className="text-gray-800">{(h.acao === 'criado' ? t.hist_criou : h.acao === 'apagado' ? t.hist_apagou : t.hist_alterou).replace('{u}', u)}</p>
                        {h.alteracoes.map(a => (
                          <p key={a.campo} className="text-xs text-gray-600">
                            <span className="font-medium">{nomeCampo(t, a.campo)}:</span>{' '}
                            {a.de != null && a.de !== '' ? <>{mostrar(t, a.campo, a.de)} → </> : null}
                            {mostrar(t, a.campo, a.para)}
                          </p>
                        ))}
                      </li>
                    )
                  })}
                </ul>
              )}
            </Secao>
          </div>
        </div>
        </>
      )}
    </div>
  )
}

/** Por quem se divide a comissão do que quem fechou a reserva lá põe (ver vendasPagas) */
const divisao = (b: Booking) => textoDivisao(b.criouLead, b.partilha ?? (b.criadoPor?.id ? [{ id: b.criadoPor.id, nome: b.criadoPor.nome ?? '' }] : []))

function nomeCampo(t: TextosBooking, campo: string) {
  const extra: Record<string, string> = { cartao: t.categorias.gift_card, venda: t.v_titulo, produtos: t.sec_produtos, pagamento: t.sec_pagamentos, reembolso: t.reembolso, festa: t.sec_festa, empresa: t.sec_empresa, descontoCentimos: t.desconto, encomenda: t.sec_encomenda, ...t.r_campos }
  return extra[campo] ?? ((t as any)[campo] as string) ?? campo
}

function mostrar(t: TextosBooking, campo: string, v: unknown): string {
  if (v == null || v === '') return '—'
  if (campo === 'estado') return t.estados[String(v)] ?? String(v)
  if (campo === 'tipo') return t.tipos[String(v)] ?? String(v)
  if (campo === 'origem') return t.origens[String(v)] ?? String(v)
  if (campo === 'descontoCentimos') return euros(Number(v))
  if (Array.isArray(v)) return v.map(x => (x && typeof x === 'object' ? [x.nome, x.funcao, x.telefone, x.email].filter(Boolean).join(' ') : String(x))).join(', ') || '—'
  if (typeof v === 'object') return Object.values(v as object).filter(x => x != null && x !== '').join(', ') || '—'
  return String(v)
}

function Destaque({ rotulo, valor, icone: Icone, vermelho, verde }: { rotulo: string; valor: string; icone: typeof CakeIcon; vermelho?: boolean; verde?: boolean }) {
  const cor = vermelho ? 'bg-rose-50 text-rose-700' : verde ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-50 text-gray-900'
  return (
    <div className={`rounded-xl px-4 py-3 flex items-center gap-3 ${cor}`}>
      <Icone className="h-6 w-6 opacity-60 shrink-0" />
      <div className="min-w-0">
        <dt className="text-xs opacity-70">{rotulo}</dt>
        <dd className="text-lg font-bold truncate">{valor}</dd>
      </div>
    </div>
  )
}

/** Nº de pessoas com − e +; só grava quando se carrega em Guardar. */
function NumeroPessoas({ pessoas, aoGuardar }: { pessoas: number; aoGuardar: (n: number) => Promise<void> }) {
  const t = useTextosBooking()
  const [n, setN] = useState(pessoas)
  const [aGuardar, setAGuardar] = useState(false)
  const mudar = (v: number) => setN(Math.max(1, Math.min(500, v)))
  const redondo = 'h-7 w-7 sm:h-8 sm:w-8 shrink-0 rounded-full border-2 border-park-200 bg-white text-park-700 flex items-center justify-center hover:bg-park-50'
  return (
    <div className="rounded-xl px-4 py-3 flex items-center gap-3 bg-gray-50 text-gray-900">
      <UserGroupIcon className="hidden sm:block h-6 w-6 opacity-60 shrink-0" />
      <div className="min-w-0">
        <dt className="text-xs opacity-70">{t.pessoas}</dt>
        <dd className="flex flex-wrap items-center gap-1 sm:gap-2">
          <button type="button" onClick={() => mudar(n - 1)} aria-label="-1" className={redondo}><MinusIcon className="h-4 w-4" /></button>
          <input value={n} onChange={e => mudar(Number(e.target.value) || 1)} inputMode="numeric" aria-label={t.pessoas} className="w-10 sm:w-12 text-center text-lg font-bold bg-transparent focus:outline-none focus:ring-2 focus:ring-park-500 rounded" />
          <button type="button" onClick={() => mudar(n + 1)} aria-label="+1" className={redondo}><PlusIcon className="h-4 w-4" /></button>
          {n !== pessoas && (
            <button type="button" disabled={aGuardar} onClick={async () => { setAGuardar(true); await aoGuardar(n); setAGuardar(false) }} className="px-3 py-1 text-sm font-semibold rounded-full bg-park-600 text-white hover:bg-park-700 disabled:opacity-40">{t.guardar}</button>
          )}
        </dd>
      </div>
    </div>
  )
}

/** Depois de mudar o nº de pessoas: o que falta pagar, faturar ou acertar. */
function AvisoPessoas({ m, conta, aoFechar }: { m: Participantes; conta: Conta; aoFechar: () => void }) {
  const t = useTextosBooking()
  const frases = [
    t.part_mudou.replace('{a}', String(m.de)).replace('{n}', String(m.para)),
    m.foraDoPrazo ? t.part_prazo : m.saldo ? t.r_passar.replace('{v}', euros(m.saldo)) : conta ? (conta.credito > 0 ? t.part_conta : '') : m.emFalta > 0 ? t.part_falta.replace('{v}', euros(m.emFalta)) : m.emFalta < 0 ? t.part_a_mais.replace('{v}', euros(-m.emFalta)) : '',
    m.sobram > 0 && !m.foraDoPrazo ? t.part_sobram.replace('{n}', String(m.sobram)) : '',
    m.semProdutos && !m.foraDoPrazo ? t.part_sem : '',
    m.campos > 0 ? t.part_campos.replace('{n}', String(m.campos)) : '',
  ].filter(Boolean)
  return (
    <div role="status" className="mt-4 rounded-xl bg-park-50 border border-park-200 px-4 py-3 flex flex-wrap items-center gap-3 text-sm text-gray-800">
      <p className="flex-1 min-w-[14rem]"><b>{frases[0]}</b> {frases.slice(1).join(' ')}</p>
      {m.emFalta > 0 && <a href="#pagamentos" className="px-4 py-1.5 font-semibold rounded-full bg-park-600 text-white hover:bg-park-700">{t.registar}</a>}
      <button type="button" onClick={aoFechar} className="text-gray-500 hover:text-gray-800">OK</button>
    </div>
  )
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 sm:p-6">
      <h2 className="font-semibold text-gray-900 mb-4">{titulo}</h2>
      {children}
    </section>
  )
}

const Grelha = ({ children }: { children: React.ReactNode }) => <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">{children}</dl>

function Item({ rotulo, valor, largo }: { rotulo: string; valor?: React.ReactNode; largo?: boolean }) {
  return (
    <div className={`border-b border-gray-100 pb-1 ${largo ? 'sm:col-span-2' : ''}`}>
      <dt className="text-xs text-gray-500">{rotulo}</dt>
      <dd className="text-gray-900 whitespace-pre-wrap min-h-[1.25rem]">{valor || ''}</dd>
    </div>
  )
}

// Booking Products: lista + juntar produtos do catálogo
function PainelProdutos({ id, b, vendas, presentes, emFalta, aoMudar }: { id: string; b: Booking; vendas: VendaLigada[]; presentes: Presentes; emFalta: number; aoMudar: () => Promise<void> }) {
  const t = useTextosBooking()
  const eu = useSession().data?.user
  const [aJuntar, setAJuntar] = useState(false)
  const [aCriar, setACriar] = useState(false)
  const [erro, setErro] = useState('')

  const tirar = async (linha: string) => {
    const r = await fetch(`/api/crm/bookings/${id}/linhas?linha=${linha}`, { method: 'DELETE' })
    const j = await r.json().catch(() => null)
    setErro(r.ok ? '' : j?.error === 'cartao' ? t.gc_tem_codigo : r.status === 409 ? t.faturada : t.erro)
    await aoMudar()
  }

  const criarCodigo = async () => {
    setACriar(true)
    const r = await criarCodigos(id)
    setErro(r.erro === undefined ? '' : t.gc_erros[r.erro] ?? t.erro)
    await aoMudar()
    setACriar(false)
  }

  return (
    <Secao titulo={`${t.sec_produtos} (${b.linhas.length})`}>
      {b.linhas.length === 0 ? (
        <p className="text-sm text-gray-400 mb-3">{t.sem_produtos}</p>
      ) : (
        <table className="w-full text-sm mb-3">
          <thead className="text-left text-xs text-gray-500">
            <tr>
              <th className="py-1">{t.produto}</th>
              <th className="py-1">{t.hora}</th>
              <th className="py-1 text-right">{t.quantidade}</th>
              <th className="py-1 text-right">{t.preco}</th>
              <th className="py-1 text-right">Total</th>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {b.linhas.map(l => (
              <tr key={l._id}>
                <td className="py-1.5 text-gray-900">{l.nome} <span className="text-xs text-gray-400">({l.taxaIva}%){l.utilizador?.nome ? ` · ${l.utilizador.nome}` : ''}</span></td>
                <td className="py-1.5 text-gray-600">{l.hora}</td>
                <td className="py-1.5 text-right">{l.quantidade}</td>
                <td className="py-1.5 text-right">{euros(l.precoCentimos)}</td>
                <td className="py-1.5 text-right font-medium">
                  {euros(l.quantidade * l.precoCentimos - (l.descontoCentimos ?? 0))}
                  {!!l.descontoCentimos && <span className="block text-xs font-normal text-red-600">−{euros(l.descontoCentimos)}</span>}
                </td>
                <td className="py-1.5 text-right">
                  <button onClick={() => tirar(l._id)} className="text-xs text-gray-400 hover:text-red-600">{t.tirar}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {vendas.length > 0 && (
        <div className="mb-3 rounded-xl bg-park-50 px-3 py-2 text-sm">
          <p className="font-semibold text-gray-700">{t.k_vendas_pagas}</p>
          <ul className="divide-y divide-park-100">
            {vendas.map(v => (
              <li key={v._id} className="py-1.5 flex items-start gap-3">
                <span className="mr-auto text-gray-900">
                  {v.descricao}
                  <span className="block text-xs text-gray-500">{[v.hora, v.vendedor, v.fatura || t.k_sem_fatura].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="font-medium">{euros(v.total)}</span>
                <Link href={`/bookings/${v._id}`} className="text-park-700 hover:underline">{v.numero}</Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {presentes.cartoes.length > 0 && <div className="mb-3"><Codigos cartoes={presentes.cartoes} /></div>}
      {presentes.porCriar > 0 && b.estado !== 'cancelled' && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <span>{t.gc_falta.replace('{n}', String(presentes.porCriar))}{emFalta > 0 ? `. ${t.gc_erros.por_pagar}` : ''}</span>
          {emFalta <= 0 && <button type="button" onClick={criarCodigo} disabled={aCriar} className="px-4 py-2 font-semibold rounded-lg bg-park-600 text-white hover:bg-park-700 disabled:opacity-40">{aCriar ? t.gc_a_criar : t.gc_criar_codigo}</button>}
        </div>
      )}
      <button type="button" onClick={() => setAJuntar(true)} className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border-2 border-dashed border-park-300 text-park-800 font-semibold hover:bg-park-50">
        <PlusIcon className="h-5 w-5" />{t.juntar_produtos}
      </button>
      {aJuntar && <JuntarProdutos id={id} pessoas={b.pessoas} doSite={b.origem === 'website'} dividida={[...(b.partilha ?? []), b.criadoPor].some(p => p?.id === eu?.id) ? divisao(b) : ''} aoFechar={() => setAJuntar(false)} aoJuntar={aoMudar} />}
      {erro && <p className="mt-2 text-sm text-red-700">{erro}</p>}
    </Secao>
  )
}

// Booking Payments: lista + registar pagamento/reembolso
function PainelPagamentos({ id, b, emFalta, faturas, conta, comVouchers, aoMudar }: { id: string; b: Booking; emFalta: number; faturas: Fatura[]; conta: Conta; comVouchers: boolean; aoMudar: () => Promise<void> }) {
  const t = useTextosBooking()
  const [partes, setPartes] = useState<Parte[]>([{ metodo: 'card', valor: '' }])
  const [nota, setNota] = useState('')
  const [fatura, setFatura] = useState('')
  const [aConfirmar, setAConfirmar] = useState(false)
  const [reembolso, setReembolso] = useState(false)
  const [erro, setErro] = useState('')

  // Sem escrever o valor paga o que falta
  const total = reembolso ? 0 : Math.max(0, emFalta)
  const valores = valorDasPartes(partes, total)
  const soma = valores.reduce((s, v) => s + v, 0)
  const resumo = partes.map((p, i) => `${euros(valores[i])} (${t.metodos[p.metodo]})`).join(' + ')
  // Se fica tudo pago a fatura sai logo daqui (menos se houver pagamentos do site, vouchers ou já faturados à mão)
  // Em conta-corrente sai o recibo de qualquer pagamento (e a fatura do total, se ainda não saiu e houver NIF ou não for preciso)
  const sai = conta ? !reembolso && !conta.erro && soma <= emFalta && (!conta.fatura || !!b.empresa?.nif || !precisaNif(b, conta.fatura)) && partes.every(p => METODOS.includes(p.metodo)) : !reembolso && soma === emFalta && !b.pagamentos.some(p => p.fatura) && !b.documentos?.some(eFatura) && [...partes, ...b.pagamentos].every(p => METODOS.includes(p.metodo))
  const aMao = !reembolso && !sai // dá para escrever o nº de uma feita no Cloudware, para não se faturar a dobrar
  const pedir = () => {
    const falta = !valores.every(v => v > 0) ? t.k_valor_mal : ''
    setErro(falta)
    if (!falta) setAConfirmar(true)
  }

  const registar = async () => {
    setAConfirmar(false)
    const r = await postJSON(`/api/crm/bookings/${id}/pagamentos`, {
      partes: partes.map((p, i) => ({ metodo: p.metodo, valorCentimos: reembolso ? -valores[i] : valores[i] })), nota, fatura: aMao ? fatura : '',
    }).catch(() => null)
    if (!r?.ok) return setErro(t.erro)
    if (sai) {
      const f = await emitirFatura(id, { nif: b.empresa?.nif ?? '', nome: b.empresa?.nome || b.nomeCliente })
      setErro(f.erro !== undefined ? t.k_pago_sem_fatura.replace('{e}', f.erro || t.erro) : f.impressora ? '' : t.fat_impressora_off)
    }
    setPartes([{ metodo: 'card', valor: '' }])
    setNota('')
    setFatura('')
    setReembolso(false)
    await aoMudar()
  }

  const anular = async (pid: string) => {
    if (!confirm(t.anular_confirmar)) return
    const r = await fetch(`/api/crm/bookings/${id}/pagamentos?pagamento=${pid}`, { method: 'DELETE' })
    if (!r.ok) {
      const j = await r.json().catch(() => ({}))
      return setErro(r.status === 409 ? t.faturada : r.status === 403 && typeof j.error === 'string' ? j.error : t.erro)
    }
    await aoMudar()
  }

  return (
    <Secao titulo={`${t.sec_pagamentos} (${b.pagamentos.length})`}>
      {b.pagamentos.length === 0 ? (
        <p className="text-sm text-gray-400 mb-3">{t.sem_pagamentos}</p>
      ) : (
        <ul className="divide-y divide-gray-100 text-sm mb-3">
          {b.pagamentos.map(p => {
            const fatura = faturas.find(f => f.pagamentos?.includes(p._id))?.numero || p.fatura
            return (
            <li key={p._id} className="py-1.5 flex items-center gap-3">
              <span className={`font-medium w-24 text-right ${p.valorCentimos < 0 ? 'text-red-700' : 'text-gray-900'}`}>{euros(p.valorCentimos)}</span>
              <span className="text-gray-700">{p.emissao ? t.r_em_vouchers : t.metodos[p.metodo] ?? p.metodo}</span>
              <span className="text-xs text-gray-500 mr-auto">
                {new Date(p.data).toLocaleString('pt-PT')}{p.utilizador?.nome ? ` · ${t.recebido_por} ${p.utilizador.nome}` : ''}{fatura ? ` · ${t.fatura} ${fatura}` : ''}{p.voucher ? ` · ${p.voucher}` : ''}{p.nota ? ` · ${p.nota}` : ''}
              </span>
              {!p.emissao && <button onClick={() => anular(p._id)} className="text-xs text-gray-400 hover:text-red-600">{t.anular}</button>}
            </li>
            )
          })}
        </ul>
      )}
      <div className="space-y-3 text-sm">
        <Partes partes={partes} aoMudar={setPartes} total={total} metodos={Object.keys(t.metodos)} />
        {sai && soma > 0 && <EscolherImpressora />}
        <div className="flex flex-wrap gap-2 items-center">
          {aMao && <input value={fatura} onChange={e => setFatura(e.target.value)} maxLength={60} placeholder={t.k_fat_numero} aria-label={t.k_fat_numero} className={`${caixa} flex-1 min-w-[120px]`} />}
          <input value={nota} onChange={e => setNota(e.target.value)} maxLength={300} placeholder={t.nota} aria-label={t.nota} className={`${caixa} flex-1 min-w-[120px]`} />
          <button type="button" onClick={pedir} disabled={!(soma > 0)} className="px-4 py-1.5 font-semibold bg-park-600 text-white rounded-full hover:bg-park-700 disabled:opacity-40">{t.registar}{soma > 0 ? ` · ${euros(soma)}` : ''}</button>
        </div>
      </div>
      <label className="mt-2 flex items-center gap-2 text-xs text-gray-600">
        <input type="checkbox" checked={reembolso} onChange={e => setReembolso(e.target.checked)} className="h-4 w-4 accent-park-600" />
        {t.reembolso}
      </label>
      {aConfirmar && <Confirmar texto={`${reembolso ? `${t.reembolso}: ` : ''}${resumo}${sai ? `. ${!conta ? t.k_sai_fatura : conta.fatura ? t.k_sai_conta : t.k_sai_recibo}` : ''}`} aoNao={() => setAConfirmar(false)} aoSim={registar} />}
      {comVouchers && emFalta > 0 && !['cancelled', 'no_show'].includes(b.estado) && <UsarVoucher id={id} aoMudar={aoMudar} />}
      {erro && <p className="mt-2 text-sm text-red-700">{erro}</p>}
    </Secao>
  )
}

// Fatura no Cloudware
type DadosFatura = { modo: string; temCaixa: boolean; ligacoes: Record<string, number>; produtos: { id: number; nome: string; preco: string }[] }
function PainelFatura({ id, b, tot, faturas: todas, resto, conta, regras, aoMudar }: { id: string; b: Booking; tot: Totais; faturas: Fatura[]; resto: PorFaturar; conta: Conta; regras: Regras; aoMudar: () => Promise<void> }) {
  const t = useTextosBooking()
  const faturas = todas.filter(f => eFatura(f.numero ?? '')) // os recibos e as notas de crédito aparecem por baixo da fatura deles
  const [d, setD] = useState<DadosFatura | null>(null)
  const [ligacoes, setLigacoes] = useState<Record<string, number>>({})
  const [nif, setNif] = useState('')
  const [nome, setNome] = useState('')
  const [po, setPo] = useState('')
  const [aImprimir, setAImprimir] = useState<number>()
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const url = `/api/crm/bookings/${id}/fatura`
  const jaFaturado = faturas.reduce((s, f) => s + (f.totalCentimos ?? 0), 0)
  // Faturas feitas à mão no Cloudware: o nº escrito em cada pagamento (um pagamento em duas partes tem o mesmo nº)
  const aMao = new Map<string, number>()
  for (const p of b.pagamentos) if (p.fatura) aMao.set(p.fatura, (aMao.get(p.fatura) ?? 0) + p.valorCentimos)
  const tudoAMao = !faturas.length && aMao.size > 0 && b.pagamentos.every(p => p.fatura || p.valorCentimos < 0)
  const linhas = b.linhas.filter(l => l.precoCentimos > 0 && resto.linhas.includes(l._id))
  // Do Cloudware: cada fatura com os recibos e as notas de crédito que lhe pertencem
  const [docs, setDocs] = useState<DocReserva[]>([])
  const chaveDocs = [...faturas.map(f => f.id), ...Array.from(aMao.keys()), ...(b.documentos ?? [])].join()
  useEffect(() => {
    if (!chaveDocs) return setDocs([])
    fetch(`${url}?docs=1`).then(r => (r.ok ? r.json() : null)).then(j => j?.docs && setDocs(j.docs)).catch(() => {})
  }, [chaveDocs, url, b.updatedAt])
  // Um recibo ou uma nota que já aparece por baixo da fatura não se repete
  const porBaixo = (numero: string) => /^(RG|NC)/.test(semEspacos(numero)) && docs.some(d => eFatura(d.numero) && d.ligados.some(l => semEspacos(l.numero) === semEspacos(numero)))
  const doc = (numero?: string) => docs.find(d => semEspacos(d.numero) === semEspacos(numero ?? ''))
  // Os juntados à mão que ainda não aparecem noutro sítio do painel
  const jaVistos = new Set([...Array.from(aMao.keys()), ...faturas.map(f => f.numero ?? '')].map(semEspacos))
  const juntos = (b.documentos ?? []).filter(n => !jaVistos.has(semEspacos(n)))
  const [aEnviar, setAEnviar] = useState<DocParaEnviar | null>(null)
  const [enviado, setEnviado] = useState('')
  const enviarDoc = (d: DocParaEnviar) => { setEnviado(''); setAEnviar(d) }

  const tirar = async (numero: string) => {
    if (!confirm(t.doc_tirar_confirmar.replace('{d}', numero))) return
    setErro('')
    setOcupado(true)
    const r = await fetch(`/api/crm/bookings/${id}/documentos?${new URLSearchParams({ numero })}`, { method: 'DELETE' }).catch(() => null)
    if (r?.ok) await aoMudar()
    else setErro(t.erro)
    setOcupado(false)
  }
  const emVoucher = pagoComVoucher(b) // não vai à fatura
  // O que baixou a tempo e passou (ou vai passar) para voucher continua faturado aqui
  const paraVoucher = regras.conta.novas ? emitidoEmVouchers(b) + regras.conta.aHaver : 0

  // Vindo do New Booking com a fatura recusada: mostra porquê e abre logo o formulário
  useEffect(() => {
    const motivo = sessionStorage.getItem(`fatura-${id}`)
    if (!motivo) return
    sessionStorage.removeItem(`fatura-${id}`)
    abrir().then(() => setErro(t.fat_falhou.replace('{e}', motivo)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const abrir = async () => {
    setErro('')
    setOcupado(true)
    const r = await fetch(url).catch(() => null)
    const j = await r?.json().catch(() => null)
    setOcupado(false)
    if (!r?.ok || !j) return setErro(j?.error ?? t.erro)
    setD(j)
    setLigacoes(j.ligacoes)
    setNif(b.empresa?.nif ?? '')
    setPo(b.empresa?.po ?? '')
    setNome(b.empresa?.nome || b.nomeCliente)
  }

  // Conta-corrente: "fatura de 1000,00 €, recibo de 500,00 €"
  const aEmitir = !conta ? '' : [conta.fatura > 0 && t.cc_fatura.replace('{v}', euros(conta.fatura)), conta.credito > 0 && t.cc_credito.replace('{v}', euros(conta.credito)), conta.recibo > 0 && t.cc_recibo.replace('{v}', euros(conta.recibo))].filter(Boolean).join(', ')

  const emitir = async () => {
    if (conta ? !confirm(t.cc_confirmar.replace('{v}', aEmitir)) : !d || (d.modo === 'normal' && !confirm(t.fat_confirmar.replace('{v}', euros(resto.bruto))))) return
    setErro('')
    setOcupado(true)
    const f = await emitirFatura(id, { nif, nome, po, ligacoes })
    setOcupado(false)
    if (f.erro !== undefined) return setErro(f.erro || t.erro)
    if (!f.impressora) setErro(t.fat_impressora_off)
    setD(null)
    await aoMudar()
  }

  const imprimir = async (doc?: number) => {
    setErro('')
    setOcupado(true)
    const r = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ doc, impressora: impressoraEscolhida() }) }).catch(() => null)
    const j = await r?.json().catch(() => null)
    setOcupado(false)
    if (!r?.ok) return setErro(t.erro)
    if (!j?.impressora) return setErro(t.fat_impressora_off)
    imprimirJa()
    setAImprimir(doc)
    setTimeout(() => setAImprimir(undefined), 6000)
  }

  const botao = 'px-4 py-1.5 text-sm font-semibold bg-park-600 text-white rounded-full hover:bg-park-700 disabled:opacity-40'
  return (
    <Secao titulo={t.sec_fatura}>
      {Array.from(aMao).filter(([numero]) => !porBaixo(numero)).map(([numero, valor]) => (
        <div key={numero} className="mb-2 text-sm">
          <p className="flex flex-wrap items-center gap-3">
            <TipoDoc numero={doc(numero)?.numero ?? numero} />
            <span className="font-bold text-gray-900">{numero}</span>
            <span className="text-gray-700 mr-auto">{euros(valor)}</span>
            {doc(numero) && <AcoesDoc d={doc(numero)!} url={url} aoEnviar={enviarDoc} />}
          </p>
          <Ligados d={doc(numero)} url={url} aoEnviar={enviarDoc} />
        </div>
      ))}
      {faturas.map(f => (
        <div key={f.id} className="mb-3 text-sm">
          <p className="flex flex-wrap items-center gap-3">
            <TipoDoc numero={f.numero} />
            <span className="text-lg font-bold text-gray-900">{f.numero}</span>
            {f.modo !== 'normal' && <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold">{t.fat_etiqueta}</span>}
            <span className="text-gray-700 mr-auto">{euros(f.totalCentimos)}<PorPagar d={doc(f.numero)} /></span>
            <AcoesDoc d={{ id: f.id!, numero: f.numero ?? '', modo: f.modo }} url={url} aoEnviar={enviarDoc} />
            <button onClick={() => imprimir(f.id)} disabled={ocupado || aImprimir === f.id} className="px-4 py-2 rounded-full border font-semibold bg-white border-park-200 text-park-800 hover:border-park-500 disabled:opacity-50">{aImprimir === f.id ? t.fat_a_imprimir : t.fat_imprimir}</button>
          </p>
          <p className="text-xs text-gray-500">{f.data ? new Date(f.data).toLocaleString('pt-PT') : ''}{f.utilizador?.nome ? ` · ${t.faturado_por} ${f.utilizador.nome}` : ''}</p>
          <Ligados d={doc(f.numero)} url={url} aoEnviar={enviarDoc} />
        </div>
      ))}
      {juntos.map(numero => (
        <div key={numero} className="mb-2 text-sm">
          <p className="flex flex-wrap items-center gap-3">
            <TipoDoc numero={numero} />
            <span className={`font-bold text-gray-900 ${doc(numero)?.anulado ? 'line-through' : ''}`}>{numero}</span>
            {doc(numero)?.anulado && <span className="text-xs text-red-700">{t.doc_anulado}</span>}
            <span className="text-gray-700 mr-auto">{doc(numero) ? euros(Math.round(Number(doc(numero)!.total) * 100)) : ''}<PorPagar d={doc(numero)} /></span>
            {doc(numero) && <AcoesDoc d={doc(numero)!} url={url} aoEnviar={enviarDoc} />}
            <button onClick={() => tirar(numero)} disabled={ocupado} className="text-red-700 hover:underline disabled:opacity-50">{t.doc_tirar}</button>
          </p>
          <Ligados d={doc(numero)} url={url} aoEnviar={enviarDoc} />
        </div>
      ))}
      {enviado && <p role="status" className="mb-3 rounded-lg bg-park-50 text-park-800 px-3 py-2 text-sm">{enviado}</p>}
      {aEnviar && (
        <EnviarDocumento
          bookingId={id} d={aEnviar} daReserva={b.emailCliente} daFatura={b.empresa?.email} aoFechar={() => setAEnviar(null)}
          aoEnviar={para => { setEnviado(t.doc_enviado.replace('{d}', aEnviar.numero).replace('{e}', para)); setAEnviar(null); aoMudar() }}
        />
      )}
      {(faturas.length > 0 || d) && <div className="mb-3"><EscolherImpressora /></div>}
      {!conta && b.estado !== 'cancelled' && faturas.length > 0 && jaFaturado + resto.bruto !== tot.bruto - emVoucher + paraVoucher && <p className="mb-3 text-sm text-red-700">{t.fat_diferente}</p>}
      {conta?.erro ? (
        <p className="text-sm text-red-700">{conta.erro}</p>
      ) : conta && !d ? (
        aEmitir && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <p className="text-gray-700">{t.cc_falta}: <b className="text-gray-900">{aEmitir}</b>.</p>
            <button onClick={conta.fatura > 0 ? abrir : emitir} disabled={ocupado} className={botao}>{ocupado ? t.fat_a_emitir : t.cc_botao}</button>
          </div>
        )
      ) : tudoAMao ? (
        tot.emFalta > 0 && <p className="text-sm text-gray-500">{t.fat_falta.replace('{v}', euros(tot.emFalta))}</p>
      ) : !conta && faturas.length > 0 && resto.bruto <= 0 ? null : !conta && (resto.bruto <= 0 || resto.emFalta !== 0) ? (
        <p className="text-sm text-gray-500">{faturas.length > 0 ? t.fat_falta.replace('{v}', euros(resto.bruto)) : tot.bruto > 0 && emVoucher >= tot.bruto ? t.fat_voucher : t.fat_so_pago}</p>
      ) : !d ? (
        <button onClick={abrir} disabled={ocupado} className={botao}>{ocupado ? t.a_carregar : `${t.fat_botao} ${euros(resto.bruto)}`}</button>
      ) : (
        <div className="space-y-3 text-sm">
          {d.modo !== 'normal' && <p className="rounded-lg bg-amber-50 text-amber-800 px-3 py-2">{t.fat_teste}</p>}
          {!d.temCaixa && <p className="rounded-lg bg-rose-50 text-rose-700 px-3 py-2">{t.fat_sem_caixa}</p>}
          <div className="grid sm:grid-cols-2 gap-2">
            <label className="text-xs text-gray-500">{conta ? t.cc_nif : t.fat_nif}<input value={nif} onChange={e => setNif(e.target.value)} inputMode="numeric" maxLength={15} className={campo} /></label>
            <label className="text-xs text-gray-500">{t.fat_nome}<input value={nome} onChange={e => setNome(e.target.value)} maxLength={200} className={campo} /></label>
            <label className="text-xs text-gray-500 sm:col-span-2">{t.empresaPo}<input value={po} onChange={e => setPo(e.target.value)} maxLength={50} className={campo} /></label>
          </div>
          <p className="text-xs text-gray-500">{t.fat_ligar}</p>
          {linhas.map(l => (
            <label key={l._id} className="block text-gray-900">
              {l.quantidade}x {l.nome}
              <select value={ligacoes[l._id] ?? ''} onChange={e => setLigacoes({ ...ligacoes, [l._id]: Number(e.target.value) })} className={campo}>
                <option value="">{t.fat_escolher}</option>
                {d.produtos.map(p => <option key={p.id} value={p.id}>{p.nome} ({p.preco} €)</option>)}
              </select>
            </label>
          ))}
          <div className="flex gap-2">
            <button onClick={emitir} disabled={ocupado || !d.temCaixa || (!!conta && !nif.trim() && precisaNif(b, conta.fatura)) || linhas.some(l => !ligacoes[l._id])} className={botao}>{ocupado ? t.fat_a_emitir : conta ? t.cc_botao : `${t.fat_botao} ${euros(resto.bruto)}`}</button>
            <button onClick={() => setD(null)} disabled={ocupado} className="px-3 py-1.5 rounded-full border border-gray-200 hover:bg-gray-50">{t.cancelar}</button>
          </div>
        </div>
      )}
      {erro && <p className="mt-2 text-sm text-red-700">{erro}</p>}
      <JuntarDocumento id={id} aoMudar={aoMudar} />
    </Secao>
  )
}

/** Um documento feito no Cloudware que não está em nenhum pagamento: orçamento, pró-forma, fatura por pagar... */
function JuntarDocumento({ id, aoMudar }: { id: string; aoMudar: () => Promise<void> }) {
  const t = useTextosBooking()
  const [aberto, setAberto] = useState(false)
  const [numero, setNumero] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')

  const juntar = async (e: FormEvent) => {
    e.preventDefault()
    setErro('')
    setOcupado(true)
    const r = await fetch(`/api/crm/bookings/${id}/documentos`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ numero }) }).catch(() => null)
    const j = await r?.json().catch(() => null)
    if (r?.ok) {
      await aoMudar()
      setNumero('')
      setAberto(false)
    } else setErro(j?.error && !['nao_encontrado', 'invalido'].includes(j.error) ? j.error : t.erro)
    setOcupado(false)
  }

  if (!aberto) return <button onClick={() => setAberto(true)} className="mt-3 flex items-center gap-1 text-sm font-semibold text-park-700 hover:underline"><PlusIcon className="h-4 w-4" />{t.doc_juntar}</button>
  return (
    <form onSubmit={juntar} className="mt-3 rounded-lg border border-gray-200 p-3">
      <p className="text-xs text-gray-600">{t.doc_juntar_nota}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <input value={numero} onChange={e => setNumero(e.target.value)} autoFocus required maxLength={60} placeholder={t.doc_juntar_ph} aria-label={t.doc_juntar_ph} className={`${caixa} flex-1 min-w-[160px]`} />
        <button type="submit" disabled={ocupado || !numero.trim()} className="px-4 py-1.5 text-sm font-semibold bg-park-600 text-white rounded-full hover:bg-park-700 disabled:opacity-40">{ocupado ? t.doc_a_juntar : t.doc_juntar_ja}</button>
        <button type="button" onClick={() => setAberto(false)} disabled={ocupado} className="px-3 py-1.5 text-sm rounded-full border border-gray-200 hover:bg-gray-50">{t.cancelar}</button>
      </div>
      {erro && <p role="alert" className="mt-2 text-sm text-red-700">{erro}</p>}
    </form>
  )
}

type DocLigado = { id: number; numero: string; total: string; anulado: boolean }
type DocReserva = DocLigado & { modo: string; ligados: DocLigado[]; porPagar?: string }

/** Quanto falta pagar de uma fatura a crédito, segundo o Cloudware. */
function PorPagar({ d }: { d?: DocReserva }) {
  const t = useTextosBooking()
  if (d?.porPagar === undefined) return null
  const falta = Math.round(Number(d.porPagar) * 100)
  return <span className={`ml-2 text-xs font-semibold ${falta > 0 ? 'text-red-700' : 'text-park-700'}`}>{falta > 0 ? t.cc_por_pagar.replace('{v}', euros(falta)) : t.cc_paga}</span>
}

/** Abrir o PDF e enviar por email: igual em todos os documentos. */
function AcoesDoc({ d, url, aoEnviar }: { d: DocParaEnviar; url: string; aoEnviar: (d: DocParaEnviar) => void }) {
  const t = useTextosBooking()
  return (
    <>
      <a href={`${url}?pdf=${d.id}`} target="_blank" rel="noopener noreferrer" className="px-4 py-2 rounded-full border font-semibold bg-white border-park-200 text-park-800 hover:border-park-500">{t.fat_pdf}</a>
      <button type="button" onClick={() => aoEnviar({ id: d.id, numero: d.numero, modo: d.modo })} className="px-4 py-2 rounded-full border font-semibold bg-white border-park-200 text-park-800 hover:border-park-500">{t.doc_enviar}</button>
    </>
  )
}

/** O tipo por extenso (fatura, nota de crédito, orçamento...), tirado do início do número. */
function TipoDoc({ numero }: { numero?: string }) {
  const t = useTextosBooking()
  const tipo = t.doc_tipos[(numero ?? '').trim().slice(0, 2).toUpperCase()]
  return tipo ? <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 text-xs font-semibold">{tipo}</span> : null
}

/** Os recibos, as notas de crédito e os outros documentos ligados a este. */
function Ligados({ d, url, aoEnviar }: { d?: DocReserva; url: string; aoEnviar: (d: DocParaEnviar) => void }) {
  const t = useTextosBooking()
  if (!d?.ligados.length) return null
  return (
    <ul className="mt-1.5 ml-2 pl-3 border-l-2 border-gray-200 space-y-1">
      {d.ligados.map(l => (
        <li key={l.id} className="flex flex-wrap items-center gap-2">
          <TipoDoc numero={l.numero} />
          <span className={`font-semibold text-gray-900 ${l.anulado ? 'line-through' : ''}`}>{l.numero}</span>
          {l.anulado && <span className="text-xs text-red-700">{t.doc_anulado}</span>}
          <span className="text-gray-700 mr-auto">{euros(Math.round(Number(l.total) * 100))}</span>
          <AcoesDoc d={{ ...l, modo: d.modo }} url={url} aoEnviar={aoEnviar} />
        </li>
      ))}
    </ul>
  )
}

// Mensagens: notas importantes da equipa e o que o cliente escreveu no site
function PainelMensagens({ id, mensagens, aoMudar }: { id: string; mensagens: Mensagem[]; aoMudar: () => Promise<void> }) {
  const t = useTextosBooking()
  const [aberto, setAberto] = useState(false)
  const [texto, setTexto] = useState('')
  const [importante, setImportante] = useState(false)
  const [erro, setErro] = useState('')
  const ordenadas = [...mensagens].sort((a, b) => Number(b.importante) - Number(a.importante) || +new Date(b.data) - +new Date(a.data))

  const enviar = async () => {
    if (!texto.trim()) return
    setErro('')
    const r = await fetch(`/api/crm/bookings/${id}/mensagens`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texto, importante }),
    })
    if (!r.ok) return setErro(t.erro)
    setTexto('')
    setImportante(false)
    setAberto(false)
    await aoMudar()
  }
  const marcar = async (m: Mensagem) => {
    await fetch(`/api/crm/bookings/${id}/mensagens`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mensagemId: m._id, importante: !m.importante }),
    })
    await aoMudar()
  }
  const apagar = async (m: Mensagem) => {
    if (!confirm(t.msg_apagar)) return
    const r = await fetch(`/api/crm/bookings/${id}/mensagens?mensagem=${m._id}`, { method: 'DELETE' })
    if (!r.ok) {
      const j = await r.json().catch(() => ({}))
      return setErro(typeof j.error === 'string' && r.status === 403 ? j.error : t.erro)
    }
    await aoMudar()
  }

  return (
    <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="font-semibold text-gray-900 flex items-center gap-2">
          <ChatBubbleLeftEllipsisIcon className="h-5 w-5 text-park-600" />
          {t.msg_titulo} ({mensagens.length})
        </h2>
        {!aberto && (
          <button onClick={() => setAberto(true)} className="flex items-center gap-1 px-4 py-1.5 text-sm font-semibold bg-park-600 text-white rounded-full hover:bg-park-700">
            + {t.msg_nova}
          </button>
        )}
      </div>
      {aberto && (
        <div className="mb-4 rounded-xl border border-park-200 bg-park-50/40 p-3 space-y-2">
          <textarea autoFocus value={texto} onChange={e => setTexto(e.target.value)} rows={3} maxLength={2000} placeholder={t.msg_ph} className={campo} />
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-gray-700 mr-auto">
              <input type="checkbox" checked={importante} onChange={e => setImportante(e.target.checked)} className="h-4 w-4 accent-amber-500" />
              {t.msg_importante}
            </label>
            <button onClick={() => { setAberto(false); setTexto('') }} className="px-3 py-1.5 text-sm rounded-full border border-gray-200 hover:bg-white">{t.cancelar}</button>
            <button onClick={enviar} disabled={!texto.trim()} className="px-4 py-1.5 text-sm font-semibold bg-park-600 text-white rounded-full hover:bg-park-700 disabled:opacity-40">{t.msg_enviar}</button>
          </div>
        </div>
      )}
      {ordenadas.length === 0 ? (
        !aberto && <p className="text-sm text-gray-400">{t.msg_vazio}</p>
      ) : (
        <ul className="space-y-2">
          {ordenadas.map(m => (
            <li key={m._id} className={`rounded-xl px-4 py-3 border ${m.importante ? 'bg-amber-50 border-amber-200' : m.tipo === 'cliente' ? 'bg-sky-50 border-sky-100' : 'bg-gray-50 border-gray-100'}`}>
              <div className="flex items-start gap-3">
                <p className="text-sm text-gray-900 whitespace-pre-wrap break-words flex-1">{m.texto}</p>
                <button onClick={() => marcar(m)} title={t.msg_importante} className={m.importante ? 'text-amber-500' : 'text-gray-300 hover:text-amber-500'}>
                  {m.importante ? <StarSolido className="h-5 w-5" /> : <StarIcon className="h-5 w-5" />}
                </button>
                <button onClick={() => apagar(m)} title={t.apagar} className="text-gray-300 hover:text-red-600"><TrashIcon className="h-4 w-4" /></button>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                {m.tipo === 'cliente' ? t.msg_cliente : m.tipo === 'sistema' ? t.msg_sistema : m.utilizador?.nome || '—'}
                {' · '}{new Date(m.data).toLocaleString('pt-PT')}
              </p>
            </li>
          ))}
        </ul>
      )}
      {erro && <p className="mt-2 text-sm text-red-700">{erro}</p>}
    </section>
  )
}

// Encomenda do WooCommerce que deu origem a esta reserva
function PainelEncomenda({ e }: { e: Encomenda }) {
  const t = useTextosBooking()
  const data = (d?: string) => (d ? new Date(d).toLocaleString('pt-PT') : '')
  return (
    <Secao titulo={t.sec_encomenda}>
      <div className="flex items-center gap-3 mb-4">
        <ShoppingBagIcon className="h-6 w-6 text-violet-500" />
        <span className="text-lg font-bold text-gray-900 mr-auto">#{e.numero || e.id}</span>
      </div>
      <Grelha>
        <Item rotulo={t.enc_estado} valor={e.estado ? t.enc_estados[e.estado] ?? e.estado : ''} />
        <Item rotulo={t.enc_pagamento} valor={e.metodoPagamento} />
        <Item rotulo={t.enc_total} valor={e.totalCentimos != null ? euros(e.totalCentimos) : ''} />
        <Item rotulo={t.enc_oferta} valor={e.oferta} />
        <Item rotulo={t.enc_criada} valor={data(e.criadaEm)} />
        <Item rotulo={t.enc_paga} valor={data(e.pagaEm)} />
        {e.notaCliente && <Item rotulo={t.msg_cliente} valor={e.notaCliente} largo />}
      </Grelha>
    </Secao>
  )
}
