'use client'
import { useEffect, useState } from 'react'
import { PaperAirplaneIcon } from '@heroicons/react/24/outline'
import type { Funcionario } from './EnviarLead'
import { useTextosEnquiry } from './textos'

/** Barra dos admins e managers para enviar várias leads de uma vez: as que passam nos filtros, ou as marcadas na lista. */
export default function EnviarVarias({ filtros, total, escolhidas, aoEscolher, aoEnviar, aoFechar }: {
  filtros: string; total: number; escolhidas: Set<string>; aoEscolher: (ids: Set<string>) => void; aoEnviar: (mensagem: string) => void; aoFechar: () => void
}) {
  const t = useTextosEnquiry()
  const [equipa, setEquipa] = useState<Funcionario[]>([])
  const [destino, setDestino] = useState('')
  const [aFazer, setAFazer] = useState<'' | 'escolher' | 'enviar'>('')
  const [erro, setErro] = useState(false)
  const n = escolhidas.size

  useEffect(() => { fetch('/api/employees').then(r => (r.ok ? r.json() : [])).then(setEquipa).catch(() => setErro(true)) }, [])

  const escolherTodas = async () => {
    setErro(false)
    setAFazer('escolher')
    const d = await fetch(`/api/crm/enquiries?so=ids&${filtros}`).then(r => (r.ok ? r.json() : null)).catch(() => null)
    setAFazer('')
    if (!d) return setErro(true)
    aoEscolher(new Set([...Array.from(escolhidas), ...d.ids]))
  }

  const enviar = async () => {
    const nome = destino === 'todos' ? t.todos_func : equipa.find(f => f.id === destino)?.name ?? ''
    const tirar = destino === 'ninguem'
    if (!confirm((tirar ? t.ev_confirmar_tirar : t.ev_confirmar).replace('{q}', String(n)).replace('{n}', nome))) return
    setErro(false)
    setAFazer('enviar')
    const d = await fetch('/api/crm/enquiries/enviar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: Array.from(escolhidas), responsavelId: destino }) })
      .then(r => (r.ok ? r.json() : null)).catch(() => null)
    setAFazer('')
    if (!d) return setErro(true)
    aoEnviar((tirar ? t.ev_tiradas : t.ev_enviadas).replace('{q}', String(d.enviadas)).replace('{n}', nome) + (d.jaEstavam ? ` ${t.ev_ja.replace('{q}', String(d.jaEstavam))}` : ''))
  }

  const secundario = 'px-3 py-1.5 text-sm font-semibold border border-park-600 text-park-700 bg-white rounded-md hover:bg-park-50 disabled:opacity-50'
  return (
    <section aria-label={t.ev_botao} className="p-4 bg-park-50 border-b border-park-200">
      <p className="text-sm text-gray-700 mb-3">{t.ev_ajuda}</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <button type="button" disabled={!!aFazer || !total} onClick={escolherTodas} className={secundario}>{aFazer === 'escolher' ? t.ev_a_escolher : t.ev_todas.replace('{q}', String(total))}</button>
        <span role="status" className="text-sm font-bold text-gray-900">{t.ev_escolhidas.replace('{q}', String(n))}</span>
        {n > 0 && <button type="button" disabled={!!aFazer} onClick={() => aoEscolher(new Set())} className="text-sm text-park-700 font-semibold hover:underline disabled:opacity-50">{t.ev_limpar}</button>}
        <label className="flex items-center gap-2 text-sm text-gray-700 sm:ml-auto">
          {t.ev_para}
          <select value={destino} onChange={e => setDestino(e.target.value)} disabled={!!aFazer} className="px-3 py-1.5 border border-gray-300 rounded-md bg-white">
            <option value="">{t.ev_quem}</option>
            {equipa.filter(f => f.crm).map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            <option value="todos">{t.todos_func}</option>
            <option value="ninguem">{t.tirar_envio}</option>
          </select>
        </label>
        <button type="button" disabled={!!aFazer || !n || !destino} onClick={enviar} className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold bg-park-600 text-white rounded-md hover:bg-park-700 disabled:opacity-50">
          <PaperAirplaneIcon className={`h-4 w-4 ${aFazer === 'enviar' ? 'animate-pulse' : ''}`} />{aFazer === 'enviar' ? t.a_enviar : destino === 'ninguem' ? t.ev_tirar : t.ev_enviar}
        </button>
        <button type="button" disabled={!!aFazer} onClick={aoFechar} className="text-sm text-gray-600 hover:underline disabled:opacity-50">{t.cancelar}</button>
      </div>
      {erro && <p role="alert" className="text-sm text-red-700 mt-2">{t.erro}</p>}
    </section>
  )
}
