'use client'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useSession } from 'next-auth/react'
import { normalizarRole } from '@/lib/permissoes'
import { useTextosBooking, euros, dataPT, hojeISO, paraCentimos } from '../textos'
import { postJSON } from '../Loja'
import { dinheiro, percentagem } from '@/lib/excel'
import BotaoExcel from '@/app/components/BotaoExcel'

type Codigo = {
  _id: string; codigo: string; emPercentagem: boolean; valor: number; categorias: string[]; ate: string; ativo: boolean; nota?: string; criadoPor?: { nome?: string }
  usos: number; limite?: number; dias?: number[]; horaDe?: string; horaAte?: string; maxDescontoCentimos?: number; pinGerente?: boolean; onde?: string; lote?: string
}
type Opcoes = { site: boolean; lembrete: boolean; lembretePercentagem: number; lembreteDias: number; inquerito: boolean; inqueritoCodigo: string; inqueritoDias: number; vouchers: boolean; vouchersDesde?: string }
const VAZIO = {
  codigo: '', valor: '', emPercentagem: true, categorias: [] as string[], ate: '', nota: '',
  limite: '', dias: [] as number[], horaDe: '', horaAte: '', maxDesconto: '', pinGerente: false, onde: 'ambos', quantos: '1',
}

// Códigos promocionais das reservas e vendas. Todos veem; só o admin cria e desliga.
export default function Codigos() {
  const t = useTextosBooking()
  const admin = normalizarRole(useSession().data?.user?.role) === 'admin'
  const [lista, setLista] = useState<Codigo[] | null>(null)
  const [n, setN] = useState(VAZIO)
  const [erro, setErro] = useState('')
  const [aCriar, setACriar] = useState(false)
  const [feitos, setFeitos] = useState<string[]>([]) // os códigos do último lote, para copiar
  const [aberto, setAberto] = useState('') // lote aberto na lista
  const [aEditar, setAEditar] = useState<Codigo | null>(null) // o formulário de cima muda este em vez de criar
  const [nossas, setNossas] = useState<string[]>([])
  useEffect(() => { fetch('/api/crm/categorias').then(r => (r.ok ? r.json() : [])).then(setNossas).catch(() => {}) }, [])

  const carregar = useCallback(() => fetch('/api/crm/codigos').then(r => (r.ok ? r.json() : [])).then(setLista), [])
  useEffect(() => { carregar() }, [carregar])

  // Interruptores (o site e o desconto do lembrete); muda logo ao carregar
  const [op, setOp] = useState<Opcoes | null>(null)
  const [aMudar, setAMudar] = useState('')
  const [erroOp, setErroOp] = useState('')
  const [nums, setNums] = useState({ pct: '', dias: '', codigo: '', diasInq: '' })
  useEffect(() => {
    fetch('/api/crm/codigos/opcoes').then(r => (r.ok ? r.json() : null)).then((o: Opcoes | null) => {
      setOp(o)
      if (o) setNums({ pct: String(o.lembretePercentagem), dias: String(o.lembreteDias), codigo: o.inqueritoCodigo, diasInq: String(o.inqueritoDias) })
    }).catch(() => {})
  }, [])
  const mudar = async (qual: string, corpo: Partial<Opcoes>) => {
    setAMudar(qual)
    const r = await fetch('/api/crm/codigos/opcoes', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }).catch(() => null)
    setAMudar('')
    if (!r?.ok) return setErroOp((await r?.json().catch(() => null))?.error === 'codigo' ? t.k_op_codigo_erro : t.k_op_erro)
    setErroOp('')
    setOp(await r.json())
  }

  const criar = async (e: FormEvent) => {
    e.preventDefault()
    setACriar(true)
    const valor = n.emPercentagem ? Number(n.valor.replace(',', '.')) : paraCentimos(n.valor)
    const corpo = { ...n, valor, limite: Number(n.limite) || 0, quantos: Number(n.quantos) || 1, maxDescontoCentimos: n.maxDesconto ? paraCentimos(n.maxDesconto) : 0 }
    const r = await (aEditar
      ? fetch('/api/crm/codigos', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...corpo, ...(aEditar.lote ? { lote: aEditar.lote } : { id: aEditar._id }) }) })
      : postJSON('/api/crm/codigos', corpo)).catch(() => null)
    const j = await r?.json().catch(() => null)
    setACriar(false)
    if (!r?.ok) return setErro(r?.status === 409 ? t.k_cod_existe : r?.status === 400 ? t.k_cod_mau : t.erro)
    setErro('')
    setFeitos(j?.codigos?.length > 1 ? j.codigos : [])
    setN(VAZIO)
    setAEditar(null)
    carregar()
  }
  // Põe o código no formulário de cima, com as regras que tem agora
  const editar = (c: Codigo) => {
    const emEuros = (v?: number) => (v ? (v / 100).toFixed(2).replace('.', ',') : '')
    setN({
      codigo: c.lote || c.codigo, valor: c.emPercentagem ? String(c.valor).replace('.', ',') : emEuros(c.valor), emPercentagem: c.emPercentagem,
      categorias: c.categorias, ate: c.ate, nota: c.nota ?? '', limite: c.lote ? '' : String(c.limite || ''), dias: c.dias ?? [],
      horaDe: c.horaDe ?? '', horaAte: c.horaAte ?? '', maxDesconto: emEuros(c.maxDescontoCentimos), pinGerente: !!c.pinGerente, onde: c.onde || 'ambos', quantos: '1',
    })
    setAEditar(c)
    setErro('')
    setFeitos([])
    document.getElementById('form-codigo')?.scrollIntoView({ behavior: 'smooth' })
  }
  const cancelar = () => { setAEditar(null); setN(VAZIO); setErro('') }
  const ligar = async (c: Codigo) => {
    await fetch('/api/crm/codigos', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...(c.lote ? { lote: c.lote } : { id: c._id }), ativo: !c.ativo }) })
    carregar()
  }

  // As regras de um código, em poucas palavras
  const regras = (c: Codigo) => [
    c.dias?.length ? c.dias.map(d => t.k_dias_curto[d]).join(', ') : '',
    c.horaDe || c.horaAte ? `${c.horaDe || '00:00'}–${c.horaAte || '24:00'}` : '',
    c.maxDescontoCentimos ? t.k_cod_max_curto.replace('{v}', euros(c.maxDescontoCentimos)) : '',
    c.pinGerente ? t.k_cod_pin_curto : '',
    c.onde && c.onde !== 'ambos' ? t.k_cod_onde_op[c.onde] : '',
  ].filter(Boolean).join(' · ')

  // Os de um lote ficam juntos numa linha
  const linhas: { c: Codigo; lote?: Codigo[] }[] = []
  for (const c of lista ?? []) {
    if (!c.lote) { linhas.push({ c }); continue }
    const ja = linhas.find(l => l.lote && l.c.lote === c.lote)
    if (ja) ja.lote!.push(c)
    else linhas.push({ c, lote: [c] })
  }

  const campo = 'px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500'
  const botaoOpcao = (sim: boolean) => `px-3 py-1 text-sm rounded-full border ${sim ? 'bg-park-600 border-park-600 text-white' : 'border-gray-200 text-gray-700 hover:bg-gray-50'}`
  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-900">{t.k_cod_titulo}</h1>
        {lista && <BotaoExcel nome={t.k_cod_titulo} tabela={() => [
          [t.p_codigo, t.desconto, t.k_cod_xl[0], t.k_cod_ate, t.k_cod_xl[1], t.k_cod_limite, t.k_cod_xl[2], t.nota, t.feito_por, t.p_ativo],
          ...lista.map(c => [c.codigo, c.emPercentagem ? percentagem(c.valor) : dinheiro(c.valor), c.categorias.length ? c.categorias.map(x => t.categorias[x] ?? x).join(', ') : t.k_cod_tudo, c.ate, c.usos, c.limite || null, regras(c), c.nota, c.criadoPor?.nome, c.ativo ? t.sim : t.nao]),
        ]} />}
      </div>
      {op && (
        <section aria-labelledby="op-titulo" className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 space-y-4">
          <h2 id="op-titulo" className="font-semibold text-gray-800">{t.k_op_titulo}</h2>
          {([['site', t.k_op_site, t.k_op_site_nota], ['lembrete', t.k_op_lembrete, t.k_op_lembrete_nota], ['inquerito', t.k_op_inquerito, t.k_op_inquerito_nota], ['vouchers', t.r_op, t.r_op_nota]] as const).map(([k, nome, nota]) => (
            <div key={k} className="flex items-start gap-3">
              <button type="button" role="switch" aria-checked={op[k]} aria-label={nome} disabled={!admin || !!aMudar}
                onClick={() => (k !== 'vouchers' || op.vouchers || confirm(t.r_op_confirmar)) && mudar(k, { [k]: !op[k] })}
                className={`mt-0.5 shrink-0 relative h-6 w-11 rounded-full transition-colors disabled:cursor-not-allowed ${op[k] ? 'bg-park-600' : 'bg-gray-300'} ${admin ? '' : 'opacity-60'}`}>
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all flex items-center justify-center ${op[k] ? 'left-[22px]' : 'left-0.5'}`}>
                  {aMudar === k && <span className="h-3 w-3 rounded-full border-2 border-park-200 border-t-park-600 animate-spin" aria-hidden />}
                </span>
              </button>
              <div className="text-sm min-w-0">
                <p className="font-medium text-gray-900">{nome} <span className={op[k] ? 'text-park-700' : 'text-gray-500'}>· {op[k] ? t.k_op_ligado : t.k_op_desligado}</span></p>
                <p className="text-xs text-gray-600">{nota}{k === 'vouchers' && op.vouchers && op.vouchersDesde ? ` ${t.r_op_desde.replace('{d}', new Date(op.vouchersDesde).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' }))}` : ''}</p>
                {k === 'lembrete' && (
                  <form onSubmit={e => { e.preventDefault(); mudar('nums', { lembretePercentagem: Number(nums.pct), lembreteDias: Number(nums.dias) }) }} className="mt-2 flex flex-wrap items-end gap-2 text-xs text-gray-600">
                    <label>{t.k_op_pct}<input type="number" min={1} max={50} step={1} required disabled={!admin} value={nums.pct} onChange={e => setNums({ ...nums, pct: e.target.value })} className={`${campo} block w-20`} /></label>
                    <label>{t.k_op_dias}<input type="number" min={1} max={60} step={1} required disabled={!admin} value={nums.dias} onChange={e => setNums({ ...nums, dias: e.target.value })} className={`${campo} block w-20`} /></label>
                    {admin && (
                      <button disabled={!!aMudar || (Number(nums.pct) === op.lembretePercentagem && Number(nums.dias) === op.lembreteDias)} className="px-3 py-2 rounded-lg bg-park-600 text-white text-sm disabled:opacity-50 inline-flex items-center gap-2">
                        {aMudar === 'nums' && <span className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin" aria-hidden />}{aMudar === 'nums' ? t.k_op_a_guardar : t.guardar}
                      </button>
                    )}
                  </form>
                )}
                {k === 'inquerito' && (
                  <form onSubmit={e => { e.preventDefault(); mudar('email', { inqueritoCodigo: nums.codigo, inqueritoDias: Number(nums.diasInq) }) }} className="mt-2 flex flex-wrap items-end gap-2 text-xs text-gray-600">
                    <label>{t.k_op_codigo}
                      <select disabled={!admin} value={nums.codigo} onChange={e => setNums({ ...nums, codigo: e.target.value })} className={`${campo} block w-44`}>
                        <option value="">{t.k_op_sem_codigo}</option>
                        {(lista ?? []).filter(c => (c.ativo && !c.lote) || c.codigo === op.inqueritoCodigo).map(c => (
                          <option key={c._id} value={c.codigo}>{c.codigo} · {c.emPercentagem ? `${c.valor}%` : euros(c.valor)}</option>
                        ))}
                      </select>
                    </label>
                    <label>{t.k_op_dias_email}<input type="number" min={1} max={365} step={1} required disabled={!admin} value={nums.diasInq} onChange={e => setNums({ ...nums, diasInq: e.target.value })} className={`${campo} block w-20`} /></label>
                    {admin && (
                      <button disabled={!!aMudar || (nums.codigo === op.inqueritoCodigo && Number(nums.diasInq) === op.inqueritoDias)} className="px-3 py-2 rounded-lg bg-park-600 text-white text-sm disabled:opacity-50 inline-flex items-center gap-2">
                        {aMudar === 'email' && <span className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin" aria-hidden />}{aMudar === 'email' ? t.k_op_a_guardar : t.guardar}
                      </button>
                    )}
                    <p className="basis-full text-gray-500">{t.k_op_codigo_nota}</p>
                  </form>
                )}
              </div>
            </div>
          ))}
          {!admin && <p className="text-xs text-gray-500">{t.k_op_admin}</p>}
          {erroOp && <p role="alert" className="text-sm text-red-600">{erroOp}</p>}
        </section>
      )}
      {admin && (
        <form id="form-codigo" onSubmit={criar} className={`bg-white rounded-2xl shadow-sm border p-5 space-y-4 scroll-mt-4 ${aEditar ? 'border-park-500 ring-2 ring-park-100' : 'border-gray-100'}`}>
          <p className="font-semibold text-gray-800">{aEditar ? t.k_cod_editar_titulo.replace('{c}', aEditar.lote ? `${aEditar.lote}-…` : aEditar.codigo) : t.k_cod_novo}</p>
          {aEditar && <p className="text-xs text-gray-500 -mt-2">{t.k_cod_editar_nota}</p>}
          <div className="flex flex-wrap gap-3 items-end text-xs text-gray-600">
            <label>{t.p_codigo}<input required disabled={!!aEditar} value={n.codigo} onChange={e => setN({ ...n, codigo: e.target.value.toUpperCase().replace(/\s/g, '') })} maxLength={Number(n.quantos) > 1 ? 20 : 30} placeholder="PARK10" className={`${campo} block w-40`} /></label>
            <label>{t.k_cod_valor}<input required value={n.valor} onChange={e => setN({ ...n, valor: e.target.value.replace(/[^\d.,]/g, '') })} inputMode="decimal" className={`${campo} block w-24`} /></label>
            <select value={n.emPercentagem ? '%' : '€'} onChange={e => setN({ ...n, emPercentagem: e.target.value === '%' })} aria-label="% / €" className={campo}><option>%</option><option>€</option></select>
            <label>{t.k_cod_ate}<input type="date" min={hojeISO()} value={n.ate} onChange={e => setN({ ...n, ate: e.target.value })} className={`${campo} block`} /></label>
            <label className="flex-1 min-w-[10rem]">{t.nota}<input value={n.nota} onChange={e => setN({ ...n, nota: e.target.value })} maxLength={200} className={`${campo} block w-full`} /></label>
          </div>
          <fieldset>
            <legend className="text-xs text-gray-600 mb-1">{t.k_cod_onde}</legend>
            <div className="flex flex-wrap gap-2">
              {[...Object.keys(t.categorias), ...nossas].map(k => {
                const tem = n.categorias.includes(k)
                return <button key={k} type="button" aria-pressed={tem} onClick={() => setN({ ...n, categorias: tem ? n.categorias.filter(x => x !== k) : [...n.categorias, k] })} className={botaoOpcao(tem)}>{t.categorias[k] ?? k}</button>
              })}
            </div>
          </fieldset>

          <fieldset className="border-t border-gray-100 pt-3 space-y-3">
            <legend className="text-sm font-medium text-gray-800">{t.k_cod_regras}</legend>
            <div className="flex flex-wrap gap-3 items-end text-xs text-gray-600">
              <label>{t.k_cod_limite}<input type="number" min={1} value={n.limite} onChange={e => setN({ ...n, limite: e.target.value })} disabled={Number(n.quantos) > 1 || !!aEditar?.lote} className={`${campo} block w-28`} /></label>
              <label>{t.k_cod_das}<input type="time" step={900} value={n.horaDe} onChange={e => setN({ ...n, horaDe: e.target.value })} className={`${campo} block`} /></label>
              <label>{t.k_cod_as}<input type="time" step={900} value={n.horaAte} onChange={e => setN({ ...n, horaAte: e.target.value })} className={`${campo} block`} /></label>
              <label>{t.k_cod_max}<input value={n.maxDesconto} onChange={e => setN({ ...n, maxDesconto: e.target.value.replace(/[^\d.,]/g, '') })} inputMode="decimal" className={`${campo} block w-28`} /></label>
              <label>{t.k_cod_onde_vale}
                <select value={n.onde} onChange={e => setN({ ...n, onde: e.target.value })} className={`${campo} block`}>
                  {Object.entries(t.k_cod_onde_op).map(([v, nome]) => <option key={v} value={v}>{nome}</option>)}
                </select>
              </label>
            </div>
            <div>
              <p className="text-xs text-gray-600 mb-1">{t.k_cod_dias}</p>
              <div className="flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5, 6, 0].map(d => {
                  const tem = n.dias.includes(d)
                  return <button key={d} type="button" aria-pressed={tem} onClick={() => setN({ ...n, dias: tem ? n.dias.filter(x => x !== d) : [...n.dias, d] })} className={botaoOpcao(tem)}>{t.k_dias_curto[d]}</button>
                })}
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={n.pinGerente} onChange={e => setN({ ...n, pinGerente: e.target.checked })} className="h-4 w-4 accent-park-600" />
              {t.k_cod_pin_gerente}
            </label>
            {!aEditar && <div className="flex flex-wrap items-end gap-3 text-xs text-gray-600">
              <label>{t.k_cod_quantos}<input type="number" min={1} max={500} value={n.quantos} onChange={e => setN({ ...n, quantos: e.target.value })} className={`${campo} block w-24`} /></label>
              <p className="flex-1 min-w-[12rem] pb-2">{t.k_cod_quantos_nota}</p>
            </div>}
          </fieldset>

          <div className="flex items-center gap-3">
            <button disabled={aCriar} className="flex items-center gap-2 px-5 py-2 text-sm font-semibold bg-park-600 text-white rounded-lg hover:bg-park-700 disabled:opacity-60">
              {aCriar && <span className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin" aria-hidden />}{aEditar ? (aCriar ? t.oc_a_guardar : t.guardar) : aCriar ? t.k_cod_a_criar : t.juntar}
            </button>
            {aEditar && <button type="button" onClick={cancelar} disabled={aCriar} className="px-4 py-2 text-sm text-gray-700 rounded-lg border border-gray-200 hover:bg-gray-50">{t.cancelar}</button>}
            {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
          </div>
          {feitos.length > 0 && (
            <label className="block text-sm text-gray-700">{t.k_cod_feitos.replace('{n}', String(feitos.length))}
              <textarea readOnly value={feitos.join('\n')} rows={Math.min(8, feitos.length)} onFocus={e => e.target.select()} className={`${campo} block w-full font-mono mt-1`} />
            </label>
          )}
        </form>
      )}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-x-auto">
        {lista === null ? <p className="p-6 text-center text-gray-400">{t.a_carregar}</p> : lista.length === 0 ? <p className="p-6 text-center text-gray-400">{t.k_cod_vazio}</p> : (
          <table className="w-full text-sm">
            <tbody className="divide-y divide-gray-100">
              {linhas.map(({ c, lote }) => {
                const acabou = !!c.ate && c.ate < hojeISO()
                const esgotado = !lote && !!c.limite && c.usos >= c.limite
                return (
                  <tr key={c._id} className={c.ativo && !acabou && !esgotado ? 'align-top' : 'align-top text-gray-400'}>
                    <td className="px-4 py-3 font-bold">
                      {lote ? `${c.lote}-…` : c.codigo}
                      {lote && (
                        <>
                          <button type="button" onClick={() => setAberto(aberto === c.lote ? '' : c.lote!)} className="ml-2 text-xs font-normal text-park-700 hover:underline">{aberto === c.lote ? t.k_cod_esconder : t.k_cod_ver}</button>
                          {aberto === c.lote && <ul className="mt-1 font-mono font-normal text-xs space-y-0.5">{lote.map(x => <li key={x._id} className={x.usos ? 'line-through text-gray-400' : ''}>{x.codigo}</li>)}</ul>}
                        </>
                      )}
                    </td>
                    <td className="px-4 py-3">−{c.emPercentagem ? `${c.valor}%` : euros(c.valor)}</td>
                    <td className="px-4 py-3">{c.categorias.length ? c.categorias.map(x => t.categorias[x] ?? x).join(', ') : t.k_cod_tudo}</td>
                    <td className="px-4 py-3">{c.ate ? `${t.k_cod_ate} ${dataPT(c.ate)}` : t.k_cod_sempre}</td>
                    <td className="px-4 py-3">
                      {lote
                        ? t.k_cod_lote.replace('{n}', String(lote.length)).replace('{u}', String(lote.filter(x => x.usos).length))
                        : c.limite ? t.k_cod_usos_de.replace('{n}', String(c.usos)).replace('{m}', String(c.limite)) : t.k_cod_usos.replace('{n}', String(c.usos))}
                      {regras(c) && <span className="block text-xs text-gray-500">{regras(c)}</span>}
                    </td>
                    <td className="px-4 py-3">{[c.nota, c.criadoPor?.nome].filter(Boolean).join(' · ')}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">{admin && <><button type="button" onClick={() => editar(c)} className="text-park-700 hover:underline mr-3">{t.editar}</button><button type="button" onClick={() => ligar(c)} className="text-park-700 hover:underline">{c.ativo ? t.k_cod_desligar : t.k_cod_ligar}</button></>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
