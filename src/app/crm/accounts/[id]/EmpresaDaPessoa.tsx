'use client'
import Link from 'next/link'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { BuildingOffice2Icon, MagnifyingGlassIcon, PlusIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import type { DadosEmpresa } from '@/lib/crm/clientes'
import { PAISES, nomePais } from '@/lib/crm/paises'
import { mensagemErro } from '@/app/crm/textos'
import CamposEmpresa, { Campo, EMPRESA_VAZIA, campo, paraEmpresa, type EmpresaCRM } from '@/app/crm/empresas/CamposEmpresa'
import { paraValores } from '../FormCliente'

// Igual a limparNif do modelo da empresa (o NIF é a chave)
const limpar = (n: string) => n.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^PT(?=\d{9}$)/, '')

/** A empresa da pessoa. Para a ligar: escreve-se o NIF (os dados vêm das empresas que já temos ou do VIES),
 *  ou escolhe-se uma que já existe, ou preenche-se uma nova. */
export default function EmpresaDaPessoa({ cliente, aoMudar }: { cliente: any; aoMudar: () => Promise<void> }) {
  const { language } = useLanguage()
  const t = translations[language]
  const [aberto, setAberto] = useState(false)
  const [empresas, setEmpresas] = useState<EmpresaCRM[]>([])
  const [e, setE] = useState<DadosEmpresa>(EMPRESA_VAZIA)
  const [funcao, setFuncao] = useState('')
  const [aviso, setAviso] = useState('')
  const [estado, setEstado] = useState<'' | 'a_procurar' | 'a_guardar'>('')
  const [erro, setErro] = useState('')
  const atual = cliente.empresa?.nome ? cliente.empresa : null

  useEffect(() => {
    if (aberto) fetch('/api/crm/empresas').then(r => (r.ok ? r.json() : { empresas: [] })).then(j => setEmpresas(j.empresas)).catch(() => {})
  }, [aberto])

  const abrir = () => {
    setE(EMPRESA_VAZIA)
    setFuncao(cliente.funcao ?? '')
    setAviso('')
    setErro('')
    setAberto(true)
  }
  const escolher = (x?: EmpresaCRM) => {
    if (!x) return
    setE(paraEmpresa(x))
    setAviso(t.crm_company_known)
  }

  const procurar = async () => {
    const nif = limpar(e.nif)
    if (!nif) return
    setErro('')
    setAviso('')
    const ja = empresas.find(x => limpar(x.nif ?? '') === nif)
    if (ja) return escolher(ja)
    setEstado('a_procurar')
    const pais = /^[A-Z]{2}/.test(nif) ? nif.slice(0, 2) : e.pais || 'PT'
    const r = await fetch(`/api/crm/vies?${new URLSearchParams({ pais, nif })}`).catch(() => null)
    const j = await r?.json().catch(() => null)
    setEstado('')
    const achado = j?.achados?.[0]
    if (achado) {
      setE({ ...EMPRESA_VAZIA, pais: PAISES.includes(pais) ? pais : '', ...Object.fromEntries(Object.entries(achado).filter(([, v]) => v)), nif })
      setAviso(t.crm_vat_found)
    } else {
      setE({ ...e, nif })
      setAviso(r?.ok ? t.crm_vat_not_found : t.crm_vat_unavailable)
    }
  }

  const guardar = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!e.nome.trim()) return setErro(t.crm_required_company)
    setErro('')
    setEstado('a_guardar')
    const corpo = { ...paraValores(cliente), tipo: 'B2B', funcao, empresa: { ...e, nif: limpar(e.nif) } }
    const r = await fetch(`/api/crm/clientes/${cliente._id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }).catch(() => null)
    const j = await r?.json().catch(() => null)
    if (!r?.ok) {
      setEstado('')
      return setErro(mensagemErro(t, j?.error))
    }
    await aoMudar()
    setEstado('')
    setAberto(false)
  }

  const linha = (rotulo: string, valor: ReactNode) => (
    <div className="border-b border-gray-100 pb-2">
      <dt className="text-xs text-gray-500">{rotulo}</dt>
      <dd className="text-sm text-gray-900 break-words">{valor || '—'}</dd>
    </div>
  )

  return (
    <div className="mt-5 pt-4 border-t border-gray-200">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <h3 className="flex items-center gap-1.5 font-semibold text-gray-800 mr-auto"><BuildingOffice2Icon className="h-5 w-5" />{t.crm_company}</h3>
        {!aberto && (
          <button type="button" onClick={abrir} className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold border border-park-600 text-park-700 rounded-md hover:bg-park-50">
            <PlusIcon className="h-4 w-4" />{atual ? t.crm_change_company : t.crm_add_company}
          </button>
        )}
      </div>

      {!aberto && (atual ? (
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
          {linha(t.crm_company_name, cliente.empresaId ? <Link href={`/crm/empresas/${cliente.empresaId}`} className="font-semibold text-park-700 hover:underline">{atual.nome}</Link> : atual.nome)}
          {linha(t.crm_company_vat, atual.nif)}
          {linha(t.crm_role, cliente.funcao)}
          {linha(t.crm_company_email, atual.email)}
          {linha(t.crm_company_address, [atual.morada, atual.codigoPostal, atual.cidade].filter(Boolean).join(', '))}
          {linha(t.crm_country, nomePais(atual.pais, language))}
        </dl>
      ) : (
        <p className="text-sm text-gray-500">{t.crm_no_company}</p>
      ))}

      {aberto && (
        <form onSubmit={guardar} className="space-y-3 rounded-lg border border-park-200 bg-park-50/40 p-4">
          <p className="text-xs text-gray-600">{t.crm_vat_hint}</p>
          <div className="flex flex-wrap items-end gap-2">
            <Campo label={t.crm_company_vat} className="flex-1 min-w-[180px]">
              <input
                value={e.nif} maxLength={30} autoFocus inputMode="text" className={campo}
                onChange={x => setE({ ...e, nif: x.target.value })}
                onKeyDown={x => { if (x.key === 'Enter') { x.preventDefault(); procurar() } }}
              />
            </Campo>
            <button type="button" onClick={procurar} disabled={!e.nif.trim() || estado !== ''} className="flex items-center gap-1.5 px-4 py-1.5 text-sm font-semibold bg-park-600 text-white rounded-md hover:bg-park-700 disabled:opacity-50">
              <MagnifyingGlassIcon className={`h-4 w-4 ${estado === 'a_procurar' ? 'animate-pulse' : ''}`} />{estado === 'a_procurar' ? t.crm_searching : t.crm_vat_search}
            </button>
          </div>
          {empresas.length > 0 && (
            <select value="" onChange={x => escolher(empresas.find(y => y._id === x.target.value))} aria-label={t.crm_pick_company} className={campo}>
              <option value="">{t.crm_pick_company}</option>
              {empresas.map(x => <option key={x._id} value={x._id}>{x.nome}{x.nif ? ` · ${x.nif}` : ''}</option>)}
            </select>
          )}
          {aviso && <p role="status" className="text-sm text-park-800">{aviso}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Campo label={`${t.crm_company_name} *`}>
              <input value={e.nome} onChange={x => setE({ ...e, nome: x.target.value })} maxLength={200} className={campo} />
            </Campo>
            <Campo label={t.crm_role}>
              <input value={funcao} onChange={x => setFuncao(x.target.value)} maxLength={100} className={campo} />
            </Campo>
            <CamposEmpresa v={e} aoMudar={setE} semNif />
          </div>
          {erro && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">{erro}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAberto(false)} disabled={estado === 'a_guardar'} className="px-4 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50">{t.crm_cancel}</button>
            <button type="submit" disabled={estado !== ''} className="px-4 py-1.5 text-sm font-semibold bg-park-600 text-white rounded-md hover:bg-park-700 disabled:opacity-50">
              {estado === 'a_guardar' ? t.crm_saving : t.crm_save}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
