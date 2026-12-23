'use client'
import { useEffect, useState } from 'react'
import { LockClosedIcon, XMarkIcon } from '@heroicons/react/24/outline'
import Disponibilidade from '@/app/components/Disponibilidade'
import { useCarrinho, EscolherProdutos, ResumoCarrinho, ATIVIDADES, BALCAO } from '@/app/bookings/Loja'
import { euros, useTextosBooking } from '@/app/bookings/textos'
import { hhmm, minutos } from '@/lib/crm/campos'
import { faltaAoGrupo } from '@/lib/crm/grupos'
import { totais } from '@/lib/crm/precos'
import { useTextosEnquiry, hoje, FASES_FECHADAS } from '../textos'

type Linha = { produtoId: string; nome: string; quantidade: number; precoCentimos: number; taxaIva: number; descontoCentimos: number }
type Guardada = Omit<Linha, 'produtoId'> & { produto: string }

/** Disponibilidade sempre à vista + pré-reserva: bloqueia as horas durante uns dias à espera da resposta do cliente. */
export default function PainelPreReserva({ id, lead, soVer, aoMudar, aoEmail }: { id: string; lead: any; soVer: boolean; aoMudar: () => Promise<void>; aoEmail: () => void }) {
  const t = useTextosEnquiry()
  const b = lead.bloqueio as { data: string; hora: string; minutos?: number; campos?: number[]; pessoas: number; ate: string; aceiteEm?: string; linhas?: Guardada[] } | undefined
  const ativo = !!b && (!!b.aceiteEm || new Date(b.ate) > new Date())
  const [data, setData] = useState('')
  const [hora, setHora] = useState('')
  const [duracao, setDuracao] = useState(0)
  const [campos, setCampos] = useState<number[]>([])
  const [pessoas, setPessoas] = useState(1)
  const [dias, setDias] = useState('3')
  const [enviar, setEnviar] = useState<boolean>()
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const [itens, setItens] = useState<Linha[]>([])
  const [mudados, setMudados] = useState(false) // produtos escolhidos mas ainda não guardados
  const [escolher, setEscolher] = useState(false)

  const mandar = !!lead.email && (enviar ?? !b?.aceiteEm) // a quem já aceitou, só se for preciso

  // Começa no dia e hora que o cliente pediu (ou nos que já estão bloqueados)
  useEffect(() => {
    const d = b?.data || lead.dataPretendida
    setData(d && d >= hoje() ? d : hoje())
    setHora(b?.hora || lead.horaPretendida || '')
    setDuracao(b?.minutos || 0)
    setCampos(b?.campos ?? [])
    setPessoas(b?.pessoas || lead.pessoas || 1)
    setItens((b?.linhas ?? []).map(({ produto, ...l }) => ({ ...l, produtoId: String(produto), descontoCentimos: l.descontoCentimos || 0 })))
    setMudados(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lead._id, b?.data, b?.hora, b?.minutos, b?.campos?.join(), b?.pessoas, JSON.stringify(b?.linhas), lead.dataPretendida, lead.horaPretendida, lead.pessoas])

  const bloquear = async (forcar = false): Promise<void> => {
    setErro('')
    setAviso('')
    setOcupado(true)
    const r = await fetch(`/api/crm/enquiries/${id}/bloqueio`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data, hora, minutos: duracao, campos, pessoas, dias: Number(dias), email: mandar, forcar, itens: itens.map(l => ({ produtoId: l.produtoId, quantidade: l.quantidade, descontoCentimos: l.descontoCentimos })) }),
    }).catch(() => null)
    const j = await r?.json().catch(() => ({}))
    setOcupado(false)
    if (r?.status === 409 && ['ocupado', 'pre_reserva'].includes(j.error) && !forcar) {
      if (confirm(j.error === 'ocupado' ? t.pre_ocupado.replace('{n}', String(j.livres)) : t.pre_outra.replace('{n}', j.nome))) return bloquear(true)
      return
    }
    if (!r?.ok) return setErro(j?.error === 'fechado' ? t.pre_fechada : t.erro)
    setMudados(false)
    if (j.email === 'falhou') setErro(t.pre_email_falhou)
    if (j.email === 'enviado') {
      setAviso(t.pre_email_ok.replace('{e}', lead.email))
      aoEmail()
    }
    await aoMudar()
  }
  const libertar = async () => {
    if (!confirm(t.pre_libertar_confirmar)) return
    const r = await fetch(`/api/crm/enquiries/${id}/bloqueio`, { method: 'DELETE' }).catch(() => null)
    if (!r?.ok) return setErro(t.erro)
    await aoMudar()
  }

  if (!data) return null
  const quando = (d: string) => new Date(d).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  // Por extenso, para não se trocar o mês
  const porExtenso = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const ate = (h: string, min?: number) => (min ? hhmm(minutos(h) + min) : '')
  const horas = (h: string, min?: number) => [h, ate(h, min)].filter(Boolean).join('–')
  const podeBloquear = !soVer && !lead.booking && (!FASES_FECHADAS.includes(lead.fase) || lead.fase === 'lost')

  return (
    <section className="bg-white rounded-lg border border-gray-200 p-4 space-y-3">
      <h2 className="font-semibold text-gray-800">{t.disponibilidade}</h2>
      {b && !lead.booking && (
        <div className={`rounded-lg px-3 py-2 text-sm ${b.aceiteEm ? 'bg-green-50 text-green-900' : ativo ? 'bg-amber-50 text-amber-900' : 'bg-red-50 text-red-800'}`}>
          <p className="font-semibold flex items-center gap-1.5"><LockClosedIcon className="h-4 w-4 shrink-0" />{t.pre_titulo}: {porExtenso(b.data)} · {horas(b.hora, b.minutos)}{b.campos?.length ? ` · ${t.campos} ${b.campos.join(', ')}` : ''} · {b.pessoas} {t.pessoas.toLowerCase()}</p>
          <p className="flex flex-wrap items-center gap-x-3">
            {b.aceiteEm ? t.pre_aceite.replace('{d}', quando(b.aceiteEm)) : (ativo ? t.pre_ativa : t.pre_acabou).replace('{d}', quando(b.ate))}
            {ativo && !soVer && <button onClick={libertar} className="underline hover:no-underline">{t.pre_libertar}</button>}
          </p>
        </div>
      )}
      {podeBloquear && !b && <p className="text-xs text-gray-500">{t.pre_explica}</p>}
      <Disponibilidade data={data} aoData={setData} hora={hora} duracao={duracao} campos={campos} aoHora={(h, d, c) => { setHora(h); setDuracao(d); setCampos(c) }} pessoas={pessoas} lead={id} />
      {hora && (
        <div className="border-t border-gray-100 pt-3 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <b className="w-full text-base text-gray-900 first-letter:uppercase">{porExtenso(data)} · {horas(hora, duracao)}</b>
            <label className="flex items-center gap-1 text-gray-600">{t.pessoas}
              <input type="number" min={1} value={pessoas} onChange={e => setPessoas(Math.max(1, Number(e.target.value) || 1))} className="w-16 px-2 py-1 border border-gray-300 rounded-md" />
            </label>
            {podeBloquear && (
              <label className="flex items-center gap-1 text-gray-600">{t.pre_prazo}
                <input type="number" min={1} max={60} value={dias} onChange={e => setDias(e.target.value)} className="w-14 px-2 py-1 border border-gray-300 rounded-md" /> {t.pre_dias}
              </label>
            )}
          </div>
          {podeBloquear && (
            <>
              <div className="rounded-lg border border-gray-200 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-gray-800">{t.pre_produtos}</p>
                  <button type="button" onClick={() => setEscolher(true)} className="text-sm font-semibold text-park-700 hover:underline">{itens.length ? t.pre_mudar_produtos : t.pre_escolher}</button>
                </div>
                {itens.length > 0 && (
                  <ul className="text-sm divide-y divide-gray-100">
                    {itens.map(l => (
                      <li key={l.produtoId} className="flex justify-between gap-3 py-1">
                        <span className="text-gray-700">{l.quantidade} × {l.nome}</span>
                        <span className="text-gray-900 whitespace-nowrap">{euros(l.quantidade * l.precoCentimos - l.descontoCentimos)}</span>
                      </li>
                    ))}
                    <li className="flex justify-between gap-3 pt-1.5 font-semibold text-gray-900"><span>{t.pre_total}</span><span>{euros(totais({ linhas: itens }).bruto)}</span></li>
                  </ul>
                )}
                <p className="text-xs text-gray-500">{t.pre_produtos_info}</p>
                {mudados && <p className="text-xs font-medium text-amber-800">{t.pre_por_guardar}</p>}
              </div>
              {escolher && (
                <EscolherParaPreReserva pessoas={pessoas} inicial={itens} aoFechar={() => setEscolher(false)} aoUsar={l => { setItens(l); setMudados(true); setEscolher(false) }} />
              )}
              {lead.email ? (
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input type="checkbox" checked={mandar} onChange={e => setEnviar(e.target.checked)} className="h-4 w-4 accent-park-600" />{t.pre_enviar}
                </label>
              ) : <p className="text-sm text-amber-800">{t.pre_sem_email}</p>}
              <button onClick={() => bloquear()} disabled={ocupado || !(Number(dias) > 0)} className="flex items-center gap-1.5 px-4 py-1.5 text-sm font-semibold bg-park-600 text-white rounded-md hover:bg-park-700 disabled:opacity-40">
                <LockClosedIcon className="h-4 w-4" />{ocupado ? '...' : ativo ? t.pre_mudar : t.pre_bloquear}
              </button>
            </>
          )}
        </div>
      )}
      {aviso && <p role="status" className="text-sm text-park-800">{aviso}</p>}
      {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
    </section>
  )
}

