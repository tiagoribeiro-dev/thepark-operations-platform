'use client'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useTextosEnquiry } from './textos'
import SeletorHora from '@/app/components/SeletorHora'
import { NomeEmpresa } from '@/app/crm/empresas/CamposEmpresa'

export type ValoresEnquiry = {
  nome: string; apelido: string; email: string; telefone: string; dataNascimento: string; idioma: string; tipoCliente: 'B2C' | 'B2B'
  empresa: string; origem: string; comentario: string; notas: string; dataPrimeiroContacto: string; dataLimite: string
  tipoEvento: string; dataPretendida: string; horaPretendida: string; pessoas: number; pacote: string
  formulaBar: string; catering: boolean; formulaCatering: string; nachos: boolean; boloProprio: boolean
  salaReunioes: boolean; duracaoSala: string; montagemSala: string; giftcard: string; voucher: string
}

export const ENQUIRY_VAZIA: ValoresEnquiry = {
  nome: '', apelido: '', email: '', telefone: '', dataNascimento: '', idioma: 'pt', tipoCliente: 'B2C', empresa: '', origem: 'phone',
  comentario: '', notas: '', dataPrimeiroContacto: '', dataLimite: '', tipoEvento: '', dataPretendida: '',
  horaPretendida: '', pessoas: 0, pacote: '', formulaBar: '', catering: false, formulaCatering: '', nachos: false,
  boloProprio: false, salaReunioes: false, duracaoSala: '', montagemSala: '', giftcard: '', voucher: '',
}

