'use client'
import { useState } from 'react'
import { XMarkIcon } from '@heroicons/react/24/outline'
import { useTextosBooking, euros } from '../textos'
import { useCarrinho, EscolherProdutos, ResumoCarrinho, ATIVIDADES, BALCAO, postJSON } from '../Loja'

const TODAS = [...BALCAO, ...ATIVIDADES]

/** Juntar produtos a uma reserva, como na Venda: toca-se nos produtos e juntam-se todos de uma vez. */
export default function JuntarProdutos({ id, pessoas, doSite, dividida, aoFechar, aoJuntar }: { id: string; pessoas: number; doSite?: boolean; dividida?: string; aoFechar: () => void; aoJuntar: () => Promise<void> }) {
  const t = useTextosBooking()
  const carrinho = useCarrinho(pessoas || 1)
  const { itens, total, paraGravar } = carrinho
  const [aGuardar, setAGuardar] = useState(false)
  const [erro, setErro] = useState('')

  const juntar = async () => {
    setErro('')
    setAGuardar(true)
    const r = await postJSON(`/api/crm/bookings/${id}/linhas`, { itens: paraGravar }).catch(() => null)
    if (!r?.ok) {
      setAGuardar(false)
      return setErro(r?.status === 409 ? t.faturada : t.erro)
    }
    await aoJuntar()
    aoFechar()
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={t.juntar_produtos} onKeyDown={e => e.key === 'Escape' && aoFechar()} className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-6xl h-[92vh] bg-gray-50 rounded-t-3xl sm:rounded-3xl shadow-xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 bg-white border-b border-gray-200">
          <h2 className="text-lg font-bold text-gray-900">{t.juntar_produtos}</h2>
          <button type="button" onClick={aoFechar} aria-label={t.cancelar} className="p-2 rounded-full text-gray-500 hover:bg-gray-100"><XMarkIcon className="h-6 w-6" /></button>
        </div>
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
          <div className="flex-1 min-h-0 overflow-y-auto p-5"><EscolherProdutos carrinho={carrinho} permitidas={TODAS} /></div>
          <aside className="lg:w-96 max-h-[45%] lg:max-h-none overflow-y-auto bg-white border-t lg:border-t-0 lg:border-l border-gray-200 p-5 space-y-4">
            <ResumoCarrinho carrinho={carrinho} doSite={doSite} dividida={dividida} />
            {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
            <button type="button" onClick={juntar} disabled={!itens.length || aGuardar} className="w-full py-3.5 font-bold rounded-2xl bg-park-600 text-white hover:bg-park-700 disabled:opacity-40">
              {aGuardar ? t.p_a_guardar : `${t.juntar_a_reserva}${total > 0 ? ` · ${euros(total)}` : ''}`}
            </button>
          </aside>
        </div>
      </div>
    </div>
  )
}
