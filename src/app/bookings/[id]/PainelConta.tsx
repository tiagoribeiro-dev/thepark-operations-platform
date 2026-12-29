'use client'
import { useState, type FormEvent, type ReactNode } from 'react'
import { aTempo, porDevolver, type ContaReserva, type EstadoVoucher } from '@/lib/crm/regras'
import AcoesVoucher from '../AcoesVoucher'
import { postJSON } from '../Loja'
import { dataPT, euros, useTextosBooking } from '../textos'

export type VoucherVisto = { codigo: string; valorCentimos: number; usadoCentimos: number; validade: string; estado: EstadoVoucher; daqui: boolean; numero: string; enviadoEm?: string; enviadoPara?: string; texto?: string }
export type Regras = { ligadas: boolean; faturado: boolean; vr: number; vouchers: VoucherVisto[]; conta: ContaReserva }
type Tot = { subtotal: number; desconto: number; bruto: number; liquido: number; pago: number; emFalta: number; porTaxa: { taxa: number; base: number; iva: number }[] }

export const COR_VOUCHER: Record<EstadoVoucher, string> = { ativo: 'bg-green-100 text-green-800', parcial: 'bg-sky-100 text-sky-800', usado: 'bg-gray-200 text-gray-700', expirado: 'bg-amber-100 text-amber-800', cancelado: 'bg-red-100 text-red-800' }
const COR: Record<ContaReserva['estado'], string> = {
  aguarda: 'bg-amber-100 text-amber-800', parcial: 'bg-sky-100 text-sky-800', paga: 'bg-green-100 text-green-800', atraso: 'bg-red-100 text-red-800',
  saldo: 'bg-violet-100 text-violet-800', cancelada: 'bg-gray-200 text-gray-700', regularizada: 'bg-gray-100 text-gray-700',
}
const principal = 'px-4 py-2 text-sm font-semibold bg-park-600 text-white rounded-full hover:bg-park-700 disabled:opacity-40'
const outro = 'px-4 py-2 text-sm rounded-full border border-gray-200 hover:bg-gray-50 disabled:opacity-50'
const campo = 'w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500'
const quando = (d: string | Date) => new Date(d).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' })
/** Agora, como o campo de data e hora o quer (hora do computador) */
const agoraLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16)

function Linha({ rotulo, valor, forte, cor = 'text-gray-900' }: { rotulo: string; valor: string; forte?: boolean; cor?: string }) {
  return (
    <div className="flex justify-between gap-4 py-1.5">
      <dt className="text-gray-600">{rotulo}</dt>
      <dd className={`text-right ${forte ? 'font-semibold' : ''} ${cor}`}>{valor}</dd>
    </div>
  )
}