export function paraValores(e: any): ValoresEnquiry {
  const v: any = { ...ENQUIRY_VAZIA }
  for (const k of Object.keys(ENQUIRY_VAZIA)) if (e?.[k] != null) v[k] = e[k]
  return v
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

export default function FormEnquiry({
  inicial, aoGuardar, aoCancelar,
}: {
  inicial: ValoresEnquiry
  aoGuardar: (v: ValoresEnquiry) => Promise<{ erro?: unknown }>
  aoCancelar: () => void
}) {
  const t = useTextosEnquiry()
  const [v, setV] = useState<ValoresEnquiry>(inicial)
  const [aGuardar, setAGuardar] = useState(false)
  const [erro, setErro] = useState('')

  const mudar = <K extends keyof ValoresEnquiry>(k: K, valor: ValoresEnquiry[K]) => setV(a => ({ ...a, [k]: valor }))
  const texto = (k: keyof ValoresEnquiry, extra: Record<string, unknown> = {}) => (
    <input value={v[k] as string} onChange={e => mudar(k, e.target.value as never)} className={campo} {...extra} />
  )
  const caixa = (k: keyof ValoresEnquiry) => (
    <label className="flex items-center gap-2 text-sm text-gray-700">
      <input type="checkbox" checked={v[k] as boolean} onChange={e => mudar(k, e.target.checked as never)} className="h-4 w-4 accent-park-600" />
      {t[k as keyof typeof t] as string}
    </label>
  )

  const submeter = async (e: FormEvent) => {
    e.preventDefault()
    setErro('')
    if (!v.nome.trim() || !v.apelido.trim() || (!v.email.trim() && !v.telefone.trim())) return setErro(t.obrigatorio)
    setAGuardar(true)
    const r = await aoGuardar(v)
    setAGuardar(false)
    if (r.erro) setErro(r.erro === 'obrigatorio' ? t.obrigatorio : t.erro)
  }

  return (
    <form onSubmit={submeter} className="space-y-6">
      {erro && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">{erro}</p>}

      <fieldset>
        <legend className="font-semibold text-gray-800 mb-3">{t.sec_cliente}</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          <Campo label={`${t.nome} *`}>{texto('nome', { maxLength: 80 })}</Campo>
          <Campo label={`${t.apelido} *`}>{texto('apelido', { maxLength: 80 })}</Campo>
          <Campo label={t.tipoCliente}>
            <select value={v.tipoCliente} onChange={e => mudar('tipoCliente', e.target.value as 'B2C' | 'B2B')} className={campo}>
              <option value="B2C">{t.particular}</option>
              <option value="B2B">{t.empresarial}</option>
            </select>
          </Campo>
          <Campo label={t.empresa}><NomeEmpresa valor={v.empresa} aoMudar={nome => mudar('empresa', nome)} /></Campo>
          <Campo label={t.email}>{texto('email', { type: 'email', maxLength: 200 })}</Campo>
          <Campo label={t.telefone}>{texto('telefone', { type: 'tel', maxLength: 30 })}</Campo>
          <Campo label={t.dataNascimento}>{texto('dataNascimento', { type: 'date' })}</Campo>
          <Campo label={t.idioma}>
            <select value={v.idioma} onChange={e => mudar('idioma', e.target.value)} className={campo}>
              <option value="pt">Português</option>
              <option value="en">English</option>
              <option value="es">Español</option>
              <option value="fr">Français</option>
              <option value="nl">Nederlands</option>
            </select>
          </Campo>
          <Campo label={t.origem}>
            <select value={v.origem} onChange={e => mudar('origem', e.target.value)} className={campo}>
              {Object.entries(t.origens).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
            </select>
          </Campo>
          <Campo label={t.dataPrimeiroContacto}>{texto('dataPrimeiroContacto', { type: 'date' })}</Campo>
          <Campo label={t.dataLimite}>{texto('dataLimite', { type: 'date' })}</Campo>
        </div>
      </fieldset>

      <fieldset>
        <legend className="font-semibold text-gray-800 mb-3">{t.sec_pacote}</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          <Campo label={t.tipoEvento}>
            <select value={v.tipoEvento} onChange={e => mudar('tipoEvento', e.target.value)} className={campo}>
              <option value="">—</option>
              {Object.entries(t.tiposEvento).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
            </select>
          </Campo>
          <Campo label={t.pessoas}>
            <input type="number" min={0} max={10000} value={v.pessoas || ''} onChange={e => mudar('pessoas', Number(e.target.value) || 0)} className={campo} />
          </Campo>
          <Campo label={t.dataPretendida}>{texto('dataPretendida', { type: 'date' })}</Campo>
          <Campo label={t.horaPretendida}><SeletorHora value={v.horaPretendida} onChange={h => mudar('horaPretendida', h)} className={campo} /></Campo>
          <Campo label={t.pacote}>{texto('pacote', { maxLength: 200 })}</Campo>
          <Campo label={t.formulaBar}>{texto('formulaBar', { maxLength: 200 })}</Campo>
          <Campo label={t.formulaCatering}>{texto('formulaCatering', { maxLength: 200 })}</Campo>
          <Campo label={t.duracaoSala}>{texto('duracaoSala', { maxLength: 50 })}</Campo>
          <Campo label={t.montagemSala}>{texto('montagemSala', { maxLength: 100 })}</Campo>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 mt-4">
          {caixa('catering')}
          {caixa('nachos')}
          {caixa('boloProprio')}
          {caixa('salaReunioes')}
        </div>
      </fieldset>

      <fieldset>
        <legend className="font-semibold text-gray-800 mb-3">{t.sec_faturacao}</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          <Campo label={t.giftcard}>{texto('giftcard', { maxLength: 100 })}</Campo>
          <Campo label={t.voucher}>{texto('voucher', { maxLength: 100 })}</Campo>
        </div>
      </fieldset>

      <Campo label={t.comentario}>
        <textarea value={v.comentario} onChange={e => mudar('comentario', e.target.value)} maxLength={10000} rows={4} className={campo} />
      </Campo>
      <Campo label={t.notas}>
        <textarea value={v.notas} onChange={e => mudar('notas', e.target.value)} maxLength={10000} rows={3} className={campo} />
      </Campo>

      <div className="flex justify-end gap-2">
        <button type="button" onClick={aoCancelar} className="px-4 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-50">{t.cancelar}</button>
        <button type="submit" disabled={aGuardar} className="px-4 py-1.5 text-sm bg-park-600 text-white rounded-md hover:bg-park-700 disabled:opacity-50">{t.guardar}</button>
      </div>
    </form>
  )
}
