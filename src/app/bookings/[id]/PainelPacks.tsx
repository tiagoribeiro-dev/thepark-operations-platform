'use client'
import { useEffect, useState } from 'react'
import { PlusIcon, MinusIcon, XMarkIcon, ExclamationTriangleIcon, PauseIcon, PlayIcon, StopIcon, ArrowPathIcon } from '@heroicons/react/24/outline'
import { useTextosBooking } from '../textos'
import { useCarrinho, Confirmar, EscolherProdutos, postJSON, type Produto } from '../Loja'
import { PRODUTOS_PACK } from '@/lib/crm/grupos'
import type { Packs } from '@/lib/crm/packs'

// Bar aberto (conta o tempo, com pausas) e pack de bebidas (conta as bebidas): o que se serve fica na reserva e sai do stock.
type BarEstado = { inicio?: string; minutos?: number; pausa?: string; fim?: string; pausadoMs?: number }
type Pack = 'bar-aberto' | 'bebidas'
type Bebida = { _id: string; pack: Pack; nome: string; quantidade: number; data: string; stock: string; utilizador?: { nome?: string } }

const hora = (d: number | string) => new Date(d).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })
const tempo = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, '0') : ''}`)
const soma = (l: { quantidade: number }[]) => l.reduce((s, x) => s + x.quantidade, 0)
/** 5400000 -> "1:30:00" */
const relogio = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}
const DURACOES = [30, 60, 90, 120, 150, 180]
const soBebidas = (p: Produto) => !PRODUTOS_PACK.includes(p.codigo ?? '')
const botao = 'w-full flex items-center justify-center gap-2 py-3 rounded-2xl font-semibold disabled:opacity-40'

export default function PainelPacks({ id, packs, barEstado, bebidas, aoMudar }: { id: string; packs: Packs; barEstado: BarEstado; bebidas: Bebida[]; aoMudar: () => Promise<void> }) {
  const t = useTextosBooking()
  const [aRegistar, setARegistar] = useState<Pack | null>(null)
  const [aviso, setAviso] = useState('')
  const [duracao, setDuracao] = useState(packs.barAberto?.minutos ?? 60)
  const [aEnviar, setAEnviar] = useState(false)
  const [aPerguntar, setAPerguntar] = useState<'parar' | 'reset' | null>(null) // a perguntar se tem a certeza
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => {
    const i = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(i)
  }, [])

  const bar = packs.barAberto
  const pack = packs.bebidas
  if (!bar && !pack) return null

  const enviar = async (corpo: object) => {
    setAviso('')
    setAEnviar(true)
    const r = await postJSON(`/api/crm/bookings/${id}/bebidas`, corpo).catch(() => null)
    if (!r?.ok) setAviso(t.erro)
    await aoMudar()
    setAEnviar(false)
  }
  const comecar = () => {
    if (confirm(t.bar_confirmar.replace('{f}', hora(Date.now() + duracao * 60_000)))) enviar({ comecar: true, minutos: duracao })
  }
  const anular = async (x: Bebida) => {
    if (!confirm(`${t.pk_anular_confirmar.replace('{q}', String(x.quantidade)).replace('{nome}', x.nome)}${x.stock === 'saiu' ? ` ${t.pk_volta_stock}` : ''}`)) return
    setAviso('')
    const r = await fetch(`/api/crm/bookings/${id}/bebidas?bebida=${x._id}`, { method: 'DELETE' }).catch(() => null)
    const j = await r?.json().catch(() => null)
    setAviso(!r?.ok ? t.erro : j?.falhou ? t.pk_volta_falhou : '')
    await aoMudar()
  }

  const doPack = (p: Pack) => bebidas.filter(x => x.pack === p)
  // O tempo em pausa não conta: restante = duração - (tempo desde o início - pausas)
  const ini = barEstado.inicio ? new Date(barEstado.inicio).getTime() : 0
  const pausa = barEstado.pausa ? new Date(barEstado.pausa).getTime() : 0
  const parado = (barEstado.pausadoMs ?? 0) + (pausa ? agora - pausa : 0)
  const restante = ini && !barEstado.fim ? (barEstado.minutos ?? bar?.minutos ?? 0) * 60_000 - (agora - ini - parado) : 0
  const fim = barEstado.fim ?? agora + restante // se não houver mais pausas
  const servidasPack = soma(doPack('bebidas'))
  const faltam = pack ? pack.maximo - servidasPack : 0

  const comEspumante = (n: number, de: number) => (
    <p className={`w-fit px-3 py-1 rounded-full text-sm font-bold ${n ? 'bg-amber-100 text-amber-900' : 'bg-gray-100 text-gray-700'}`}>
      {!n ? t.pk_sem_espumante : n < de ? t.pk_espumante_parte.replace('{n}', String(n)).replace('{p}', String(de)) : t.pk_com_espumante}
    </p>
  )

  const botaoReset = (
    <button type="button" onClick={() => setAPerguntar('reset')} disabled={aEnviar} className="shrink-0 grow sm:grow-0 flex items-center justify-center gap-1.5 px-4 py-3 rounded-2xl font-bold bg-white border-2 border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-40"><ArrowPathIcon className={`h-5 w-5 ${aEnviar ? 'animate-spin' : ''}`} />{t.bar_reset}</button>
  )

  return (
    <section className="bg-white rounded-2xl shadow-sm border-2 border-amber-200 p-5 sm:p-6">
      <div className={`grid gap-6 ${bar && pack ? 'lg:grid-cols-2' : ''}`}>
        {bar && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-bold text-gray-900">{t.bar_titulo}</h2>
              <span className="text-sm text-gray-600">{t.bar_info.replace('{n}', String(bar.pessoas)).replace('{d}', tempo(bar.minutos))}</span>
            </div>
            {comEspumante(bar.espumante, bar.pessoas)}
            <p className="font-semibold text-gray-900">{t.bar_registadas.replace('{n}', String(soma(doPack('bar-aberto'))))}</p>
            {!ini ? (
              <div className="flex items-end gap-2">
                <label className="block">
                  <span className="block text-xs font-medium text-gray-600 mb-1">{t.bar_duracao}</span>
                  <select value={duracao} onChange={e => setDuracao(Number(e.target.value))} className="rounded-2xl border border-gray-300 bg-white px-3 py-4 text-lg">
                    {(DURACOES.includes(bar.minutos) ? DURACOES : [...DURACOES, bar.minutos].sort((a, b) => a - b)).map(m => <option key={m} value={m}>{tempo(m)}</option>)}
                  </select>
                </label>
                <button type="button" onClick={comecar} disabled={aEnviar} className={`${botao} flex-1 py-4 text-lg bg-amber-400 text-gray-900 hover:bg-amber-300`}>
                  {aEnviar ? t.p_a_guardar : t.bar_comecar}
                </button>
              </div>
            ) : restante > 0 ? (
              <div className={`rounded-xl px-4 py-3 ${pausa ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-800'}`}>
                <p className="text-4xl font-bold tabular-nums">{relogio(restante)}</p>
                <p className="text-sm font-medium">{pausa ? t.bar_pausado.replace('{p}', hora(pausa)) : t.bar_decorre.replace('{i}', hora(ini)).replace('{f}', hora(fim))}</p>
                <div className="mt-3 flex flex-wrap sm:flex-nowrap gap-2">
                  <button type="button" onClick={() => enviar(pausa ? { retomar: true } : { pausar: true })} disabled={aEnviar} className={`${botao} bg-white border-2 border-current hover:bg-gray-50`}>
                    {aEnviar ? t.p_a_guardar : pausa ? <><PlayIcon className="h-5 w-5" />{t.bar_retomar}</> : <><PauseIcon className="h-5 w-5" />{t.bar_pausar}</>}
                  </button>
                  <button type="button" onClick={() => setAPerguntar('parar')} disabled={aEnviar} className="shrink-0 grow sm:grow-0 flex items-center justify-center gap-1.5 px-4 py-3 rounded-2xl font-bold bg-red-600 text-white hover:bg-red-700 disabled:opacity-40"><StopIcon className="h-5 w-5" />{t.bar_parar}</button>
                  {botaoReset}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap sm:flex-nowrap gap-2">
                <p className="basis-full sm:basis-0 grow rounded-xl bg-gray-100 text-gray-700 px-4 py-3 font-medium">{t.bar_acabou.replace('{f}', hora(fim)).replace('{i}', hora(ini))}</p>
                {botaoReset}
              </div>
            )}
            {!!ini && (
              <button type="button" onClick={() => setARegistar('bar-aberto')} className={`${botao} bg-park-600 text-white hover:bg-park-700`}>
                <PlusIcon className="h-5 w-5" />{t.pk_registar}
              </button>
            )}
            <Lista t={t} lista={doPack('bar-aberto')} aoAnular={anular} />
          </div>
        )}
        {pack && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-bold text-gray-900">{t.pk_titulo}</h2>
              <span className="text-sm text-gray-600">{t.pk_info.replace('{n}', String(pack.maximo)).replace('{p}', String(pack.maximo / 2))}</span>
            </div>
            {comEspumante(pack.espumante, pack.maximo / 2)}
            <div>
              <div className="h-3 rounded-full bg-gray-100 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={pack.maximo} aria-valuenow={servidasPack}>
                <div className={`h-full ${faltam > 0 ? 'bg-park-500' : 'bg-amber-500'}`} style={{ width: `${Math.min(100, (servidasPack / pack.maximo) * 100)}%` }} />
              </div>
              <p className="mt-1.5 font-medium text-gray-900">{t.pk_conta.replace('{s}', String(servidasPack)).replace('{f}', String(Math.max(0, faltam)))}</p>
            </div>
            <button type="button" onClick={() => setARegistar('bebidas')} disabled={faltam <= 0} className={`${botao} bg-park-600 text-white hover:bg-park-700`}>
              <PlusIcon className="h-5 w-5" />{t.pk_registar}
            </button>
            <Lista t={t} lista={doPack('bebidas')} aoAnular={anular} />
          </div>
        )}
      </div>
      {aviso && <p role="alert" className="mt-3 text-sm text-red-700">{aviso}</p>}
      {aRegistar && (
        <RegistarBebidas
          id={id}
          pack={aRegistar}
          limite={aRegistar === 'bebidas' ? faltam : undefined}
          registadas={soma(doPack(aRegistar))}
          bar={aRegistar === 'bar-aberto' && ini && restante > 0 ? { tempo: relogio(restante), pausado: !!pausa, aEnviar, mudar: () => enviar(pausa ? { retomar: true } : { pausar: true }), parar: () => setAPerguntar('parar') } : undefined}
          aoFechar={() => setARegistar(null)}
          aoRegistar={async a => { setAviso(a); await aoMudar() }}
        />
      )}
      {aPerguntar && <Confirmar texto={aPerguntar === 'parar' ? t.bar_parar_confirmar : t.bar_reset_confirmar} aoNao={() => setAPerguntar(null)} aoSim={() => { setAPerguntar(null); enviar({ [aPerguntar]: true }) }} />}
    </section>
  )
}

