'use client'
import { useState } from 'react'
import { PaperAirplaneIcon } from '@heroicons/react/24/outline'
import type { Funcionario } from './EnviarLead'
import { useTextosEnquiry } from './textos'

/** Janela do "Mudar responsável": a quem vão as leads marcadas na lista. Só para admins e managers. */
export default function EnviarVarias({ ids, equipa, aoEnviar, aoFechar }: { ids: string[]; equipa: Funcionario[]; aoEnviar: (mensagem: string) => void; aoFechar: () => void }) {
  const t = useTextosEnquiry()
  const [destino, setDestino] = useState('')
  const [aEnviar, setAEnviar] = useState(false)
  const [erro, setErro] = useState(false)
  const fechar = () => { if (!aEnviar) aoFechar() }

  const enviar = async () => {
    const nome = destino === 'todos' ? t.todos_func : equipa.find(f => f.id === destino)?.name ?? ''
    setErro(false)
    setAEnviar(true)
    const d = await fetch('/api/crm/enquiries/enviar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids, responsavelId: destino }) })
      .then(r => (r.ok ? r.json() : null)).catch(() => null)
    setAEnviar(false)
    if (!d) return setErro(true)
    aoEnviar((destino === 'ninguem' ? t.ev_tiradas : t.ev_enviadas).replace('{q}', String(d.enviadas)).replace('{n}', nome) + (d.jaEstavam ? ` ${t.ev_ja.replace('{q}', String(d.jaEstavam))}` : ''))
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={t.ev_botao} onKeyDown={e => e.key === 'Escape' && fechar()} className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl p-5">
        <h2 className="text-lg font-bold text-gray-900">{t.ev_botao}</h2>
        <p className="mt-1 text-sm text-gray-700">{ids.length ? <b>{t.ev_escolhidas.replace('{q}', String(ids.length))}</b> : t.ev_marcar}</p>
        {ids.length > 0 && (
          <label className="block mt-4 text-sm font-semibold text-gray-700">
            {t.ev_para}
            <select autoFocus value={destino} onChange={e => setDestino(e.target.value)} disabled={aEnviar} className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-md bg-white font-normal">
              <option value="">{t.ev_quem}</option>
              {equipa.filter(f => f.crm).map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
              <option value="todos">{t.todos_func}</option>
              <option value="ninguem">{t.tirar_envio}</option>
            </select>
          </label>
        )}
        {erro && <p role="alert" className="mt-2 text-sm text-red-700">{t.erro}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" autoFocus={!ids.length} disabled={aEnviar} onClick={fechar} className="px-4 py-2 text-sm font-semibold border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50">{ids.length ? t.cancelar : t.ev_ok}</button>
          {ids.length > 0 && (
            <button type="button" disabled={aEnviar || !destino} onClick={enviar} className="flex items-center gap-1.5 px-4 py-2 text-sm font-semibold bg-park-600 text-white rounded-md hover:bg-park-700 disabled:opacity-50">
              <PaperAirplaneIcon className={`h-4 w-4 ${aEnviar ? 'animate-pulse' : ''}`} />{aEnviar ? t.a_enviar : destino === 'ninguem' ? t.ev_tirar : t.ev_enviar}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
