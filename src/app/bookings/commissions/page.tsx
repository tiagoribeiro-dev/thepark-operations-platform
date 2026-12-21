'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { normalizarRole } from '@/lib/permissoes'
import { useLanguage } from '@/context/LanguageContext'
import { CATEGORIAS_COMISSAO, outroMes } from '@/lib/crm/comissoes'
import { ArrowPathIcon, BanknotesIcon, CalendarDaysIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, NoSymbolIcon, ShoppingBagIcon, ShoppingCartIcon } from '@heroicons/react/24/outline'
import { useTextosBooking, euros, hojeISO } from '../textos'
import { ICONE } from '../Diario'
import Caixa from '../Caixa'
import Equipa, { PlanoComissoes } from './Equipa'
import { dinheiro, percentagem } from '@/lib/excel'
import BotaoExcel from '@/app/components/BotaoExcel'

type Venda = { tipo: string; id: string; numero: string; nome: string; pagoEm: string; produtos: string; base: number; dividida?: number; parte?: 'criou' | 'fechou' }
type Mes = { mes: string; base: number; valor: number }
type Minha = Mes & { itens: Venda[]; ano: Mes[]; escalao: number; percentagens: Record<string, number> } // a linha do plano e as percentagens desse mês

const ICONES: Record<string, typeof ArrowPathIcon> = { experiencias: ICONE.experience, festas: ICONE.kids_party, teambuilding: ICONE.teambuilding, play_again: ArrowPathIcon, bar: ShoppingCartIcon, fora: NoSymbolIcon }
const perc = (n: number) => `${String(n).replace('.', ',')}%`

