'use client'
import Image from 'next/image'
import Link from 'next/link'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { ArrowTrendingDownIcon, ArrowTrendingUpIcon, BanknotesIcon, ChartBarIcon, ExclamationTriangleIcon, ReceiptPercentIcon, ShoppingBagIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import type { DadosFinancas } from '@/app/api/crm/financas/route'
import { variacao, type Sinal } from '@/lib/crm/financas'
import { diasEntre } from '@/lib/crm/estatisticas'
import { A_LER_FILTROS, useFiltroGuardado } from '@/lib/crm/filtrosGuardados'
import BotaoSair from '@/app/components/BotaoSair'
import LanguageSwitcher from '@/app/components/LanguageSwitcher'
import Voltar from '@/app/components/Voltar'
import { dataPT, euros, hojeISO, useTextosBooking } from '@/app/bookings/textos'
import { nomeMes } from '@/app/crm/dashboards/PainelLeads'
import { Barras, Cartao, Colunas, Numero, Tabela, num, pct } from '@/app/crm/Graficos'
import { usePeriodo } from '@/app/crm/Periodo'
import { useTextosDados } from '@/app/crm/textosDados'
import Despesas from './Despesas'
import { useTextosFinancas } from './textos'

const ABAS = ['resumo', 'vendas', 'iva', 'despesas'] as const
type Aba = (typeof ABAS)[number]
type Passo = 'dia' | 'semana' | 'mes'
const ICONES = { resumo: ChartBarIcon, vendas: ShoppingBagIcon, iva: ReceiptPercentIcon, despesas: BanknotesIcon }
const redondo = (n: number) => (n / 100).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const mesEAno = (mes: string, lingua: string) => `${nomeMes(mes, 1, lingua).split(' ')[0]} ${mes.slice(0, 4)}`

/** Quanto mudou, a verde se é bom e a vermelho se é mau */
function Mudou({ agora, antes, subirEBom = true }: { agora: number; antes: number; subirEBom?: boolean }) {
  const v = variacao(agora, antes)
  if (v === null) return <span className="text-gray-400">—</span>
  if (Math.abs(v) < 0.005) return <span className="text-gray-600">=</span>
  return <span className={`font-medium ${v > 0 === subirEBom ? 'text-green-700' : 'text-red-700'}`}>{v > 0 ? '▲' : '▼'} {pct(Math.abs(v))}</span>
}

// Gestão Financeira: o que se vendeu, o IVA, o que se gastou e o que sobra. Só admins.
export default function FinanceiraPage() {
  const t = useTextosFinancas()
  const td = useTextosDados()
  const [{ aba, passo }, mudar, lidos] = useFiltroGuardado<{ aba: Aba; passo: Passo }>('financeira', { aba: 'resumo', passo: 'dia' })
  const { de, ate, camposPeriodo, pronto } = usePeriodo('financeira_periodo', 'mes')
  const [d, setD] = useState<DadosFinancas | null>(null)
  const [estado, setEstado] = useState<'a_ler' | 'ok' | 'erro'>('a_ler')
  const [cloudware, setCloudware] = useState<'a_ler' | 'ok' | 'erro'>('a_ler')
  const [vez, setVez] = useState(0) // sobe quando há dados novos para ler
  const reler = useCallback(() => setVez(v => v + 1), [])

  useEffect(() => {
    if (!pronto) return
    let atual = true
    setEstado('a_ler')
    fetch(`/api/crm/financas?de=${de}&ate=${ate}`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(j => { if (atual) { setD(j); setEstado('ok') } })
      .catch(() => { if (atual) setEstado('erro') })
    return () => { atual = false }
  }, [de, ate, pronto, vez])
  // Mostra-se logo o que está guardado e, por trás, vão-se buscar as faturas novas ao Cloudware
  useEffect(() => {
    fetch('/api/crm/financas', { method: 'POST' }).then(r => (r.ok ? r.json() : Promise.reject())).then(j => { setCloudware('ok'); if (j.novas) reler() }).catch(() => setCloudware('erro'))
  }, [reler])

  const abrir = (a: Aba) => { mudar({ aba: a }); window.scrollTo(0, 0) }
  const encher = (texto: string, dias: string[]) => dias.reduce((s, dia, i) => s.replace(`{${'abcdef'[i]}}`, dataPT(dia)), texto)

  return (
    <div className="min-h-screen bg-gray-100 font-sans">
      <header className="sticky top-0 z-40 bg-gradient-to-r from-park-700 via-park-600 to-park-500 text-white shadow-md print:hidden">
        <div className="max-w-[1600px] mx-auto flex items-center gap-1.5 sm:gap-3 px-3 sm:px-4 py-3">
          <Voltar className="p-1 text-white/80 hover:text-white" />
          <Link href="/portal" title="Portal" className="shrink-0">
            <Image src="/the-park-logo.png" alt="The Park" width={36} height={36} className="h-9 w-9 rounded-full ring-2 ring-white/40" />
          </Link>
          <div className="leading-tight mr-auto min-w-0">
            <h1 className="text-lg font-bold tracking-tight truncate">{t.titulo}</h1>
            <p className="text-xs text-white/80 hidden sm:block">{t.subtitulo}</p>
          </div>
          <BotaoSair className="border border-white/60 hover:bg-white/10" />
          <LanguageSwitcher />
        </div>
        <nav aria-label={t.titulo} className={`max-w-[1600px] mx-auto flex gap-1 -mb-px px-3 sm:px-4 overflow-x-auto ${lidos ? '' : A_LER_FILTROS}`}>
          {ABAS.map(a => {
            const Icone = ICONES[a]
            return (
              <button key={a} type="button" onClick={() => abrir(a)} aria-current={aba === a ? 'page' : undefined}
                className={`flex items-center gap-1.5 px-3 sm:px-4 py-2 text-sm rounded-t-xl whitespace-nowrap transition ${aba === a ? 'bg-gray-100 text-park-800 font-semibold' : 'text-white/85 hover:bg-white/10'}`}>
                <Icone className="h-4 w-4" />{t.abas[a]}
              </button>
            )
          })}
        </nav>
      </header>

      <main className="p-3 sm:p-4 max-w-[1600px] mx-auto space-y-4">
        <div className="bg-white rounded-lg border border-gray-200 p-4 flex flex-wrap items-end gap-x-4 gap-y-3">
          {camposPeriodo}
          <div className="w-full text-xs text-gray-600 space-y-0.5">
            {d && <p>{encher(t.comparar, [d.atual.de, d.atual.ate, d.antes.de, d.antes.ate, d.homologo.de, d.homologo.ate])}</p>}
            {d && !(d.antes.comparavel.tipos && d.homologo.comparavel.tipos) && <p className="text-amber-900">{t.sem_2025}</p>}
            <p role="status" className={cloudware === 'erro' ? 'text-red-700' : ''}>
              {cloudware === 'erro' ? t.sem_cloudware : cloudware === 'a_ler' ? t.a_atualizar
                : d?.vistaEm && t.lido.replace('{d}', new Date(d.vistaEm).toLocaleString('pt-PT', { timeZone: 'Europe/Lisbon', dateStyle: 'short', timeStyle: 'short' }))}
            </p>
          </div>
        </div>

        {estado === 'erro' ? <p role="alert" className="py-16 text-center text-red-700">{td.erro}</p>
          : !d ? <p className="py-16 text-center text-gray-500">{td.a_carregar}</p>
          : (
            <div className={`space-y-4 transition-opacity ${estado === 'a_ler' ? 'opacity-60' : ''}`}>
              {aba === 'resumo' && <Resumo d={d} abrirDespesas={() => abrir('despesas')} />}
              {aba === 'vendas' && <Vendas d={d} passo={passo} mudarPasso={p => mudar({ passo: p })} />}
              {aba === 'iva' && <Iva d={d} />}
              {aba === 'despesas' && <Despesas d={d} reler={reler} />}
              <Cartao titulo={t.contas_titulo} nota={t.contas_nota}>
                <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3 text-sm">
                  {t.contas.map(([o, como]) => <div key={o}><dt className="font-semibold text-gray-900">{o}</dt><dd className="text-gray-700">{como}</dd></div>)}
                </dl>
              </Cartao>
            </div>
          )}
      </main>
    </div>
  )
}

function Resumo({ d, abrirDespesas }: { d: DadosFinancas; abrirDespesas: () => void }) {
  const t = useTextosFinancas()
  const tb = useTextosBooking()
  const { language } = useLanguage()
  const { atual, antes } = d
  const faltam = d.sinais.find((s): s is Extract<Sinal, { que: 'faltam' }> => s.que === 'faltam')
  const nomes = faltam?.categorias.map(c => t.custos[c].toLowerCase()).join('; ') ?? ''

  const frase = (s: Sinal): string => {
    if (s.que === 'prejuizo') return t.s_prejuizo.replace('{v}', euros(s.valor))
    if (s.que === 'receber') return (s.n === 1 ? t.s_receber_1 : t.s_receber).replace('{n}', num(s.n)).replace('{v}', euros(s.valor))
    if (s.que === 'faltam') return t.s_faltam.replace('{c}', nomes)
    if (s.que === 'sem_horas') return t.s_sem_horas
    const valor = s.que === 'equipa' ? pct : s.que === 'reservas' ? num : redondo
    const nome = s.que === 'grupo' || s.que === 'depende' ? t.grupos[s.grupo] : s.que === 'reservas' ? tb.tipos[s.tipo] : ''
    const modelo = s.que === 'grupo' && s.antes <= 0 ? t.s_novo : s.que === 'depende' ? t.s_depende : t[`s_${s.que}` as const][s.tom]
    return modelo.replace('{g}', nome).replace('{d}', redondo(Math.abs(s.agora - s.antes)))
      .replace('{p}', pct(Math.abs(variacao(s.agora, s.antes) ?? 0))).replace('{a}', valor(s.agora)).replace('{b}', valor(s.antes))
  }
  const quadros = [
    { tom: 'bom', Icone: ArrowTrendingUpIcon, cor: 'border-green-200 bg-green-50', titulo: 'text-green-800', vazio: t.nada_bom },
    { tom: 'mau', Icone: ArrowTrendingDownIcon, cor: 'border-red-200 bg-red-50', titulo: 'text-red-800', vazio: t.nada_mau },
    { tom: 'atencao', Icone: ExclamationTriangleIcon, cor: 'border-amber-200 bg-amber-50', titulo: 'text-amber-900', vazio: t.nada_atencao },
  ] as const
  const cem = [...atual.custos.map(c => ({ nome: t.custos[c.custo], valor: c.valor })), { nome: t.cem_sobra, valor: Math.max(0, atual.sobra) }]
    .filter(x => x.valor > 0).map(x => ({ ...x, valor: atual.liquido > 0 ? (x.valor / atual.liquido) * 10_000 : 0 }))

  return (
    <>
      <section className="rounded-lg bg-gradient-to-br from-park-800 to-park-600 text-white p-5">
        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {([[t.vendas, t.vendas_nota, atual.liquido, antes.comparavel.total && antes.liquido], [t.despesas, t.despesas_nota, atual.gasto, antes.minutos > 0 && antes.gasto], [atual.sobra < 0 ? t.falta : t.sobra, t.sobra_nota, atual.sobra, antes.comparavel.total && antes.minutos > 0 && antes.sobra]] as const).map(([titulo, nota, valor, b], i) => (
            <div key={titulo} className={i ? 'sm:border-l sm:border-white/25 sm:pl-4' : ''}>
              <dt className="text-sm text-white/90">{titulo}</dt>
              <dd>
                <span className="block text-3xl xl:text-4xl font-extrabold tracking-tight tabular-nums">{euros(Math.abs(valor))}</span>
                <span className="block text-xs text-white/90 mt-1">{nota}</span>
                {b !== false && <span className="block text-xs text-white/90">{t.anterior}: {euros(b)}</span>}
              </dd>
            </div>
          ))}
        </dl>
        {faltam && (
          <p className="mt-4 rounded-md bg-white/10 px-3 py-2 text-sm">{t.sobra_faltam.replace('{c}', nomes)}{' '}
            <button type="button" onClick={abrirDespesas} className="font-semibold underline">{t.escrever}</button></p>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {quadros.map(({ tom, Icone, cor, titulo, vazio }) => {
          const lista = d.sinais.filter(s => s.tom === tom)
          return (
            <section key={tom} className={`rounded-lg border p-4 ${cor}`}>
              <h2 className={`flex items-center gap-2 font-semibold ${titulo}`}><Icone className="h-5 w-5" />{t[tom]}</h2>
              {lista.length ? <ul className="mt-3 space-y-2 text-sm text-gray-900 list-disc pl-5">{lista.map((s, i) => <li key={i}>{frase(s)}</li>)}</ul>
                : <p className="mt-3 text-sm text-gray-700">{tom !== 'atencao' && !antes.comparavel.tipos ? t.sem_comparar : vazio}</p>}
            </section>
          )
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Cartao titulo={t.cem} nota={t.cem_nota}><Barras formato={euros} dados={cem} /></Cartao>
        <Cartao titulo={t.meses} nota={t.meses_nota}>
          <Colunas series={[t.vendas, t.despesas]} formato={redondo} dados={d.meses.map((m, i) => ({ nome: nomeMes(m.mes, i, language), valores: [Math.max(0, m.liquido), m.gasto] }))} />
        </Cartao>
      </div>
      <Cartao titulo={t.meses_numeros} nota={t.meses_nota}>
        <Tabela
          excel="financeira-meses"
          cabecas={[t.c_mes, t.vendas, t.custos.horas, t.custos.comissoes, t.custos.anuncios, t.custos.outras, t.despesas, t.sobra]}
          linhas={d.meses.map(m => {
            const [horas, comissoes, anuncios] = m.custos.map(c => c.valor)
            return [mesEAno(m.mes, language), ...[m.liquido, horas, comissoes, anuncios, m.gasto - horas - comissoes - anuncios, m.gasto].map(euros), <Sobra key="s" v={m.sobra} />]
          })}
        />
      </Cartao>
    </>
  )
}

const Sobra = ({ v }: { v: number }): ReactNode => <span className={`font-semibold ${v < 0 ? 'text-red-700' : 'text-green-700'}`}>{euros(v)}</span>

function Vendas({ d, passo, mudarPasso }: { d: DadosFinancas; passo: Passo; mudarPasso: (p: Passo) => void }) {
  const t = useTextosFinancas()
  const tb = useTextosBooking()
  const { language } = useLanguage()
  const { atual, antes, homologo } = d
  const comAntes = antes.comparavel.tipos, comAno = homologo.comparavel.tipos
  const totalAntes = antes.comparavel.total ? antes.liquido : 0, totalAno = homologo.comparavel.total ? homologo.liquido : 0
  const ou = (tem: boolean, v: string) => (tem ? v : '—')
  const dias = diasEntre(atual.de, atual.ate)
  // Com muitas colunas não se lê nada: em períodos grandes o mais pequeno que se mostra é a semana ou o mês
  const possiveis = (['dia', 'semana', 'mes'] as const).filter(p => d.tempo[p].length <= 62)
  const p = possiveis.includes(passo) ? passo : possiveis[0] ?? 'mes'
  const nome = (inicio: string) => (p === 'mes' ? mesEAno(inicio, language) : `${inicio.slice(8)}/${inicio.slice(5, 7)}`)
  const grupos = atual.grupos.map((g, i) => ({ ...g, antes: comAntes ? antes.grupos[i].liquido : 0, homologo: comAno ? homologo.grupos[i].liquido : 0 })).filter(g => g.liquido || g.antes || g.homologo).sort((a, b) => b.liquido - a.liquido)
  const tipos = atual.reservas.filter(r => d.meses.some(m => m.reservas.some(x => x.tipo === r.tipo && x.n))).sort((a, b) => b.valor - a.valor)
  const quantas = (l: typeof atual.reservas, tipo: string) => l.find(r => r.tipo === tipo)?.n ?? 0
  const hoje = hojeISO()

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Numero titulo={t.faturado_com} valor={euros(atual.bruto)} n={atual.bruto} antes={totalAntes && antes.bruto} />
        <Numero titulo={t.faturado_sem} valor={euros(atual.liquido)} n={atual.liquido} antes={totalAntes} nota={`${t.ano_passado}: ${ou(totalAno > 0, euros(totalAno))}`} />
        <Numero titulo={t.por_dia} valor={euros(Math.round(atual.liquido / dias))} nota={t.por_dia_nota} />
      </div>

      <Cartao titulo={t.ao_longo} nota={t.ao_longo_nota}>
        <div role="group" aria-label={t.ao_longo} className="mb-3 inline-flex rounded-md border border-gray-300 overflow-hidden text-sm">
          {possiveis.map(x => (
            <button key={x} type="button" aria-pressed={p === x} onClick={() => mudarPasso(x)}
              className={`px-3 py-1.5 whitespace-nowrap ${p === x ? 'bg-park-600 text-white font-semibold' : 'bg-white text-gray-700 hover:bg-gray-50'}`}>{t.passos[x]}</button>
          ))}
        </div>
        <Colunas series={[t.com_iva]} formato={euros} dados={d.tempo[p].map(x => ({ nome: nome(x.inicio), valores: [Math.max(0, x.bruto)] }))} />
      </Cartao>

      <Cartao titulo={t.o_que} nota={t.o_que_nota}>
        <Tabela
          excel="financeira-vendas"
          cabecas={[t.c_tipo, `${t.vendas} ${t.com_iva}`, `${t.vendas} ${t.sem_iva}`, t.c_parte, t.anterior, t.mudou, t.ano_passado, t.mudou]}
          linhas={grupos.map(g => [t.grupos[g.grupo], euros(g.bruto), euros(g.liquido), pct(atual.liquido > 0 ? g.liquido / atual.liquido : null), ou(comAntes, euros(g.antes)), <Mudou key="a" agora={g.liquido} antes={g.antes} />, ou(comAno, euros(g.homologo)), <Mudou key="h" agora={g.liquido} antes={g.homologo} />])}
          total={[t.total, euros(atual.bruto), euros(atual.liquido), '100%', ou(totalAntes > 0, euros(totalAntes)), <Mudou key="a" agora={atual.liquido} antes={totalAntes} />, ou(totalAno > 0, euros(totalAno)), <Mudou key="h" agora={atual.liquido} antes={totalAno} />]}
        />
      </Cartao>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Cartao titulo={t.realizadas} nota={t.realizadas_nota}>
          <Tabela
            excel="financeira-reservas"
            cabecas={[t.c_tipo, t.c_quantas, t.anterior, t.mudou, t.ano_passado, t.c_pessoas, t.c_media]}
            linhas={tipos.map(r => [tb.tipos[r.tipo] ?? r.tipo, num(r.n), ou(comAntes, num(quantas(antes.reservas, r.tipo))), <Mudou key="m" agora={r.n} antes={comAntes ? quantas(antes.reservas, r.tipo) : 0} />, ou(comAno, num(quantas(homologo.reservas, r.tipo))), num(r.pessoas), r.media === null ? '—' : euros(Math.round(r.media))])}
          />
        </Cartao>
        <Cartao titulo={t.por_mes} nota={t.por_mes_nota}>
          <Tabela excel="financeira-reservas-mes" cabecas={[t.c_mes, ...tipos.map(r => tb.tipos[r.tipo] ?? r.tipo)]} linhas={d.meses.map(m => [mesEAno(m.mes, language), ...tipos.map(r => num(quantas(m.reservas, r.tipo)))])} />
        </Cartao>
        <Cartao titulo={t.produtos}>
          <Tabela excel="financeira-produtos" cabecas={[t.c_produto, t.c_qtd, `${t.vendas} ${t.sem_iva}`]} linhas={d.produtos.map(x => [x.titulo, num(x.qtd), euros(x.liquido)])} />
        </Cartao>
        <Cartao titulo={t.receber} nota={t.receber_nota}>
          {d.porReceber.length === 0 ? <p className="text-sm text-gray-600">{t.nada_receber}</p> : (
            <Tabela
              excel="financeira-por-receber"
              cabecas={[t.c_fatura, t.c_dia, t.c_vence, t.c_valor]}
              linhas={d.porReceber.map(f => [f.numero, dataPT(f.dia), <span key="v" className={f.vence && f.vence < hoje ? 'text-red-700' : ''}>{dataPT(f.vence) || '—'}{f.vence && f.vence < hoje ? ` (${t.fora_prazo})` : ''}</span>, euros(f.valor)])}
              total={[t.total, '', '', euros(d.porReceber.reduce((s, f) => s + f.valor, 0))]}
            />
          )}
        </Cartao>
      </div>
    </>
  )
}

function Iva({ d }: { d: DadosFinancas }) {
  const t = useTextosFinancas()
  const { language } = useLanguage()
  const { atual } = d
  const diferenca = atual.cobrado - atual.descontar
  const taxas = Array.from(new Set(d.meses.flatMap(m => m.taxas.filter(x => x.iva || [6, 13, 23].includes(x.taxa)).map(x => x.taxa)))).sort((a, b) => a - b)
  type Mes = DadosFinancas['meses'][number]
  const linha = (nome: string, meses: Mes[]) => {
    const soma = (f: (m: Mes) => number) => meses.reduce((s, m) => s + f(m), 0)
    return [nome, euros(soma(m => m.liquido)), ...taxas.map(x => euros(soma(m => m.taxas.find(y => y.taxa === x)?.iva ?? 0))), euros(soma(m => m.cobrado)), euros(soma(m => m.descontar)), euros(soma(m => m.cobrado - m.descontar))]
  }
  const trimestres = new Map<string, Mes[]>()
  for (const m of d.meses) {
    const k = `${m.mes.slice(0, 4)}-${Math.ceil(Number(m.mes.slice(5)) / 3)}`
    trimestres.set(k, [...(trimestres.get(k) ?? []), m])
  }
  // O primeiro trimestre pode vir cortado pelos 12 meses: só entra se estiver inteiro. O último vai até hoje.
  const inteiros = Array.from(trimestres).filter(([, m], i, l) => m.length === 3 || i === l.length - 1)
  const cabecas = [t.c_base, ...taxas.map(x => `${x}%`), t.c_iva, t.c_desc, t.c_dif]

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Numero titulo={t.iva_cobrado} valor={euros(atual.cobrado)} nota={t.iva_cobrado_nota} />
        <Numero titulo={t.iva_descontar} valor={euros(atual.descontar)} nota={t.iva_descontar_nota} />
        <Numero titulo={diferenca < 0 ? t.iva_receber : t.iva_entregar} valor={euros(Math.abs(diferenca))} nota={t.iva_entregar_nota} />
      </div>
      <p className="rounded-lg border border-amber-200 bg-amber-50 text-amber-900 px-4 py-3 text-sm">{t.iva_aviso}</p>
      <Cartao titulo={t.iva_taxas} nota={atual.taxas.find(x => x.taxa === 6)?.base ? undefined : t.iva_seis}>
        <Tabela
          excel="financeira-iva"
          cabecas={[t.c_taxa, t.c_base, t.c_iva, t.c_desc, t.c_dif]}
          linhas={atual.taxas.map(x => [`${x.taxa}%`, euros(x.base), euros(x.iva), euros(x.descontar), euros(x.iva - x.descontar)])}
          total={[t.total, euros(atual.taxas.reduce((s, x) => s + x.base, 0)), euros(atual.cobrado), euros(atual.descontar), euros(diferenca)]}
        />
      </Cartao>
      <Cartao titulo={t.iva_trimestres} nota={t.iva_meses_nota}>
        <Tabela excel="financeira-iva-trimestres" cabecas={[t.c_trimestre, ...cabecas]} linhas={inteiros.map(([k, m]) => linha(t.trimestre.replace('{n}', k.slice(5)).replace('{a}', k.slice(0, 4)), m))} />
      </Cartao>
      <Cartao titulo={t.iva_meses} nota={t.iva_meses_nota}>
        <Tabela excel="financeira-iva-meses" cabecas={[t.c_mes, ...cabecas]} linhas={d.meses.map(m => linha(mesEAno(m.mes, language), [m]))} />
      </Cartao>
    </>
  )
}
