'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { CheckCircleIcon, ShoppingCartIcon } from '@heroicons/react/24/outline'
import { useTextosBooking, euros, hojeISO } from '../textos'
import { useCarrinho, usePagamento, EscolherProdutos, ResumoCarrinho, Pagamento, DadosFatura, Confirmar, FISCAL_VAZIO, BALCAO, METODOS, caixa, postJSON } from '../Loja'

type Feita = { titulo: string; total: number | null; nota: string; ver?: { id: string; numero: string } }

// Venda ao balcão (como no POS): produtos, pagamento e já está. Também se pode pôr na conta de uma reserva de hoje
// ou registar como autoconsumo de um trabalhador.
export default function Venda() {
  const t = useTextosBooking()
  const carrinho = useCarrinho()
  const { itens, total, faturacao } = carrinho
  const pag = usePagamento(faturacao, total)
  const [fiscal, setFiscal] = useState(FISCAL_VAZIO)
  const [reservas, setReservas] = useState<{ _id: string; hora: string; nomeCliente: string; estado: string }[]>([])
  const [reservaId, setReservaId] = useState('')
  const [equipa, setEquipa] = useState<{ id: string; name: string }[]>([])
  const [quemId, setQuemId] = useState('')
  const [aConfirmar, setAConfirmar] = useState(false)
  const [aGuardar, setAGuardar] = useState(false)
  const [erro, setErro] = useState('')
  const [feita, setFeita] = useState<Feita | null>(null)

  useEffect(() => {
    const hoje = hojeISO()
    fetch(`/api/crm/bookings?${new URLSearchParams({ de: hoje, ate: hoje, todas: '1' })}`).then(r => (r.ok ? r.json() : { bookings: [] }))
      .then(j => setReservas(j.bookings.filter((b: any) => b.estado !== 'cancelled'))).catch(() => {})
    fetch('/api/employees').then(r => (r.ok ? r.json() : [])).then(setEquipa).catch(() => {})
  }, [])

  const reserva = reservas.find(r => r._id === reservaId)
  const quem = equipa.find(e => e.id === quemId)
  const auto = pag.metodo === 'auto'
  const depois = pag.metodo === 'depois'
  const real = METODOS.includes(pag.metodo)

  const pedir = () => {
    const falta = !pag.metodo ? t.v_escolha : auto && !quemId ? t.k_auto_quem : real ? pag.falta : ''
    setErro(falta)
    if (!falta) setAConfirmar(true)
  }

  const finalizar = async () => {
    setAConfirmar(false)
    setAGuardar(true)
    try {
      if (auto) {
        const r = await postJSON('/api/crm/autoconsumo', { itens: carrinho.paraGravar.map(x => ({ ...x, descontoCentimos: 0 })), quemId })
        if (!r.ok) throw new Error()
        setFeita({ titulo: t.k_auto_ok, total: null, nota: quem?.name ?? '' })
      } else {
        const r = await postJSON('/api/crm/vendas', {
          itens: carrinho.paraGravar, pagamentos: real ? pag.pagamentos : [], fatura: pag.numero, faturar: pag.saiJa && !reservaId, codigo: carrinho.codigo?.codigo, empresa: fiscal, bookingId: reservaId,
        })
        const v = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(v.error === 'faturada' ? t.faturada : v.error === 'falta_fatura' ? t.k_falta_fatura : '')
        let nota = reserva ? t.k_na_conta.replace('{n}', reserva.nomeCliente) : ''
        if (!reserva && pag.podeFaturar && pag.querFatura) {
          const f = await postJSON(`/api/crm/bookings/${v._id}/fatura`, { nif: fiscal.nif, nome: fiscal.nome }).catch(() => null)
          nota = f?.ok ? t.v_fatura_ok : t.v_fatura_falhou.replace('{e}', (await f?.json().catch(() => null))?.error ?? t.erro)
        }
        setFeita({ titulo: t.v_feita, total: v.total, nota, ver: { id: v._id, numero: v.numero } })
      }
      carrinho.limpar()
      pag.limpar()
      setFiscal(FISCAL_VAZIO)
      setReservaId('')
      setQuemId('')
    } catch (e: any) {
      setErro(e?.message || t.erro)
    }
    setAGuardar(false)
  }

  if (feita) {
    return (
      <div className="max-w-md mx-auto bg-white rounded-3xl shadow-md border border-gray-100 p-8 text-center space-y-4">
        <CheckCircleIcon className="h-20 w-20 mx-auto text-park-600" />
        <h1 className="text-2xl font-bold text-gray-900">{feita.titulo}</h1>
        {feita.total !== null && <p className="text-4xl font-bold text-park-700">{euros(feita.total)}</p>}
        {feita.nota && <p className="text-sm text-gray-600">{feita.nota}</p>}
        <button onClick={() => setFeita(null)} className="w-full py-4 text-lg font-bold rounded-2xl bg-park-600 text-white hover:bg-park-700">{t.v_outra}</button>
        {feita.ver && <Link href={`/bookings/${feita.ver.id}`} className="inline-block text-sm font-medium text-park-700 hover:underline">{t.v_ver} {feita.ver.numero}</Link>}
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_25rem] gap-5 items-start">
      <section className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><ShoppingCartIcon className="h-7 w-7 text-park-600" />{t.v_titulo}</h1>
          <p className="text-gray-500">{t.v_desc}</p>
        </div>
        <EscolherProdutos carrinho={carrinho} permitidas={BALCAO} />
      </section>
      <aside className="lg:sticky lg:top-4 bg-white rounded-2xl shadow-md border border-gray-100 p-5 space-y-4">
        <ResumoCarrinho carrinho={carrinho} semComissao={auto} />
        {reservas.length > 0 && !auto && (
          <label className="block text-sm font-semibold text-gray-700">
            {t.k_conta}
            <select value={reservaId} onChange={e => { setReservaId(e.target.value); if (!e.target.value && depois) pag.setMetodo('') }} className={`${caixa} mt-1 font-normal`}>
              <option value="">{t.k_conta_nao}</option>
              {reservas.map(r => <option key={r._id} value={r._id}>{r.hora} · {r.nomeCliente}</option>)}
            </select>
          </label>
        )}
        <div className="space-y-2">
          <p className="text-sm font-semibold text-gray-700">{t.v_pagamento}</p>
          <Pagamento p={pag} extras={reservaId ? [['depois', t.k_pagam_depois]] : [['auto', t.k_auto]]} />
          {auto && (
            <select value={quemId} onChange={e => setQuemId(e.target.value)} aria-label={t.k_auto_quem} className={caixa}>
              <option value="">{t.k_auto_quem}</option>
              {equipa.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          )}
        </div>
        {real && !reservaId && (
          <details className="rounded-xl border border-gray-200 p-3">
            <summary className="text-sm font-semibold text-gray-700 cursor-pointer">{t.k_dados_fatura}</summary>
            <div className="mt-2"><DadosFatura v={fiscal} aoMudar={setFiscal} /></div>
          </details>
        )}
        {faturacao && !faturacao.pronta && real && <p className="rounded-xl bg-amber-50 text-amber-800 px-3 py-2 text-sm">{t.v_sem_fatura}</p>}
        {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
        <button onClick={pedir} disabled={aGuardar || !itens.length || (!auto && total <= 0)} className="w-full py-4 text-lg font-bold rounded-2xl bg-park-600 text-white hover:bg-park-700 disabled:opacity-40 shadow">
          {aGuardar ? t.v_a_finalizar : auto ? t.k_auto_registar : `${t.v_finalizar}${total > 0 ? ` · ${euros(total)}` : ''}`}
        </button>
      </aside>
      {aConfirmar && (
        <Confirmar
          texto={auto ? t.k_conf_auto.replace('{n}', quem?.name ?? '') : depois ? t.k_conf_conta.replace('{v}', euros(total)).replace('{n}', reserva?.nomeCliente ?? '') : t.k_conf_pago.replace('{v}', euros(total)).replace('{m}', pag.resumo)}
          aoNao={() => setAConfirmar(false)}
          aoSim={finalizar}
        />
      )}
    </div>
  )
}
