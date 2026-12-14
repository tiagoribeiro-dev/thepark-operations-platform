'use client'
import Link from 'next/link'
import { Suspense, useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { PlusIcon, ArrowRightIcon, LockClosedIcon, CheckCircleIcon } from '@heroicons/react/24/outline'
import { useSession } from 'next-auth/react'
import { eGestor, normalizarRole } from '@/lib/permissoes'
import AvisoLeads from './AvisoLeads'
import { useTextosEnquiry, ORDEM_FASES, FASES_FECHADAS, corFase, estaAtrasada, dataPT, haQuanto, corParada } from './textos'

type Linha = {
  _id: string; numero: string; titulo: string; fase: string; nome: string; apelido?: string
  dataPretendida?: string; pessoas?: number; responsavel?: { nome?: string }; criadoPor?: { nome?: string }; enviada?: { todos?: boolean }; dataLimite?: string; createdAt: string; tipoEvento?: string; origem: string
  email?: string; telefone?: string; tipoCliente?: string; empresa?: string; cliente?: { empresaId?: string }; faseAnterior?: string; ultimoMovimento?: string; bloqueio?: { ate: string; aceiteEm?: string }
}
type Resposta = { enquiries: Linha[]; total: number; pagina: number; paginas: number }

export default function Pagina() {
  return (
    <Suspense>
      <ListaEnquiries />
    </Suspense>
  )
}

const VISTAS = ['abertas', 'minhas', 'paradas', 'atrasadas', 'todas'] as const

function ListaEnquiries() {
  const t = useTextosEnquiry()
  const router = useRouter()
  const params = useSearchParams()
  const role = useSession().data?.user?.role
  const gestor = eGestor(role)
  const admin = normalizarRole(role) === 'admin'
  const q = params.get('q') ?? ''
  const fase = params.get('fase') ?? ''
  const origem = params.get('origem') ?? ''
  const vista = params.get('vista') ?? 'abertas'
  const pagina = Math.max(1, parseInt(params.get('pagina') ?? '1') || 1)
  const FILTROS_EXTRA = ['criadaDe', 'criadaAte', 'experienciaDe', 'experienciaAte', 'responsavel'] as const
  const extra = Object.fromEntries(FILTROS_EXTRA.map(k => [k, params.get(k) ?? ''])) as Record<(typeof FILTROS_EXTRA)[number], string>
  const chaveExtra = JSON.stringify(extra)
  const [equipa, setEquipa] = useState<{ id: string; name: string; crm?: boolean }[]>([])
  useEffect(() => {
    if (admin) fetch('/api/employees').then(r => (r.ok ? r.json() : [])).then(setEquipa).catch(() => {})
  }, [admin])

  const [dados, setDados] = useState<Resposta | null>(null)
  const [aCarregar, setACarregar] = useState(true)
  const [pesquisa, setPesquisa] = useState(q)
  const [versao, setVersao] = useState(0) // muda quando se envia uma lead, para a lista voltar a ler
  useEffect(() => setPesquisa(q), [q])

  const irPara = useCallback(
    (mudar: Record<string, string>) => {
      const p = new URLSearchParams(params.toString())
      p.delete('eliminada') // a mensagem só aparece logo a seguir a eliminar
      for (const [k, v] of Object.entries(mudar)) (v ? p.set(k, v) : p.delete(k))
      router.push(`/crm/leads${p.toString() ? `?${p}` : ''}`)
    },
    [params, router],
  )

  useEffect(() => {
    setACarregar(true)
    fetch(`/api/crm/enquiries?${new URLSearchParams({ q, fase, origem, vista, pagina: String(pagina), ...JSON.parse(chaveExtra) })}`)
      .then(r => (r.ok ? r.json() : null))
      .then(setDados)
      .finally(() => setACarregar(false))
  }, [q, fase, origem, vista, pagina, versao, chaveExtra])

  const nomeVista = { abertas: t.vista_abertas, minhas: t.vista_minhas, paradas: t.vista_paradas, atrasadas: t.vista_atrasadas, todas: t.vista_todas, apagadas: t.vista_apagadas }
  const vistas = gestor ? [...VISTAS, 'apagadas' as const] : VISTAS

  return (
    <>
    {params.get('eliminada') === '1' && <p role="status" className="mb-3 text-sm font-semibold text-green-800 bg-green-50 border border-green-200 rounded-lg px-4 py-3">{t.eliminada_ok}</p>}
    {params.get('enviada') === '1' && <p role="status" className="mb-3 text-sm font-semibold text-green-800 bg-green-50 border border-green-200 rounded-lg px-4 py-3">{t.b2b_enviada}</p>}
    <AvisoLeads aoEnviar={() => setVersao(n => n + 1)} />
    <div className="bg-white rounded-lg border border-gray-200">
      <div className="p-4 border-b border-gray-200 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-xl font-bold text-gray-900">{t.titulo}</h1>
          <p className="text-xs text-gray-500">{t.itens.replace('{n}', String(dados?.total ?? 0))}</p>
        </div>
        <Link href="/crm/leads/new" className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-park-600 text-white rounded-md hover:bg-park-700">
          <PlusIcon className="h-4 w-4" />
          {t.nova}
        </Link>
      </div>

      {/* Vistas (como as "list views" do Salesforce) + filtros */}
      <div className="p-4 flex flex-wrap gap-3 items-center">
        <div className="flex rounded-md border border-gray-300 overflow-hidden text-sm">
          {vistas.map(v => (
            <button
              key={v}
              onClick={() => irPara({ vista: v === 'abertas' ? '' : v, pagina: '' })}
              className={`px-3 py-1.5 ${vista === v ? 'bg-park-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
            >
              {nomeVista[v]}
            </button>
          ))}
        </div>
        <select value={fase} onChange={e => irPara({ fase: e.target.value, pagina: '' })} className="px-3 py-1.5 text-sm border border-gray-300 rounded-md">
          <option value="">{t.todas_fases}</option>
          {ORDEM_FASES.map(f => <option key={f} value={f}>{t.fases[f]}</option>)}
        </select>
        <select value={origem} onChange={e => irPara({ origem: e.target.value, pagina: '' })} aria-label={t.origem} className="px-3 py-1.5 text-sm border border-gray-300 rounded-md">
          <option value="">{t.todas_origens}</option>
          {Object.entries(t.origens).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        </select>
        <form onSubmit={e => { e.preventDefault(); irPara({ q: pesquisa.trim(), pagina: '' }) }} className="flex-1 min-w-[200px]">
          <input
            value={pesquisa}
            onChange={e => setPesquisa(e.target.value)}
            placeholder={t.pesquisar}
            className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-park-500"
          />
        </form>
      </div>
      <div className="px-4 pb-4 -mt-1 flex flex-wrap gap-x-5 gap-y-2 border-b border-gray-200 items-center text-sm text-gray-700">
        {([['criada', t.f_criada], ['experiencia', t.f_experiencia]] as const).map(([k, nome]) => (
          <span key={k} className="flex items-center gap-1.5">
            {nome}
            <input type="date" value={extra[`${k}De`]} max={extra[`${k}Ate`] || undefined} onChange={e => irPara({ [`${k}De`]: e.target.value, pagina: '' })} aria-label={`${nome}: de`} className="px-2 py-1 border border-gray-300 rounded-md" />
            {t.f_ate}
            <input type="date" value={extra[`${k}Ate`]} min={extra[`${k}De`] || undefined} onChange={e => irPara({ [`${k}Ate`]: e.target.value, pagina: '' })} aria-label={`${nome}: ${t.f_ate}`} className="px-2 py-1 border border-gray-300 rounded-md" />
          </span>
        ))}
        {admin && (
          <select value={extra.responsavel} onChange={e => irPara({ responsavel: e.target.value, pagina: '' })} aria-label={t.f_resp_todos} className="px-3 py-1.5 border border-gray-300 rounded-md">
            <option value="">{t.f_resp_todos}</option>
            <option value="nenhum">{t.f_resp_nenhum}</option>
            {equipa.filter(e => e.crm !== false).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        )}
        {Object.values(extra).some(Boolean) && (
          <button type="button" onClick={() => irPara({ ...Object.fromEntries(FILTROS_EXTRA.map(k => [k, ''])), pagina: '' })} className="text-park-700 font-semibold hover:underline">{t.f_limpar}</button>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="px-3 py-2">{t.col_numero}</th>
              <th className="px-3 py-2">{t.col_nome}</th>
              <th className="px-3 py-2">{t.col_apelido}</th>
              <th className="px-3 py-2">{t.tipoCliente}</th>
              <th className="px-3 py-2">{t.empresa}</th>
              <th className="px-3 py-2">{t.col_contacto}</th>
              <th className="px-3 py-2">{t.col_fase}</th>
              <th className="px-3 py-2">{t.col_parada}</th>
              <th className="px-3 py-2">{t.col_evento}</th>
              <th className="px-3 py-2">{t.col_data}</th>
              <th className="px-3 py-2">{t.col_pessoas}</th>
              <th className="px-3 py-2">{t.origem}</th>
              <th className="px-3 py-2">{t.col_owner}</th>
              <th className="px-3 py-2">{t.criadaPor}</th>
              <th className="px-3 py-2">{t.col_criado}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {aCarregar ? (
              <tr><td colSpan={15} className="px-4 py-8 text-center text-gray-400">{t.a_carregar}</td></tr>
            ) : !dados?.enquiries.length ? (
              <tr><td colSpan={15} className="px-4 py-8 text-center text-gray-400">{t.vazio}</td></tr>
            ) : (
              dados.enquiries.map(e => (
                <tr key={e._id} className="hover:bg-gray-50">
                  <td className="px-3 py-2 whitespace-nowrap">
                    <Link href={`/crm/leads/${e._id}`} className="text-park-700 hover:underline font-medium">{e.numero}</Link>
                  </td>
                  <td className="px-3 py-2 font-medium text-gray-900"><Link href={`/crm/leads/${e._id}`} className="hover:underline">{e.nome}</Link></td>
                  <td className="px-3 py-2 font-medium text-gray-900">{e.apelido}</td>
                  <td className="px-3 py-2"><span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${e.tipoCliente === 'B2B' ? 'bg-indigo-100 text-indigo-800' : 'bg-gray-100 text-gray-700'}`}>{e.tipoCliente === 'B2B' ? 'B2B' : 'B2C'}</span></td>
                  <td className="px-3 py-2 text-gray-700">{gestor && e.empresa && e.cliente?.empresaId ? <Link href={`/crm/empresas/${e.cliente.empresaId}`} className="text-park-700 hover:underline">{e.empresa}</Link> : e.empresa || '—'}</td>
                  <td className="px-3 py-2 text-xs text-gray-500">{[e.telefone, e.email].filter(Boolean).map(x => <span key={x} className="block">{x}</span>)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {e.faseAnterior && <span className="text-xs text-gray-500">{t.fases[e.faseAnterior]} <ArrowRightIcon className="inline h-3 w-3" /> </span>}
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${corFase(e.fase)}`}>{t.fases[e.fase]}</span>
                    {e.bloqueio?.aceiteEm ? <CheckCircleIcon className="inline h-4 w-4 ml-1 text-green-600" title={t.pre_aceite.replace('{d}', new Date(e.bloqueio.aceiteEm).toLocaleString('pt-PT'))} /> : e.bloqueio && new Date(e.bloqueio.ate) > new Date() && <LockClosedIcon className="inline h-4 w-4 ml-1 text-amber-600" title={t.pre_ativa.replace('{d}', new Date(e.bloqueio.ate).toLocaleString('pt-PT'))} />}
                    {estaAtrasada(e) && <span className="ml-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-red-600 text-white">{t.overdue}</span>}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {!FASES_FECHADAS.includes(e.fase) && <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${corParada(e.ultimoMovimento ?? e.createdAt)}`}>{haQuanto(t, e.ultimoMovimento ?? e.createdAt)}</span>}
                  </td>
                  <td className="px-3 py-2 text-gray-700">{t.tiposEvento[e.tipoEvento ?? ''] ?? ''}</td>
                  <td className="px-3 py-2 text-gray-700 whitespace-nowrap">{dataPT(e.dataPretendida)}</td>
                  <td className="px-3 py-2 text-gray-700">{e.pessoas || ''}</td>
                  <td className="px-3 py-2 text-gray-700">{t.origens[e.origem] ?? e.origem}</td>
                  <td className="px-3 py-2 text-gray-700">{e.enviada?.todos ? t.todos_func : e.responsavel?.nome}</td>
                  <td className="px-3 py-2 text-gray-700">{e.criadoPor?.nome}</td>
                  <td className="px-3 py-2 text-gray-500 whitespace-nowrap">{new Date(e.createdAt).toLocaleDateString('pt-PT')}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {dados && dados.paginas > 1 && (
        <div className="p-4 flex items-center justify-between text-sm border-t border-gray-200">
          <button disabled={pagina <= 1} onClick={() => irPara({ pagina: String(pagina - 1) })} className="px-3 py-1.5 border border-gray-300 rounded-md disabled:opacity-40">{t.anterior}</button>
          <span className="text-gray-500">{t.pagina_n.replace('{p}', String(pagina)).replace('{n}', String(dados.paginas))}</span>
          <button disabled={pagina >= dados.paginas} onClick={() => irPara({ pagina: String(pagina + 1) })} className="px-3 py-1.5 border border-gray-300 rounded-md disabled:opacity-40">{t.seguinte}</button>
        </div>
      )}
    </div>
    </>
  )
}
