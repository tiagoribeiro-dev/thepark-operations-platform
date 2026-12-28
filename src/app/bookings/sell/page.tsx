'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { CheckCircleIcon, ShoppingCartIcon } from '@heroicons/react/24/outline'
import { useTextosBooking, euros, hojeISO } from '../textos'
import { useCarrinho, usePagamento, EscolherProdutos, ResumoCarrinho, Pagamento, DadosFatura, Confirmar, FISCAL_VAZIO, BALCAO, METODOS, caixa, postJSON, emitirFatura, type Produto } from '../Loja'
import { categoriaDaLinha } from '@/lib/crm/comissoes'
import Codigos, { criarCodigos, type CartaoVisto } from '../Codigos'

type Feita = { titulo: string; total: number | null; nota: string; cartoes?: CartaoVisto[]; ver?: { id: string; numero: string } }

// Das experiências, aqui só se vende o Play Again
const A_VENDA = ['experience', ...BALCAO]
const ePlayAgain = (p: Produto) => categoriaDaLinha(p) === 'play_again'
const soPlayAgain = (p: Produto) => p.categoria !== 'experience' || ePlayAgain(p)

// Venda ao balcão (como no POS): produtos, pagamento e já está. Também se pode ligar a uma reserva de hoje (paga já, com
// fatura, ou fica na conta dela para pagar depois) ou registar como autoconsumo de quem tem a sessão iniciada. Um Play Again é sempre uma venda à parte:
// diz-se de que reserva é, quem o comprou e quem o vendeu (a comissão é dessa pessoa).
export default function Venda() {
  const t = useTextosBooking()
  const carrinho = useCarrinho()
  const { itens, total, faturacao } = carrinho
  const [fiscal, setFiscal] = useState(FISCAL_VAZIO)
  const [reservas, setReservas] = useState<{ _id: string; hora: string; nomeCliente: string; estado: string }[]>([])
  const [reservaId, setReservaId] = useState('')
  const [comprador, setComprador] = useState<string | null>(null) // null = o nome da reserva escolhida
  const [semReserva, setSemReserva] = useState(false)
  const [equipa, setEquipa] = useState<{ id: string; name: string }[]>([])
  const [outroVendedor, setOutroVendedor] = useState('') // vazio = quem tem a sessão iniciada
  const reserva = reservas.find(r => r._id === reservaId)
  const playAgain = itens.some(x => ePlayAgain(x.produto))
  const quem = comprador ?? reserva?.nomeCliente ?? ''
  const contaId = playAgain ? '' : reservaId
  const pag = usePagamento(faturacao, total)
  const sessao = useSession().data?.user
  const eu = sessao?.name ?? ''
  const vendedorId = outroVendedor || sessao?.id || ''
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

  const auto = pag.metodo === 'auto' && !playAgain
  const depois = pag.metodo === 'depois' && !!contaId
  const real = METODOS.includes(pag.metodo)

  const pedir = () => {
    const falta = playAgain && (!quem.trim() || (reservas.length > 0 && !reservaId && !semReserva)) ? t.pa_falta : !(real || auto || depois) ? t.v_escolha : real ? pag.falta : ''
    setErro(falta)
    if (!falta) setAConfirmar(true)
  }

  const finalizar = async () => {
    setAConfirmar(false)
    setAGuardar(true)
    try {
      if (auto) {
        const r = await postJSON('/api/crm/autoconsumo', { itens: carrinho.paraGravar.map(x => ({ ...x, descontoCentimos: 0 })) })
        if (!r.ok) throw new Error()
        setFeita({ titulo: t.k_auto_ok, total: null, nota: eu })
      } else {
        const r = await postJSON('/api/crm/vendas', {
          itens: carrinho.paraGravar, pagamentos: real ? pag.pagamentos : [], codigo: carrinho.codigo?.codigo, empresa: fiscal, bookingId: contaId,
          ...(playAgain ? { comprador: quem, reservaDe: reservaId, vendedorId } : {}),
        })
        const v = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(v.error === 'faturada' ? t.faturada : '')
        let nota = playAgain ? t.pa_de.replace('{n}', quem.trim()) : reserva ? (depois ? t.k_na_conta : t.k_da_reserva).replace('{n}', reserva.nomeCliente) : ''
        const [f, cod] = await Promise.all([
          real && pag.saiJa ? emitirFatura(v._id, { nif: fiscal.nif, nome: fiscal.nome }) : null,
          itens.some(x => x.produto.categoria === 'gift_card') ? criarCodigos(v._id) : null,
        ])
        if (f) {
          const fatura = f.erro !== undefined ? t.v_fatura_falhou.replace('{e}', f.erro || t.erro) : `${f.numero}. ${f.impressora ? t.v_fatura_ok : t.fat_impressora_off}`
          nota = [nota, fatura].filter(Boolean).join(' ')
        }
        if (cod?.erro !== undefined) nota = [nota, t.gc_falhou.replace('{e}', t.gc_erros[cod.erro] ?? t.erro)].filter(Boolean).join(' ')
        setFeita({ titulo: t.v_feita, total: v.total, nota, cartoes: cod?.erro === undefined ? cod?.cartoes : undefined, ver: { id: v._id, numero: v.numero } })
      }
      carrinho.limpar()
      pag.limpar()
      setFiscal(FISCAL_VAZIO)
      setReservaId('')
      setComprador(null)
      setSemReserva(false)
      setOutroVendedor('')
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
        {!!feita.cartoes?.length && <><p className="text-sm font-semibold text-gray-700">{t.gc_dar}</p><Codigos cartoes={feita.cartoes} /></>}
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
        <EscolherProdutos carrinho={carrinho} permitidas={A_VENDA} so={soPlayAgain} nomes={{ experience: 'Play Again' }} />
      </section>
      <aside className="lg:sticky lg:top-28 bg-white rounded-2xl shadow-md border border-gray-100 p-5 space-y-4">
        <ResumoCarrinho carrinho={carrinho} semComissao={auto || (playAgain && vendedorId !== sessao?.id)} />
        {playAgain && (
          <fieldset className="rounded-xl border border-park-200 bg-park-50 p-3 space-y-2">
            <legend className="px-1 text-sm font-semibold text-gray-700">{t.pa_quem}</legend>
            {reservas.length > 0 && (
              <select value={semReserva ? 'sem' : reservaId} onChange={e => { const v = e.target.value; setSemReserva(v === 'sem'); setReservaId(v === 'sem' ? '' : v); setComprador(null) }} aria-label={t.pa_reserva} className={caixa}>
                <option value="">{t.pa_reserva}</option>
                {reservas.map(r => <option key={r._id} value={r._id}>{r.hora} · {r.nomeCliente}</option>)}
                <option value="sem">{t.pa_sem}</option>
              </select>
            )}
            <input value={quem} onChange={e => setComprador(e.target.value)} maxLength={160} placeholder={t.pa_nome} aria-label={t.pa_nome} className={caixa} />
            {equipa.length > 0 && (
              <label className="block text-sm font-semibold text-gray-700">
                {t.pa_vendeu}
                <select value={vendedorId} onChange={e => setOutroVendedor(e.target.value)} className={`${caixa} mt-1 font-normal`}>
                  {!equipa.some(p => p.id === sessao?.id) && <option value={sessao?.id}>{eu}</option>}
                  {equipa.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
            )}
          </fieldset>
        )}
        {reservas.length > 0 && !auto && !playAgain && (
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
          <Pagamento p={pag} extras={contaId ? [['depois', t.k_pagam_depois]] : playAgain ? [] : [['auto', t.k_auto]]} />
        </div>
        {real && (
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
          texto={auto ? t.k_conf_auto.replace('{n}', eu) : depois ? t.k_conf_conta.replace('{v}', euros(total)).replace('{n}', reserva?.nomeCliente ?? '') : `${playAgain ? `${t.pa_de.replace('{n}', quem.trim())} ` : reserva ? `${t.k_da_reserva.replace('{n}', reserva.nomeCliente)} ` : ''}${t.k_conf_pago.replace('{v}', euros(total)).replace('{m}', pag.resumo)}`}
          aoNao={() => setAConfirmar(false)}
          aoSim={finalizar}
        />
      )}
    </div>
  )
}
