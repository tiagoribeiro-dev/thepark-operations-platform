'use client'
import Link from 'next/link'
import { useState } from 'react'
import { CheckCircleIcon, ShoppingCartIcon } from '@heroicons/react/24/outline'
import { useTextosBooking, euros } from '../textos'
import { useCarrinho, EscolherProdutos, ResumoCarrinho, Metodos, OpcaoFatura, BALCAO, caixa, postJSON } from '../Loja'

// Venda ao balcão (como no POS): produtos, pagamento e já está. Sem pessoas, data nem cliente.
export default function Venda() {
  const t = useTextosBooking()
  const carrinho = useCarrinho()
  const { itens, total, descontoCentimos, faturacao } = carrinho
  const [metodo, setMetodo] = useState('')
  const [querFatura, setQuerFatura] = useState(true)
  const [nif, setNif] = useState('')
  const [nome, setNome] = useState('') // só é preciso com NIF
  const [aGuardar, setAGuardar] = useState(false)
  const [erro, setErro] = useState('')
  const [feita, setFeita] = useState<{ _id: string; numero: string; total: number; fatura: string } | null>(null)
  const faturar = !!faturacao?.pronta && querFatura

  const finalizar = async () => {
    setErro('')
    if (!metodo) return setErro(t.v_escolha)
    setAGuardar(true)
    try {
      const r = await postJSON('/api/crm/vendas', { itens: itens.map(x => ({ produtoId: x.produto._id, quantidade: x.quantidade })), metodo, descontoCentimos })
      if (!r.ok) throw new Error()
      const v = await r.json()
      let fatura = ''
      if (faturar) {
        const f = await postJSON(`/api/crm/bookings/${v._id}/fatura`, { nif, nome }).catch(() => null)
        fatura = f?.ok ? t.v_fatura_ok : t.v_fatura_falhou.replace('{e}', (await f?.json().catch(() => null))?.error ?? t.erro)
      }
      setFeita({ ...v, fatura })
      carrinho.limpar()
      setMetodo('')
      setNif('')
      setNome('')
    } catch {
      setErro(t.erro)
    }
    setAGuardar(false)
  }

  if (feita) {
    return (
      <div className="max-w-md mx-auto bg-white rounded-3xl shadow-md border border-gray-100 p-8 text-center space-y-4">
        <CheckCircleIcon className="h-20 w-20 mx-auto text-park-600" />
        <h1 className="text-2xl font-bold text-gray-900">{t.v_feita}</h1>
        <p className="text-4xl font-bold text-park-700">{euros(feita.total)}</p>
        {feita.fatura && <p className="text-sm text-gray-600">{feita.fatura}</p>}
        <button onClick={() => setFeita(null)} className="w-full py-4 text-lg font-bold rounded-2xl bg-park-600 text-white hover:bg-park-700">{t.v_outra}</button>
        <Link href={`/bookings/${feita._id}`} className="inline-block text-sm font-medium text-park-700 hover:underline">{t.v_ver} {feita.numero}</Link>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <section className="lg:col-span-2 space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><ShoppingCartIcon className="h-7 w-7 text-park-600" />{t.v_titulo}</h1>
          <p className="text-gray-500">{t.v_desc}</p>
        </div>
        <EscolherProdutos carrinho={carrinho} permitidas={BALCAO} />
      </section>
      <aside className="lg:sticky lg:top-4 self-start bg-white rounded-2xl shadow-md border border-gray-100 p-5 space-y-5">
        <ResumoCarrinho carrinho={carrinho} />
        <div className="space-y-2">
          <p className="text-sm font-semibold text-gray-700">{t.v_pagamento}</p>
          <Metodos valor={metodo} aoMudar={setMetodo} />
        </div>
        {faturacao?.pronta && <OpcaoFatura modo={faturacao.modo} quer={querFatura} aoQuerer={setQuerFatura} nif={nif} aoNif={setNif} />}
        {faturar && nif.trim() && <input value={nome} onChange={e => setNome(e.target.value)} maxLength={160} placeholder={t.fat_nome} aria-label={t.fat_nome} className={caixa} />}
        {faturacao && !faturacao.pronta && <p className="rounded-xl bg-amber-50 text-amber-800 px-3 py-2 text-sm">{t.v_sem_fatura}</p>}
        {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
        <button onClick={finalizar} disabled={aGuardar || total <= 0} className="w-full py-4 text-lg font-bold rounded-2xl bg-park-600 text-white hover:bg-park-700 disabled:opacity-40 shadow">
          {aGuardar ? t.v_a_finalizar : `${t.v_finalizar}${total > 0 ? ` · ${euros(total)}` : ''}`}
        </button>
      </aside>
    </div>
  )
}
