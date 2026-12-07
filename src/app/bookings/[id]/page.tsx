'use client'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import {
  TrashIcon, PencilSquareIcon, UserGroupIcon, BanknotesIcon, ExclamationCircleIcon, CheckCircleIcon, CheckBadgeIcon,
  CakeIcon, BriefcaseIcon, AcademicCapIcon, SparklesIcon, BuildingOffice2Icon, TicketIcon,
  ChatBubbleLeftEllipsisIcon, StarIcon, ShoppingBagIcon, ArrowTopRightOnSquareIcon,
} from '@heroicons/react/24/outline'
import { StarIcon as StarSolido } from '@heroicons/react/24/solid'
import { useLanguage } from '@/context/LanguageContext'
import { Confirmar } from '../Loja'
import FormBooking, { bookingVazia, eFesta, type ValoresBooking } from '../FormBooking'
import Voltar from '@/app/components/Voltar'
import { autores } from '@/lib/crm/autores'
import { precoUnitario, type Desconto } from '@/lib/crm/precos'
import { useTextosBooking, euros, paraCentimos, corEstado, dataPT, horaFim, COR_TIPO, linhaAutores, type TextosBooking } from '../textos'
import SeletorHora from '@/app/components/SeletorHora'

const ICONE: Record<string, typeof CakeIcon> = {
  experience: SparklesIcon, kids_party: CakeIcon, adult_party: CakeIcon, teambuilding: BriefcaseIcon,
  school: AcademicCapIcon, room_rental: BuildingOffice2Icon, other: TicketIcon,
}

type LinhaB = { _id: string; nome: string; quantidade: number; precoCentimos: number; taxaIva: number; descontoCentimos?: number; hora?: string; utilizador?: { nome?: string } }
type Pagamento = { _id: string; valorCentimos: number; metodo: string; data: string; nota?: string; fatura?: string; utilizador?: { nome?: string } }
type Mensagem = { _id: string; texto: string; tipo: 'equipa' | 'cliente' | 'sistema'; importante: boolean; data: string; utilizador?: { id?: string; nome?: string } }
type Encomenda = {
  id?: number; numero?: string; estado?: string; metodoPagamento?: string; totalCentimos?: number
  notaCliente?: string; criadaEm?: string; pagaEm?: string; oferta?: string
}
type Booking = ValoresBooking & {
  _id: string; numero: string; linhas: LinhaB[]; pagamentos: Pagamento[]; mensagens?: Mensagem[]; encomenda?: Encomenda; fatura?: Fatura
  cliente?: { _id: string; nome: string; apelido?: string }; enquiry?: { _id: string; numero: string }
  responsavel?: { nome?: string }; criadoPor?: { nome?: string }; dataCancelamento?: string
  createdAt?: string; updatedAt?: string; referenciaExterna?: string
}
type Fatura = { estado: string; modo: string; numero?: string; totalCentimos?: number; data?: string; utilizador?: { nome?: string } }
type Checkin = { nome: string; hora: string | null }
type Totais = { subtotal: number; desconto: number; bruto: number; liquido: number; iva: number; pago: number; emFalta: number; porTaxa: { taxa: number; base: number; iva: number }[] }
type Historico = { _id: string; acao: string; createdAt: string; utilizador?: { nome?: string }; alteracoes: { campo: string; de: unknown; para: unknown }[] }
type Produto = { _id: string; nome: string; precoCentimos: number; desconto?: Desconto | null; porPessoa: boolean }

const caixa = 'px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500'
const campo = `w-full ${caixa}`

