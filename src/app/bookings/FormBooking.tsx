'use client'
import { useState } from 'react'
import { useTextosBooking, paraCentimos, hojeISO, type TextosBooking } from './textos'
import SeletorHora from '@/app/components/SeletorHora'
import { EscolherPais } from '@/app/crm/empresas/CamposEmpresa'

export type ValoresBooking = {
  estado: string; tipo: string; origem: string; data: string; hora: string; horas: number; campos: number[]; pessoas: number
  descricao: string; nomeCliente: string; emailCliente: string; telefoneCliente: string; tipoCliente: string
  codigoPromocional: string; descontoCentimos: number; notas: string; motivoCancelamento: string
  festa: { aniversariante: string; idade?: number; horaChegada: string; comida: string; dietas: string; extras: string }
  empresa: { nome: string; email: string; morada: string; cidade: string; codigoPostal: string; nif: string; po: string; pais?: string }
}

export const bookingVazia = (): ValoresBooking => ({
  estado: 'booked', tipo: 'experience', origem: 'phone', data: hojeISO(), hora: '', horas: 1, campos: [], pessoas: 1,
  descricao: '', nomeCliente: '', emailCliente: '', telefoneCliente: '', tipoCliente: 'B2C',
  codigoPromocional: '', descontoCentimos: 0, notas: '', motivoCancelamento: '',
  festa: { aniversariante: '', horaChegada: '', comida: '', dietas: '', extras: '' },
  empresa: { nome: '', email: '', morada: '', cidade: '', codigoPostal: '', nif: '', po: '' },
})

const campo = 'w-full px-3 py-2 text-sm border border-gray-200 rounded-lg bg-gray-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-park-500'
export const eFesta = (tipo: string) => tipo === 'kids_party'

function Campo({ rotulo, children, largo }: { rotulo: string; children: React.ReactNode; largo?: boolean }) {
  return (
    <label className={`block ${largo ? 'sm:col-span-2' : ''}`}>
      <span className="block text-xs text-gray-600 mb-1">{rotulo}</span>
      {children}
    </label>
  )
}

export function mensagemErroBooking(t: TextosBooking, erro: string) {
  if (erro === 'obrigatorio') return t.obrigatorio
  if (erro === 'data_hora') return t.data_hora
  if (erro === 'pre_reserva') return t.k_bloqueada_x
  if (erro === 'fechado') return t.k_fechada
  if (erro === 'sem_espaco') return t.sem_espaco
  return t.r_erros[erro] ?? t.erro
}

