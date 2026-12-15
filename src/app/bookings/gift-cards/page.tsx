'use client'
import Link from 'next/link'
import { Fragment, useCallback, useEffect, useState, type FormEvent } from 'react'
import { useSession } from 'next-auth/react'
import { eGestor } from '@/lib/permissoes'
import { useFiltroGuardado } from '@/lib/crm/filtrosGuardados'
import { arrumarCodigo, estadoCartao, ESTADOS_CARTAO, type Cartao } from '@/lib/crm/cartoes'
import { useTextosBooking, euros, dataPT, hojeISO, paraCentimos, somarDias } from '../textos'
import { postJSON } from '../Loja'
import { dia, dinheiro } from '@/lib/excel'
import BotaoExcel from '@/app/components/BotaoExcel'

const COR: Record<string, string> = { ativo: 'bg-green-100 text-green-800', usado: 'bg-gray-200 text-gray-700', acabou: 'bg-amber-100 text-amber-800', bloqueado: 'bg-red-100 text-red-800' }
const campo = 'px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500'
const botao = 'px-5 py-2 text-sm font-semibold bg-park-600 text-white rounded-lg hover:bg-park-700 disabled:opacity-40'
const outro = 'px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40'
const emMeses = (n: number) => {
  if (!n) return ''
  const d = new Date(`${hojeISO()}T12:00:00`)
  d.setMonth(d.getMonth() + n)
  return d.toLocaleDateString('sv-SE')
}

