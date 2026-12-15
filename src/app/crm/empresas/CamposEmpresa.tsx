'use client'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import type { DadosEmpresa } from '@/lib/crm/clientes'
import { PAISES, nomePais } from '@/lib/crm/paises'

export type EmpresaCRM = DadosEmpresa & { _id: string; pessoas: number }
export const EMPRESA_VAZIA: DadosEmpresa = { nome: '', nif: '', email: '', morada: '', cidade: '', codigoPostal: '', pais: 'PT' }
/** Os dados de uma empresa que já existe; sem nenhuma, os de uma nova. */
export const paraEmpresa = (e: any): DadosEmpresa => (e?.nome ? Object.fromEntries(Object.keys(EMPRESA_VAZIA).map(k => [k, e[k] ?? ''])) as DadosEmpresa : EMPRESA_VAZIA)

export const campo = 'w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-park-500'

export function Campo({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <label className={`block ${className ?? ''}`}>
      <span className="block text-xs font-medium text-gray-600 mb-1">{label}</span>
      {children}
    </label>
  )
}

/** Nome da empresa, com as que já existem à escolha. Quando o nome é de uma que já existe, aoMudar recebe-a também. */
export function NomeEmpresa({ valor, aoMudar }: { valor: string; aoMudar: (nome: string, existente?: EmpresaCRM) => void }) {
  const id = useId()
  const t = translations[useLanguage().language]
  const [empresas, setEmpresas] = useState<EmpresaCRM[]>([])
  useEffect(() => {
    fetch('/api/crm/empresas').then(r => (r.ok ? r.json() : { empresas: [] })).then(j => setEmpresas(j.empresas)).catch(() => {})
  }, [])
  return (
    <>
      <input
        list={id} value={valor} maxLength={200} autoComplete="off" placeholder={t.crm_company_write} className={campo}
        onChange={e => aoMudar(e.target.value, empresas.find(x => x.nome.toLowerCase() === e.target.value.trim().toLowerCase()))}
      />
      <datalist id={id}>{empresas.map(e => <option key={e._id} value={e.nome}>{e.nif}</option>)}</datalist>
    </>
  )
}

/** Portugal primeiro e os outros por ordem alfabética. */
export function EscolherPais({ valor, aoMudar, className }: { valor: string; aoMudar: (pais: string) => void; className: string }) {
  const { language } = useLanguage()
  const [pt, ...outros] = PAISES.map(p => ({ p, nome: nomePais(p, language) }))
  return (
    <select value={valor} onChange={e => aoMudar(e.target.value)} className={className}>
      {!valor && <option value="">—</option>}
      {[pt, ...outros.sort((a, b) => a.nome.localeCompare(b.nome, language))].map(({ p, nome }) => <option key={p} value={p}>{nome}</option>)}
    </select>
  )
}

/** NIF, morada, país e email da empresa. */
export default function CamposEmpresa({ v, aoMudar, semNif }: { v: DadosEmpresa; aoMudar: (e: DadosEmpresa) => void; semNif?: boolean }) {
  const { language } = useLanguage()
  const t = translations[language]
  const caixa = (k: keyof DadosEmpresa, label: string, maxLength: number) => (
    <Campo label={label}>
      <input type={k === 'email' ? 'email' : 'text'} value={v[k]} onChange={e => aoMudar({ ...v, [k]: e.target.value })} maxLength={maxLength} className={campo} />
    </Campo>
  )
  return (
    <>
      {!semNif && caixa('nif', t.crm_company_vat, 30)}
      {caixa('email', t.crm_company_email, 200)}
      {caixa('morada', t.crm_company_address, 300)}
      {caixa('codigoPostal', t.crm_postcode, 20)}
      {caixa('cidade', t.crm_city, 80)}
      <Campo label={t.crm_country}><EscolherPais valor={v.pais} aoMudar={pais => aoMudar({ ...v, pais })} className={campo} /></Campo>
    </>
  )
}