export default function PaginaBooking() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const t = useTextosBooking()
  const { language } = useLanguage()
  const local = language === 'en' ? 'en-GB' : 'pt-PT'
  const [b, setB] = useState<Booking | null>(null)
  const [tot, setTot] = useState<Totais | null>(null)
  const [historico, setHistorico] = useState<Historico[]>([])
  const [checkins, setCheckins] = useState(0)
  const [listaCheckins, setListaCheckins] = useState<Checkin[]>([])
  const [estadoPagina, setEstadoPagina] = useState<'a_carregar' | 'ok' | 'nao_encontrada'>('a_carregar')
  const [aEditar, setAEditar] = useState(false)
  const [erro, setErro] = useState('')

  const carregar = useCallback(async () => {
    const r = await fetch(`/api/crm/bookings/${id}`)
    if (!r.ok) return setEstadoPagina('nao_encontrada')
    const j = await r.json()
    setB(j.booking)
    setTot(j.totais)
    setHistorico(j.historico)
    setCheckins(j.checkins)
    setListaCheckins(j.listaCheckins ?? [])
    setEstadoPagina('ok')
  }, [id])
  useEffect(() => { carregar() }, [carregar])

  if (estadoPagina === 'a_carregar') return <p className="text-center text-gray-400 py-10">{t.a_carregar}</p>
  if (estadoPagina === 'nao_encontrada' || !b || !tot) return <p className="text-center text-gray-500 py-10">{t.nao_encontrada}</p>

  const guardar = async (v: ValoresBooking) => {
    const r = await fetch(`/api/crm/bookings/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v) })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) return { erro: j.error ?? 'erro' }
    setAEditar(false)
    await carregar()
    return {}
  }

  const mudarEstado = async (estado: string) => {
    setErro('')
    const r = await fetch(`/api/crm/bookings/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estado }) })
    if (!r.ok) setErro(t.erro)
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
            <Destaque rotulo={t.pessoas} valor={String(b.pessoas || 0)} icone={UserGroupIcon} />
            <Destaque rotulo={t.bruto} valor={euros(tot.bruto)} icone={BanknotesIcon} />
            <Destaque rotulo={t.emFalta} valor={tot.emFalta > 0 ? euros(tot.emFalta) : t.pago_tudo} icone={tot.emFalta > 0 ? ExclamationCircleIcon : CheckCircleIcon} vermelho={tot.emFalta > 0} verde={tot.emFalta <= 0 && tot.bruto > 0} />
            <Destaque rotulo={t.checkins} valor={`${checkins} / ${b.pessoas || 0}`} icone={CheckBadgeIcon} />
          </dl>
        </div>
      </div>

      {aEditar ? (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 sm:p-7">
          <FormBooking inicial={valoresForm} aoGuardar={guardar} aoCancelar={() => setAEditar(false)} />
        </div>
      ) : (
        <>
        <PainelMensagens id={id} mensagens={b.mensagens ?? []} aoMudar={carregar} />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-4">
            {b.encomenda?.id ? <PainelEncomenda e={b.encomenda} /> : null}
            <Secao titulo={t.sec_detalhes}>
              <Grelha>
                <Item rotulo={t.nomeCliente} valor={b.nomeCliente} />
                <Item rotulo={t.cliente} valor={b.cliente ? <Link href={`/crm/accounts/${b.cliente._id}`} className="text-park-700 hover:underline">{[b.cliente.nome, b.cliente.apelido].filter(Boolean).join(' ')}</Link> : ''} />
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
                <Item rotulo={t.responsavel} valor={b.responsavel?.nome} />
                {b.estado === 'cancelled' && <Item rotulo={t.motivoCancelamento} valor={b.motivoCancelamento} />}
                <Item rotulo={t.descricao} valor={b.descricao} largo />
                <Item rotulo={t.notas} valor={b.notas} largo />
              </Grelha>
            </Secao>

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

            {(b.tipoCliente === 'B2B' || b.empresa?.nome || b.empresa?.nif) && (
              <Secao titulo={t.sec_empresa}>
                <Grelha>
                  <Item rotulo={t.empresaNome} valor={b.empresa?.nome} />
                  <Item rotulo={t.empresaEmail} valor={b.empresa?.email} />
                  <Item rotulo={t.empresaMorada} valor={[b.empresa?.morada, b.empresa?.codigoPostal, b.empresa?.cidade].filter(Boolean).join(', ')} largo />
                  <Item rotulo={t.empresaNif} valor={b.empresa?.nif} />
                  <Item rotulo={t.empresaPo} valor={b.empresa?.po} />
                </Grelha>
              </Secao>
            )}
          </div>

          <div className="space-y-4">
            <PainelProdutos id={id} b={b} aoMudar={carregar} />
            <Secao titulo={t.sec_financeiro}>
              <dl className="text-sm divide-y divide-gray-100">
                <Linha rotulo={t.subtotal} valor={euros(tot.subtotal)} />
                {tot.desconto > 0 && <Linha rotulo={t.desconto} valor={`− ${euros(tot.desconto)}`} />}
                <Linha rotulo={t.liquido} valor={euros(tot.liquido)} />
                {tot.porTaxa.map(x => <Linha key={x.taxa} rotulo={t.k_iva.replace('{t}', String(x.taxa))} valor={euros(x.iva)} />)}
                <Linha rotulo={t.bruto} valor={euros(tot.bruto)} forte />
                <Linha rotulo={t.pago} valor={euros(tot.pago)} />
                <Linha rotulo={t.emFalta} valor={euros(tot.emFalta)} forte vermelho={tot.emFalta > 0} />
              </dl>
            </Secao>
            <PainelPagamentos id={id} b={b} emFalta={tot.emFalta} aoMudar={carregar} />
            <PainelFatura id={id} b={b} tot={tot} aoMudar={carregar} />
            <Secao titulo={`${t.sec_checkins} (${listaCheckins.length} / ${b.pessoas || 0})`}>
              {listaCheckins.length === 0 ? (
                <p className="text-sm text-gray-400">{t.sem_checkins}</p>
              ) : (
                <ul className="divide-y divide-gray-100 text-sm">
                  {listaCheckins.map((c, i) => (
                    <li key={i} className="py-1.5 flex justify-between gap-3">
                      <span className="text-gray-900">{c.nome || '—'}</span>
                      <span className="text-gray-500">{c.hora ? new Date(c.hora).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' }) : ''}</span>
                    </li>
                  ))}
                </ul>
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

function nomeCampo(t: TextosBooking, campo: string) {
  const extra: Record<string, string> = { produtos: t.sec_produtos, pagamento: t.sec_pagamentos, reembolso: t.reembolso, festa: t.sec_festa, empresa: t.sec_empresa, descontoCentimos: t.desconto }
  return extra[campo] ?? ((t as any)[campo] as string) ?? campo
}

function mostrar(t: TextosBooking, campo: string, v: unknown): string {
  if (v == null || v === '') return '—'
  if (campo === 'estado') return t.estados[String(v)] ?? String(v)
  if (campo === 'tipo') return t.tipos[String(v)] ?? String(v)
  if (campo === 'origem') return t.origens[String(v)] ?? String(v)
  if (campo === 'descontoCentimos') return euros(Number(v))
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

function Linha({ rotulo, valor, forte, vermelho }: { rotulo: string; valor: string; forte?: boolean; vermelho?: boolean }) {
  return (
    <div className="flex justify-between py-1.5">
      <dt className="text-gray-600">{rotulo}</dt>
      <dd className={`${forte ? 'font-semibold' : ''} ${vermelho ? 'text-red-700' : 'text-gray-900'}`}>{valor}</dd>
    </div>
  )
}

// Booking Products: lista + juntar produto do catálogo
function PainelProdutos({ id, b, aoMudar }: { id: string; b: Booking; aoMudar: () => Promise<void> }) {
  const t = useTextosBooking()
  const [produtos, setProdutos] = useState<Produto[]>([])
  const [produtoId, setProdutoId] = useState('')
  const [quantidade, setQuantidade] = useState(1)
  const [hora, setHora] = useState('')
  const [erro, setErro] = useState('')

  useEffect(() => {
    fetch('/api/crm/produtos?ativos=1').then(r => (r.ok ? r.json() : [])).then(setProdutos)
  }, [])

  const escolher = (pid: string) => {
    setProdutoId(pid)
    // Produto por pessoa: sugere o nº de pessoas da booking
    const p = produtos.find(x => x._id === pid)
    if (p?.porPessoa && b.pessoas) setQuantidade(b.pessoas)
  }

  const juntar = async () => {
    if (!produtoId) return
    setErro('')
    const r = await fetch(`/api/crm/bookings/${id}/linhas`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ produtoId, quantidade, hora }),
    })
    if (!r.ok) return setErro(r.status === 409 ? t.faturada : t.erro)
    setProdutoId('')
    setQuantidade(1)
    setHora('')
    await aoMudar()
  }

  const tirar = async (linha: string) => {
    const r = await fetch(`/api/crm/bookings/${id}/linhas?linha=${linha}`, { method: 'DELETE' })
    if (!r.ok) setErro(r.status === 409 ? t.faturada : t.erro)
    await aoMudar()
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
      {produtos.length === 0 ? (
        <p className="text-xs text-gray-500">
          {t.p_vazio} <Link href="/bookings/products" className="text-park-700 hover:underline">{t.p_titulo}</Link>
        </p>
      ) : (
        <div className="flex flex-wrap gap-2 items-end">
          <select value={produtoId} onChange={e => escolher(e.target.value)} className={`${caixa} flex-1 min-w-[180px]`}>
            <option value="">{t.escolher_produto}</option>
            {produtos.map(p => <option key={p._id} value={p._id}>{p.nome} — {euros(precoUnitario(p, 1))}{p.porPessoa ? ' /pp' : ''}</option>)}
          </select>
          <input type="number" min={1} max={10000} value={quantidade} onChange={e => setQuantidade(Number(e.target.value) || 1)} className={`${caixa} w-20`} title={t.quantidade} />
          <SeletorHora value={hora} onChange={setHora} className={`${caixa} w-28`} title={t.hora} />
          <button onClick={juntar} disabled={!produtoId} className="px-4 py-1.5 text-sm font-semibold bg-park-600 text-white rounded-full hover:bg-park-700 disabled:opacity-40">{t.juntar}</button>
        </div>
      )}
      {erro && <p className="mt-2 text-sm text-red-700">{erro}</p>}
    </Secao>
  )
}

// Booking Payments: lista + registar pagamento/reembolso
function PainelPagamentos({ id, b, emFalta, aoMudar }: { id: string; b: Booking; emFalta: number; aoMudar: () => Promise<void> }) {
  const t = useTextosBooking()
  const [valor, setValor] = useState('')
  const [metodo, setMetodo] = useState('card')
  const [nota, setNota] = useState('')
  const [fatura, setFatura] = useState('')
  const [aConfirmar, setAConfirmar] = useState(false)
  const [reembolso, setReembolso] = useState(false)
  const [erro, setErro] = useState('')

  const c = paraCentimos(valor)
  // Para ficar pago é preciso o nº da fatura (os do site e os vouchers já a têm)
  const precisaFatura = !reembolso && !['stripe', 'voucher'].includes(metodo)
  const pedir = () => {
    const falta = !Number.isFinite(c) || c <= 0 ? t.erro : precisaFatura && !fatura.trim() ? t.k_falta_fatura : ''
    setErro(falta)
    if (!falta) setAConfirmar(true)
  }

  const registar = async () => {
    setAConfirmar(false)
    const r = await fetch(`/api/crm/bookings/${id}/pagamentos`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ valorCentimos: reembolso ? -c : c, metodo, nota, fatura }),
    })
    if (!r.ok) return setErro(t.erro)
    setValor('')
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
          {b.pagamentos.map(p => (
            <li key={p._id} className="py-1.5 flex items-center gap-3">
              <span className={`font-medium w-24 text-right ${p.valorCentimos < 0 ? 'text-red-700' : 'text-gray-900'}`}>{euros(p.valorCentimos)}</span>
              <span className="text-gray-700">{t.metodos[p.metodo] ?? p.metodo}</span>
              <span className="text-xs text-gray-500 mr-auto">
                {new Date(p.data).toLocaleString('pt-PT')}{p.utilizador?.nome ? ` · ${t.recebido_por} ${p.utilizador.nome}` : ''}{p.fatura ? ` · ${t.fatura} ${p.fatura}` : ''}{p.nota ? ` · ${p.nota}` : ''}
              </span>
              <button onClick={() => anular(p._id)} className="text-xs text-gray-400 hover:text-red-600">{t.anular}</button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2 items-center">
        <input value={valor} onChange={e => setValor(e.target.value)} inputMode="decimal" placeholder={emFalta > 0 ? (emFalta / 100).toFixed(2).replace('.', ',') : '0,00'} className={`${caixa} w-28`} title={t.valor} />
        <select value={metodo} onChange={e => setMetodo(e.target.value)} className={`${caixa}`} title={t.metodo}>
          {Object.entries(t.metodos).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        </select>
        {precisaFatura && <input value={fatura} onChange={e => setFatura(e.target.value)} maxLength={60} placeholder={`${t.k_fat_numero} *`} aria-label={t.k_fat_numero} className={`${caixa} w-40`} />}
        <input value={nota} onChange={e => setNota(e.target.value)} maxLength={300} placeholder={t.nota} className={`${caixa} flex-1 min-w-[120px]`} />
        <button onClick={pedir} disabled={!valor} className="px-4 py-1.5 text-sm font-semibold bg-park-600 text-white rounded-full hover:bg-park-700 disabled:opacity-40">{t.registar}</button>
      </div>
      <label className="mt-2 flex items-center gap-2 text-xs text-gray-600">
        <input type="checkbox" checked={reembolso} onChange={e => setReembolso(e.target.checked)} className="h-4 w-4 accent-park-600" />
        {t.reembolso}
      </label>
      {aConfirmar && <Confirmar texto={`${reembolso ? `${t.reembolso}: ` : ''}${euros(c)} (${t.metodos[metodo]})`} aoNao={() => setAConfirmar(false)} aoSim={registar} />}
      {erro && <p className="mt-2 text-sm text-red-700">{erro}</p>}
    </Secao>
  )
}

// Fatura no Cloudware
type DadosFatura = { modo: string; temCaixa: boolean; ligacoes: Record<string, number>; produtos: { id: number; nome: string; preco: string }[] }
function PainelFatura({ id, b, tot, aoMudar }: { id: string; b: Booking; tot: Totais; aoMudar: () => Promise<void> }) {
  const t = useTextosBooking()
  const [d, setD] = useState<DadosFatura | null>(null)
  const [ligacoes, setLigacoes] = useState<Record<string, number>>({})
  const [nif, setNif] = useState('')
  const [nome, setNome] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const url = `/api/crm/bookings/${id}/fatura`
  const f = b.fatura?.estado === 'emitida' ? b.fatura : null
  const fechada = f?.modo === 'normal'
  const linhas = b.linhas.filter(l => l.precoCentimos > 0)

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
    setNome(b.empresa?.nome || b.nomeCliente)
  }

  const emitir = async () => {
    if (!d || (d.modo === 'normal' && !confirm(t.fat_confirmar.replace('{v}', euros(tot.bruto))))) return
    setErro('')
    setOcupado(true)
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nif, nome, ligacoes }) }).catch(() => null)
    const j = await r?.json().catch(() => null)
    setOcupado(false)
    if (!r?.ok) return setErro(j?.error ?? t.erro)
    setD(null)
    await aoMudar()
  }

  const botao = 'px-4 py-1.5 text-sm font-semibold bg-park-600 text-white rounded-full hover:bg-park-700 disabled:opacity-40'
  return (
    <Secao titulo={t.sec_fatura}>
      {f && (
        <div className="mb-3 text-sm">
          <p className="flex flex-wrap items-center gap-3">
            <span className="text-lg font-bold text-gray-900">{f.numero}</span>
            {!fechada && <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold">{t.fat_etiqueta}</span>}
            <span className="text-gray-700 mr-auto">{euros(f.totalCentimos)}</span>
            <a href={`${url}?pdf=1`} target="_blank" rel="noopener noreferrer" className="text-park-700 hover:underline">{t.fat_pdf}</a>
          </p>
          <p className="text-xs text-gray-500">{f.data ? new Date(f.data).toLocaleString('pt-PT') : ''}{f.utilizador?.nome ? ` · ${t.faturado_por} ${f.utilizador.nome}` : ''}</p>
          {f.totalCentimos !== tot.bruto && <p className="mt-1 text-red-700">{t.fat_diferente}</p>}
        </div>
      )}
      {fechada ? null : tot.bruto <= 0 || tot.emFalta !== 0 ? (
        <p className="text-sm text-gray-500">{t.fat_so_pago}</p>
      ) : !d ? (
        <button onClick={abrir} disabled={ocupado} className={botao}>{ocupado ? t.a_carregar : t.fat_botao}</button>
      ) : (
        <div className="space-y-3 text-sm">
          {d.modo !== 'normal' && <p className="rounded-lg bg-amber-50 text-amber-800 px-3 py-2">{t.fat_teste}</p>}
          {!d.temCaixa && <p className="rounded-lg bg-rose-50 text-rose-700 px-3 py-2">{t.fat_sem_caixa}</p>}
          <div className="grid sm:grid-cols-2 gap-2">
            <label className="text-xs text-gray-500">{t.fat_nif}<input value={nif} onChange={e => setNif(e.target.value)} inputMode="numeric" maxLength={15} className={campo} /></label>
            <label className="text-xs text-gray-500">{t.fat_nome}<input value={nome} onChange={e => setNome(e.target.value)} maxLength={200} className={campo} /></label>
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
            <button onClick={emitir} disabled={ocupado || !d.temCaixa || linhas.some(l => !ligacoes[l._id])} className={botao}>{ocupado ? t.fat_a_emitir : `${t.fat_botao} ${euros(tot.bruto)}`}</button>
            <button onClick={() => setD(null)} disabled={ocupado} className="px-3 py-1.5 rounded-full border border-gray-200 hover:bg-gray-50">{t.cancelar}</button>
          </div>
        </div>
      )}
      {erro && <p className="mt-2 text-sm text-red-700">{erro}</p>}
    </Secao>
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
        <a
          href={`https://thepark.pt/wp-admin/post.php?post=${e.id}&action=edit`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-sm text-park-700 hover:underline"
        >
          {t.enc_abrir}
          <ArrowTopRightOnSquareIcon className="h-4 w-4" />
        </a>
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