// Cada um vê o que ganhou no mês e no ano (nunca o dos outros); o admin vê a equipa toda e põe as percentagens de cada mês.
export default function Comissoes() {
  const t = useTextosBooking()
  const local = useLanguage().language === 'en' ? 'en-GB' : 'pt-PT'
  const admin = normalizarRole(useSession().data?.user?.role) === 'admin'
  const atual = hojeISO().slice(0, 7)
  const [mes, setMes] = useState(atual)
  const [lida, setLida] = useState<Minha | null>(null)
  const [versao, setVersao] = useState(0) // muda quando se grava uma percentagem
  const minha = lida?.mes === mes ? lida : null

  useEffect(() => {
    let vale = true
    fetch(`/api/crm/comissao?mes=${mes}`).then(r => (r.ok ? r.json() : null)).then(j => vale && setLida(j)).catch(() => {})
    return () => { vale = false }
  }, [mes, versao])

  const ano = mes.slice(0, 4)
  const nomeMes = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString(local, { month: 'long' })
  const seta = 'p-2 rounded-full hover:bg-park-50 text-park-700 disabled:opacity-30'

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-900">{t.k_comissoes}</h1>
        <div className="flex items-center bg-white border border-gray-200 rounded-full p-1">
          <button onClick={() => setMes(outroMes(mes, -1))} aria-label={t.k_mes_antes} className={seta}><ChevronLeftIcon className="h-5 w-5" /></button>
          <b aria-live="polite" className="w-44 text-center text-gray-900 capitalize">{nomeMes(mes)} {ano}</b>
          {/* O admin pode deixar já prontas as percentagens do mês que vem */}
          <button onClick={() => setMes(outroMes(mes, 1))} disabled={mes >= (admin ? outroMes(atual, 1) : atual)} aria-label={t.k_mes_depois} className={seta}><ChevronRightIcon className="h-5 w-5" /></button>
        </div>
      </div>

      {admin && <Equipa key={mes} mes={mes} nomeMes={nomeMes} aoMudar={() => setVersao(v => v + 1)} />}

      {admin && <h2 className="pt-4 text-xl font-bold text-gray-900">{t.k_com_minhas}</h2>}
      {!minha ? <p className="py-10 text-center text-gray-400">{t.a_carregar}</p> : <>
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          <Caixa nome={t.k_com_vendi_em.replace('{m}', nomeMes(mes))} valor={euros(minha.base)} icone={ShoppingBagIcon} />
          <Caixa nome={t.k_com_ganhei_em.replace('{m}', nomeMes(mes))} valor={euros(minha.valor)} icone={BanknotesIcon} />
          <Caixa nome={t.k_com_ganhei_ano.replace('{a}', ano)} valor={euros(minha.ano.reduce((s, m) => s + m.valor, 0))} icone={CalendarDaysIcon} />
        </div>
        <div className="grid lg:grid-cols-5 gap-4 items-start">
          <section className="lg:col-span-3 bg-white rounded-2xl shadow-sm border border-gray-100">
            <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-b border-gray-100">
              <h2 className="font-semibold text-gray-900">{t.k_com_vendas_de.replace('{m}', nomeMes(mes))}</h2>
              <BotaoExcel nome={`${t.k_com_vendas_de.replace('{m}', nomeMes(mes))} ${ano}`} tabela={() => [
                [t.col_data, t.col_numero, t.col_cliente, t.col_tipo, t.p_titulo, t.k_com_vendi, '%', t.k_com_ganhei],
                ...minha.itens.map(v => {
                  const p = minha.percentagens[v.tipo] ?? 0
                  return [v.pagoEm, v.numero, v.nome, t.k_cat[v.tipo], v.produtos + (v.parte ? ` (${t.k_parte[v.parte]})` : '') + (v.dividida ? ` (${t.k_a_dividir.replace('{n}', String(v.dividida))})` : ''), dinheiro(v.base), percentagem(p), dinheiro(Math.round((v.base * p) / 100))]
                }),
              ]} />
            </div>
            <div className="divide-y divide-gray-100">
              {[...CATEGORIAS_COMISSAO, 'fora'].filter(tipo => tipo !== 'fora' || minha.itens.some(x => x.tipo === 'fora')).map(tipo => (
                <Tipo key={`${mes}-${tipo}`} tipo={tipo} vendas={minha.itens.filter(x => x.tipo === tipo)} percentagem={minha.percentagens[tipo] ?? 0} />
              ))}
            </div>
          </section>
          <section className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <h2 className="p-4 font-semibold text-gray-900 border-b border-gray-100">{t.k_com_meses.replace('{a}', ano)}</h2>
            <table className="w-full text-sm">
              <thead className="text-xs text-gray-500">
                <tr><th className="px-4 py-2 text-left font-medium">{t.k_mes}</th><th className="px-2 py-2 text-right font-medium">{t.k_com_vendi}</th><th className="px-4 py-2 text-right font-medium">{t.k_com_ganhei}</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100 tabular-nums">
                {minha.ano.filter(m => m.mes <= atual).map(m => (
                  <tr key={m.mes} className={m.mes === mes ? 'bg-park-50' : ''}>
                    <td className="px-4 py-1.5"><button onClick={() => setMes(m.mes)} className="capitalize text-park-700 font-medium hover:underline">{nomeMes(m.mes)}</button></td>
                    <td className="px-2 py-1.5 text-right text-gray-600">{euros(m.base)}</td>
                    <td className="px-4 py-1.5 text-right font-semibold text-gray-900">{euros(m.valor)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-gray-200 font-bold text-gray-900 tabular-nums">
                <tr><td className="px-4 py-2">{t.k_com_total}</td><td className="px-2 py-2 text-right">{euros(minha.ano.reduce((s, m) => s + m.base, 0))}</td><td className="px-4 py-2 text-right text-park-700">{euros(minha.ano.reduce((s, m) => s + m.valor, 0))}</td></tr>
              </tfoot>
            </table>
          </section>
        </div>
        {!admin && <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4"><PlanoComissoes linha={minha.escalao} /></section>}
      </>}
    </div>
  )
}

/** Um tipo de venda (ex. Team Buildings, Bar): carrega-se e abre a lista do que se vendeu. */
function Tipo({ tipo, vendas, percentagem }: { tipo: string; vendas: Venda[]; percentagem: number }) {
  const t = useTextosBooking()
  const ganho = (base: number) => euros(Math.round((base * percentagem) / 100))
  const base = vendas.reduce((s, x) => s + x.base, 0)
  const Icone = ICONES[tipo]
  const cabeca = (
    <>
      <span className="h-10 w-10 shrink-0 rounded-xl flex items-center justify-center text-park-600 bg-park-100"><Icone className="h-5 w-5" /></span>
      <span className="mr-auto min-w-0">
        <span className="block font-semibold text-gray-900">{t.k_cat[tipo]}</span>
        <span className="block text-xs text-gray-500">{vendas.length === 1 ? t.k_venda_1 : t.k_vendas_n.replace('{n}', String(vendas.length))} · {perc(percentagem)}</span>
      </span>
      <span className="text-right">
        <span className="block font-bold text-park-700">{ganho(base)}</span>
        <span className="block text-xs text-gray-500">{t.k_sem_iva.replace('{v}', euros(base))}</span>
      </span>
    </>
  )
  if (!vendas.length) return <div className="flex items-center gap-3 p-4 pr-12 opacity-50">{cabeca}</div>
  return (
    <details className="group">
      <summary className="flex items-center gap-3 p-4 cursor-pointer list-none hover:bg-park-50">
        {cabeca}
        <ChevronDownIcon className="h-5 w-5 shrink-0 text-gray-400 group-open:rotate-180" />
      </summary>
      <ul className="pb-3 px-4 sm:pl-[4.25rem] text-sm divide-y divide-gray-100">
        {vendas.map(v => (
          <li key={`${v.id} ${v.parte ?? ''}`}>
            <Link href={`/bookings/${v.id}`} className="flex gap-3 py-2 pr-8 hover:bg-park-50 rounded-lg">
              <span className="w-12 shrink-0 text-gray-500">{v.pagoEm.slice(8)}/{v.pagoEm.slice(5, 7)}</span>
              <span className="flex-1 min-w-0">
                <span className="block font-medium text-gray-900">{v.nome} <span className="text-xs font-normal text-gray-400">{v.numero}</span></span>
                <span className="block text-gray-500">{v.produtos}{v.parte && <b className="font-semibold text-park-700"> · {t.k_parte[v.parte]}</b>}{v.dividida && <b className="font-semibold text-park-700"> · {t.k_a_dividir.replace('{n}', String(v.dividida))}</b>}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block font-semibold text-gray-900">{ganho(v.base)}</span>
                <span className="block text-xs text-gray-500">{t.k_sem_iva.replace('{v}', euros(v.base))}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </details>
  )
}
