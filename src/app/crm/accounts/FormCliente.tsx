'use client'
import { useState, type FormEvent } from 'react'
import { BuildingOffice2Icon, UserIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import type { DadosEmpresa } from '@/lib/crm/clientes'
import { mensagemErro } from '@/app/crm/textos'
import CamposEmpresa, { Campo, EMPRESA_VAZIA, NomeEmpresa, campo, paraEmpresa, type EmpresaCRM } from '@/app/crm/empresas/CamposEmpresa'

export type ValoresCliente = {
  tipo: 'B2C' | 'B2B'
  nome: string
  apelido: string
  email: string
  telefone: string
  dataNascimento: string
  nif: string
  morada: string
  codigoPostal: string
  cidade: string
  funcao: string
  idioma: string
  aceitaMarketing: boolean
  aceitaSms: boolean
  aceitaWhatsapp: boolean
  naoContactar: boolean
  notas: string
  empresa: DadosEmpresa
}

export const CLIENTE_VAZIO: ValoresCliente = {
  tipo: 'B2C', nome: '', apelido: '', email: '', telefone: '', dataNascimento: '', nif: '', morada: '', codigoPostal: '', cidade: '',
  funcao: '', idioma: 'pt', aceitaMarketing: false, aceitaSms: false, aceitaWhatsapp: false, naoContactar: false, notas: '', empresa: EMPRESA_VAZIA,
}

/** Converte o que vem da API para os valores do formulário (campos em falta ficam vazios). */
export function paraValores(c: any): ValoresCliente {
  return {
    ...CLIENTE_VAZIO,
    ...Object.fromEntries(Object.keys(CLIENTE_VAZIO).filter(k => k !== 'empresa' && c?.[k] != null).map(k => [k, c[k]])),
    empresa: paraEmpresa(c?.empresa),
  } as ValoresCliente
}

type CampoTexto = 'nome' | 'apelido' | 'email' | 'telefone' | 'dataNascimento' | 'nif' | 'morada' | 'codigoPostal' | 'cidade' | 'funcao'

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
  const [existe, setExiste] = useState(false) // a empresa escolhida já existe
  const [aGuardar, setAGuardar] = useState(false)
  const [erro, setErro] = useState('')

  const mudar = <K extends keyof ValoresCliente>(k: K, valor: ValoresCliente[K]) => setV(a => ({ ...a, [k]: valor }))
  const texto = (k: CampoTexto, maxLength: number, type = 'text') => (
    <input type={type} value={v[k]} onChange={e => mudar(k, e.target.value)} maxLength={maxLength} className={campo} />
  )
  // Escolher uma empresa que já existe preenche os dados dela; trocar de empresa não leva os da anterior
  const mudarEmpresa = (nome: string, outra?: EmpresaCRM) => {
    const trocou = existe || !nome.trim() || (!!inicial.empresa.nome && v.empresa.nome === inicial.empresa.nome)
    mudar('empresa', outra ? paraEmpresa(outra) : trocou ? { ...EMPRESA_VAZIA, nome } : { ...v.empresa, nome })
    setExiste(!!outra)
  }

  const submeter = async (e: FormEvent) => {
    e.preventDefault()
    setErro('')
    if (!v.nome.trim() || !v.apelido.trim() || (!v.email.trim() && !v.telefone.trim())) return setErro(t.crm_required)
    if (v.tipo === 'B2B' && !v.empresa.nome.trim()) return setErro(t.crm_required_company)
    setAGuardar(true)
    const r = await aoGuardar(v)
    setAGuardar(false)
    if (r.erro) setErro(mensagemErro(t, r.erro))
  }

  return (
    <form onSubmit={submeter} className="space-y-5">
      <div role="radiogroup" aria-label={t.crm_type} className="grid grid-cols-2 gap-2 max-w-md">
        {([['B2C', t.crm_type_b2c, UserIcon], ['B2B', t.crm_type_b2b, BuildingOffice2Icon]] as const).map(([tipo, nome, Icone]) => (
          <button
            key={tipo} type="button" role="radio" aria-checked={v.tipo === tipo} onClick={() => mudar('tipo', tipo)}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-lg border-2 font-semibold ${v.tipo === tipo ? 'border-park-600 bg-park-600 text-white' : 'border-gray-200 text-gray-700 hover:border-park-400'}`}
          >
            <Icone className="h-5 w-5" />{nome}
          </button>
        ))}
      </div>

      <fieldset>
        <legend className="font-semibold text-gray-800 mb-2">{t.crm_person}</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <Campo label={`${t.crm_first_name} *`}>{texto('nome', 80)}</Campo>
          <Campo label={`${t.crm_last_name} *`}>{texto('apelido', 80)}</Campo>
          <Campo label={t.crm_email}>{texto('email', 200, 'email')}</Campo>
          <Campo label={t.crm_phone}>{texto('telefone', 30, 'tel')}</Campo>
          <Campo label={t.crm_vat}>{texto('nif', 30)}</Campo>
          <Campo label={t.crm_address}>{texto('morada', 300)}</Campo>
          <Campo label={t.crm_postcode}>{texto('codigoPostal', 20)}</Campo>
          <Campo label={t.crm_city}>{texto('cidade', 80)}</Campo>
          <Campo label={t.crm_dob}>{texto('dataNascimento', 10, 'date')}</Campo>
          <Campo label={t.crm_language}>
            <select value={v.idioma} onChange={e => mudar('idioma', e.target.value)} className={campo}>
              <option value="pt">Português</option>
              <option value="en">English</option>
              <option value="es">Español</option>
              <option value="fr">Français</option>
              <option value="nl">Nederlands</option>
            </select>
          </Campo>
        </div>
      </fieldset>

      <fieldset>
        <legend className="font-semibold text-gray-800 mb-2">{t.crm_company}</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <Campo label={v.tipo === 'B2B' ? `${t.crm_works_at} *` : t.crm_works_at}><NomeEmpresa valor={v.empresa.nome} aoMudar={mudarEmpresa} /></Campo>
          <Campo label={t.crm_role}>{texto('funcao', 100)}</Campo>
          {v.empresa.nome.trim() && <CamposEmpresa v={v.empresa} aoMudar={e => mudar('empresa', e)} />}
        </div>
        {existe && <p className="mt-2 text-xs text-park-800">{t.crm_company_known}</p>}
      </fieldset>

      {/* Marketing por canal: marcar aqui fica registado como "à mão" com o nome de quem marcou */}
      <fieldset>
        <legend className="font-semibold text-gray-800 mb-2">{t.crm_marketing}</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-gray-700">
          {(['aceitaMarketing', 'aceitaSms', 'aceitaWhatsapp'] as const).map(k => (
            <label key={k} className={`flex items-center gap-2 ${v.naoContactar ? 'opacity-50' : ''}`}>
              <input type="checkbox" checked={v[k]} disabled={v.naoContactar} onChange={e => mudar(k, e.target.checked)} className="h-4 w-4 accent-park-600" />
              {{ aceitaMarketing: t.crm_mk_email, aceitaSms: t.crm_mk_sms, aceitaWhatsapp: t.crm_mk_whatsapp }[k]}
            </label>
          ))}
          <label className="flex items-center gap-2 text-red-700">
            <input
              type="checkbox"
              checked={v.naoContactar}
              onChange={e => setV(a => ({ ...a, naoContactar: e.target.checked, ...(e.target.checked ? { aceitaMarketing: false, aceitaSms: false, aceitaWhatsapp: false } : {}) }))}
              className="h-4 w-4 accent-red-600"
            />
            {t.crm_mk_block}
          </label>
        </div>
      </fieldset>

      <Campo label={t.crm_notes}>
        <textarea value={v.notas} onChange={e => mudar('notas', e.target.value)} maxLength={5000} rows={3} className={campo} />
      </Campo>

      {erro && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">{erro}</p>}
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
