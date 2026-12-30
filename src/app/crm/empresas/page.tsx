'use client'
import Link from '@/app/components/LinkLista'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { PlusIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import type { DadosEmpresa } from '@/lib/crm/clientes'
import { nomePais } from '@/lib/crm/paises'
import { EMPRESA_VAZIA, type EmpresaCRM } from './CamposEmpresa'
import BotaoExcel from '@/app/components/BotaoExcel'
import FormEmpresa from './FormEmpresa'

export default function Empresas() {
  const { language } = useLanguage()
  const t = translations[language]
  const router = useRouter()
  const [empresas, setEmpresas] = useState<EmpresaCRM[] | null>(null)
  const [erro, setErro] = useState(false)
  const [q, setQ] = useState('')
  const [nova, setNova] = useState(false)
  const [mostrar, setMostrar] = useState(100) // com milhares de empresas, desenhar todas tornava a pesquisa lenta

  useEffect(() => {
    fetch('/api/crm/empresas').then(r => (r.ok ? r.json() : Promise.reject())).then(j => setEmpresas(j.empresas)).catch(() => setErro(true))
  }, [])

  const criar = async (v: DadosEmpresa) => {
    const r = await fetch('/api/crm/empresas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v) })
    if (r.ok) router.push(`/crm/empresas/${(await r.json())._id}`)
    return r
  }
  const visiveis = (empresas ?? []).filter(e => `${e.nome} ${e.nif} ${e.cidade}`.toLowerCase().includes(q.trim().toLowerCase()))

  return (
    <div className="bg-white rounded-lg border border-gray-200">
      <div className="p-4 border-b border-gray-200 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold text-gray-900 mr-auto">{t.crm_nav_companies}</h1>
        {empresas && <BotaoExcel nome={t.crm_nav_companies} tabela={() => [[t.crm_company, t.crm_vat, t.crm_email, t.crm_address, t.crm_country, t.crm_people], ...visiveis.map(e => [e.nome, e.nif, e.email, [e.morada, e.codigoPostal, e.cidade].filter(Boolean).join(', '), nomePais(e.pais, language), e.pessoas])]} />}
        <button onClick={() => setNova(true)} className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-park-600 text-white rounded-md hover:bg-park-700">
          <PlusIcon className="h-4 w-4" />{t.crm_new_company}
        </button>
      </div>
      {nova && <div className="p-4 border-b border-gray-200"><FormEmpresa inicial={EMPRESA_VAZIA} aoGuardar={criar} aoCancelar={() => setNova(false)} /></div>}
      <div className="p-4 border-b border-gray-200">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={t.crm_search_companies} aria-label={t.crm_search_companies} className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-park-500" />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>{[t.crm_company, t.crm_vat, t.crm_address, t.crm_country, t.crm_people].map(x => <th key={x} className="px-4 py-2">{x}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {visiveis.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-400">{erro ? t.crm_error : !empresas ? t.crm_loading : t.crm_no_companies}</td></tr>
            ) : visiveis.slice(0, mostrar).map(e => (
              <tr key={e._id} className="hover:bg-gray-50">
                <td className="px-4 py-2"><Link href={`/crm/empresas/${e._id}`} className="text-park-700 hover:underline font-medium">{e.nome}</Link></td>
                <td className="px-4 py-2 text-gray-700">{e.nif}</td>
                <td className="px-4 py-2 text-gray-700">{[e.morada, e.codigoPostal, e.cidade].filter(Boolean).join(', ')}</td>
                <td className="px-4 py-2 text-gray-700">{nomePais(e.pais, language)}</td>
                <td className="px-4 py-2 text-gray-700">{e.pessoas}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {visiveis.length > mostrar && (
          <button onClick={() => setMostrar(m => m + 100)} className="w-full py-3 text-sm text-park-700 hover:bg-gray-50 border-t border-gray-100">
            {t.crm_show_more} ({visiveis.length - mostrar})
          </button>
        )}
      </div>
    </div>
  )
}
