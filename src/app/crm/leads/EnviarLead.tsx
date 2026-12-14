'use client'
import { useState } from 'react'
import { PaperAirplaneIcon } from '@heroicons/react/24/outline'
import { useTextosEnquiry } from './textos'

export type Funcionario = { id: string; name: string; crm?: boolean }

/** Botão dos admins e managers para dar uma lead a um funcionário, ou a todos; se já foi enviada, dá para mudar ou tirá-la. */
export default function EnviarLead({ lead, equipa, aoEnviar, enviada = false }: { lead: string; equipa: Funcionario[]; aoEnviar: (nome: string) => void; enviada?: boolean }) {
  const t = useTextosEnquiry()
  const [aberto, setAberto] = useState(false)
  const [aEnviar, setAEnviar] = useState(false)
  const [erro, setErro] = useState(false)
  const [feito, setFeito] = useState('') // para dizer que correu bem

  const enviar = async (responsavelId: string, nome: string) => {
    setAberto(false)
    setErro(false)
    setFeito('')
    setAEnviar(true)
    const r = await fetch(`/api/crm/enquiries/${lead}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ responsavelId }) }).catch(() => null)
    setAEnviar(false)
    if (!r?.ok) return setErro(true)
    setFeito(responsavelId === 'ninguem' ? t.retirada_ok : t.enviada_ok.replace('{n}', nome))
    setTimeout(() => setFeito(''), 6000)
    aoEnviar(nome)
  }
  const opcao = 'block w-full text-left px-4 py-2 text-sm hover:bg-park-50 focus:bg-park-50 focus:outline-none'

  return (
    <div className="relative" onKeyDown={e => e.key === 'Escape' && setAberto(false)}>
      <button type="button" disabled={aEnviar} aria-expanded={aberto} onClick={() => setAberto(!aberto)} className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold border border-park-600 text-park-700 bg-white rounded-md hover:bg-park-50 disabled:opacity-50">
        <PaperAirplaneIcon className={`h-4 w-4 ${aEnviar ? 'animate-pulse' : ''}`} />{aEnviar ? t.a_enviar : t.enviar_para}
      </button>
      {erro && <p role="alert" className="text-xs text-red-700 mt-1">{t.erro}</p>}
      {feito && (
        <p role="status" className="absolute right-0 z-20 mt-1 whitespace-nowrap rounded-md bg-green-50 border border-green-200 px-3 py-1.5 text-sm font-semibold text-green-800 shadow-sm">
          {feito}
        </p>
      )}
      {aberto && (
        <>
          <button type="button" aria-hidden tabIndex={-1} onClick={() => setAberto(false)} className="fixed inset-0 z-30 cursor-default" />
          <div className="absolute left-0 sm:left-auto sm:right-0 z-40 mt-1 w-64 max-h-80 overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-lg py-1">
            <button type="button" onClick={() => enviar('todos', t.todos_func)} className={`${opcao} font-semibold text-park-700 border-b border-gray-100`}>{t.todos_func}</button>
            {equipa.filter(f => f.crm).map(f => <button key={f.id} type="button" onClick={() => enviar(f.id, f.name)} className={`${opcao} text-gray-800`}>{f.name}</button>)}
            {enviada && <button type="button" onClick={() => enviar('ninguem', '')} className={`${opcao} font-semibold text-red-700 border-t border-gray-100`}>{t.tirar_envio}</button>}
            <p className="px-4 pt-2 pb-1 text-xs text-gray-500 border-t border-gray-100">{t.so_com_crm}</p>
          </div>
        </>
      )}
    </div>
  )
}