function Lista({ t, lista, aoAnular }: { t: ReturnType<typeof useTextosBooking>; lista: Bebida[]; aoAnular: (x: Bebida) => void }) {
  if (!lista.length) return <p className="text-sm text-gray-400">{t.pk_nenhuma}</p>
  return (
    <div>
      <p className="text-xs font-medium text-gray-500 mb-1">{t.pk_servidas.replace('{n}', String(soma(lista)))}</p>
      <ul className="divide-y divide-gray-100 text-sm">
        {[...lista].sort((a, b) => +new Date(b.data) - +new Date(a.data)).map(x => (
          <li key={x._id} className="flex items-center gap-2 py-1.5">
            <span className="text-gray-500 tabular-nums">{hora(x.data)}</span>
            <span className="flex-1 text-gray-900">
              <strong>{x.quantidade} ×</strong> {x.nome}
              {x.utilizador?.nome && <span className="text-xs text-gray-400"> · {x.utilizador.nome}</span>}
              {['falhou', 'a_tirar'].includes(x.stock) && (
                <span className="ml-1 inline-flex items-center gap-1 text-xs text-amber-700"><ExclamationTriangleIcon className="h-3.5 w-3.5" />{t.pk_sem_stock}</span>
              )}
            </span>
            <button type="button" onClick={() => aoAnular(x)} className="text-xs text-gray-400 hover:text-red-600">{t.pk_anular}</button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Escolher as bebidas servidas, como na Venda, mas sem cobrar. */
type BarNaJanela = { tempo: string; pausado: boolean; aEnviar: boolean; mudar: () => void; parar: () => void }
function RegistarBebidas({ id, pack, limite, registadas, bar, aoFechar, aoRegistar }: { id: string; pack: Pack; limite?: number; registadas: number; bar?: BarNaJanela; aoFechar: () => void; aoRegistar: (aviso: string) => Promise<void> }) {
  const t = useTextosBooking()
  const carrinho = useCarrinho(1)
  const { itens, mudarQtd } = carrinho
  const [aGuardar, setAGuardar] = useState(false)
  const [erro, setErro] = useState('')
  const n = soma(itens)
  const acima = limite !== undefined && n > limite

  const registar = async () => {
    setErro('')
    setAGuardar(true)
    const r = await postJSON(`/api/crm/bookings/${id}/bebidas`, { pack, itens: itens.map(x => ({ produtoId: x.produto._id, quantidade: x.quantidade })) }).catch(() => null)
    const j = await r?.json().catch(() => null)
    if (!r?.ok) {
      setAGuardar(false)
      const e = j?.error
      return setErro(e === 'acima' ? t.pk_acima.replace('{n}', String(limite ?? 0)) : e === 'mudou' ? t.pk_mudou : e === 'nao_comecou' ? t.pk_nao_comecou : t.erro)
    }
    await aoRegistar(j?.falhou ? t.pk_falhou.replace('{n}', String(j.falhou)) : '')
    aoFechar()
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={t.pk_registar} onKeyDown={e => e.key === 'Escape' && aoFechar()} className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-6xl h-[92vh] bg-gray-50 rounded-t-3xl sm:rounded-3xl shadow-xl overflow-hidden flex flex-col">
        <div className="flex flex-wrap items-center gap-2 px-5 py-3 bg-white border-b border-gray-200">
          <h2 className="text-lg font-bold text-gray-900 mr-auto">{t.pk_registar} · {pack === 'bar-aberto' ? t.bar_titulo : t.pk_titulo}</h2>
          <span className="px-3 py-1 rounded-full text-sm font-bold bg-gray-100 text-gray-800">{t.bar_registadas.replace('{n}', String(registadas))}</span>
          {limite !== undefined && (
            <span role="status" className={`px-3 py-1 rounded-full text-sm font-bold ${acima ? 'bg-red-100 text-red-700' : 'bg-park-50 text-park-800'}`}>
              {t.pk_faltam.replace('{n}', String(Math.max(0, limite - n)))}
            </span>
          )}
          {bar && (
            <span className={`flex items-center gap-2 pl-3 pr-1 py-1 rounded-full text-sm font-bold ${bar.pausado ? 'bg-amber-100 text-amber-900' : 'bg-emerald-50 text-emerald-800'}`}>
              <span className="tabular-nums">{bar.tempo}</span>
              <button type="button" onClick={bar.mudar} disabled={bar.aEnviar} className="flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-current hover:bg-gray-50 disabled:opacity-50">
                {bar.aEnviar ? t.p_a_guardar : bar.pausado ? <><PlayIcon className="h-4 w-4" />{t.bar_retomar}</> : <><PauseIcon className="h-4 w-4" />{t.bar_pausar}</>}
              </button>
              <button type="button" onClick={bar.parar} disabled={bar.aEnviar} className="flex items-center gap-1 px-3 py-1 rounded-full bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"><StopIcon className="h-4 w-4" />{t.bar_parar}</button>
            </span>
          )}
          <button type="button" onClick={aoFechar} aria-label={t.cancelar} className="p-2 rounded-full text-gray-500 hover:bg-gray-100"><XMarkIcon className="h-6 w-6" /></button>
        </div>
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
          <div className="flex-1 min-h-0 overflow-y-auto p-5"><EscolherProdutos carrinho={carrinho} permitidas={['drinks']} inicial="drinks" so={soBebidas} /></div>
          <aside className="lg:w-96 max-h-[45%] lg:max-h-none overflow-y-auto bg-white border-t lg:border-t-0 lg:border-l border-gray-200 p-5 space-y-4">
            <p className="text-sm text-gray-600">{t.pk_pagas}</p>
            <ul className="divide-y divide-gray-100">
              {itens.map(x => (
                <li key={x.produto._id} className="flex items-center gap-2 py-2">
                  <span className="flex-1 text-gray-900">{x.produto.nome}</span>
                  <button type="button" onClick={() => mudarQtd(x.produto._id, -1)} aria-label="−1" className="p-1.5 rounded-full border border-gray-200 hover:bg-gray-100"><MinusIcon className="h-4 w-4" /></button>
                  <span className="w-8 text-center font-semibold tabular-nums">{x.quantidade}</span>
                  <button type="button" onClick={() => mudarQtd(x.produto._id, 1)} aria-label="+1" className="p-1.5 rounded-full border border-gray-200 hover:bg-gray-100"><PlusIcon className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
            {acima && <p role="alert" className="text-sm text-red-700">{t.pk_acima.replace('{n}', String(limite))}</p>}
            {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
            <button type="button" onClick={registar} disabled={!n || acima || aGuardar} className="w-full py-3.5 font-bold rounded-2xl bg-park-600 text-white hover:bg-park-700 disabled:opacity-40">
              {aGuardar ? t.p_a_guardar : t.pk_botao.replace('{n}', String(n))}
            </button>
          </aside>
        </div>
      </div>
    </div>
  )
}
