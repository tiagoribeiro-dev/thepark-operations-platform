'use client'
import Link from '@/app/components/LinkLista'
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { ArrowRightIcon, ChevronLeftIcon, ChevronRightIcon, LockClosedIcon, CheckCircleIcon, FunnelIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import { useSession } from 'next-auth/react'
import { eGestor, normalizarRole } from '@/lib/permissoes'
import { lerFiltro, escreverFiltro } from '@/lib/crm/filtroLeads'
import { A_LER_FILTROS, useFiltrosNoEndereco } from '@/lib/crm/filtrosGuardados'
import { tipoLead } from '@/lib/crm/tipoLead'
import { dia, lerTudo } from '@/lib/excel'
import BotaoExcel from '@/app/components/BotaoExcel'
import AvisoLeads, { MUDOU } from './AvisoLeads'
import { useAndarTabela } from './andarTabela'
import EtiquetaTipo from './EtiquetaTipo'
import { Cabecalho, PainelFiltros, type Filtro } from './Filtros'
import type { Funcionario } from './EnviarLead'
import EnviarVarias from './EnviarVarias'
import { nomesResponsaveis } from '@/lib/crm/responsaveis'
import { useTextosEnquiry, ORDEM_FASES, FASES_FECHADAS, corFase, estaAtrasada, dataPT, haQuanto, corParada } from './textos'

type Linha = {
  _id: string; numero: string; titulo: string; fase: string; nome: string; apelido?: string
  dataPretendida?: string; pessoas?: number; responsavel?: { nome?: string }; outrosResponsaveis?: { nome: string }[]; criadoPor?: { nome?: string }; enviada?: { todos?: boolean }; dataLimite?: string; createdAt: string; tipoEvento?: string; origem: string
  email?: string; telefone?: string; tipoCliente?: string; empresa?: string; cliente?: { empresaId?: string }; faseAnterior?: string; ultimoMovimento?: string; bloqueio?: { ate: string; aceiteEm?: string }
}
type Resposta = { enquiries: Linha[]; total: number; lidas: number } // lidas = quantos blocos de leads já se leram

export default function Pagina() {
  return (
    <Suspense>
      <ListaEnquiries />
    </Suspense>
  )
}

const POR_BLOCO = 50
// Ao voltar de uma lead, a lista abre no sítio onde estava
let memoria = { chave: '', blocos: 1, topo: 0 }
const PARADA_DIAS = [3, 5, 7, 14, 30]
const FILTROS = ['fase', 'origem', 'tipoCliente', 'tipoEvento', 'parada', 'responsavel', 'criadaDe', 'criadaAte', 'experienciaDe', 'experienciaAte'] as const
const GUARDADOS = [...FILTROS, 'vista', 'ordem']
// O nome fica sempre à vista quando se anda para o lado (no telemóvel não: ocupava meio ecrã)
const FIXAS: Record<string, string> = { nome: 'w-[7rem] min-w-[7rem] max-w-[7rem] lg:sticky lg:left-0 lg:z-[1]', apelido: 'w-[7.5rem] min-w-[7.5rem] max-w-[7.5rem] lg:sticky lg:left-[7rem] lg:z-[1]' }
const SETA = 'px-4 py-1.5 rounded-md bg-park-600 text-white hover:bg-park-700 disabled:bg-gray-200 disabled:text-gray-400'
const VISTAS = ['abertas', 'minhas', 'paradas', 'atrasadas', 'todas'] as const

function ListaEnquiries() {
  const t = useTextosEnquiry()
  const params = useSearchParams()
  const { pronto, guardar } = useFiltrosNoEndereco('leads', GUARDADOS)
  const role = useSession().data?.user?.role
  const gestor = eGestor(role)
  const admin = normalizarRole(role) === 'admin'
  const q = params.get('q') ?? ''
  const vista = params.get('vista') ?? 'abertas'
  const f = Object.fromEntries(FILTROS.map(k => [k, params.get(k) ?? ''])) as Record<(typeof FILTROS)[number], string>
  const [equipa, setEquipa] = useState<Funcionario[]>([])
  useEffect(() => {
    if (gestor) fetch('/api/employees').then(r => (r.ok ? r.json() : [])).then(setEquipa).catch(() => {})
  }, [gestor])

  const [dados, setDados] = useState<Resposta | null>(null)
  const [aCarregar, setACarregar] = useState(true)
  const [pesquisa, setPesquisa] = useState(q)
  const [versao, setVersao] = useState(0) // muda quando se envia uma lead, para a lista voltar a ler
  useEffect(() => setPesquisa(q), [q])
  const [escolha, setEscolha] = useState({ filtros: '', ids: new Set<string>() }) // as caixas marcadas valem só para os filtros com que foram marcadas
  const [aMarcar, setAMarcar] = useState(false)
  const [aMudar, setAMudar] = useState(false) // janela do "Mudar responsável"
  const [verFiltros, setVerFiltros] = useState(false)
  const [aLerMais, setALerMais] = useState(false)
  const [falhou, setFalhou] = useState(false) // não conseguiu ler mais leads
  const caixa = useRef<HTMLDivElement>(null)
  const fundo = useRef<HTMLDivElement>(null)
  const { esquerda, direita, andar } = useAndarTabela(caixa)
  const [erro, setErro] = useState(false)
  const [mensagem, setMensagem] = useState('')

  // Muda só o endereço, sem ir ao servidor buscar a página outra vez: as caixas dos filtros reagem logo
  const irPara = (mudar: Record<string, string>) => {
    if (!pronto) return
    const p = new URLSearchParams(window.location.search)
    p.delete('eliminada') // a mensagem só aparece logo a seguir a eliminar
    for (const [k, v] of Object.entries(mudar)) (v ? p.set(k, v) : p.delete(k))
    guardar(p)
    window.history.pushState(null, '', p.toString() ? `?${p}` : window.location.pathname)
  }

  const filtros = new URLSearchParams({ q, vista, ...f }).toString()
  const ordem = params.get('ordem') ?? ''
  const chave = `${filtros}&ordem=${ordem}`
  const ler = (bloco: number, por: number): Promise<{ enquiries: Linha[]; total: number } | null> =>
    fetch(`/api/crm/enquiries?${chave}&pagina=${bloco}&por=${por}`).then(r => (r.ok ? r.json() : null)).catch(() => null)
  useEffect(() => {
    if (!pronto) return
    let atual = true // com vários cliques seguidos, só conta a resposta do último
    if (memoria.chave !== chave) memoria = { chave, blocos: 1, topo: 0 }
    const lidas = memoria.blocos
    setACarregar(true)
    setFalhou(false)
    ler(1, lidas * POR_BLOCO).then(d => { if (atual) { setDados(d && { ...d, lidas }); setACarregar(false) } })
    return () => { atual = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, versao, pronto])
  useLayoutEffect(() => { if (!aCarregar && caixa.current) caixa.current.scrollTop = memoria.topo }, [aCarregar])

  // Ao chegar perto do fundo, lê o bloco seguinte e junta-o à lista
  const temMais = !aCarregar && !!dados && dados.lidas * POR_BLOCO < dados.total
  const mostrarMais = async () => {
    const bloco = dados!.lidas + 1
    setFalhou(false)
    setALerMais(true)
    const d = await ler(bloco, POR_BLOCO)
    setALerMais(false)
    if (memoria.chave !== chave) return // entretanto mudou os filtros
    if (!d) return setFalhou(true)
    memoria.blocos = bloco
    setDados(a => a && { total: d.total, lidas: bloco, enquiries: [...a.enquiries, ...d.enquiries.filter(n => !a.enquiries.some(v => v._id === n._id))] })
  }
  useEffect(() => {
    if (!temMais || aLerMais || falhou) return
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) mostrarMais() })
    o.observe(fundo.current!)
    return () => o.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [temMais, aLerMais, falhou, dados])

  const nomeVista = { abertas: t.vista_abertas, minhas: t.vista_minhas, paradas: t.vista_paradas, atrasadas: t.vista_atrasadas, todas: t.vista_todas, apagadas: t.vista_apagadas }
  const vistas = gestor ? [...VISTAS, 'apagadas' as const] : VISTAS
  const podeMarcar = gestor && vista !== 'apagadas'
  const total = dados?.total ?? 0
  const marcadas = escolha.filtros === filtros ? escolha.ids : new Set<string>()
  const marcar = (id: string, sim: boolean) => {
    const ids = new Set(marcadas)
    sim ? ids.add(id) : ids.delete(id)
    setEscolha({ filtros, ids })
  }
  // A caixa do cabeçalho marca todas as que passam nos filtros, e não só as desta página
  const marcarTodas = async () => {
    setErro(false)
    setAMarcar(true)
    const d = await fetch(`/api/crm/enquiries?so=ids&${filtros}`).then(r => (r.ok ? r.json() : null)).catch(() => null)
    setAMarcar(false)
    d ? setEscolha({ filtros, ids: new Set(d.ids) }) : setErro(true)
  }

  // As colunas, pela ordem do Salesforce nas primeiras. "chave" é por onde se ordena; com opções ou datas, também se filtra.
  type Coluna = { nome: string; chave: string; opcoes?: [string, string][]; soUma?: boolean; datas?: 'criada' | 'experiencia' }
  const colunas: Coluna[] = [
    { nome: t.col_nome, chave: 'nome' }, { nome: t.col_apelido, chave: 'apelido' }, { nome: t.col_numero, chave: 'numero' }, { nome: t.empresa, chave: 'empresa' },
    { nome: t.tipoCliente, chave: 'tipoCliente', opcoes: [['', t.f_tipo], ['B2C', 'B2C'], ['B2B', 'B2B'], ['ST', 'School trip']] },
    { nome: t.col_evento, chave: 'tipoEvento', opcoes: [['', t.f_eventos], ...Object.entries(t.tiposEvento)] },
    { nome: t.col_fase, chave: 'fase', opcoes: [['', t.todas_fases], ...ORDEM_FASES.map((x): [string, string] => [x, t.fases[x]])] },
    { nome: t.col_parada, chave: 'parada', soUma: true, opcoes: [['', t.f_parada], ...PARADA_DIAS.map((n): [string, string] => [String(n), t.f_parada_n.replace('{n}', String(n))])] },
    { nome: t.col_owner, chave: 'responsavel', opcoes: admin ? [['', t.f_resp_todos], ['nenhum', t.f_resp_nenhum], ...equipa.filter(e => e.crm !== false).map((e): [string, string] => [e.id, e.name])] : undefined },
    { nome: t.col_data, chave: 'dataPretendida', datas: 'experiencia' },
    { nome: t.col_pessoas, chave: 'pessoas' },
    { nome: t.origem, chave: 'origem', opcoes: [['', t.todas_origens], ...Object.entries(t.origens)] },
    { nome: t.col_contacto, chave: 'contacto' },
    { nome: t.col_criado, chave: 'createdAt', datas: 'criada' },
    { nome: t.criadaPor, chave: 'criadoPor' },
  ]
  const filtroDe = (c: Coluna): Filtro | undefined => {
    const { nome, opcoes, soUma, datas } = c
    if (datas) {
      const [de, ate] = [f[`${datas}De`], f[`${datas}Ate`]]
      return {
        nome, escolhidas: [], datas: { de, ate },
        valor: [de && `${t.f_de.toLowerCase()} ${dataPT(de)}`, ate && `${t.f_ate.toLowerCase()} ${dataPT(ate)}`].filter(Boolean).join(' '),
        escolher: (v, qual) => irPara({ [`${datas}${qual}`]: v }),
        limpar: () => irPara({ [`${datas}De`]: '', [`${datas}Ate`]: '' }),
      }
    }
    if (!opcoes) return undefined
    const chave = c.chave as (typeof FILTROS)[number]
    const { diferente, valores: escolhidas } = lerFiltro(f[chave])
    const nomes = escolhidas.map(v => opcoes.find(o => o[0] === v)?.[1] ?? v).join(', ')
    return {
      nome, opcoes, soUma, escolhidas, diferente,
      valor: nomes && diferente ? `${t.f_diferente} ${nomes}` : nomes,
      mudarOperador: soUma ? undefined : d => irPara({ [chave]: escreverFiltro(d, escolhidas) }),
      escolher: v => irPara({ [chave]: soUma ? v : escreverFiltro(diferente, escolhidas.includes(v) ? escolhidas.filter(x => x !== v) : [...escolhidas, v]) }),
      limpar: () => irPara({ [chave]: '' }),
    }
  }
  const filtrosColunas = colunas.map(filtroDe)
  const ativos = filtrosColunas.filter((x): x is Filtro => !!x?.valor)
  const limparFiltros = () => irPara({ ...Object.fromEntries(FILTROS.map(k => [k, ''])) })
  // Sem escolher nada, a lista já vem ordenada: as mais novas primeiro ou, nas Paradas, as que estão há mais tempo sem mexer
  const ordemAtual = ordem || (vista === 'paradas' ? '-parada' : vista === 'apagadas' ? '' : '-createdAt')
  const nColunas = colunas.length + (podeMarcar ? 2 : 1)
  const paraExcel = async () => [
    [t.col_numero, t.col_nome, t.col_apelido, t.empresa, t.tipoCliente, t.col_evento, t.col_fase, t.col_owner, t.col_data, t.col_pessoas, t.origem, t.telefone, t.email, t.col_criado, t.criadaPor, t.col_modificada],
    ...(await lerTudo<Linha>(`/api/crm/enquiries?${chave}`, 'enquiries')).map(e => [
      e.numero, e.nome, e.apelido, e.empresa, tipoLead(e).replace('ST', 'School trip'), t.tiposEvento[e.tipoEvento ?? ''], t.fases[e.fase],
      e.enviada?.todos ? t.todos_func : nomesResponsaveis(e), e.dataPretendida, e.pessoas || null, (t.origens[e.origem] ?? e.origem).split(' (')[0], e.telefone, e.email, dia(e.createdAt), e.criadoPor?.nome, dia(e.ultimoMovimento),
    ]),
  ]

  return (
    <>
    {params.get('eliminada') === '1' && <p role="status" className="mb-3 text-sm font-semibold text-green-800 bg-green-50 border border-green-200 rounded-lg px-4 py-3">{t.eliminada_ok}</p>}
    {params.get('enviada') === '1' && <p role="status" className="mb-3 text-sm font-semibold text-green-800 bg-green-50 border border-green-200 rounded-lg px-4 py-3">{t.b2b_enviada}</p>}
    {mensagem && <p role="status" className="mb-3 text-sm font-semibold text-green-800 bg-green-50 border border-green-200 rounded-lg px-4 py-3">{mensagem}</p>}
    <AvisoLeads aoEnviar={() => setVersao(n => n + 1)} />
    <div className={`bg-white rounded-lg border border-gray-200 overflow-hidden ${pronto ? '' : A_LER_FILTROS}`}>
      <div className="p-4 bg-gray-50 border-b border-gray-200 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="text-sm text-gray-600">{t.titulo}</h1>
          <select value={vista} onChange={e => irPara({ vista: e.target.value === 'abertas' ? '' : e.target.value, ordem: '' })} aria-label={t.vista} className="-ml-1 pr-1 text-xl font-bold text-gray-900 bg-transparent cursor-pointer rounded-md focus:outline-none focus:ring-2 focus:ring-park-500">
            {vistas.map(v => <option key={v} value={v} className="text-base font-normal">{nomeVista[v]}</option>)}
          </select>
          <p role="status" className="mt-1 text-xs text-gray-600">
            {t.itens.replace('{n}', String(total))}
            {ativos.length > 0 && <> · {t.f_por}: {ativos.map(x => `${x.nome} (${x.valor})`).join(', ')} <button type="button" onClick={limparFiltros} className="ml-1 text-park-700 font-semibold hover:underline">{t.f_limpar}</button></>}
            {aMarcar ? <> · {t.ev_a_escolher}</> : marcadas.size > 0 && <> · <b className="text-gray-900">{t.ev_escolhidas.replace('{q}', String(marcadas.size))}</b> <button type="button" onClick={() => setEscolha({ filtros, ids: new Set() })} className="ml-1 text-park-700 font-semibold hover:underline">{t.ev_limpar}</button></>}
          </p>
          {erro && <p role="alert" className="mt-1 text-sm text-red-700">{t.erro}</p>}
        </div>
        <div className="w-full sm:w-auto flex flex-col sm:items-end gap-3">
          <div className="flex self-start sm:self-auto rounded-md border border-gray-300 bg-white divide-x divide-gray-300 overflow-hidden text-sm font-semibold text-park-700">
            <Link href="/crm/leads/new" className="px-2.5 sm:px-4 py-2 hover:bg-park-50">{t.nova}</Link>
            <BotaoExcel nome={`${t.titulo} - ${nomeVista[vista as keyof typeof nomeVista] ?? vista}`} tabela={paraExcel} className="px-2.5 sm:px-4 py-2 hover:bg-park-50" />
            {podeMarcar && <button type="button" disabled={aMarcar} onClick={() => { setMensagem(''); setAMudar(true) }} className={`px-2.5 sm:px-4 py-2 disabled:opacity-50 ${marcadas.size ? 'bg-park-600 text-white hover:bg-park-700' : 'hover:bg-park-50'}`}>{t.ev_botao}{marcadas.size > 0 && ` (${marcadas.size})`}</button>}
          </div>
          <div className="flex gap-2">
          <form onSubmit={e => { e.preventDefault(); irPara({ q: pesquisa.trim() }) }} className="relative flex-1 sm:w-80">
            <MagnifyingGlassIcon className="absolute left-2.5 top-2 h-4 w-4 text-gray-400" />
            <input
              value={pesquisa}
              onChange={e => setPesquisa(e.target.value)}
              placeholder={t.pesquisar}
              aria-label={t.pesquisar}
              className="w-full pl-8 pr-3 py-1.5 text-sm bg-white border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-park-500"
            />
          </form>
          <button type="button" aria-expanded={verFiltros} onClick={() => setVerFiltros(!verFiltros)} className={`flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold border rounded-md ${verFiltros ? 'bg-park-600 border-park-600 text-white hover:bg-park-700' : 'bg-white border-gray-300 text-park-700 hover:bg-park-50'}`}>
            <FunnelIcon className="h-4 w-4" />{t.f_por}{ativos.length > 0 && ` (${ativos.length})`}
          </button>
          </div>
        </div>
      </div>

      {aMudar && (
        <EnviarVarias
          ids={Array.from(marcadas)}
          equipa={equipa}
          aoFechar={() => setAMudar(false)}
          aoEnviar={m => { setMensagem(m); setAMudar(false); setEscolha({ filtros, ids: new Set() }); setVersao(n => n + 1); window.dispatchEvent(new Event(MUDOU)); window.scrollTo({ top: 0 }) }}
        />
      )}

      {/* A tabela tem o seu próprio scroll, para os cabeçalhos com os filtros ficarem sempre à vista */}
      <div className="flex flex-col-reverse lg:flex-row lg:max-h-[max(19rem,calc(100vh-19.5rem))]">
      <div ref={caixa} tabIndex={0} role="region" aria-label={t.titulo} onScroll={e => { if (!aCarregar) memoria.topo = e.currentTarget.scrollTop }} className="overflow-auto overscroll-x-contain flex-1 min-w-0 focus:outline-none [&::-webkit-scrollbar]:h-4 [&::-webkit-scrollbar]:w-3.5 [&::-webkit-scrollbar-track]:bg-gray-100 [&::-webkit-scrollbar-thumb]:bg-gray-400 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb:hover]:bg-park-600">
        <table className="w-full text-[13px] leading-tight">
          <thead className="sticky top-0 z-10 bg-gray-100 text-left text-gray-700 shadow-[inset_0_-1px_0_#d1d5db]">
            <tr className="divide-x divide-gray-200">
              <th className="pl-2 pr-1 py-2"><span className="sr-only">{t.linha}</span></th>
              {podeMarcar && (
                <th className="px-2 py-2">
                  <input
                    type="checkbox"
                    aria-label={t.ev_todas}
                    title={t.ev_todas}
                    disabled={aCarregar || aMarcar || !total}
                    checked={total > 0 && marcadas.size >= total}
                    ref={el => { if (el) el.indeterminate = marcadas.size > 0 && marcadas.size < total }}
                    onChange={e => (e.target.checked ? marcarTodas() : setEscolha({ filtros, ids: new Set() }))}
                    className={`block h-4 w-4 accent-park-600 cursor-pointer ${aMarcar ? 'animate-pulse' : ''}`}
                  />
                </th>
              )}
              {colunas.map((c, i) => {
                const sentido = ordemAtual === c.chave ? 'asc' : ordemAtual === `-${c.chave}` ? 'desc' : ''
                return (
                  <th key={c.chave} aria-sort={sentido ? (sentido === 'asc' ? 'ascending' : 'descending') : undefined} className={`p-0 ${FIXAS[c.chave] ?? ''} ${FIXAS[c.chave] ? 'bg-gray-100' : ''}`}>
                    <Cabecalho nome={c.nome} ordem={sentido} aoOrdenar={() => irPara({ ordem: sentido === 'asc' ? `-${c.chave}` : c.chave })} filtro={filtrosColunas[i]} />
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {aCarregar ? (
              <tr><td colSpan={nColunas} className="px-4 py-8 text-center text-gray-400">{t.a_carregar}</td></tr>
            ) : !dados?.enquiries.length ? (
              <tr><td colSpan={nColunas} className="px-4 py-8 text-center text-gray-400">{t.vazio}</td></tr>
            ) : (
              dados.enquiries.map((e, i) => (
                <tr key={e._id} className={marcadas.has(e._id) ? 'bg-park-50' : 'bg-white hover:bg-gray-50'}>
                  <td className="pl-2 pr-1 py-2 text-right text-xs text-gray-500">{i + 1}</td>
                  {podeMarcar && <td className="px-2 py-2"><input type="checkbox" disabled={aMarcar} aria-label={t.ev_escolher.replace('{n}', e.numero)} checked={marcadas.has(e._id)} onChange={ev => marcar(e._id, ev.target.checked)} className="block h-4 w-4 accent-park-600 cursor-pointer" /></td>}
                  <td title={e.nome} className={`px-2 py-2 font-medium text-gray-900 truncate bg-inherit ${FIXAS.nome}`}><Link href={`/crm/leads/${e._id}`} className="hover:underline">{e.nome}</Link></td>
                  <td title={e.apelido} className={`px-2 py-2 font-medium text-gray-900 truncate bg-inherit ${FIXAS.apelido}`}>{e.apelido}</td>
                  <td className="px-2 py-2 whitespace-nowrap">
                    <Link href={`/crm/leads/${e._id}`} className="text-park-700 hover:underline font-medium">{e.numero}</Link>
                  </td>
                  <td title={e.empresa} className="px-2 py-2 text-gray-700 max-w-[9rem] truncate">{gestor && e.empresa && e.cliente?.empresaId ? <Link href={`/crm/empresas/${e.cliente.empresaId}`} className="text-park-700 hover:underline">{e.empresa}</Link> : e.empresa || '—'}</td>
                  <td className="px-2 py-2"><EtiquetaTipo lead={e} /></td>
                  <td className="px-2 py-2 text-gray-700">{t.tiposEvento[e.tipoEvento ?? ''] ?? ''}</td>
                  <td className="px-2 py-2 whitespace-nowrap">
                    {e.faseAnterior && <span className="block mb-0.5 text-xs text-gray-500">{t.fases[e.faseAnterior]} <ArrowRightIcon className="inline h-3 w-3" /></span>}
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${corFase(e.fase)}`}>{t.fases[e.fase]}</span>
                    {e.bloqueio?.aceiteEm ? <CheckCircleIcon className="inline h-4 w-4 ml-1 text-green-600" title={t.pre_aceite.replace('{d}', new Date(e.bloqueio.aceiteEm).toLocaleString('pt-PT'))} /> : e.bloqueio && new Date(e.bloqueio.ate) > new Date() && <LockClosedIcon className="inline h-4 w-4 ml-1 text-amber-600" title={t.pre_ativa.replace('{d}', new Date(e.bloqueio.ate).toLocaleString('pt-PT'))} />}
                    {estaAtrasada(e) && <span className="ml-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-red-600 text-white">{t.overdue}</span>}
                  </td>
                  <td className="px-2 py-2 whitespace-nowrap">
                    {!FASES_FECHADAS.includes(e.fase) && <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${corParada(e.ultimoMovimento ?? e.createdAt)}`}>{haQuanto(t, e.ultimoMovimento ?? e.createdAt)}</span>}
                  </td>
                  <td className="px-2 py-2 text-gray-700">{e.enviada?.todos ? t.todos_func : nomesResponsaveis(e)}</td>
                  <td className="px-2 py-2 text-gray-700 whitespace-nowrap">{dataPT(e.dataPretendida)}</td>
                  <td className="px-2 py-2 text-gray-700">{e.pessoas || ''}</td>
                  <td className="px-2 py-2 text-gray-700">{(t.origens[e.origem] ?? e.origem).split(' (')[0]}</td>
                  <td className="px-2 py-2 text-xs text-gray-500">{[e.telefone, e.email].filter(Boolean).map(x => <span key={x} title={x} className="block max-w-[9rem] truncate">{x}</span>)}</td>
                  <td className="px-2 py-2 text-gray-500 whitespace-nowrap">{new Date(e.createdAt).toLocaleDateString('pt-PT')}</td>
                  <td className="px-2 py-2 text-gray-700">{e.criadoPor?.nome}</td>
                </tr>
              ))
            )}
          </tbody>
          {/* Da largura da tabela, para se ver o fundo mesmo depois de andar para o lado; sobe 40rem para ler as seguintes antes de lá chegar */}
          {temMais && <tfoot aria-hidden><tr><td colSpan={nColunas} className="relative p-0"><div ref={fundo} className="absolute bottom-0 inset-x-0 h-[40rem] pointer-events-none" /></td></tr></tfoot>}
        </table>
      </div>
      {verFiltros && <PainelFiltros filtros={filtrosColunas.filter((x): x is Filtro => !!x)} aoLimpar={limparFiltros} aoFechar={() => setVerFiltros(false)} />}
      </div>

      <div className="px-4 py-2 min-h-[3.25rem] flex items-center justify-between gap-3 text-sm text-gray-600 border-t border-gray-200">
        <span role="status">
          {aLerMais ? t.a_mostrar_mais : dados && total > 0 && t.mostradas.replace('{a}', String(dados.enquiries.length)).replace('{n}', String(total))}
          {falhou && <button type="button" onClick={mostrarMais} className="ml-2 text-park-700 font-semibold hover:underline">{t.mostrar_mais}</button>}
        </span>
        {(esquerda || direita) && (
          <span className="flex items-center gap-2">
            {t.colunas}
            <button type="button" disabled={!esquerda} onClick={() => andar(-1)} aria-label={t.col_esquerda} title={t.col_esquerda} className={SETA}><ChevronLeftIcon className="h-5 w-5" strokeWidth={2.5} /></button>
            <button type="button" disabled={!direita} onClick={() => andar(1)} aria-label={t.col_direita} title={t.col_direita} className={SETA}><ChevronRightIcon className="h-5 w-5" strokeWidth={2.5} /></button>
          </span>
        )}
      </div>
    </div>
    </>
  )
}
