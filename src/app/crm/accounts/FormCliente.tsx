'use client'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import { mensagemErro } from '@/app/crm/textos'

export type ValoresCliente = {
  tipo: 'B2C' | 'B2B'
  nome: string
  apelido: string
  email: string
  telefone: string
  dataNascimento: string
  cidade: string
  idioma: string
  aceitaMarketing: boolean
  notas: string
  empresa: { nome: string; nif: string; email: string; morada: string; cidade: string; codigoPostal: string }
}

export const CLIENTE_VAZIO: ValoresCliente = {
  tipo: 'B2C', nome: '', apelido: '', email: '', telefone: '', dataNascimento: '', cidade: '',
  idioma: 'pt', aceitaMarketing: false, notas: '',
  empresa: { nome: '', nif: '', email: '', morada: '', cidade: '', codigoPostal: '' },
}

/** Converte o que vem da API para os valores do formulário (campos em falta ficam vazios). */
export function paraValores(c: any): ValoresCliente {
  return {
    ...CLIENTE_VAZIO,
    ...Object.fromEntries(Object.keys(CLIENTE_VAZIO).filter(k => k !== 'empresa' && c?.[k] != null).map(k => [k, c[k]])),
    empresa: { ...CLIENTE_VAZIO.empresa, ...(c?.empresa ?? {}) },
  } as ValoresCliente
}

const campo = 'w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-park-500'

function Campo({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-gray-600 mb-1">{label}</span>
      {children}
    </label>
  )
}

export default function FormCliente({
  inicial,
  aoGuardar,
  aoCancelar,
}: {
  inicial: ValoresCliente
  aoGuardar: (v: ValoresCliente) => Promise<{ erro?: unknown }>
  aoCancelar: () => void
}) {
  const { language } = useLanguage()
  const t = translations[language]
  const [v, setV] = useState<ValoresCliente>(inicial)
  const [aGuardar, setAGuardar] = useState(false)
  const [erro, setErro] = useState('')

  const mudar = <K extends keyof ValoresCliente>(k: K, valor: ValoresCliente[K]) => setV(a => ({ ...a, [k]: valor }))
  const mudarEmpresa = (k: keyof ValoresCliente['empresa'], valor: string) => setV(a => ({ ...a, empresa: { ...a.empresa, [k]: valor } }))

  const submeter = async (e: FormEvent) => {
    e.preventDefault()
    setErro('')
    if (!v.nome.trim() || !v.apelido.trim() || (!v.email.trim() && !v.telefone.trim())) return setErro(t.crm_required)
    setAGuardar(true)
    const r = await aoGuardar(v)
    setAGuardar(false)
    if (r.erro) setErro(mensagemErro(t, r.erro))
  }

  return (
    <form onSubmit={submeter} className="space-y-5">
      {erro && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">{erro}</p>}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Campo label={t.crm_type}>
          <select value={v.tipo} onChange={e => mudar('tipo', e.target.value as 'B2C' | 'B2B')} className={campo}>
            <option value="B2C">{t.crm_type_b2c}</option>
            <option value="B2B">{t.crm_type_b2b}</option>
          </select>
        </Campo>
        <Campo label={t.crm_language}>
          <select value={v.idioma} onChange={e => mudar('idioma', e.target.value)} className={campo}>
            <option value="pt">Português</option>
            <option value="en">English</option>
            <option value="es">Español</option>
            <option value="fr">Français</option>
            <option value="nl">Nederlands</option>
          </select>
        </Campo>
        <Campo label={`${t.crm_first_name} *`}>
          <input value={v.nome} onChange={e => mudar('nome', e.target.value)} maxLength={80} className={campo} />
        </Campo>
        <Campo label={`${t.crm_last_name} *`}>
          <input value={v.apelido} onChange={e => mudar('apelido', e.target.value)} maxLength={80} className={campo} />
        </Campo>
        <Campo label={t.crm_email}>
          <input type="email" value={v.email} onChange={e => mudar('email', e.target.value)} maxLength={200} className={campo} />
        </Campo>
        <Campo label={t.crm_phone}>
          <input value={v.telefone} onChange={e => mudar('telefone', e.target.value)} maxLength={30} className={campo} />
        </Campo>
        <Campo label={t.crm_dob}>
          <input type="date" value={v.dataNascimento} onChange={e => mudar('dataNascimento', e.target.value)} className={campo} />
        </Campo>
        <Campo label={t.crm_city}>
          <input value={v.cidade} onChange={e => mudar('cidade', e.target.value)} maxLength={80} className={campo} />
        </Campo>
      </div>

      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={v.aceitaMarketing} onChange={e => mudar('aceitaMarketing', e.target.checked)} className="h-4 w-4 accent-park-600" />
        {t.crm_marketing}
      </label>

      {v.tipo === 'B2B' && (
        <fieldset className="border border-gray-200 rounded-md p-4">
          <legend className="text-sm font-semibold text-gray-700 px-1">{t.crm_company}</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Campo label={t.crm_company_name}>
              <input value={v.empresa.nome} onChange={e => mudarEmpresa('nome', e.target.value)} maxLength={200} className={campo} />
            </Campo>
            <Campo label={t.crm_vat}>
              <input value={v.empresa.nif} onChange={e => mudarEmpresa('nif', e.target.value)} maxLength={30} className={campo} />
            </Campo>
            <Campo label={t.crm_company_email}>
              <input type="email" value={v.empresa.email} onChange={e => mudarEmpresa('email', e.target.value)} maxLength={200} className={campo} />
            </Campo>
            <Campo label={t.crm_address}>
              <input value={v.empresa.morada} onChange={e => mudarEmpresa('morada', e.target.value)} maxLength={300} className={campo} />
            </Campo>
            <Campo label={t.crm_city}>
              <input value={v.empresa.cidade} onChange={e => mudarEmpresa('cidade', e.target.value)} maxLength={80} className={campo} />
            </Campo>
            <Campo label={t.crm_postcode}>
              <input value={v.empresa.codigoPostal} onChange={e => mudarEmpresa('codigoPostal', e.target.value)} maxLength={20} className={campo} />
            </Campo>
          </div>
        </fieldset>
      )}

      <Campo label={t.crm_notes}>
        <textarea value={v.notas} onChange={e => mudar('notas', e.target.value)} maxLength={5000} rows={4} className={campo} />
      </Campo>

      <div className="flex justify-end gap-2">
        <button type="button" onClick={aoCancelar} className="px-4 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-50">
          {t.crm_cancel}
        </button>
        <button type="submit" disabled={aGuardar} className="px-4 py-1.5 text-sm bg-park-600 text-white rounded-md hover:bg-park-700 disabled:opacity-50">
          {t.crm_save}
        </button>
      </div>
    </form>
  )
}
