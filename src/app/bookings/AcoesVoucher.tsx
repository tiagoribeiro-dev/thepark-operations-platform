'use client'
import { useState, type FormEvent } from 'react'
import { limparTelefone } from '@/lib/crm/telefone'
import { postJSON } from './Loja'
import { useTextosBooking } from './textos'

const outro = 'px-3 py-1.5 text-sm font-semibold rounded-full border bg-white border-park-200 text-park-800 hover:border-park-500 disabled:opacity-50'

/** Mandar o voucher ao cliente: por email, ou abrir o WhatsApp com a mensagem já escrita. */
export default function AcoesVoucher({ v, aoMudar }: { v: { codigo: string; email?: string; telefone?: string; texto?: string }; aoMudar: () => Promise<unknown> | void }) {
  const t = useTextosBooking()
  const [para, setPara] = useState<string | null>(null) // null = formulário fechado
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const n = limparTelefone(v.telefone)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setErro('')
    setOcupado(true)
    const r = await postJSON('/api/crm/vouchers', { acao: 'enviar', codigo: v.codigo, para }).catch(() => null)
    const j = await r?.json().catch(() => null)
    setOcupado(false)
    if (!r?.ok) return setErro(t.r_erros[j?.error] ?? t.erro)
    setAviso(t.r_v_enviado.replace('{e}', para ?? ''))
    setPara(null)
    await aoMudar()
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => { setAviso(''); setPara(para === null ? v.email ?? '' : null) }} aria-expanded={para !== null} className={outro}>{t.r_v_email}</button>
        {n && v.texto && <a href={`https://wa.me/${n.length === 9 ? `351${n}` : n}?text=${encodeURIComponent(v.texto)}`} target="_blank" rel="noopener noreferrer" className={outro}>{t.r_v_whatsapp}</a>}
      </div>
      {para !== null && (
        <form onSubmit={enviar} className="flex flex-wrap gap-2">
          <input type="email" required value={para} disabled={ocupado} onChange={e => setPara(e.target.value)} maxLength={200} aria-label={t.emailCliente} className="flex-1 min-w-[12rem] px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500" />
          <button disabled={ocupado} className="px-4 py-1.5 text-sm font-semibold bg-park-600 text-white rounded-full hover:bg-park-700 disabled:opacity-40">{ocupado ? t.r_v_a_enviar : t.r_v_enviar}</button>
        </form>
      )}
      {aviso && <p role="status" className="text-sm text-green-800">{aviso}</p>}
      {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
    </div>
  )
}
