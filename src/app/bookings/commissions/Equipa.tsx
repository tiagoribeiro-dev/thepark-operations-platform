'use client'
import { useEffect, useState } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { COMISSAO_BAR, PLANO_COMISSOES, escalaoDe } from '@/lib/crm/comissoes'
import { dinheiro } from '@/lib/excel'
import BotaoExcel from '@/app/components/BotaoExcel'
import { useTextosBooking, euros } from '../textos'

type Parte = { base: number; valor: number }
type Pessoa = Parte & { id: string; nome: string; experiencias: Parte; bar: Parte; ano: number }

export const perc = (n: number) => `${String(Math.round(n * 100) / 100).replace('.', ',')}%`

/** O plano do chefe: a tabela (com a coluna em que o mês vai) e as condições. */
export function PlanoComissoes({ coluna }: { coluna?: number }) {
  const t = useTextosBooking()
  const local = useLanguage().language === 'en' ? 'en-GB' : 'pt-PT'
  const limite = (centimos: number) => `${Math.floor(centimos / 100).toLocaleString(local)} €`
  const nome = (i: number) => {
    const de = PLANO_COMISSOES[i - 1]?.ate, ate = PLANO_COMISSOES[i].ate
    return !de ? `< ${limite(ate)}` : ate === Infinity ? `≥ ${limite(de)}` : t.k_com_de_ate.replace('{a}', limite(de)).replace('{b}', limite(ate - 100))
  }
  const cor = (i: number) => (i === coluna ? 'bg-park-100 text-park-800 font-bold' : 'text-gray-900')
  const linha = (rotulo: string, valor: (i: number) => number) => (
    <tr>
      <th scope="row" className="pr-4 py-2 text-left font-medium text-gray-900 whitespace-nowrap">{rotulo}</th>
      {PLANO_COMISSOES.map((e, i) => <td key={e.ate} className={`px-3 py-2 text-center ${cor(i)}`}>{perc(valor(i))}</td>)}
    </tr>
  )
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="text-sm tabular-nums">
          <caption className="text-left font-semibold text-gray-900 pb-1">{t.k_com_plano}</caption>
          <thead className="text-xs">
            <tr>
              <th className="pr-4 py-2 text-left font-medium text-gray-600">{t.k_com_faturacao}</th>
              {PLANO_COMISSOES.map((e, i) => <th key={e.ate} aria-current={i === coluna || undefined} className={`px-3 py-2 text-center font-medium whitespace-nowrap ${cor(i)}`}>{nome(i)}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {linha(t.k_com_xp, i => PLANO_COMISSOES[i].percentagem)}
            {linha(t.k_cat.bar, () => COMISSAO_BAR)}
          </tbody>
        </table>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer font-medium text-park-700 hover:underline">{t.k_com_condicoes}</summary>
        <ul className="mt-2 pl-5 list-disc space-y-1 text-gray-600">{t.k_com_regras.map(r => <li key={r}>{r}</li>)}</ul>
      </details>
    </div>
  )
}

/** O que a equipa toda vendeu e ganhou num mês. Só admin. */
export default function Equipa({ mes, nomeMes }: { mes: string; nomeMes: (m: string) => string }) {
  const t = useTextosBooking()
  const [lida, setLida] = useState<{ total: number; pessoas: Pessoa[] } | null>(null) // total = o que o The Park faturou no mês
  const [falhou, setFalhou] = useState(false)

  useEffect(() => {
    let vale = true
    fetch(`/api/crm/comissao?mes=${mes}&equipa=1`).then(r => (r.ok ? r.json() : Promise.reject())).then(j => vale && setLida(j)).catch(() => vale && setFalhou(true))
    return () => { vale = false }
  }, [mes])

  const ano = mes.slice(0, 4)
  const pessoas = lida?.pessoas ?? []
  const soma = (f: (p: Pessoa) => number) => euros(pessoas.reduce((s, p) => s + f(p), 0))
  const th = 'px-3 py-2 font-medium text-right'
  const num = 'px-3 py-2.5 text-right whitespace-nowrap'
  const parte = (p: Parte) => (
    <td className={num}>
      <span className={`block font-semibold ${p.valor ? 'text-gray-900' : 'text-gray-400'}`}>{euros(p.valor)}</span>
      <span className="block text-xs text-gray-500">{t.k_com_de.replace('{v}', euros(p.base))}</span>
    </td>
  )

  return (
    <section className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="p-4 space-y-3 border-b border-gray-100">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-gray-900">{t.k_com_equipa.replace('{m}', nomeMes(mes))}</h2>
          {lida && <BotaoExcel nome={`${t.k_comissoes} ${mes}`} tabela={() => [
            [t.k_com_pessoa, ...[t.k_com_xp, t.k_cat.bar].flatMap(n => [`${n}: ${t.k_com_vendeu}`, `${n}: ${t.k_com_comissao}`]), t.k_com_vendeu, t.k_com_ganha.replace('{m}', nomeMes(mes)), t.k_com_ano.replace('{a}', ano)],
            ...pessoas.map(p => [p.nome, ...[p.experiencias, p.bar].flatMap(x => [dinheiro(x.base), dinheiro(x.valor)]), dinheiro(p.base), dinheiro(p.valor), dinheiro(p.ano)]),
          ]} />}
        </div>
        {lida && <p className="font-semibold text-gray-900">{t.k_com_park.replace('{v}', euros(lida.total)).replace('{m}', nomeMes(mes))}</p>}
        <PlanoComissoes coluna={lida ? escalaoDe(lida.total) : undefined} />
      </div>
      {!lida ? <p role={falhou ? 'alert' : 'status'} className={`p-6 text-center ${falhou ? 'text-red-700' : 'text-gray-500'}`}>{falhou ? t.k_com_falhou : t.a_carregar}</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs text-gray-600">
              <tr>
                <th className="pl-4 px-3 py-2 font-medium text-left">{t.k_com_pessoa}</th>
                <th className={th}>{t.k_com_xp}</th>
                <th className={th}>{t.k_cat.bar}</th>
                <th className={th}>{t.k_com_vendeu}</th>
                <th className={th}>{t.k_com_ganha.replace('{m}', nomeMes(mes))}</th>
                <th className={`${th} pr-4`}>{t.k_com_ano.replace('{a}', ano)}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 tabular-nums">
              {pessoas.map(p => (
                <tr key={p.id}>
                  <td className="pl-4 px-3 py-2.5 font-semibold text-gray-900">{p.nome}</td>
                  {parte(p.experiencias)}
                  {parte(p.bar)}
                  <td className={`${num} text-gray-700`}>{euros(p.base)}</td>
                  <td className={num}><b className={p.valor ? 'text-park-700' : 'text-gray-400'}>{euros(p.valor)}</b></td>
                  <td className={`${num} pr-4 font-semibold ${p.ano ? 'text-gray-900' : 'text-gray-400'}`}>{euros(p.ano)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-gray-200 font-bold text-gray-900 tabular-nums">
              <tr>
                <td className="pl-4 px-3 py-3">{t.k_com_total}</td>
                <td className={num}>{soma(p => p.experiencias.valor)}</td>
                <td className={num}>{soma(p => p.bar.valor)}</td>
                <td className={num}>{soma(p => p.base)}</td>
                <td className={`${num} text-park-700`}>{soma(p => p.valor)}</td>
                <td className={`${num} pr-4`}>{soma(p => p.ano)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  )
}