/** A conta da reserva: quanto vale, o que está faturado, o que entrou, o que falta e os vouchers. */
export default function PainelConta({ id, b, tot, regras, aMao, gestor, aoExcecao, aoMudar }: {
  id: string; b: any; tot: Tot; regras: Regras; aMao: boolean; gestor: boolean; aoExcecao: () => void; aoMudar: () => Promise<void>
}) {
  const t = useTextosBooking()
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const c = regras.conta
  const cancelada = b.estado === 'cancelled'

  const emitir = async () => {
    setErro('')
    setOcupado(true)
    const r = await postJSON(`/api/crm/bookings/${id}/voucher`, {}).catch(() => null)
    const j = await r?.json().catch(() => null)
    if (!r?.ok) setErro(t.r_erros[j?.error] ?? t.erro)
    await aoMudar()
    setOcupado(false)
  }

  return (
    <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 className="font-semibold text-gray-900">{t.sec_financeiro}</h2>
        {tot.bruto > 0 && <span className={`px-3 py-1 rounded-full text-xs font-semibold ${COR[c.estado]}`}>{t.r_estados[c.estado]}</span>}
      </div>
      <dl className="text-sm divide-y divide-gray-100">
        <Linha rotulo={t.subtotal} valor={euros(tot.subtotal)} />
        {tot.desconto > 0 && <Linha rotulo={t.desconto} valor={`− ${euros(tot.desconto)}`} />}
        <Linha rotulo={t.liquido} valor={euros(tot.liquido)} />
        {tot.porTaxa.map(x => <Linha key={x.taxa} rotulo={t.k_iva.replace('{t}', String(x.taxa))} valor={euros(x.iva)} />)}
        {c.inicial !== c.atual && <Linha rotulo={t.r_inicial} valor={euros(c.inicial)} />}
        <Linha rotulo={t.bruto} valor={euros(c.atual)} forte />
        {(c.faturado > 0 || aMao) && <Linha rotulo={t.r_faturado} valor={[c.faturado > 0 && euros(c.faturado), aMao && t.r_a_mao].filter(Boolean).join(' + ')} />}
        {c.creditado > 0 && <Linha rotulo={t.r_creditado} valor={euros(c.creditado)} />}
        <Linha rotulo={t.r_recebido} valor={euros(c.recebido)} />
        {c.comVoucher !== 0 && <Linha rotulo={t.r_com_voucher} valor={euros(c.comVoucher)} />}
        {c.emVouchers > 0 && <Linha rotulo={t.r_em_vouchers} valor={euros(c.emVouchers)} />}
        {!cancelada && tot.bruto > 0 && <Linha rotulo={t.r_percentagem} valor={`${c.percentagem}%`} />}
        {!cancelada && <Linha rotulo={t.emFalta} valor={euros(c.emDivida)} forte cor={c.emDivida > 0 ? 'text-red-700' : 'text-gray-900'} />}
        {c.aHaver > 0 && <Linha rotulo={t.r_haver} valor={euros(c.aHaver)} forte cor="text-violet-700" />}
        {c.novas && c.prazo && <Linha rotulo={c.sinal ? t.r_sinal_ate.replace('{v}', euros(c.sinal)) : t.r_prazo} valor={quando(c.prazo)} cor={c.estado === 'atraso' ? 'text-red-700' : 'text-gray-900'} />}
      </dl>

      {regras.ligadas && c.aHaver > 0 && (c.novas || cancelada) && (
        <div className="mt-4 rounded-xl bg-violet-50 border border-violet-200 p-4 space-y-3 text-sm text-gray-800">
          <p>{(regras.faturado ? t.r_passar : t.r_sem_fatura).replace('{v}', euros(c.aHaver))}{b.cancelamento?.nossa ? ` ${t.r_nossa_dinheiro}` : ''}</p>
          {regras.faturado && <button type="button" onClick={emitir} disabled={ocupado} className={principal}>{ocupado ? t.r_a_emitir : `${t.r_emitir} ${euros(c.aHaver)}`}</button>}
        </div>
      )}
      {regras.ligadas && cancelada && gestor && !b.cancelamento?.direito && tot.pago > 0 && (
        <button type="button" onClick={aoExcecao} className="mt-3 text-sm font-semibold text-park-700 hover:underline">{t.r_abrir_excecao}</button>
      )}
      {erro && <p role="alert" className="mt-2 text-sm text-red-700">{erro}</p>}

      {regras.vouchers.length > 0 && (
        <ul className="mt-4 space-y-3">
          {regras.vouchers.map(v => (
            <li key={v.codigo} className="rounded-xl border border-gray-200 p-4 space-y-2 text-sm">
              <p className="flex flex-wrap items-center gap-2">
                <b className="font-mono text-gray-900">{v.codigo}</b>
                <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${COR_VOUCHER[v.estado]}`}>{t.r_v_estados[v.estado]}</span>
                <span className="ml-auto font-semibold text-gray-900">{euros(v.estado === 'cancelado' ? 0 : v.valorCentimos - v.usadoCentimos)}{v.usadoCentimos > 0 && <span className="font-normal text-gray-500"> {t.gc_de} {euros(v.valorCentimos)}</span>}</span>
              </p>
              <p className="text-xs text-gray-600">{t.r_v_ate.replace('{d}', dataPT(v.validade))}{v.daqui ? '' : ` · ${t.r_v_da.replace('{n}', v.numero)}`}{v.enviadoEm ? ` · ${t.r_v_enviado_em.replace('{d}', quando(v.enviadoEm)).replace('{e}', v.enviadoPara ?? '')}` : ''}</p>
              {v.daqui && ['ativo', 'parcial'].includes(v.estado) && <AcoesVoucher v={{ codigo: v.codigo, texto: v.texto, email: b.emailCliente, telefone: b.telefoneCliente }} aoMudar={aoMudar} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Janela({ titulo, aoSair, children }: { titulo: string; aoSair: () => void; children: ReactNode }) {
  return (
    <div role="dialog" aria-modal="true" aria-label={titulo} onKeyDown={e => e.key === 'Escape' && aoSair()} className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-white rounded-t-2xl sm:rounded-2xl shadow-xl p-5 sm:p-6 space-y-4 text-sm text-gray-800">
        <h2 className="text-lg font-bold text-gray-900">{titulo}</h2>
        {children}
      </div>
    </div>
  )
}

const Caixa = ({ marcada, aoMudar, children }: { marcada: boolean; aoMudar: (v: boolean) => void; children: ReactNode }) => (
  <label className="flex items-start gap-2"><input type="checkbox" checked={marcada} onChange={e => aoMudar(e.target.checked)} className="mt-0.5 h-4 w-4 accent-park-600" /><span>{children}</span></label>
)

/** Cancelar com as 48 horas: mostra o que acontece ao dinheiro antes de se confirmar. Numa reserva já cancelada serve para um gestor abrir uma exceção. */
export function CancelarReserva({ id, b, tot, regras, gestor, aoSair, aoMudar }: { id: string; b: any; tot: Tot; regras: Regras; gestor: boolean; aoSair: () => void; aoMudar: () => Promise<void> }) {
  const t = useTextosBooking()
  const ja = b.estado === 'cancelled'
  const [pedidoEm, setPedidoEm] = useState(agoraLocal)
  const [motivo, setMotivo] = useState<string>(ja ? b.motivoCancelamento ?? '' : '')
  const [nossa, setNossa] = useState(false)
  const [excecao, setExcecao] = useState(ja)
  const [tudo, setTudo] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')

  const naHora = aTempo(b.data, b.hora, +new Date(pedidoEm || Date.now()))
  const direito = nossa || excecao || (regras.conta.novas && naHora)
  const levaTudo = nossa || tudo
  const haver = porDevolver({ ...b, estado: 'cancelled', cancelamento: { direito, tudo: levaTudo } }, regras.conta.novas, regras.vr)
  const fora = direito && !levaTudo ? Math.max(0, tot.pago - haver) : 0
  const frases = [
    nossa ? t.r_c_nossa : naHora ? t.r_c_a_tempo : t.r_c_tarde,
    tot.pago <= 0 ? t.r_c_nada_pago : nossa ? t.r_c_escolhe.replace('{v}', euros(haver)) : haver > 0 ? t.r_c_voucher.replace('{v}', euros(haver)) : t.r_c_sem_voucher.replace('{v}', euros(tot.pago)),
    fora > 0 && t.r_c_fora.replace('{v}', euros(fora)),
    tot.emFalta > 0 && t.r_c_por_pagar.replace('{v}', euros(tot.emFalta)),
    haver > 0 && !nossa && !regras.faturado && t.r_c_sem_fatura,
  ].filter(Boolean)

  const confirmar = async (e: FormEvent) => {
    e.preventDefault()
    setErro('')
    setOcupado(true)
    const r = await postJSON(`/api/crm/bookings/${id}/cancelar`, { pedidoEm: pedidoEm ? new Date(pedidoEm).toISOString() : '', motivo, nossa, excecao, tudo }).catch(() => null)
    const j = await r?.json().catch(() => null)
    if (!r?.ok) {
      setOcupado(false)
      return setErro(t.r_erros[j?.error] ?? t.erro)
    }
    await aoMudar()
    aoSair()
  }

  return (
    <Janela titulo={ja ? t.r_abrir_excecao : t.r_c_titulo} aoSair={() => !ocupado && aoSair()}>
      <form onSubmit={confirmar} className="space-y-4">
        <label className="block text-xs text-gray-600">{t.r_pedido}<input type="datetime-local" required value={pedidoEm} max={agoraLocal()} onChange={e => setPedidoEm(e.target.value)} className={campo} /></label>
        <label className="block text-xs text-gray-600">{t.motivoCancelamento}{excecao ? ` (${t.r_obrigatorio})` : ''}<input value={motivo} required={excecao} autoFocus onChange={e => setMotivo(e.target.value)} maxLength={500} className={campo} /></label>
        {gestor && (
          <div className="rounded-lg border border-gray-200 p-3 space-y-2">
            <p className="text-xs font-semibold text-gray-600">{t.r_so_gestores}</p>
            <Caixa marcada={nossa} aoMudar={v => { setNossa(v); if (v) setExcecao(false) }}>{t.r_nossa}</Caixa>
            <Caixa marcada={excecao} aoMudar={v => { setExcecao(v); if (v) setNossa(false) }}>{t.r_excecao}</Caixa>
            {!nossa && tot.pago > 0 && <Caixa marcada={tudo} aoMudar={setTudo}>{t.r_tudo}</Caixa>}
          </div>
        )}
        <ul className="rounded-lg bg-park-50 border border-park-200 p-3 space-y-1.5">{frases.map(f => <li key={f as string}>{f}</li>)}</ul>
        {erro && <p role="alert" className="text-red-700">{erro}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={aoSair} disabled={ocupado} className={outro}>{t.r_voltar}</button>
          <button disabled={ocupado || (ja && !nossa && !excecao)} className={principal}>{ocupado ? t.r_c_a_cancelar : ja ? t.guardar : t.r_c_botao}</button>
        </div>
      </form>
    </Janela>
  )
}

/** A menos de 48 horas: o valor e o dia ficam presos. Se o pedido chegou antes, ou se um gestor abrir uma exceção, dá para avançar. */
export function ForaDoPrazo({ b, qual, gestor, aoSair, aoAvancar }: { b: any; qual: 'prazo' | 'prazo_dia'; gestor: boolean; aoSair: () => void; aoAvancar: (extra: object) => void }) {
  const t = useTextosBooking()
  const [pedidoEm, setPedidoEm] = useState(agoraLocal)
  const naHora = !!pedidoEm && aTempo(b.data, b.hora, +new Date(pedidoEm))
  const avancar = (extra: object) => aoAvancar({ pedidoEm: pedidoEm ? new Date(pedidoEm).toISOString() : '', ...extra })
  return (
    <Janela titulo={t.r_prazo_titulo} aoSair={aoSair}>
      <p>{qual === 'prazo' ? t.r_prazo_pessoas : t.r_prazo_dia}</p>
      <label className="block text-xs text-gray-600">{t.r_pedido}<input type="datetime-local" autoFocus value={pedidoEm} max={agoraLocal()} onChange={e => setPedidoEm(e.target.value)} className={campo} /></label>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={aoSair} className={outro}>{t.r_voltar}</button>
        {naHora ? <button type="button" onClick={() => avancar({})} className={principal}>{t.r_a_tempo}</button> : (
          <>
            {gestor && <button type="button" onClick={() => avancar(qual === 'prazo' ? { prazo: 'baixar' } : { excecao: true })} className={outro}>{qual === 'prazo' ? t.r_baixar : t.r_mudar_dia}</button>}
            {qual === 'prazo' && <button type="button" onClick={() => avancar({ prazo: 'manter' })} className={principal}>{t.r_manter}</button>}
          </>
        )}
      </div>
    </Janela>
  )
}

/** Pagar com um voucher de compensação: o servidor vê quanto cabe. */
export function UsarVoucher({ id, aoMudar }: { id: string; aoMudar: () => Promise<void> }) {
  const t = useTextosBooking()
  const [codigo, setCodigo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const usar = async (e: FormEvent) => {
    e.preventDefault()
    setErro('')
    setAviso('')
    setOcupado(true)
    const r = await postJSON(`/api/crm/bookings/${id}/pagamentos`, { voucher: codigo }).catch(() => null)
    const j = await r?.json().catch(() => null)
    if (r?.ok) {
      setAviso(t.r_usado.replace('{v}', euros(j.centimos)).replace('{r}', euros(j.resta)))
      setCodigo('')
      await aoMudar()
    } else setErro(t.r_erros[j?.error] ?? t.erro)
    setOcupado(false)
  }
  return (
    <form onSubmit={usar} className="mt-3 pt-3 border-t border-gray-100 flex flex-wrap items-center gap-2 text-sm">
      <input value={codigo} onChange={e => setCodigo(e.target.value.toUpperCase())} maxLength={20} placeholder={t.r_codigo} aria-label={t.r_codigo} className="flex-1 min-w-[10rem] px-3 py-1.5 border border-gray-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-park-500" />
      <button disabled={ocupado || !codigo.trim()} className={outro}>{ocupado ? t.r_a_usar : t.r_usar}</button>
      {aviso && <p role="status" className="w-full text-green-800">{aviso}</p>}
      {erro && <p role="alert" className="w-full text-red-700">{erro}</p>}
    </form>
  )
}
