'use client'
import { useEffect, useState } from 'react'
import { XMarkIcon } from '@heroicons/react/24/outline'
import { outroMes } from '@/lib/crm/comissoes'
import { comissao } from '@/lib/crm/precos'
import { useTextosBooking, euros, paraCentimos } from '../textos'

type Escalao = { de: number; percentagem: number }
type Pessoa = { id: string; nome: string; escaloes: Escalao[]; anteriores: Escalao[]; base: number; outrosMeses: number }

const campo = 'px-2 py-1.5 text-right border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-park-500'
const escrito = (n: number) => String(n).replace('.', ',')
const numero = (v: string) => Number(v.replace(',', '.'))
const so = (v: string) => v.replace(/[^\d.,]/g, '')

/** A equipa toda num mês: escreve-se a percentagem à frente de cada pessoa e vê-se logo quanto ganha. Só admin. */
export default function Equipa({ mes, nomeMes, aoMudar }: { mes: string; nomeMes: (m: string) => string; aoMudar: () => void }) {
  const t = useTextosBooking()
  const [pessoas, setPessoas] = useState<Pessoa[] | null>(null)
  const [erro, setErro] = useState('')
  const [copias, setCopias] = useState(0) // muda quando se copiam as do mês anterior, para os campos se encherem

  useEffect(() => {
    let vale = true
    fetch(`/api/crm/comissao?mes=${mes}&equipa=1`).then(r => (r.ok ? r.json() : Promise.reject())).then(j => vale && setPessoas(j)).catch(() => vale && setErro(t.erro))
    return () => { vale = false }
  }, [mes]) // eslint-disable-line react-hooks/exhaustive-deps

  const gravar = async (p: Pessoa, escaloes: Escalao[]) => {
    setErro('')
    const r = await fetch('/api/crm/comissao', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id, mes, escaloes }) }).catch(() => null)
    if (!r?.ok) return setErro(`${p.nome}: ${t.erro}`), false
    setPessoas(l => l!.map(x => (x.id === p.id ? { ...x, escaloes } : x)))
    aoMudar()
    return true
  }

  const porCopiar = (pessoas ?? []).filter(p => !p.escaloes.length && p.anteriores.length)
  const copiar = async () => {
    await Promise.all(porCopiar.map(p => gravar(p, p.anteriores)))
    setCopias(n => n + 1)
  }

  const ano = mes.slice(0, 4)
  const linhas = (pessoas ?? []).map(p => {
    const c = comissao(p.base, p.escaloes)
    return { p, ...c, ano: p.outrosMeses + c.valor }
  })
  const soma = (f: (l: (typeof linhas)[number]) => number) => euros(linhas.reduce((s, l) => s + f(l), 0))
  const th = 'px-3 py-2 font-medium'
  const num = 'px-3 py-2.5 text-right whitespace-nowrap'

  return (
    <section className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="p-4 space-y-2 border-b border-gray-100">
        <h2 className="text-lg font-bold text-gray-900">{t.k_com_equipa.replace('{m}', nomeMes(mes))}</h2>
        <p className="text-gray-600">{t.k_com_como.replace('{m}', nomeMes(mes))}</p>
        <p className="text-sm text-gray-500">{t.k_com_exemplo}</p>
        {porCopiar.length > 0 && (
          <button onClick={copiar} className="px-4 py-2 text-sm font-semibold bg-park-600 text-white rounded-lg hover:bg-park-700">{t.k_com_copiar.replace('{m}', nomeMes(outroMes(mes, -1)))}</button>
        )}
        {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
      </div>
      {!pessoas ? !erro && <p className="p-6 text-center text-gray-400">{t.a_carregar}</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs text-gray-600">
              <tr>
                <th className={`${th} text-left pl-4`}>{t.k_com_pessoa}</th>
                <th className={`${th} text-left`}>{t.k_com_perc}</th>
                <th className={`${th} text-right`}>{t.k_com_vendeu}</th>
                <th className={`${th} text-right`}>{t.k_com_ganha.replace('{m}', nomeMes(mes))}</th>
                <th className={`${th} text-right pr-4`}>{t.k_com_ano.replace('{a}', ano)}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 tabular-nums">
              {linhas.map(({ p, percentagem, valor, ano }) => (
                <tr key={p.id} className="align-top">
                  <td className="pl-4 px-3 py-3.5 font-semibold text-gray-900">{p.nome}</td>
                  <td className="px-3 py-2"><Percentagens key={copias} pessoa={p} aoGravar={e => gravar(p, e)} /></td>
                  <td className={`${num} pt-3.5 text-gray-700`}>{euros(p.base)}</td>
                  <td className={`${num} pt-3.5`}>
                    <b className={valor ? 'text-park-700' : 'text-gray-400'}>{euros(valor)}</b>
                    {p.escaloes.length > 1 && percentagem > 0 && <span className="block text-xs text-gray-500">{t.k_com_esta_em.replace('{p}', escrito(percentagem))}</span>}
                  </td>
                  <td className={`${num} pt-3.5 pr-4 font-semibold ${ano ? 'text-gray-900' : 'text-gray-400'}`}>{euros(ano)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-gray-200 font-bold text-gray-900 tabular-nums">
              <tr>
                <td className="pl-4 px-3 py-3" colSpan={2}>{t.k_com_total}</td>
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

/** A percentagem de uma pessoa e, se quiserem, metas ("se vender 1000 € ou mais, passa a 3%"). Grava ao sair do campo. */
function Percentagens({ pessoa, aoGravar }: { pessoa: Pessoa; aoGravar: (e: Escalao[]) => Promise<boolean> }) {
  const t = useTextosBooking()
  const [base, setBase] = useState(() => { const e = pessoa.escaloes.find(x => x.de === 0); return e ? escrito(e.percentagem) : '' })
  const [metas, setMetas] = useState(() => pessoa.escaloes.filter(x => x.de > 0).map(x => ({ de: escrito(x.de / 100), percentagem: escrito(x.percentagem) })))
  const [estado, setEstado] = useState<'' | 'ok' | 'mal'>('')

  const gravar = async (b = base, m = metas) => {
    const escaloes = [{ de: 0, percentagem: numero(b) }, ...m.map(x => ({ de: paraCentimos(x.de), percentagem: numero(x.percentagem) })).filter(x => x.de > 0)]
      .filter(x => x.percentagem !== 0).sort((x, y) => x.de - y.de) // vazio ou 0 = sem percentagem
    if (escaloes.some(x => !(x.percentagem > 0 && x.percentagem <= 100))) return setEstado('mal')
    if (JSON.stringify(escaloes) === JSON.stringify(pessoa.escaloes.map(x => ({ de: x.de, percentagem: x.percentagem })))) return setEstado('')
    setEstado((await aoGravar(escaloes)) ? 'ok' : '')
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-2">
          <input value={base} onChange={e => { setBase(so(e.target.value)); setEstado('') }} onBlur={() => gravar()} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} inputMode="decimal" placeholder="0" aria-label={t.k_com_perc_pessoa.replace('{n}', pessoa.nome)} className={`${campo} w-20 text-base font-semibold`} />
          <span className="text-base text-gray-600">%</span>
        </span>
        <button onClick={() => setMetas([...metas, { de: '', percentagem: '' }])} className="text-xs text-park-700 hover:underline">+ {t.k_com_meta}</button>
        <span role="status" className={`text-xs ${estado === 'mal' ? 'text-red-700' : 'text-park-700'}`}>{estado === 'ok' ? t.k_guardado : estado === 'mal' ? t.k_com_mal : ''}</span>
      </div>
      {metas.map((m, i) => {
        const mudar = (n: Partial<typeof m>) => { setMetas(metas.map((x, j) => (j === i ? { ...x, ...n } : x))); setEstado('') }
        return (
          <div key={i} className="flex flex-wrap items-center gap-1.5 text-gray-600">
            {t.k_com_se}
            <input value={m.de} onChange={e => mudar({ de: so(e.target.value) })} onBlur={() => gravar()} inputMode="decimal" placeholder="1000" aria-label={`${t.k_com_se} €`} className={`${campo} w-20`} />
            {t.k_com_passa}
            <input value={m.percentagem} onChange={e => mudar({ percentagem: so(e.target.value) })} onBlur={() => gravar()} inputMode="decimal" placeholder="0" aria-label={`${t.k_com_passa} %`} className={`${campo} w-16`} /> %
            <button onClick={() => { const resto = metas.filter((_, j) => j !== i); setMetas(resto); gravar(base, resto) }} aria-label={t.tirar} title={t.tirar} className="p-1 text-gray-400 hover:text-red-600"><XMarkIcon className="h-4 w-4" /></button>
          </div>
        )
      })}
    </div>
  )
}
