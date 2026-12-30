'use client'
import Link from '@/app/components/LinkLista'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useSession } from 'next-auth/react'
import { ExclamationTriangleIcon, LockClosedIcon, LockOpenIcon, PrinterIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { eGestor } from '@/lib/permissoes'
import { contasDaCaixa, MINIMO_CAIXA, type CaixaDia, type PagamentoCaixa } from '@/lib/crm/caixa'
import { EscolherImpressora, impressoraEscolhida, postJSON } from '../Loja'
import { useTextosBooking, euros, type TextosBooking } from '../textos'

type Dados = { atual: CaixaDia | null; pagamentos: PagamentoCaixa[]; desde: string; fechos: CaixaDia[] }
type Avisos = { diretas: { n: number; centimos: number }; semFatura: { _id: string; numero: string }[] }
type Enviar = (acao: string, dados: object, certo?: string) => Promise<boolean>

const cartao = 'bg-white rounded-2xl shadow-sm border border-gray-100 p-4 sm:p-5'
const campo = 'w-full px-3 py-2.5 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-park-500'
const forte = 'flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-park-600 text-white font-semibold hover:bg-park-700 disabled:opacity-50'
const leve = 'flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-park-200 bg-white text-park-800 font-semibold hover:border-park-500 disabled:opacity-50'
const alerta = 'flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900'

/** "1200,50" -> 120050; o que não for um valor certo dá null (nunca adivinha). */
const lerValor = (s: string) => (/^\d{1,6}([.,]\d{1,2})?$/.test(s.replace(/[\s€]/g, '')) ? Math.round(parseFloat(s.replace(/[\s€]/g, '').replace(',', '.')) * 100) : null)
const escrito = (c: number) => (c / 100).toFixed(2).replace('.', ',')

function Valor({ nome, v, aoMudar, opcional }: { nome: string; v: string; aoMudar: (v: string) => void; opcional?: boolean }) {
  return (
    <label className="block">
      <span className="block text-sm text-gray-700 mb-1">{nome}</span>
      <span className="relative block">
        <input inputMode="decimal" required={!opcional} placeholder="0,00" value={v} onChange={e => aoMudar(e.target.value)} className={`${campo} pr-8 text-lg font-semibold`} />
        <span aria-hidden className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">€</span>
      </span>
    </label>
  )
}

function Linha({ nome, valor, total }: { nome: string; valor: string; total?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 py-2 ${total ? 'border-t-2 border-gray-200 font-bold text-gray-900 text-lg' : 'text-gray-700'}`}>
      <span className="min-w-0 break-words">{nome}</span>
      <span className="whitespace-nowrap">{valor}</span>
    </div>
  )
}

const Diferenca = ({ t, d }: { t: TextosBooking; d: number }) => (
  <span role="status" className={`inline-block px-3 py-1 rounded-full font-semibold ${d === 0 ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
    {d === 0 ? t.cx_certo : (d < 0 ? t.cx_faltam : t.cx_sobram).replace('{v}', euros(Math.abs(d)))}
  </span>
)

/** Contar o dinheiro: para fechar a caixa ou, os gestores, para corrigir uma já fechada. */
function Contar({ t, c, pagamentos, corrigir, ocupado, enviar, aoSair }: { t: TextosBooking; c: CaixaDia; pagamentos: PagamentoCaixa[]; corrigir?: boolean; ocupado: string; enviar: Enviar; aoSair: () => void }) {
  const [troco, setTroco] = useState(escrito(c.trocoCentimos))
  const [contado, setContado] = useState(corrigir ? escrito(c.contadoCentimos ?? 0) : '')
  const [ficaEscrito, setFica] = useState(corrigir ? escrito(c.ficaCentimos ?? 0) : null)
  const [terminal, setTerminal] = useState(c.terminalCentimos === undefined ? '' : escrito(c.terminalCentimos))
  const [motivo, setMotivo] = useState(c.motivo ?? '')
  const nTroco = lerValor(troco), nContado = lerValor(contado), nTerminal = terminal.trim() ? lerValor(terminal) : undefined
  const fica = ficaEscrito ?? escrito(Math.min(nContado ?? MINIMO_CAIXA, MINIMO_CAIXA)) // sugere deixar o mínimo
  const nFica = lerValor(fica)
  const { esperado, metodos } = contasDaCaixa({ ...c, trocoCentimos: nTroco ?? 0 }, pagamentos)
  const falta = nContado !== null && nFica !== null && nFica > nContado
  const pronto = nTroco !== null && nContado !== null && nFica !== null && nTerminal !== null && !falta && (nContado === esperado || !!motivo.trim())

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    if (!pronto) return
    const certo = await enviar(corrigir ? 'corrigir' : 'fechar', { id: c._id, trocoCentimos: nTroco, esperadoCentimos: esperado, contadoCentimos: nContado, ficaCentimos: nFica, terminalCentimos: nTerminal, motivo }, corrigir ? t.cx_corrigida : t.cx_fechou)
    if (certo) aoSair()
  }

  return (
    <form onSubmit={guardar} className={`${cartao} ring-2 ring-park-500 space-y-4`}>
      <h2 className="text-lg font-semibold text-gray-900">{corrigir ? t.cx_corrigir : t.cx_fechar}</h2>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
        {corrigir && <Valor nome={t.cx_troco} v={troco} aoMudar={setTroco} />}
        <Valor nome={t.cx_contado} v={contado} aoMudar={setContado} />
        <Valor nome={t.cx_fica} v={fica} aoMudar={setFica} />
        <Valor nome={t.cx_terminal} v={terminal} aoMudar={setTerminal} opcional />
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-gray-700">
        <span>{t.cx_deve}: <b>{euros(esperado)}</b></span>
        {nContado !== null && <Diferenca t={t} d={nContado - esperado} />}
        {nContado !== null && nFica !== null && !falta && <span>{t.cx_retirar}: <b>{euros(nContado - nFica)}</b></span>}
        {typeof nTerminal === 'number' && <span className="flex flex-wrap items-center gap-2">{t.cx_no_terminal} <Diferenca t={t} d={nTerminal - (metodos.card?.centimos ?? 0)} /></span>}
      </div>
      {falta && <p className={alerta}>{t.cx_fica_demais}</p>}
      {nFica !== null && !falta && nFica < MINIMO_CAIXA && <p className={alerta}>{t.cx_minimo.replace('{v}', euros(MINIMO_CAIXA - nFica))}</p>}
      {(corrigir || (nContado !== null && nContado !== esperado)) && (
        <label className="block">
          <span className="block text-sm text-gray-700 mb-1">{t.cx_motivo}</span>
          <input value={motivo} onChange={e => setMotivo(e.target.value)} maxLength={300} required={nContado !== esperado} className={campo} />
        </label>
      )}
      <div className="flex flex-wrap gap-3">
        <button disabled={!pronto || !!ocupado} className={forte}><LockClosedIcon className="h-5 w-5" />{ocupado === 'fechar' || ocupado === 'corrigir' ? t.p_a_guardar : corrigir ? t.guardar : t.cx_fechar}</button>
        <button type="button" onClick={aoSair} disabled={!!ocupado} className={leve}>{t.cancelar}</button>
      </div>
    </form>
  )
}

// A caixa do balcão: abrir com o troco contado, ver o que entrou por cada método, fechar com o dinheiro contado e imprimir o ponto de caixa.
export default function Pagina() {
  const t = useTextosBooking()
  const local = useLanguage().language === 'en' ? 'en-GB' : 'pt-PT'
  const gestor = eGestor(useSession().data?.user?.role)
  const [dados, setDados] = useState<Dados | null>(null)
  const [avisos, setAvisos] = useState<Avisos | null>(null)
  const [erro, setErro] = useState('')
  const [certo, setCerto] = useState('')
  const [ocupado, setOcupado] = useState('') // a ação a meio
  const [aFechar, setAFechar] = useState(false)
  const [aCorrigir, setACorrigir] = useState('')
  const [troco, setTroco] = useState('')
  const [mexer, setMexer] = useState({ saiu: true, valor: '', motivo: '' })

  const carregar = useCallback(async () => {
    const r = await fetch('/api/crm/caixa').catch(() => null)
    if (!r?.ok) return setErro(t.erro)
    setDados(await r.json())
    fetch('/api/crm/caixa?avisos=1').then(r => (r.ok ? r.json() : null)).then(setAvisos).catch(() => {})
  }, [t.erro])
  // Ao voltar à página já podem ter entrado mais pagamentos
  useEffect(() => {
    carregar()
    window.addEventListener('focus', carregar)
    return () => window.removeEventListener('focus', carregar)
  }, [carregar])

  // Para abrir, sugere o que ficou na gaveta da última vez
  const ficou = dados?.fechos[0]?.ficaCentimos ?? MINIMO_CAIXA
  useEffect(() => setTroco(escrito(ficou)), [ficou, dados?.atual?._id])

  const enviar: Enviar = async (acao, corpo, ok = '') => {
    setErro('')
    setCerto('')
    setOcupado(acao)
    const r = await postJSON('/api/crm/caixa', { acao, ...corpo }).catch(() => null)
    const j = await r?.json().catch(() => null)
    await carregar()
    setOcupado('')
    if (!r?.ok) {
      setErro(({ mudou: t.cx_mudou, ja_aberta: t.cx_ja_aberta, fechada: t.cx_ja_fechada } as Record<string, string>)[j?.error] ?? t.erro)
      return false
    }
    if (acao === 'imprimir' && !j.impressora) setErro(t.cx_sem_impressora)
    else setCerto(ok)
    return true
  }
  const imprimir = (id: string) => enviar('imprimir', { id, impressora: impressoraEscolhida() }, t.cx_impresso)

  if (!dados) return <p className="text-center text-gray-500 py-12">{erro || t.a_carregar}</p>

  const { atual, pagamentos, fechos } = dados
  const quando = (d: string | Date) => new Date(d).toLocaleString(local, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  const dia = (d: string | Date) => new Date(d).toLocaleDateString('sv-SE')
  const x = contasDaCaixa(atual ?? { abertaEm: new Date(), desde: dados.desde, trocoCentimos: 0, movimentos: [] }, pagamentos)
  const nTroco = lerValor(troco), nMexer = lerValor(mexer.valor)

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-2xl font-bold text-gray-900">{t.cx_titulo}</h1>
          <p className="flex items-center gap-1.5 text-gray-600">
            {atual ? <LockOpenIcon className="h-5 w-5 text-green-600" /> : <LockClosedIcon className="h-5 w-5" />}
            {atual ? t.cx_aberta.replace('{d}', quando(atual.abertaEm)).replace('{u}', atual.abertaPor?.nome ?? '') : t.cx_fechada}
          </p>
        </div>
        {atual && !aFechar && (
          <>
            <button onClick={() => imprimir(atual._id)} disabled={!!ocupado} className={leve}><PrinterIcon className="h-5 w-5" />{ocupado === 'imprimir' ? t.fat_a_imprimir : t.cx_imprimir}</button>
            <button onClick={() => { setCerto(''); setAFechar(true); carregar() }} disabled={!!ocupado} className={forte}><LockClosedIcon className="h-5 w-5" />{t.cx_fechar}</button>
          </>
        )}
      </div>
      <EscolherImpressora />
      {erro && <p role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-red-800">{erro}</p>}
      {certo && <p role="status" className="rounded-xl bg-green-50 border border-green-200 px-4 py-3 text-green-800">{certo}</p>}

      {atual && dia(atual.abertaEm) !== dia(new Date()) && <p className={alerta}><ExclamationTriangleIcon className="h-5 w-5 shrink-0" />{t.cx_de_ontem.replace('{d}', quando(atual.abertaEm))}</p>}
      {atual && aFechar && <Contar t={t} c={atual} pagamentos={pagamentos} ocupado={ocupado} enviar={enviar} aoSair={() => setAFechar(false)} />}

      {!atual && (
        <form onSubmit={e => { e.preventDefault(); if (nTroco !== null) enviar('abrir', { trocoCentimos: nTroco }, t.cx_abriu) }} className={`${cartao} space-y-4`}>
          <h2 className="text-lg font-semibold text-gray-900">{t.cx_abrir}</h2>
          <div className="flex flex-wrap items-end gap-4">
            <div className="w-full sm:w-64"><Valor nome={t.cx_conte} v={troco} aoMudar={setTroco} /></div>
            <button disabled={nTroco === null || !!ocupado} className={forte}><LockOpenIcon className="h-5 w-5" />{ocupado === 'abrir' ? t.p_a_guardar : t.cx_abrir}</button>
          </div>
          {nTroco !== null && nTroco < MINIMO_CAIXA && <p className={alerta}>{t.cx_minimo.replace('{v}', euros(MINIMO_CAIXA - nTroco))}</p>}
          {x.antesDeAbrir !== 0 && <p className={alerta}>{t.cx_antes.replace('{v}', euros(x.antesDeAbrir))}</p>}
        </form>
      )}

      {atual && (
        <div className="grid lg:grid-cols-2 gap-4 items-start">
          <section className={cartao}>
            <h2 className="text-lg font-semibold text-gray-900">{t.cx_recebido}</h2>
            <p className="text-sm text-gray-500 mb-2">{t.cx_desde.replace('{d}', quando(atual.desde))}</p>
            {['cash', 'card', 'mbway', 'transfer', 'stripe', 'other'].filter(m => x.metodos[m] || !['stripe', 'other'].includes(m)).map(m => (
              <Linha key={m} nome={`${t.metodos[m]} (${x.metodos[m]?.n ?? 0})`} valor={euros(x.metodos[m]?.centimos ?? 0)} />
            ))}
            <Linha total nome={t.cx_total} valor={euros(x.recebido)} />
            {x.metodos.voucher && <p className="text-sm text-gray-500">{t.cx_vouchers.replace('{v}', euros(x.metodos.voucher.centimos))}</p>}
            {x.antesDeAbrir !== 0 && <p className="text-sm text-gray-500">{t.cx_ja_no_troco.replace('{v}', euros(x.antesDeAbrir))}</p>}
          </section>

          <section className={cartao}>
            <h2 className="text-lg font-semibold text-gray-900 mb-2">{t.cx_gaveta}</h2>
            <Linha nome={t.cx_troco} valor={euros(atual.trocoCentimos)} />
            <Linha nome={t.cx_em_dinheiro} valor={euros(x.metodos.cash?.centimos ?? 0)} />
            {atual.movimentos.map((m, i) => <Linha key={i} nome={`${m.centimos < 0 ? t.cx_saiu : t.cx_entrou}: ${m.motivo} (${m.utilizador?.nome ?? ''})`} valor={euros(m.centimos)} />)}
            <Linha total nome={t.cx_deve} valor={euros(x.esperado)} />
            {x.esperado < MINIMO_CAIXA && <p className={alerta}>{t.cx_minimo.replace('{v}', euros(MINIMO_CAIXA - x.esperado))}</p>}

            <form
              onSubmit={async e => { e.preventDefault(); if (nMexer && (await enviar('mexer', { centimos: mexer.saiu ? -nMexer : nMexer, motivo: mexer.motivo }, t.cx_guardado))) setMexer({ saiu: true, valor: '', motivo: '' }) }}
              className="mt-4 pt-4 border-t border-gray-100 space-y-3"
            >
              <p className="text-sm font-semibold text-gray-800">{t.cx_mexer}</p>
              <div className="flex gap-2">
                {[true, false].map(s => (
                  <button key={String(s)} type="button" aria-pressed={mexer.saiu === s} onClick={() => setMexer(m => ({ ...m, saiu: s }))} className={`px-4 py-2 rounded-full border text-sm font-semibold ${mexer.saiu === s ? 'bg-park-600 text-white border-park-600' : 'bg-white border-park-200 text-park-800 hover:border-park-500'}`}>{s ? t.cx_saiu : t.cx_entrou}</button>
                ))}
              </div>
              <div className="grid sm:grid-cols-[9rem_1fr_auto] gap-3 items-end">
                <Valor nome={t.cx_quanto} v={mexer.valor} aoMudar={valor => setMexer(m => ({ ...m, valor }))} />
                <label className="block"><span className="block text-sm text-gray-700 mb-1">{t.cx_para_que}</span>
                  <input required maxLength={300} value={mexer.motivo} placeholder={t.cx_para_que_ex} onChange={e => setMexer(m => ({ ...m, motivo: e.target.value }))} className={campo} />
                </label>
                <button disabled={!nMexer || !mexer.motivo.trim() || !!ocupado} className={leve}>{ocupado === 'mexer' ? t.p_a_guardar : t.guardar}</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {atual && avisos && (avisos.diretas.n > 0 || avisos.semFatura.length > 0) && (
        <div className={alerta}>
          <ExclamationTriangleIcon className="h-5 w-5 shrink-0" />
          <div className="space-y-1 min-w-0">
            {avisos.diretas.n > 0 && <p>{t.cx_diretas.replace('{n}', String(avisos.diretas.n)).replace('{v}', euros(avisos.diretas.centimos))}</p>}
            {avisos.semFatura.length > 0 && <p>{t.cx_sem_fatura} {avisos.semFatura.map((b, i) => <span key={b._id}>{i > 0 && ', '}<Link href={`/bookings/${b._id}`} className="font-semibold underline">{b.numero}</Link></span>)}</p>}
          </div>
        </div>
      )}

      {fechos.length > 0 && (
        <section className={cartao}>
          <h2 className="text-lg font-semibold text-gray-900 mb-2">{gestor ? t.cx_fechos : t.cx_ultimo}</h2>
          <ul className="divide-y divide-gray-100">
            {fechos.map(f => {
              const c = contasDaCaixa(f, f.pagamentos ?? [])
              return (
                <li key={f._id} className="py-3">
                  {aCorrigir === f._id ? (
                    <Contar t={t} c={f} pagamentos={f.pagamentos ?? []} corrigir ocupado={ocupado} enviar={enviar} aoSair={() => setACorrigir('')} />
                  ) : (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <div className="mr-auto min-w-0 text-sm text-gray-600">
                        <p className="text-base font-semibold text-gray-900">{quando(f.fechadaEm!)}</p>
                        <p>{t.cx_quem.replace('{a}', f.abertaPor?.nome ?? '').replace('{f}', f.fechadaPor?.nome ?? '')}{f.corrigida?.por?.nome && ` · ${t.cx_corrigida_por.replace('{u}', f.corrigida.por.nome)}`}</p>
                        <p>{t.cx_recebido}: {euros(c.recebido)} · {t.cx_contado_curto}: {euros(f.contadoCentimos ?? 0)} · {t.cx_ficou}: {euros(f.ficaCentimos ?? 0)}</p>
                        {f.motivo && <p className="text-gray-800">{f.motivo}</p>}
                      </div>
                      <Diferenca t={t} d={(f.contadoCentimos ?? 0) - c.esperado} />
                      <button onClick={() => imprimir(f._id)} disabled={!!ocupado} title={t.cx_imprimir} aria-label={t.cx_imprimir} className="p-2 rounded-lg border border-park-200 text-park-800 hover:border-park-500 disabled:opacity-50"><PrinterIcon className="h-5 w-5" /></button>
                      {gestor && <button onClick={() => setACorrigir(f._id)} disabled={!!ocupado} className="px-3 py-2 text-sm rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-50">{t.cx_corrigir}</button>}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
