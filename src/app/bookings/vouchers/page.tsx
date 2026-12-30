'use client'
import Link from '@/app/components/LinkLista'
import { Fragment, useCallback, useEffect, useState, type FormEvent } from 'react'
import { useSession } from 'next-auth/react'
import { eGestor } from '@/lib/permissoes'
import { useFiltroGuardado } from '@/lib/crm/filtrosGuardados'
import { ESTADOS_VOUCHER, type EstadoVoucher } from '@/lib/crm/regras'
import { dia, dinheiro } from '@/lib/excel'
import BotaoExcel from '@/app/components/BotaoExcel'
import AcoesVoucher from '../AcoesVoucher'
import CartoesOuVouchers from '../CartoesOuVouchers'
import { COR_VOUCHER } from '../[id]/PainelConta'
import { postJSON } from '../Loja'
import { dataPT, euros, hojeISO, somarDias, useTextosBooking } from '../textos'

type V = {
  _id: string; codigo: string; valorCentimos: number; usadoCentimos: number; validade: string; estado: EstadoVoucher; reserva: string; numero: string; motivo: string
  excecao?: boolean; tudo?: boolean; createdAt: string; criadoPor?: { nome?: string }; cancelado?: { motivo?: string; por?: { nome?: string } }
  usos: { reserva: string; numero: string; centimos: number; data: string; utilizador?: { nome?: string } }[]
  enviadoEm?: string; enviadoPara?: string; cliente: string; email: string; telefone: string; texto: string
}
const campo = 'px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500'
const porUsar = (v: V) => ['ativo', 'parcial'].includes(v.estado)
const resta = (v: V) => (v.estado === 'cancelado' ? 0 : v.valorCentimos - v.usadoCentimos)
const quando = (d: string) => new Date(d).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' })