export default function FormBooking({
  inicial, aoGuardar, aoCancelar,
}: {
  inicial: ValoresBooking
  aoGuardar: (v: ValoresBooking) => Promise<{ erro?: string }>
  aoCancelar: () => void
}) {
  const t = useTextosBooking()
  const [v, setV] = useState<ValoresBooking>(inicial)
  const [desconto, setDesconto] = useState(inicial.descontoCentimos ? (inicial.descontoCentimos / 100).toFixed(2).replace('.', ',') : '')
  const [erro, setErro] = useState('')
  const [aGuardar, setAGuardar] = useState(false)

  const mudar = <K extends keyof ValoresBooking>(k: K, valor: ValoresBooking[K]) => setV(a => ({ ...a, [k]: valor }))
  const mudarFesta = (k: keyof ValoresBooking['festa'], valor: string | number | undefined) => setV(a => ({ ...a, festa: { ...a.festa, [k]: valor } }))
  const mudarEmpresa = (k: keyof ValoresBooking['empresa'], valor: string) => setV(a => ({ ...a, empresa: { ...a.empresa, [k]: valor } }))

  const submeter = async (e: React.FormEvent) => {
    e.preventDefault()
    const c = desconto.trim() ? paraCentimos(desconto) : 0
    if (!Number.isFinite(c) || c < 0) return setErro(t.erro)
    setAGuardar(true)
    setErro('')
    const r = await aoGuardar({ ...v, descontoCentimos: c })
    setAGuardar(false)
    if (r.erro) setErro(mensagemErroBooking(t, r.erro))
  }

  return (
    <form onSubmit={submeter} className="space-y-6">
      {erro && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">{erro}</p>}

      <fieldset className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <legend className="font-semibold text-park-800 mb-3 text-sm uppercase tracking-wide">{t.sec_detalhes}</legend>
        <Campo rotulo={`${t.nomeCliente} *`}>
          <input value={v.nomeCliente} onChange={e => mudar('nomeCliente', e.target.value)} maxLength={160} required className={campo} />
        </Campo>
        <Campo rotulo={t.emailCliente}>
          <input type="email" value={v.emailCliente} onChange={e => mudar('emailCliente', e.target.value)} maxLength={200} className={campo} />
        </Campo>
        <Campo rotulo={t.telefoneCliente}>
          <input value={v.telefoneCliente} onChange={e => mudar('telefoneCliente', e.target.value)} maxLength={30} className={campo} />
        </Campo>
        <Campo rotulo={t.tipoCliente}>
          <select value={v.tipoCliente} onChange={e => mudar('tipoCliente', e.target.value)} className={campo}>
            <option value="B2C">B2C</option>
            <option value="B2B">B2B</option>
          </select>
        </Campo>
        <Campo rotulo={`${t.data} *`}>
          <input type="date" value={v.data} onChange={e => { mudar('data', e.target.value); mudar('campos', []) }} required className={campo} />
        </Campo>
        <Campo rotulo={`${t.hora} *`}>
          <SeletorHora value={v.hora} onChange={h => { mudar('hora', h); mudar('campos', []) }} required className={campo} />
        </Campo>
        <Campo rotulo={t.horas}>
          <input type="number" min={0} max={24} step={0.25} value={v.horas} onChange={e => mudar('horas', Number(e.target.value))} className={campo} />
        </Campo>
        <Campo rotulo={t.pessoas}>
          <input type="number" min={0} max={10000} value={v.pessoas} onChange={e => mudar('pessoas', Number(e.target.value))} className={campo} />
        </Campo>
        <div>
          <span className="block text-xs font-medium text-gray-600 mb-1">{t.camposJogo} <span className="font-normal text-gray-400">({t.campos_auto})</span></span>
          <div role="group" aria-label={t.camposJogo} className="flex gap-1">
            {[1, 2, 3].map(c => {
              const sim = v.campos.includes(c)
              return <button key={c} type="button" aria-pressed={sim} onClick={() => mudar('campos', sim ? v.campos.filter(x => x !== c) : [...v.campos, c].sort())} className={`h-9 w-9 rounded-lg border font-bold ${sim ? 'bg-park-600 border-park-600 text-white' : 'border-park-300 text-park-800 hover:border-park-600'}`}>{c}</button>
            })}
          </div>
        </div>
        <Campo rotulo={t.tipo}>
          <select value={v.tipo} onChange={e => mudar('tipo', e.target.value)} className={campo}>
            {Object.entries(t.tipos).filter(([k]) => k !== 'sale').map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
        </Campo>
        <Campo rotulo={t.origem}>
          <select value={v.origem} onChange={e => mudar('origem', e.target.value)} disabled={inicial.origem === 'website'} className={`${campo} disabled:opacity-60`}>
            {Object.entries(t.origens).filter(([k]) => k !== 'website' || inicial.origem === 'website').map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
        </Campo>
        <Campo rotulo={t.estado}>
          <select value={v.estado} onChange={e => mudar('estado', e.target.value)} className={campo}>
            {Object.entries(t.estados).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
        </Campo>
        {v.estado === 'cancelled' && (
          <Campo rotulo={t.motivoCancelamento}>
            <input value={v.motivoCancelamento} onChange={e => mudar('motivoCancelamento', e.target.value)} maxLength={500} className={campo} />
          </Campo>
        )}
        <Campo rotulo={t.descricao} largo>
          <input value={v.descricao} onChange={e => mudar('descricao', e.target.value)} maxLength={500} placeholder="2x Mission Planet X" className={campo} />
        </Campo>
        <Campo rotulo={t.codigoPromocional}>
          <input value={v.codigoPromocional} onChange={e => mudar('codigoPromocional', e.target.value.toUpperCase())} maxLength={50} className={campo} />
        </Campo>
        <Campo rotulo={`${t.desconto} (€)`}>
          <input value={desconto} onChange={e => setDesconto(e.target.value)} inputMode="decimal" placeholder="0,00" className={campo} />
        </Campo>
        <Campo rotulo={t.notas} largo>
          <textarea value={v.notas} onChange={e => mudar('notas', e.target.value)} maxLength={5000} rows={3} className={campo} />
        </Campo>
      </fieldset>

      {eFesta(v.tipo) && (
        <fieldset className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <legend className="font-semibold text-park-800 mb-3 text-sm uppercase tracking-wide">{t.sec_festa}</legend>
          <Campo rotulo={t.aniversariante}>
            <input value={v.festa.aniversariante} onChange={e => mudarFesta('aniversariante', e.target.value)} maxLength={100} className={campo} />
          </Campo>
          <Campo rotulo={t.idade}>
            <input type="number" min={1} max={150} value={v.festa.idade ?? ''} onChange={e => mudarFesta('idade', e.target.value ? Number(e.target.value) : undefined)} className={campo} />
          </Campo>
          <Campo rotulo={t.horaChegada}>
            <SeletorHora value={v.festa.horaChegada} onChange={h => mudarFesta('horaChegada', h)} className={campo} />
          </Campo>
          <Campo rotulo={t.comida}>
            <input value={v.festa.comida} onChange={e => mudarFesta('comida', e.target.value)} maxLength={1000} className={campo} />
          </Campo>
          <Campo rotulo={t.dietas}>
            <input value={v.festa.dietas} onChange={e => mudarFesta('dietas', e.target.value)} maxLength={1000} className={campo} />
          </Campo>
          <Campo rotulo={t.extras}>
            <input value={v.festa.extras} onChange={e => mudarFesta('extras', e.target.value)} maxLength={1000} className={campo} />
          </Campo>
        </fieldset>
      )}

      {v.tipoCliente === 'B2B' && (
        <fieldset className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <legend className="font-semibold text-park-800 mb-3 text-sm uppercase tracking-wide">{t.sec_empresa}</legend>
          <Campo rotulo={t.empresaNome}>
            <input value={v.empresa.nome} onChange={e => mudarEmpresa('nome', e.target.value)} maxLength={200} className={campo} />
          </Campo>
          <Campo rotulo={t.empresaEmail}>
            <input type="email" value={v.empresa.email} onChange={e => mudarEmpresa('email', e.target.value)} maxLength={200} className={campo} />
          </Campo>
          <Campo rotulo={t.empresaMorada} largo>
            <input value={v.empresa.morada} onChange={e => mudarEmpresa('morada', e.target.value)} maxLength={300} className={campo} />
          </Campo>
          <Campo rotulo={t.empresaCidade}>
            <input value={v.empresa.cidade} onChange={e => mudarEmpresa('cidade', e.target.value)} maxLength={80} className={campo} />
          </Campo>
          <Campo rotulo={t.empresaCP}>
            <input value={v.empresa.codigoPostal} onChange={e => mudarEmpresa('codigoPostal', e.target.value)} maxLength={20} className={campo} />
          </Campo>
          <Campo rotulo={t.k_pais}>
            <EscolherPais valor={v.empresa.pais || 'PT'} aoMudar={pais => mudarEmpresa('pais', pais)} className={campo} />
          </Campo>
          <Campo rotulo={t.empresaNif}>
            <input value={v.empresa.nif} onChange={e => mudarEmpresa('nif', e.target.value)} maxLength={30} className={campo} />
          </Campo>
          <Campo rotulo={t.empresaPo}>
            <input value={v.empresa.po} onChange={e => mudarEmpresa('po', e.target.value)} maxLength={50} className={campo} />
          </Campo>
        </fieldset>
      )}

      <div className="flex justify-end gap-2">
        <button type="button" onClick={aoCancelar} className="px-5 py-2 text-sm border border-gray-200 rounded-full bg-white hover:bg-gray-50">{t.cancelar}</button>
        <button type="submit" disabled={aGuardar} className="px-6 py-2 text-sm font-semibold bg-park-600 text-white rounded-full hover:bg-park-700 disabled:opacity-50 shadow-sm">{t.guardar}</button>
      </div>
    </form>
  )
}
