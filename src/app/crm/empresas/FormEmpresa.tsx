'use client'
import { useState, type FormEvent } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import type { DadosEmpresa } from '@/lib/crm/clientes'
import { mensagemErro } from '@/app/crm/textos'
import CamposEmpresa, { Campo, campo } from './CamposEmpresa'

export default function FormEmpresa({ inicial, aoGuardar, aoCancelar }: { inicial: DadosEmpresa; aoGuardar: (v: DadosEmpresa) => Promise<Response>; aoCancelar: () => void }) {
  const { language } = useLanguage()
  const t = translations[language]
  const [v, setV] = useState(inicial)
  const [erro, setErro] = useState('')
  const [aGuardar, setAGuardar] = useState(false)

  const submeter = async (e: FormEvent) => {
    e.preventDefault()
    e.stopPropagation() // pode estar aberto por cima de outro formulário (o da lead)
    setErro('')
    setAGuardar(true)
    const r = await aoGuardar(v).catch(() => null)
    setAGuardar(false)
    if (!r?.ok) setErro(mensagemErro(t, (await r?.json().catch(() => null))?.error))
  }

  return (
    <form onSubmit={submeter} className="space-y-4">
      {erro && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">{erro}</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        <Campo label={`${t.crm_company_name} *`}><input value={v.nome} onChange={e => setV({ ...v, nome: e.target.value })} required maxLength={200} className={campo} /></Campo>
        <CamposEmpresa v={v} aoMudar={setV} />
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={aoCancelar} className="px-4 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-50">{t.crm_cancel}</button>
        <button type="submit" disabled={aGuardar} className="px-4 py-1.5 text-sm bg-park-600 text-white rounded-md hover:bg-park-700 disabled:opacity-50">{aGuardar ? t.crm_saving : t.crm_save}</button>
      </div>
    </form>
  )
}
