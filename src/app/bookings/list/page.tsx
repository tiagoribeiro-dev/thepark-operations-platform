'use client'
import Link from '@/app/components/LinkLista'
import { Suspense, useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import PreReservas from '@/app/components/PreReservas'
import BotaoExcel from '@/app/components/BotaoExcel'
import { dinheiro, lerTudo } from '@/lib/excel'
import { A_LER_FILTROS, useFiltrosNoEndereco } from '@/lib/crm/filtrosGuardados'
import { useTextosBooking, euros, corEstado, dataPT, hojeISO, somarDias, type Autores } from '../textos'

type Linha = {
  _id: string; numero: string; estado: string; tipo: string; data: string; hora: string
  pessoas: number; nomeCliente: string; descricao?: string; total: number; emFalta: number; autores?: Autores
}
type Resposta = { bookings: Linha[]; total: number; pagina: number; paginas: number }

export default function Pagina() {
  return (
    <Suspense>
      <ListaBookings />
    </Suspense>
  )
}

const VISTAS = ['hoje', 'proximas', 'pre', 'passadas', 'todas', 'vendas'] as const

/** Intervalo de datas de cada vista (como as list views do BookNow). */
function intervalo(vista: string) {
  const hoje = hojeISO()
  if (vista === 'hoje') return { de: hoje, ate: hoje }
  if (vista === 'proximas') return { de: hoje, ate: somarDias(hoje, 30) }
  if (vista === 'passadas') return { de: '', ate: somarDias(hoje, -1) }
  return { de: '', ate: '' }
}

function ListaBookings() {
  const t = useTextosBooking()
  const router = useRouter()
  const params = useSearchParams()
  const { pronto, guardar } = useFiltrosNoEndereco('reservas', ['vista', 'estado'])
  const q = params.get('q') ?? ''
  const estado = params.get('estado') ?? ''
  const vista = params.get('vista') ?? 'proximas'
  const pagina = Math.max(1, parseInt(params.get('pagina') ?? '1') || 1)

  const [dados, setDados] = useState<Resposta | null>(null)
  const [aCarregar, setACarregar] = useState(true)
  const [pesquisa, setPesquisa] = useState(q)
  useEffect(() => setPesquisa(q), [q])

  const irPara = useCallback(
    (mudar: Record<string, string>) => {
      if (!pronto) return
      const p = new URLSearchParams(params.toString())
      for (const [k, v] of Object.entries(mudar)) (v ? p.set(k, v) : p.delete(k))
      guardar(p)
      router.push(`/bookings/list${p.toString() ? `?${p}` : ''}`)
    },
    [params, router, pronto], // eslint-disable-line react-hooks/exhaustive-deps
  )

  const url = `/api/crm/bookings?${new URLSearchParams({ q, estado, ...intervalo(vista), ordem: vista === 'passadas' || vista === 'vendas' ? 'desc' : '', vendas: vista === 'vendas' ? 'so' : '' })}`
  useEffect(() => {
    if (vista === 'pre' || !pronto) return
    setACarregar(true)
    fetch(`${url}&pagina=${pagina}`)
      .then(r => (r.ok ? r.json() : null))
      .then(setDados)
      .finally(() => setACarregar(false))
  }, [url, vista, pagina, pronto])

  const nomeVista = { hoje: t.vista_hoje, proximas: t.vista_proximas, pre: t.k_pre, passadas: t.vista_passadas, todas: t.vista_todas, vendas: t.v_vendas }
  const linhas = dados?.bookings ?? []
  const paraExcel = async () => [
    [t.col_numero, t.col_data, t.col_hora, t.col_cliente, t.descricao, t.col_tipo, t.col_pessoas, t.col_total, t.col_falta, t.feito_por, t.col_estado],
    ...(await lerTudo<Linha>(url, 'bookings')).map(b => [b.numero, b.data, b.hora, b.nomeCliente, b.descricao, t.tipos[b.tipo], b.pessoas || null, dinheiro(b.total), dinheiro(b.emFalta), b.autores?.criou, t.estados[b.estado]]),
  ]

  return (
    <div className={`bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden ${pronto ? '' : A_LER_FILTROS}`}>
      <div className="p-4 border-b border-gray-200 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-xl font-bold text-gray-900">{t.titulo}</h1>
          {vista !== 'pre' && <p className="text-xs text-gray-500">{t.itens.replace('{n}', String(dados?.total ?? 0))}</p>}
        </div>
        {vista !== 'pre' && <BotaoExcel nome={`${t.titulo} - ${nomeVista[vista as keyof typeof nomeVista] ?? vista}`} tabela={paraExcel} />}
      </div>

      <div className="p-4 flex flex-wrap gap-3 border-b border-gray-200 items-center">
        <div className="flex rounded-full border border-gray-300 overflow-hidden text-sm">
          {VISTAS.map(v => (
            <button
              key={v}
              onClick={() => irPara({ vista: v === 'proximas' ? '' : v, pagina: '' })}
              className={`px-3 py-1.5 ${vista === v ? 'bg-park-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
            >
              {nomeVista[v]}
            </button>
          ))}
        </div>
        {vista !== 'pre' && <>
        <select value={estado} onChange={e => irPara({ estado: e.target.value, pagina: '' })} className="px-3 py-1.5 text-sm border border-gray-300 rounded-full">
          <option value="">{t.todos_estados}</option>
          {Object.entries(t.estados).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        </select>
        <form onSubmit={e => { e.preventDefault(); irPara({ q: pesquisa.trim(), pagina: '' }) }} className="flex-1 min-w-[200px]">
          <input
            value={pesquisa}
            onChange={e => setPesquisa(e.target.value)}
            placeholder={t.pesquisar}
            className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-full focus:outline-none focus:ring-2 focus:ring-park-500"
          />
        </form>
        </>}
      </div>

      {vista === 'pre' ? <div className="p-4"><PreReservas /></div> : <>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-2">{t.col_numero}</th>
              <th className="px-4 py-2">{t.col_data}</th>
              <th className="px-4 py-2">{t.col_hora}</th>
              <th className="px-4 py-2">{t.col_cliente}</th>
              <th className="px-4 py-2">{t.col_tipo}</th>
              <th className="px-4 py-2">{t.col_pessoas}</th>
              <th className="px-4 py-2 text-right">{t.col_total}</th>
              <th className="px-4 py-2 text-right">{t.col_falta}</th>
              <th className="px-4 py-2">{t.feito_por}</th>
              <th className="px-4 py-2">{t.col_estado}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {aCarregar ? (
              <tr><td colSpan={10} className="px-4 py-8 text-center text-gray-400">{t.a_carregar}</td></tr>
            ) : !linhas.length ? (
              <tr><td colSpan={10} className="px-4 py-8 text-center text-gray-400">{t.vazio}</td></tr>
            ) : (
              linhas.map(b => (
                <tr key={b._id} className={b.estado === 'provisional' ? 'bg-amber-100 hover:bg-amber-200' : 'hover:bg-gray-50'}>
                  <td className="px-4 py-2 whitespace-nowrap">
                    <Link href={`/bookings/${b._id}`} className="text-park-700 hover:underline font-medium">{b.numero}</Link>
                  </td>
                  <td className="px-4 py-2 text-gray-700 whitespace-nowrap">{dataPT(b.data)}</td>
                  <td className="px-4 py-2 text-gray-700">{b.hora}</td>
                  <td className="px-4 py-2 text-gray-900">
                    {b.nomeCliente}
                    {b.descricao && <span className="block text-xs text-gray-500">{b.descricao}</span>}
                  </td>
                  <td className="px-4 py-2 text-gray-700">{t.tipos[b.tipo]}</td>
                  <td className="px-4 py-2 text-gray-700">{b.pessoas || ''}</td>
                  <td className="px-4 py-2 text-right text-gray-900 whitespace-nowrap">{euros(b.total)}</td>
                  <td className={`px-4 py-2 text-right whitespace-nowrap ${b.emFalta > 0 ? 'text-red-700 font-medium' : 'text-gray-500'}`}>{euros(b.emFalta)}</td>
                  <td className="px-4 py-2 text-gray-700">
                    {b.autores?.criou || '—'}
                    {!!b.autores?.recebeu?.length && <span className="block text-xs text-gray-500">{t.recebido_por} {b.autores.recebeu.join(', ')}</span>}
                    {b.autores?.faturou && <span className="block text-xs text-gray-500">{t.faturado_por} {b.autores.faturou}</span>}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${corEstado(b.estado)}`}>{t.estados[b.estado]}</span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {dados && dados.paginas > 1 && (
        <div className="p-4 flex items-center justify-between text-sm border-t border-gray-200">
          <button disabled={pagina <= 1} onClick={() => irPara({ pagina: String(pagina - 1) })} className="px-3 py-1.5 border border-gray-300 rounded-full disabled:opacity-40">{t.anterior}</button>
          <span className="text-gray-500">{t.pagina.replace('{p}', String(pagina)).replace('{n}', String(dados.paginas))}</span>
          <button disabled={pagina >= dados.paginas} onClick={() => irPara({ pagina: String(pagina + 1) })} className="px-3 py-1.5 border border-gray-300 rounded-full disabled:opacity-40">{t.seguinte}</button>
        </div>
      )}
      </>}
    </div>
  )
}