// Cartões presente do site: códigos, saldos e prazos. Os funcionários só procuram um código e descontam.
export default function CartoesPresente() {
  const t = useTextosBooking()
  const sessao = useSession()
  const gestor = eGestor(sessao.data?.user?.role)
  const [lista, setLista] = useState<Cartao[] | null>(null)
  const [meses, setMeses] = useState('')
  const [q, setQ] = useState('')
  const [{ estado }, mudarFiltro] = useFiltroGuardado('cartoes', { estado: '' })
  const [aberto, setAberto] = useState('')
  const [novo, setNovo] = useState({ valor: '', validade: '', nota: '' })
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const hoje = hojeISO()

  // Faz um pedido e devolve a resposta, ou null (e mostra o erro)
  const pedir = useCallback(async (p: Promise<Response>): Promise<{ meses: number; cartoes: Cartao[] } | null> => {
    setOcupado(true)
    const r = await p.catch(() => null)
    const j = await r?.json().catch(() => null)
    setOcupado(false)
    setAviso('')
    setErro(r?.ok ? '' : t.gc_erros[j?.error] ?? t.erro)
    return r?.ok ? j : null
  }, [t])
  const mudar = async (dados: object) => {
    const j = await pedir(postJSON('/api/crm/cartoes', dados))
    if (j) setLista(l => [...j.cartoes.filter(c => !l?.some(x => x.codigo === c.codigo)), ...(l ?? []).map(x => j.cartoes.find(c => c.codigo === x.codigo) ?? x)])
    return j
  }

  useEffect(() => {
    if (sessao.status !== 'authenticated') return
    if (!gestor) return setLista([])
    pedir(fetch('/api/crm/cartoes')).then(j => {
      setLista(j?.cartoes ?? [])
      if (!j) return
      setMeses(j.meses ? String(j.meses) : '')
      setNovo(n => ({ ...n, validade: emMeses(j.meses) }))
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessao.status, gestor])

  const procurar = async (e: FormEvent) => {
    e.preventDefault()
    if (gestor || !q.trim()) return
    const j = await pedir(fetch(`/api/crm/cartoes?codigo=${encodeURIComponent(q)}`))
    setLista(j?.cartoes ?? [])
    setAberto(j?.cartoes[0]?.codigo ?? '')
  }
  const criar = async (e: FormEvent) => {
    e.preventDefault()
    const j = await mudar({ acao: 'criar', ...novo, valorCentimos: paraCentimos(novo.valor) })
    if (!j) return
    setAviso(t.gc_criado.replace('{c}', j.cartoes[0].codigo))
    setAberto(j.cartoes[0].codigo)
    setNovo({ valor: '', validade: emMeses(Number(meses)), nota: '' })
  }
  const guardarMeses = async (e: FormEvent) => {
    e.preventDefault()
    const j = await pedir(postJSON('/api/crm/cartoes', { acao: 'meses', meses: Number(meses) || 0 }))
    if (!j) return
    setAviso(t.k_guardado)
    setNovo(n => ({ ...n, validade: emMeses(j.meses) }))
  }

  const comSaldo = (lista ?? []).filter(c => estadoCartao(c, hoje) === 'ativo')
  const texto = q.trim().toLowerCase()
  const vistos = (lista ?? []).filter(c => {
    if (!gestor) return true
    if (estado && estadoCartao(c, hoje) !== estado) return false
    return !texto || c.codigo === arrumarCodigo(q) || [c.codigo, c.encomenda?.numero, c.encomenda?.cliente, c.encomenda?.email, c.venda?.numero].some(x => x?.toLowerCase().includes(texto))
  })

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-900">{t.gc_titulo}</h1>
        {lista && <BotaoExcel nome={t.gc_titulo} tabela={() => [
          [t.p_codigo, t.gc_estado, t.gc_saldo, t.gc_xl[0], t.gc_comprado, t.col_cliente, t.emailCliente, t.gc_xl[1], t.k_cod_ate],
          ...vistos.map(c => [c.codigo, t.gc_estados[estadoCartao(c, hoje)], dinheiro(c.saldoCentimos), dinheiro(c.valorCentimos), c.movimentos[0] ? dia(new Date(c.movimentos[0].quando * 1000).toISOString()) : '', c.encomenda?.cliente ?? t.gc_aqui, c.encomenda?.email, c.encomenda && `#${c.encomenda.numero}`, c.validade]),
        ]} />}
      </div>

      {gestor && lista && (
        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            [t.gc_n, String(comSaldo.length)],
            [t.gc_por_gastar, euros(comSaldo.reduce((s, c) => s + c.saldoCentimos, 0))],
            [t.gc_a_acabar, String(comSaldo.filter(c => c.validade && c.validade <= somarDias(hoje, 30)).length)],
          ].map(([nome, valor]) => (
            <div key={nome} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
              <dt className="text-xs text-gray-500">{nome}</dt>
              <dd className="text-2xl font-bold text-gray-900">{valor}</dd>
            </div>
          ))}
        </dl>
      )}

      <form onSubmit={procurar} className="flex flex-wrap gap-2">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={gestor ? t.gc_procurar : t.gc_codigo} aria-label={gestor ? t.gc_procurar : t.gc_codigo} className={`${campo} flex-1 min-w-[14rem] bg-white`} />
        {gestor ? (
          <select value={estado} onChange={e => mudarFiltro({ estado: e.target.value })} aria-label={t.gc_estado} className={`${campo} bg-white`}>
            <option value="">{t.gc_todos}</option>
            {ESTADOS_CARTAO.map(k => <option key={k} value={k}>{t.gc_estados[k]}</option>)}
          </select>
        ) : <button disabled={ocupado} className={botao}>{t.gc_ver}</button>}
      </form>

      {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
      {aviso && <p role="status" className="rounded-lg bg-green-50 text-green-800 px-4 py-2 text-sm font-semibold">{aviso}</p>}

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-x-auto">
        {lista === null ? <p className="p-6 text-center text-gray-400">{t.a_carregar}</p> : vistos.length === 0 ? <p className="p-6 text-center text-gray-400">{gestor ? t.gc_vazio : t.gc_codigo}</p> : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-gray-500">
              <tr>
                <th className="px-2 sm:px-4 py-2">{t.p_codigo}</th>
                <th className="px-2 sm:px-4 py-2">{t.gc_estado}</th>
                <th className="px-2 sm:px-4 py-2 text-right">{t.gc_saldo}</th>
                <th className="hidden md:table-cell px-2 sm:px-4 py-2">{t.gc_comprado}</th>
                <th className="hidden sm:table-cell px-2 sm:px-4 py-2">{t.k_cod_ate}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {vistos.map(c => {
                const e = estadoCartao(c, hoje)
                return (
                  <Fragment key={c.codigo}>
                    <tr onClick={() => setAberto(aberto === c.codigo ? '' : c.codigo)} className="cursor-pointer hover:bg-park-50/50">
                      <td className="px-2 sm:px-4 py-3"><button aria-expanded={aberto === c.codigo} className="font-mono text-xs sm:text-sm font-bold text-gray-900 whitespace-nowrap">{c.codigo}</button></td>
                      <td className="px-2 sm:px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${COR[e]}`}>{t.gc_estados[e]}</span></td>
                      <td className="px-2 sm:px-4 py-3 text-right whitespace-nowrap"><b>{euros(c.saldoCentimos)}</b> <span className="hidden sm:inline text-xs text-gray-500">{t.gc_de} {euros(c.valorCentimos)}</span></td>
                      <td className="hidden md:table-cell px-2 sm:px-4 py-3 text-gray-700">{c.movimentos[0] ? new Date(c.movimentos[0].quando * 1000).toLocaleDateString('pt-PT') : ''} · {c.encomenda ? `${c.encomenda.cliente} (${t.gc_site} #${c.encomenda.numero})` : t.gc_aqui}</td>
                      <td className="hidden sm:table-cell px-2 sm:px-4 py-3 whitespace-nowrap text-gray-700">{c.validade ? dataPT(c.validade) : t.k_cod_sempre}</td>
                    </tr>
                    {aberto === c.codigo && <tr><td colSpan={5} className="px-4 py-4 bg-gray-50"><Detalhe c={c} gestor={gestor} ocupado={ocupado} mudar={mudar} /></td></tr>}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {gestor && (
        <div className="grid gap-4 lg:grid-cols-2">
          <form onSubmit={criar} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 space-y-3">
            <p className="font-semibold text-gray-800">{t.gc_novo}</p>
            <p className="text-xs text-gray-500">{t.gc_novo_nota}</p>
            <div className="flex flex-wrap gap-3 items-end text-xs text-gray-600">
              <label>{t.gc_valor}<input required value={novo.valor} onChange={e => setNovo({ ...novo, valor: e.target.value.replace(/[^\d.,]/g, '') })} inputMode="decimal" className={`${campo} block w-24`} /></label>
              <label>{t.k_cod_ate}<input type="date" min={hoje} value={novo.validade} onChange={e => setNovo({ ...novo, validade: e.target.value })} className={`${campo} block`} /></label>
              <label className="flex-1 min-w-[8rem]">{t.nota}<input value={novo.nota} onChange={e => setNovo({ ...novo, nota: e.target.value })} maxLength={200} className={`${campo} block w-full`} /></label>
              <button disabled={ocupado || !(paraCentimos(novo.valor) > 0)} className={botao}>{t.gc_criar}</button>
            </div>
          </form>
          <form onSubmit={guardarMeses} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 space-y-3">
            <p className="font-semibold text-gray-800">{t.gc_prazo}</p>
            <p className="text-xs text-gray-500">{t.gc_prazo_nota}</p>
            <div className="flex flex-wrap gap-3 items-end text-xs text-gray-600">
              <label>{t.gc_meses}<input value={meses} onChange={e => setMeses(e.target.value.replace(/\D/g, '').slice(0, 3))} inputMode="numeric" className={`${campo} block w-24`} /></label>
              <button disabled={ocupado} className={botao}>{t.gc_guardar}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

function Detalhe({ c, gestor, ocupado, mudar }: { c: Cartao; gestor: boolean; ocupado: boolean; mudar: (dados: object) => Promise<unknown> }) {
  const t = useTextosBooking()
  const [valor, setValor] = useState('')
  const [nota, setNota] = useState('')
  const [validade, setValidade] = useState(c.validade)
  const centimos = paraCentimos(valor)

  const acertar = async (sinal: 1 | -1) => {
    if (!confirm((sinal < 0 ? t.gc_confirmar : t.gc_confirmar_mais).replace('{v}', euros(centimos)).replace('{c}', c.codigo))) return
    if (!(await mudar({ acao: 'saldo', codigo: c.codigo, valorCentimos: sinal * centimos, nota }))) return
    setValor('')
    setNota('')
  }
  const bloquear = async () => {
    if (c.ativo && !confirm(t.gc_bloquear_confirmar.replace('{c}', c.codigo))) return
    await mudar({ acao: c.ativo ? 'bloquear' : 'desbloquear', codigo: c.codigo })
  }

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="space-y-4">
        {c.ativo && (
          <div className="flex flex-wrap gap-2 items-end text-xs text-gray-600">
            <label>{t.gc_valor}<input value={valor} onChange={e => setValor(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" className={`${campo} block w-24 bg-white`} /></label>
            <label className="flex-1 min-w-[9rem]">{t.gc_para_que}<input value={nota} onChange={e => setNota(e.target.value)} maxLength={200} className={`${campo} block w-full bg-white`} /></label>
            <button type="button" disabled={ocupado || !(centimos > 0)} onClick={() => acertar(-1)} className={botao}>{t.gc_descontar}</button>
            {gestor && <button type="button" disabled={ocupado || !(centimos > 0)} onClick={() => acertar(1)} className={outro}>{t.gc_juntar}</button>}
          </div>
        )}
        {gestor && (
          <div className="flex flex-wrap gap-2 items-end text-xs text-gray-600">
            <label>{t.k_cod_ate}<input type="date" value={validade} onChange={e => setValidade(e.target.value)} className={`${campo} block bg-white`} /></label>
            <button type="button" disabled={ocupado || validade === c.validade} onClick={() => mudar({ acao: 'prazo', codigo: c.codigo, validade })} className={outro}>{t.gc_mudar_prazo}</button>
            <button type="button" disabled={ocupado} onClick={bloquear} className={`${outro} ${c.ativo ? 'text-red-700' : ''}`}>{c.ativo ? t.gc_bloquear : t.gc_desbloquear}</button>
          </div>
        )}
        {c.venda && <Link href={`/bookings/${c.venda.id}`} className="inline-block text-sm text-park-700 hover:underline">{t.gc_ver_venda} {c.venda.numero}</Link>}
      </div>
      <ul className="divide-y divide-gray-200 text-sm">
        {c.movimentos.map((m, i) => (
          <li key={i} className="py-1.5 flex gap-3">
            <span className="text-gray-500 whitespace-nowrap">{new Date(m.quando * 1000).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' })}</span>
            <span className="flex-1 text-gray-700">{[t.gc_mov[m.acao], m.nota.replace(/^order_id: (\d+).*$/, `${t.gc_site} #$1`)].filter(Boolean).join(' · ')}</span>
            {m.valorCentimos !== 0 && <span className={`font-semibold whitespace-nowrap ${m.valorCentimos < 0 ? 'text-red-700' : 'text-green-700'}`}>{m.valorCentimos > 0 ? '+' : ''}{euros(m.valorCentimos)}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}
