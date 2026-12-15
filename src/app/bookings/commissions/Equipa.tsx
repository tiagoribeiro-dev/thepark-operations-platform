'use client'
import { useEffect, useState } from 'react'
import { CATEGORIAS_COMISSAO, PLANO_COMISSOES, ganho, outroMes, percentagensDoMes, type Bases, type CategoriaComissao, type Percentagens } from '@/lib/crm/comissoes'
import { dinheiro, percentagem } from '@/lib/excel'
import BotaoExcel from '@/app/components/BotaoExcel'
import { useTextosBooking, euros } from '../textos'

type Pessoa = { id: string; nome: string; proprias: Percentagens; anteriores: Percentagens; base: number; bases: Bases; outrosMeses: number }

const campo = 'w-16 px-2 py-1.5 text-right text-base font-semibold border rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500 placeholder:font-normal placeholder:text-gray-400'
const escrito = (n?: number) => (n === undefined ? '' : String(n).replace('.', ','))
const so = (v: string) => v.replace(/[^\d.,]/g, '')
const vazio = (p: Percentagens) => !CATEGORIAS_COMISSAO.some(c => p[c] !== undefined)
const perc = (n: number) => `${String(n).replace('.', ',')}%`

/** O plano da casa: as percentagens de cada tipo de venda em cada escalão (o que a pessoa vendeu no mês, sem IVA). */
export function PlanoComissoes({ linha }: { linha?: number }) {
  const t = useTextosBooking()
  return (
    <div className="overflow-x-auto">
      <table className="text-sm tabular-nums">
        <caption className="text-left font-semibold text-gray-900 pb-1">{t.k_com_plano}</caption>
        <thead className="text-xs text-gray-600">
          <tr>
            <th className="pr-4 py-1 text-left font-medium">{t.k_com_vendas_mes}</th>
            {CATEGORIAS_COMISSAO.map(c => <th key={c} className="px-2 py-1 text-right font-medium">{t.k_cat[c]}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {PLANO_COMISSOES.map((e, i) => (
            <tr key={e.ate} className={i === linha ? 'bg-park-50 font-semibold' : ''}>
              <td className="pr-4 py-1 text-gray-700 whitespace-nowrap">{e.ate === Infinity ? `≥ ${euros(PLANO_COMISSOES[i - 1].ate)}` : `< ${euros(e.ate)}`}</td>
              {CATEGORIAS_COMISSAO.map(c => <td key={c} className="px-2 py-1 text-right text-gray-900">{perc(e.percentagens[c])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** A equipa toda num mês: cada pessoa ganha pelo plano, e o admin pode mudar a percentagem de um tipo só a essa pessoa. Só admin. */
export default function Equipa({ mes, nomeMes, aoMudar }: { mes: string; nomeMes: (m: string) => string; aoMudar: () => void }) {
  const t = useTextosBooking()
  const [pessoas, setPessoas] = useState<Pessoa[] | null>(null)
  const [total, setTotal] = useState(0) // o que o The Park vendeu no mês: decide a linha do plano
  const [erro, setErro] = useState('')
  const [copias, setCopias] = useState(0) // muda quando se copiam as do mês anterior, para os campos se encherem
  const [aCopiar, setACopiar] = useState(false)

  useEffect(() => {
    let vale = true
    fetch(`/api/crm/comissao?mes=${mes}&equipa=1`).then(r => (r.ok ? r.json() : Promise.reject())).then(j => { if (vale) { setTotal(j.total); setPessoas(j.pessoas) } }).catch(() => vale && setErro(t.erro))
    return () => { vale = false }
  }, [mes]) // eslint-disable-line react-hooks/exhaustive-deps

  const gravar = async (p: Pessoa, proprias: Percentagens) => {
    setErro('')
    const r = await fetch('/api/crm/comissao', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id, mes, percentagens: proprias }) }).catch(() => null)
    if (!r?.ok) return setErro(`${p.nome}: ${t.erro}`), false
    setPessoas(l => l!.map(x => (x.id === p.id ? { ...x, proprias } : x)))
    aoMudar()
    return true
  }

  const porCopiar = (pessoas ?? []).filter(p => vazio(p.proprias) && !vazio(p.anteriores))
  const copiar = async () => {
    setACopiar(true)
    await Promise.all(porCopiar.map(p => gravar(p, p.anteriores)))
    setACopiar(false)
    setCopias(n => n + 1)
  }

  const ano = mes.slice(0, 4)
  const linhas = (pessoas ?? []).map(p => {
    const valor = ganho(p.bases, percentagensDoMes(total, p.proprias))
    return { p, valor, ano: p.outrosMeses + valor }
  })
  const soma = (f: (l: (typeof linhas)[number]) => number) => euros(linhas.reduce((s, l) => s + f(l), 0))
  const th = 'px-3 py-2 font-medium'
  const num = 'px-3 py-2.5 text-right whitespace-nowrap'

  return (
    <section className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="p-4 space-y-3 border-b border-gray-100">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-gray-900">{t.k_com_equipa.replace('{m}', nomeMes(mes))}</h2>
          {pessoas && <BotaoExcel nome={`${t.k_comissoes} ${mes}`} tabela={() => [
            [t.k_com_pessoa, ...CATEGORIAS_COMISSAO.map(c => `${t.k_cat[c]} %`), t.k_com_vendeu, t.k_com_ganha.replace('{m}', nomeMes(mes)), t.k_com_ano.replace('{a}', ano)],
            ...linhas.map(l => {
              const p = percentagensDoMes(total, l.p.proprias)
              return [l.p.nome, ...CATEGORIAS_COMISSAO.map(c => percentagem(p[c])), dinheiro(l.p.base), dinheiro(l.valor), dinheiro(l.ano)]
            }),
          ]} />}
        </div>
        {pessoas && <p className="font-semibold text-gray-900">{t.k_com_park.replace('{v}', euros(total)).replace('{m}', nomeMes(mes))}</p>}
        <PlanoComissoes linha={pessoas ? PLANO_COMISSOES.findIndex(e => total < e.ate) : undefined} />
        <p className="text-gray-600">{t.k_com_como.replace('{m}', nomeMes(mes))}</p>
        <p className="text-sm text-gray-500">{t.k_com_exemplo}</p>
        {porCopiar.length > 0 && (
          <button onClick={copiar} disabled={aCopiar} className="px-4 py-2 text-sm font-semibold bg-park-600 text-white rounded-lg hover:bg-park-700 disabled:opacity-60">
            {aCopiar ? t.p_a_guardar : t.k_com_copiar.replace('{m}', nomeMes(outroMes(mes, -1)))}
          </button>
        )}
        {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
      </div>
      {!pessoas ? !erro && <p className="p-6 text-center text-gray-400">{t.a_carregar}</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs text-gray-600">
              <tr>
                <th className={`${th} text-left pl-4`}>{t.k_com_pessoa}</th>
                {CATEGORIAS_COMISSAO.map(c => <th key={c} className={`${th} text-left`}>{t.k_cat[c]} %</th>)}
                <th className={`${th} text-right`}>{t.k_com_vendeu}</th>
                <th className={`${th} text-right`}>{t.k_com_ganha.replace('{m}', nomeMes(mes))}</th>
                <th className={`${th} text-right pr-4`}>{t.k_com_ano.replace('{a}', ano)}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 tabular-nums">
              {linhas.map(({ p, valor, ano }) => (
                <tr key={p.id} className="align-top">
                  <td className="pl-4 px-3 py-3.5 font-semibold text-gray-900">{p.nome}</td>
                  {CATEGORIAS_COMISSAO.map(c => (
                    <td key={`${c}-${copias}`} className="px-3 py-2">
                      <Percentagem pessoa={p} categoria={c} total={total} aoGravar={n => {
                        const { [c]: _, ...resto } = p.proprias
                        return gravar(p, n === undefined ? resto : { ...resto, [c]: n })
                      }} />
                    </td>
                  ))}
                  <td className={`${num} pt-3.5 text-gray-700`}>{euros(p.base)}</td>
                  <td className={`${num} pt-3.5`}><b className={valor ? 'text-park-700' : 'text-gray-400'}>{euros(valor)}</b></td>
                  <td className={`${num} pt-3.5 pr-4 font-semibold ${ano ? 'text-gray-900' : 'text-gray-400'}`}>{euros(ano)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-gray-200 font-bold text-gray-900 tabular-nums">
              <tr>
                <td className="pl-4 px-3 py-3" colSpan={CATEGORIAS_COMISSAO.length + 1}>{t.k_com_total}</td>
                <td className={num}>{soma(l => l.p.base)}</td>
                <td className={`${num} text-park-700`}>{soma(l => l.valor)}</td>
                <td className={`${num} pr-4`}>{soma(l => l.ano)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  )
}

/** A percentagem de uma pessoa num tipo de venda: vazio = a do plano (em cinzento); um número = só dela. Por baixo, quanto vendeu nesse tipo. Grava ao sair do campo. */
function Percentagem({ pessoa, categoria, total, aoGravar }: { pessoa: Pessoa; categoria: CategoriaComissao; total: number; aoGravar: (n: number | undefined) => Promise<boolean> }) {
  const t = useTextosBooking()
  const [valor, setValor] = useState(() => escrito(pessoa.proprias[categoria]))
  const [estado, setEstado] = useState<'' | 'a_gravar' | 'ok' | 'mal'>('')
  const doPlano = percentagensDoMes(total)[categoria]

  const gravar = async () => {
    const n = valor.trim() === '' ? undefined : Number(valor.replace(',', '.'))
    if (n !== undefined && !(n >= 0 && n <= 100)) return setEstado('mal')
    if (n === pessoa.proprias[categoria]) return setEstado('')
    setEstado('a_gravar')
    setEstado((await aoGravar(n)) ? 'ok' : '')
  }

  return (
    <div className="space-y-0.5">
      <span className="flex items-center gap-1">
        <input value={valor} onChange={e => { setValor(so(e.target.value)); setEstado('') }} onBlur={gravar} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} disabled={estado === 'a_gravar'} inputMode="decimal" placeholder={escrito(doPlano)}
          aria-label={t.k_com_perc_pessoa.replace('{c}', t.k_cat[categoria]).replace('{n}', pessoa.nome).replace('{p}', escrito(doPlano))}
          className={`${campo} ${valor ? 'border-park-500 bg-park-50' : 'border-gray-300 bg-white'} disabled:opacity-60`} />
        <span className="text-gray-600">%</span>
      </span>
      <span className="block text-xs text-gray-500 whitespace-nowrap">{euros(pessoa.bases[categoria] ?? 0)}</span>
      <span role="status" className={`block text-xs ${estado === 'mal' ? 'text-red-700' : 'text-park-700'}`}>{estado === 'a_gravar' ? t.p_a_guardar : estado === 'ok' ? t.k_guardado : estado === 'mal' ? t.k_com_mal : ''}</span>
    </div>
  )
}
