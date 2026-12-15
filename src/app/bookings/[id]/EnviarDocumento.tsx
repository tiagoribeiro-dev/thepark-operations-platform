'use client'
import { useState, type FormEvent } from 'react'
import { PaperAirplaneIcon } from '@heroicons/react/24/outline'
import { semEspacos } from '@/lib/crm/documentos'
import { useTextosBooking } from '../textos'

export type DocParaEnviar = { id: number; numero: string; modo: string }

/** Envia o PDF de um documento por email: para o da reserva, para o da fatura ou para outro. */
export default function EnviarDocumento({ bookingId, d, daReserva, daFatura, aoFechar, aoEnviar }: {
  bookingId: string; d: DocParaEnviar; daReserva?: string; daFatura?: string; aoFechar: () => void; aoEnviar: (para: string) => void
}) {
  const t = useTextosBooking()
  const teste = d.modo !== 'normal'
  const opcoes = [[t.doc_da_reserva, daReserva], [t.empresaEmail, daFatura]].filter(([, e], i, l) => e && l.findIndex(x => x[1] === e) === i) as [string, string][]
  const [escolha, setEscolha] = useState(teste ? '' : opcoes[0]?.[1] ?? '') // '' = outro email
  const [outro, setOutro] = useState('')
  const [aEnviar, setAEnviar] = useState(false)
  const [erro, setErro] = useState('')
  const para = escolha || outro.trim()

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setErro('')
    setAEnviar(true)
    const r = await fetch(`/api/crm/bookings/${bookingId}/documentos`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ doc: d.id, para }) }).catch(() => null)
    const j = await r?.json().catch(() => null)
    setAEnviar(false)
    if (!r?.ok) return setErro(j?.error && j.error !== 'nao_encontrado' ? j.error : t.erro)
    aoEnviar(para)
  }

  const opcao = (valor: string, rotulo: string, email?: string) => (
    <label key={rotulo} className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer ${escolha === valor ? 'border-park-600 bg-park-50' : 'border-gray-200 hover:border-park-300'}`}>
      <input type="radio" name="para" checked={escolha === valor} disabled={aEnviar} onChange={() => setEscolha(valor)} className="h-4 w-4 accent-park-600" />
      <span className="min-w-0"><span className="block text-sm font-semibold text-gray-900">{rotulo}</span>{email && <span className="block text-sm text-gray-600 break-all">{email}</span>}</span>
    </label>
  )

  return (
    <div role="dialog" aria-modal="true" aria-label={t.doc_enviar} onKeyDown={e => e.key === 'Escape' && !aEnviar && aoFechar()} className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center sm:p-4">
      <form onSubmit={enviar} className="w-full max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl p-5">
        <h2 className="text-lg font-bold text-gray-900">{t.doc_enviar}</h2>
        <p className="mt-1 text-sm text-gray-700">{[t.doc_tipos[semEspacos(d.numero).slice(0, 2)], d.numero].filter(Boolean).join(' ')}</p>
        {teste && <p className="mt-3 rounded-lg bg-amber-50 text-amber-800 px-3 py-2 text-sm">{t.doc_teste}</p>}
        <div className="mt-4 space-y-2">
          {opcoes.map(([rotulo, email]) => opcao(email, rotulo, email))}
          {opcoes.length > 0 && opcao('', t.doc_outro)}
          {!escolha && <input type="text" inputMode="email" autoFocus required value={outro} disabled={aEnviar} onChange={e => setOutro(e.target.value)} maxLength={1000} placeholder={t.doc_outro_ph} aria-label={t.doc_outro} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500" />}
        </div>
        {erro && <p role="alert" className="mt-3 text-sm text-red-700">{erro}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={aoFechar} disabled={aEnviar} className="px-4 py-2 text-sm border border-gray-200 rounded-full hover:bg-gray-50 disabled:opacity-50">{t.cancelar}</button>
          <button type="submit" disabled={aEnviar || !para} className="flex items-center gap-1.5 px-5 py-2 text-sm font-semibold bg-park-600 text-white rounded-full hover:bg-park-700 disabled:opacity-50">
            <PaperAirplaneIcon className={`h-4 w-4 ${aEnviar ? 'animate-pulse' : ''}`} />{aEnviar ? t.doc_a_enviar : t.doc_enviar_ja}
          </button>
        </div>
      </form>
    </div>
  )
}
