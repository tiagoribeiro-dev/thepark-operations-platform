'use client'
import { useState } from 'react'
import { PaperAirplaneIcon } from '@heroicons/react/24/outline'
import EscolherPessoas, { paraEnviar } from './EscolherPessoas'
import { useTextosEnquiry } from './textos'

export type Funcionario = { id: string; name: string; crm?: boolean }

/** Botão dos admins e managers para dar uma lead a um ou vários funcionários, ou a todos; se já foi enviada, dá para mudar ou tirá-la. atuais = com quem está agora. */
export default function EnviarLead({ lead, equipa, aoEnviar, enviada = false, atuais = [] }: { lead: string; equipa: Funcionario[]; aoEnviar: (nome: string) => void; enviada?: boolean; atuais?: string[] }) {
  const t = useTextosEnquiry()
  const [aberto, setAberto] = useState(false)
  const [escolhidos, setEscolhidos] = useState<string[]>([])
  const [aEnviar, setAEnviar] = useState(false)
  const [erro, setErro] = useState(false)
  const [feito, setFeito] = useState('') // para dizer que correu bem

  const enviar = async () => {
    const responsavelId = paraEnviar(escolhidos)
    const nome = responsavelId === 'todos' ? t.todos_func : escolhidos.map(id => equipa.find(f => f.id === id)?.name).filter(Boolean).join(', ')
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

  return (
    <div className="relative" onKeyDown={e => e.key === 'Escape' && setAberto(false)}>
      <button type="button" disabled={aEnviar} aria-expanded={aberto} onClick={() => { setEscolhidos(atuais.filter(id => equipa.some(f => f.crm && f.id === id))); setAberto(!aberto) }} className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold border border-park-600 text-park-700 bg-white rounded-md hover:bg-park-50 disabled:opacity-50">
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
          <div className="absolute left-0 sm:left-auto sm:right-0 z-40 mt-1 w-72 bg-white border border-gray-200 rounded-lg shadow-lg">
            <div className="max-h-64 overflow-y-auto py-1"><EscolherPessoas equipa={equipa} escolhidos={escolhidos} aoEscolher={setEscolhidos} comTirar={enviada} /></div>
            <div className="p-3 border-t border-gray-100 space-y-2">
              <p className="text-xs text-gray-500">{t.ev_varias} {t.so_com_crm}</p>
              <button type="button" disabled={!escolhidos.length} onClick={enviar} className="w-full px-4 py-2 text-sm font-semibold bg-park-600 text-white rounded-md hover:bg-park-700 disabled:opacity-50">
                {escolhidos[0] === 'ninguem' ? t.ev_tirar : escolhidos.length > 1 ? t.ev_enviar_n.replace('{n}', String(escolhidos.length)) : t.ev_enviar}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
