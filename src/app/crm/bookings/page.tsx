'use client'
import Link from 'next/link'
import { Suspense, useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { PlusIcon, CubeIcon } from '@heroicons/react/24/outline'
import { useTextosBooking, euros, corEstado, dataPT, hojeISO, somarDias } from './textos'

type Linha = {
  _id: string; numero: string; estado: string; tipo: string; data: string; hora: string
  pessoas: number; nomeCliente: string; descricao?: string; total: number; emFalta: number
}
type Resposta = { bookings: Linha[]; total: number; pagina: number; paginas: number }

export default function Pagina() {
  return (
    <Suspense>
      <ListaBookings />
    </Suspense>
  )
}

const VISTAS = ['hoje', 'proximas', 'passadas', 'todas'] as const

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
      const p = new URLSearchParams(params.toString())
      for (const [k, v] of Object.entries(mudar)) (v ? p.set(k, v) : p.delete(k))
      router.push(`/crm/bookings${p.toString() ? `?${p}` : ''}`)
    },
    [params, router],
  )

  useEffect(() => {
    setACarregar(true)
    const { de, ate } = intervalo(vista)
    fetch(`/api/crm/bookings?${new URLSearchParams({ q, estado, de, ate, pagina: String(pagina), ordem: vista === 'passadas' ? 'desc' : '' })}`)
      .then(r => (r.ok ? r.json() : null))
      .then(setDados)
      .finally(() => setACarregar(false))
  }, [q, estado, vista, pagina])

  const nomeVista = { hoje: t.vista_hoje, proximas: t.vista_proximas, passadas: t.vista_passadas, todas: t.vista_todas }
  const linhas = dados?.bookings ?? []

  return (
    <div className="bg-white rounded-lg border border-gray-200">
      <div className="p-4 border-b border-gray-200 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-xl font-bold text-gray-900">{t.titulo}</h1>
          <p className="text-xs text-gray-500">{t.itens.replace('{n}', String(dados?.total ?? 0))}</p>
        </div>
        <Link href="/crm/products" className="flex items-center gap-1.5 px-3 py-1.5 text-sm border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50">
          <CubeIcon className="h-4 w-4" />
          {t.p_titulo}
        </Link>
        <Link href="/crm/bookings/new" className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-park-600 text-white rounded-md hover:bg-park-700">
          <PlusIcon className="h-4 w-4" />
          {t.nova}
        </Link>
      </div>

      <div className="p-4 flex flex-wrap gap-3 border-b border-gray-200 items-center">
        <div className="flex rounded-md border border-gray-300 overflow-hidden text-sm">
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
        <select value={estado} onChange={e => irPara({ estado: e.target.value, pagina: '' })} className="px-3 py-1.5 text-sm border border-gray-300 rounded-md">
          <option value="">{t.todos_estados}</option>
          {Object.entries(t.estados).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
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
              <th className="px-4 py-2">{t.col_estado}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {aCarregar ? (
              <tr><td colSpan={9} className="px-4 py-8 text-center text-gray-400">{t.a_carregar}</td></tr>
            ) : !linhas.length ? (
              <tr><td colSpan={9} className="px-4 py-8 text-center text-gray-400">{t.vazio}</td></tr>
            ) : (
              linhas.map(b => (
                <tr key={b._id} className="hover:bg-gray-50">
                  <td className="px-4 py-2 whitespace-nowrap">
                    <Link href={`/crm/bookings/${b._id}`} className="text-park-700 hover:underline font-medium">{b.numero}</Link>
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
          <button disabled={pagina <= 1} onClick={() => irPara({ pagina: String(pagina - 1) })} className="px-3 py-1.5 border border-gray-300 rounded-md disabled:opacity-40">{t.anterior}</button>
          <span className="text-gray-500">{t.pagina.replace('{p}', String(pagina)).replace('{n}', String(dados.paginas))}</span>
          <button disabled={pagina >= dados.paginas} onClick={() => irPara({ pagina: String(pagina + 1) })} className="px-3 py-1.5 border border-gray-300 rounded-md disabled:opacity-40">{t.seguinte}</button>
        </div>
      )}
    </div>
  )
}
