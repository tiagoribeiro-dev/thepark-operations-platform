'use client'
import Link from '@/app/components/LinkLista'
import { Suspense, useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { PlusIcon, ArrowDownTrayIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import { normalizarRole } from '@/lib/permissoes'
import { nomeOrigem } from '@/app/crm/textos'
import { A_LER_FILTROS, useFiltrosNoEndereco } from '@/lib/crm/filtrosGuardados'
import { dia, lerTudo } from '@/lib/excel'
import BotaoExcel from '@/app/components/BotaoExcel'

type Linha = {
  _id: string
  tipo: 'B2C' | 'B2B'
  nome: string
  apelido?: string
  email?: string
  telefone?: string
  cidade?: string
  origem: string
  funcao?: string
  empresa?: { nome?: string }
  empresaId?: string
  createdAt: string
}
type Resposta = { clientes: Linha[]; total: number; pagina: number; paginas: number }

export default function Pagina() {
  return (
    <Suspense>
      <ListaClientes />
    </Suspense>
  )
}

function ListaClientes() {
  const { language } = useLanguage()
  const t = translations[language]
  const router = useRouter()
  const params = useSearchParams()
  const { pronto, guardar } = useFiltrosNoEndereco('contas', ['tipo'])
  const { data: session } = useSession()
  const isAdmin = normalizarRole(session?.user?.role) === 'admin'

  const q = params.get('q') ?? ''
  const tipo = params.get('tipo') ?? ''
  const pagina = Math.max(1, parseInt(params.get('pagina') ?? '1') || 1)

  const [dados, setDados] = useState<Resposta | null>(null)
  const [aCarregar, setACarregar] = useState(true)
  const [pesquisa, setPesquisa] = useState(q)
  const [aviso, setAviso] = useState('')
  const [aImportar, setAImportar] = useState(false)

  useEffect(() => setPesquisa(q), [q])

  // Muda os filtros no endereço (assim o "voltar" do browser funciona e dá para partilhar o link)
  const irPara = useCallback(
    (mudar: Record<string, string>) => {
      if (!pronto) return
      const p = new URLSearchParams(params.toString())
      for (const [k, v] of Object.entries(mudar)) (v ? p.set(k, v) : p.delete(k))
      guardar(p)
      router.push(`/crm/accounts${p.toString() ? `?${p}` : ''}`)
    },
    [params, router, pronto], // eslint-disable-line react-hooks/exhaustive-deps
  )

  const carregar = useCallback(async () => {
    setACarregar(true)
    try {
      const p = new URLSearchParams({ q, tipo, pagina: String(pagina) })
      const r = await fetch(`/api/crm/clientes?${p}`)
      setDados(r.ok ? await r.json() : null)
    } finally {
      setACarregar(false)
    }
  }, [q, tipo, pagina])

  useEffect(() => { if (pronto) carregar() }, [carregar, pronto])

  const importar = async () => {
    setAImportar(true)
    setAviso('')
    try {
      const r = await fetch('/api/crm/clientes/importar', { method: 'POST' })
      const j = await r.json()
      setAviso(r.ok ? t.crm_import_done.replace('{n}', j.novos).replace('{m}', j.existentes) : t.crm_error)
      if (r.ok) carregar()
    } catch {
      setAviso(t.crm_error)
    } finally {
      setAImportar(false)
    }
  }

  const paraExcel = async () => [
    [t.crm_col_name, t.crm_col_last, t.crm_col_type, t.crm_company, t.crm_email, t.crm_phone, t.crm_city, t.crm_col_source, t.crm_col_created],
    ...(await lerTudo<Linha>(`/api/crm/clientes?${new URLSearchParams({ q, tipo })}`, 'clientes')).map(c => [c.nome, c.apelido, c.tipo === 'B2B' ? t.crm_type_b2b : t.crm_type_b2c, c.empresa?.nome, c.email, c.telefone, c.cidade, nomeOrigem(t, c.origem), dia(c.createdAt)]),
  ]

  return (
    <div className={`bg-white rounded-lg border border-gray-200 ${pronto ? '' : A_LER_FILTROS}`}>
      {/* Cabeçalho da lista */}
      <div className="p-4 border-b border-gray-200 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-xl font-bold text-gray-900">{t.crm_clients_title}</h1>
          <p className="text-xs text-gray-500">{t.crm_total.replace('{n}', String(dados?.total ?? 0))}</p>
        </div>
        <BotaoExcel nome={t.crm_clients_title} tabela={paraExcel} />
        {isAdmin && (
          <button
            onClick={importar}
            disabled={aImportar}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <ArrowDownTrayIcon className="h-4 w-4" />
            {t.crm_import_checkin}
          </button>
        )}
        <Link
          href="/crm/accounts/new"
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-park-600 text-white rounded-md hover:bg-park-700"
        >
          <PlusIcon className="h-4 w-4" />
          {t.crm_new_client}
        </Link>
      </div>

      {aviso && <p className="px-4 py-2 text-sm bg-park-50 text-park-800 border-b border-park-100">{aviso}</p>}

      {/* Filtros */}
      <div className="p-4 flex flex-wrap gap-3 border-b border-gray-200">
        <form
          onSubmit={e => { e.preventDefault(); irPara({ q: pesquisa.trim(), pagina: '' }) }}
          className="flex-1 min-w-[200px]"
        >
          <input
            value={pesquisa}
            onChange={e => setPesquisa(e.target.value)}
            placeholder={t.crm_search_placeholder}
            className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-park-500"
          />
        </form>
        <select
          value={tipo}
          onChange={e => irPara({ tipo: e.target.value, pagina: '' })}
          className="px-3 py-1.5 text-sm border border-gray-300 rounded-md"
        >
          <option value="">{t.crm_all}</option>
          <option value="B2C">{t.crm_type_b2c}</option>
          <option value="B2B">{t.crm_type_b2b}</option>
        </select>
      </div>

      {/* Tabela */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-2">{t.crm_col_name}</th>
              <th className="px-4 py-2">{t.crm_col_last}</th>
              <th className="px-4 py-2">{t.crm_col_type}</th>
              <th className="px-4 py-2">{t.crm_company}</th>
              <th className="px-4 py-2">{t.crm_email}</th>
              <th className="px-4 py-2">{t.crm_phone}</th>
              <th className="px-4 py-2">{t.crm_city}</th>
              <th className="px-4 py-2">{t.crm_col_source}</th>
              <th className="px-4 py-2">{t.crm_col_created}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {aCarregar ? (
              <tr><td colSpan={9} className="px-4 py-8 text-center text-gray-400">{t.crm_loading}</td></tr>
            ) : !dados?.clientes.length ? (
              <tr><td colSpan={9} className="px-4 py-8 text-center text-gray-400">{q || tipo ? t.crm_no_results : t.crm_empty}</td></tr>
            ) : (
              dados.clientes.map(c => (
                <tr key={c._id} className="hover:bg-gray-50">
                  <td className="px-4 py-2">
                    <Link href={`/crm/accounts/${c._id}`} className="text-park-700 hover:underline font-medium">{c.nome}</Link>
                  </td>
                  <td className="px-4 py-2 font-medium text-gray-900">{c.apelido}</td>
                  <td className="px-4 py-2">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${c.tipo === 'B2B' ? 'bg-indigo-100 text-indigo-800' : 'bg-gray-100 text-gray-700'}`}>
                      {c.tipo === 'B2B' ? t.crm_type_b2b : t.crm_type_b2c}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-gray-700">
                    {c.empresaId ? <Link href={`/crm/empresas/${c.empresaId}`} className="text-park-700 hover:underline">{c.empresa?.nome}</Link> : c.empresa?.nome || '—'}
                    {c.funcao && <span className="block text-xs text-gray-500">{c.funcao}</span>}
                  </td>
                  <td className="px-4 py-2 text-gray-700">{c.email}</td>
                  <td className="px-4 py-2 text-gray-700">{c.telefone}</td>
                  <td className="px-4 py-2 text-gray-700">{c.cidade}</td>
                  <td className="px-4 py-2 text-gray-700">{nomeOrigem(t, c.origem)}</td>
                  <td className="px-4 py-2 text-gray-500">{new Date(c.createdAt).toLocaleDateString('pt-PT')}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Paginação */}
      {dados && dados.paginas > 1 && (
        <div className="p-4 flex items-center justify-between text-sm border-t border-gray-200">
          <button
            disabled={pagina <= 1}
            onClick={() => irPara({ pagina: String(pagina - 1) })}
            className="px-3 py-1.5 border border-gray-300 rounded-md disabled:opacity-40"
          >
            {t.crm_prev}
          </button>
          <span className="text-gray-500">{t.crm_page.replace('{p}', String(pagina)).replace('{n}', String(dados.paginas))}</span>
          <button
            disabled={pagina >= dados.paginas}
            onClick={() => irPara({ pagina: String(pagina + 1) })}
            className="px-3 py-1.5 border border-gray-300 rounded-md disabled:opacity-40"
          >
            {t.crm_next}
          </button>
        </div>
      )}
    </div>
  )
}