const TODAS = [...ATIVIDADES, ...BALCAO]

/** Escolher os produtos da pré-reserva, como em Juntar produtos de uma reserva. Começa com os que já estavam. */
function EscolherParaPreReserva({ pessoas, inicial, aoFechar, aoUsar }: { pessoas: number; inicial: Linha[]; aoFechar: () => void; aoUsar: (l: Linha[]) => void }) {
  const t = useTextosEnquiry()
  const tb = useTextosBooking()
  const carrinho = useCarrinho(pessoas)
  const { itens, total, paraGravar, preco } = carrinho
  useEffect(() => {
    if (!inicial.length) return
    carrinho.encher(inicial.map(l => ({ produtoId: l.produtoId, quantidade: l.quantidade })))
    const desconto = inicial.reduce((s, l) => s + l.descontoCentimos, 0)
    if (desconto) {
      carrinho.setEmPercentagem(false)
      carrinho.setDesconto((desconto / 100).toFixed(2).replace('.', ','))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const falta = faltaAoGrupo(itens, pessoas)
  const usar = () => aoUsar(itens.map((x, i) => ({ produtoId: x.produto._id, nome: x.produto.nome, quantidade: x.quantidade, precoCentimos: preco(x), taxaIva: x.produto.taxaIva, descontoCentimos: paraGravar[i].descontoCentimos })))

  return (
    <div role="dialog" aria-modal="true" aria-label={t.pre_produtos} onKeyDown={e => e.key === 'Escape' && aoFechar()} className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-6xl h-[92vh] bg-gray-50 rounded-t-3xl sm:rounded-3xl shadow-xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 bg-white border-b border-gray-200">
          <h2 className="text-lg font-bold text-gray-900">{t.pre_produtos}</h2>
          <button type="button" onClick={aoFechar} aria-label={t.cancelar} className="p-2 rounded-full text-gray-500 hover:bg-gray-100"><XMarkIcon className="h-6 w-6" /></button>
        </div>
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
          <div className="flex-1 min-h-0 overflow-y-auto p-5"><EscolherProdutos carrinho={carrinho} permitidas={TODAS} /></div>
          <aside className="lg:w-96 max-h-[45%] lg:max-h-none overflow-y-auto bg-white border-t lg:border-t-0 lg:border-l border-gray-200 p-5 space-y-4">
            <ResumoCarrinho carrinho={carrinho} semComissao />
            {falta && <p role="alert" className="text-sm text-red-700">{tb.k_falta_grupo[falta]}</p>}
            <button type="button" onClick={usar} disabled={!!falta} className="w-full py-3.5 font-bold rounded-2xl bg-park-600 text-white hover:bg-park-700 disabled:opacity-40">
              {t.pre_usar}{total > 0 ? ` · ${euros(total)}` : ''}
            </button>
          </aside>
        </div>
      </div>
    </div>
  )
}