// Vouchers de compensação: os gestores veem todos; os funcionários procuram pelo código que o cliente traz.
export default function Vouchers() {
  const t = useTextosBooking()
  const sessao = useSession()
  const gestor = eGestor(sessao.data?.user?.role)
  const [lista, setLista] = useState<V[] | null>(null)
  const [q, setQ] = useState('')
  const [{ estado }, mudarFiltro] = useFiltroGuardado('vouchers', { estado: '' })
  const [aberto, setAberto] = useState('')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const hoje = hojeISO()

  const carregar = useCallback(async (codigo?: string) => {
    setOcupado(true)
    const r = await fetch(`/api/crm/vouchers${codigo === undefined ? '' : `?codigo=${encodeURIComponent(codigo)}`}`).catch(() => null)
    const j = await r?.json().catch(() => null)
    setOcupado(false)
    setErro(r?.ok ? '' : t.erro)
    setLista(j?.vouchers ?? [])
    return (j?.vouchers ?? []) as V[]
  }, [t])
  useEffect(() => {
    if (sessao.status !== 'authenticated') return
    if (gestor) carregar()
    else setLista([])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessao.status, gestor])

  const procurar = async (e: FormEvent) => {
    e.preventDefault()
    if (gestor || !q.trim()) return
    const l = await carregar(q)
    setAberto(l[0]?.codigo ?? '')
    if (!l.length) setErro(t.r_erros.voucher_nao_existe)
  }
  const cancelar = async (v: V) => {
    if (!confirm(t.r_vs_confirmar.replace('{c}', v.codigo))) return
    setOcupado(true)
    const r = await postJSON('/api/crm/vouchers', { acao: 'cancelar', codigo: v.codigo }).catch(() => null)
    const j = await r?.json().catch(() => null)
    await carregar()
    if (!r?.ok) setErro(t.r_erros[j?.error] ?? t.erro)
  }

  const comSaldo = (lista ?? []).filter(porUsar)
  const texto = q.trim().toLowerCase()
  const vistos = (lista ?? []).filter(v => !gestor || ((!estado || v.estado === estado) && (!texto || [v.codigo, v.cliente, v.email, v.numero, ...v.usos.map(u => u.numero)].some(x => x?.toLowerCase().includes(texto)))))

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <CartoesOuVouchers />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t.r_vouchers}</h1>
          <p className="text-sm text-gray-600">{t.r_vs_nota}</p>
        </div>
        {gestor && lista && <BotaoExcel nome={t.r_vouchers} tabela={() => [
          [t.p_codigo, t.gc_estado, t.gc_saldo, t.gc_xl[0], t.data, t.col_cliente, t.emailCliente, t.r_vs_reserva, t.k_cod_ate],
          ...vistos.map(v => [v.codigo, t.r_v_estados[v.estado], dinheiro(resta(v)), dinheiro(v.valorCentimos), dia(v.createdAt), v.cliente, v.email, v.numero, v.validade]),
        ]} />}
      </div>

      {gestor && lista && (
        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            [t.r_vs_n, String(comSaldo.length)],
            [t.r_vs_valor, euros(comSaldo.reduce((s, v) => s + resta(v), 0))],
            [t.r_vs_acabam, String(comSaldo.filter(v => v.validade <= somarDias(hoje, 30)).length)],
          ].map(([nome, valor]) => (
            <div key={nome} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
              <dt className="text-xs text-gray-500">{nome}</dt>
              <dd className="text-2xl font-bold text-gray-900">{valor}</dd>
            </div>
          ))}
        </dl>
      )}

      <form onSubmit={procurar} className="flex flex-wrap gap-2">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={gestor ? t.r_vs_procurar : t.r_vs_codigo} aria-label={gestor ? t.r_vs_procurar : t.r_vs_codigo} className={`${campo} flex-1 min-w-[14rem] bg-white`} />
        {gestor ? (
          <select value={estado} onChange={e => mudarFiltro({ estado: e.target.value })} aria-label={t.gc_estado} className={`${campo} bg-white`}>
            <option value="">{t.gc_todos}</option>
            {ESTADOS_VOUCHER.map(k => <option key={k} value={k}>{t.r_v_estados[k]}</option>)}
          </select>
        ) : <button disabled={ocupado || !q.trim()} className="px-5 py-2 text-sm font-semibold bg-park-600 text-white rounded-lg hover:bg-park-700 disabled:opacity-40">{t.gc_ver}</button>}
      </form>
      {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-x-auto">
        {lista === null ? <p className="p-6 text-center text-gray-400">{t.a_carregar}</p> : vistos.length === 0 ? <p className="p-6 text-center text-gray-400">{gestor ? t.r_vs_vazio : t.r_vs_codigo}</p> : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-gray-500">
              <tr>
                <th className="px-2 sm:px-4 py-2">{t.p_codigo}</th>
                <th className="px-2 sm:px-4 py-2">{t.gc_estado}</th>
                <th className="px-2 sm:px-4 py-2 text-right">{t.gc_saldo}</th>
                <th className="hidden md:table-cell px-2 sm:px-4 py-2">{t.col_cliente}</th>
                <th className="hidden sm:table-cell px-2 sm:px-4 py-2">{t.k_cod_ate}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {vistos.map(v => (
                <Fragment key={v._id}>
                  <tr onClick={() => setAberto(aberto === v.codigo ? '' : v.codigo)} className="cursor-pointer hover:bg-park-50/50">
                    <td className="px-2 sm:px-4 py-3"><button aria-expanded={aberto === v.codigo} className="font-mono text-xs sm:text-sm font-bold text-gray-900 whitespace-nowrap">{v.codigo}</button></td>
                    <td className="px-2 sm:px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${COR_VOUCHER[v.estado]}`}>{t.r_v_estados[v.estado]}</span></td>
                    <td className="px-2 sm:px-4 py-3 text-right whitespace-nowrap"><b>{euros(resta(v))}</b> <span className="hidden sm:inline text-xs text-gray-500">{t.gc_de} {euros(v.valorCentimos)}</span></td>
                    <td className="hidden md:table-cell px-2 sm:px-4 py-3 text-gray-700">{v.cliente} · {v.numero}</td>
                    <td className="hidden sm:table-cell px-2 sm:px-4 py-3 whitespace-nowrap text-gray-700">{dataPT(v.validade)}</td>
                  </tr>
                  {aberto === v.codigo && (
                    <tr>
                      <td colSpan={5} className="px-4 py-4 bg-gray-50">
                        <div className="grid gap-5 md:grid-cols-2">
                          <div className="space-y-3">
                            <p className="text-gray-700">
                              {[v.cliente, `${t.r_vs_motivos[v.motivo] ?? v.motivo}${v.excecao ? ` (${t.r_vs_excecao})` : ''}`, v.tudo && t.r_vs_tudo, `${quando(v.createdAt)}${v.criadoPor?.nome ? `, ${v.criadoPor.nome}` : ''}`].filter(Boolean).join(' · ')}
                              {v.enviadoEm ? ` · ${t.r_v_enviado_em.replace('{d}', quando(v.enviadoEm)).replace('{e}', v.enviadoPara ?? '')}` : ''}
                            </p>
                            {porUsar(v) && <AcoesVoucher v={v} aoMudar={() => carregar(gestor ? undefined : v.codigo)} />}
                            <p className="flex flex-wrap gap-4">
                              <Link href={`/bookings/${v.reserva}`} className="text-park-700 hover:underline">{t.r_vs_reserva} {v.numero}</Link>
                              {gestor && v.estado === 'ativo' && !v.usos.length && <button type="button" disabled={ocupado} onClick={() => cancelar(v)} className="text-red-700 hover:underline disabled:opacity-50">{t.r_vs_cancelar}</button>}
                            </p>
                          </div>
                          <div>
                            <p className="font-semibold text-gray-800">{t.r_vs_usos}</p>
                            {v.usos.length === 0 ? <p className="text-gray-500">{t.r_vs_sem_usos}</p> : (
                              <ul className="divide-y divide-gray-200">
                                {v.usos.map((u, i) => (
                                  <li key={i} className="py-1.5 flex gap-3">
                                    <span className="text-gray-500 whitespace-nowrap">{quando(u.data)}</span>
                                    <Link href={`/bookings/${u.reserva}`} className="flex-1 text-park-700 hover:underline">{u.numero}</Link>
                                    <span className={`font-semibold whitespace-nowrap ${u.centimos > 0 ? 'text-red-700' : 'text-green-700'}`}>{u.centimos > 0 ? '−' : '+'}{euros(Math.abs(u.centimos))}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
