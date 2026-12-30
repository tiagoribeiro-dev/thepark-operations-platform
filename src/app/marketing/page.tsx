'use client'
import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState, type ReactNode } from 'react'
import { ArrowTrendingDownIcon, ArrowTrendingUpIcon, BriefcaseIcon, ChartBarIcon, ChatBubbleLeftRightIcon, ChevronRightIcon, GlobeAltIcon, HandThumbUpIcon, MagnifyingGlassIcon, MusicalNoteIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { CANAIS, SITIOS, dadosMarketing, semSaber, type CampanhaMarketing, type DadosMarketing, type LinhaMarketing, type Retrato, type Sitio } from '@/lib/crm/marketing'
import { A_LER_FILTROS, useFiltroGuardado } from '@/lib/crm/filtrosGuardados'
import BotaoSair from '@/app/components/BotaoSair'
import LanguageSwitcher from '@/app/components/LanguageSwitcher'
import Voltar from '@/app/components/Voltar'
import { euros, hojeISO } from '@/app/bookings/textos'
import { nomeMes } from '@/app/crm/dashboards/PainelLeads'
import { Barras, Cartao, Colunas, Numero, Tabela, num, pct } from '@/app/crm/Graficos'
import { usePeriodo } from '@/app/crm/Periodo'
import { useTextosDados } from '@/app/crm/textosDados'
import Linkedin from './Linkedin'
import { Dez, Fechado, Frase } from './Pecas'
import { useTextosMarketing } from './textos'

const dinheiro = (n: number | null) => (n === null ? '—' : euros(Math.round(n)))
const redondo = (n: number) => (n / 100).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })

const dataPT = (dia: string) => dia.split('-').reverse().join('/')

const ICONES = { meta: HandThumbUpIcon, google_ads: MagnifyingGlassIcon, linkedin: BriefcaseIcon, chatgpt: ChatBubbleLeftRightIcon, tiktok: MusicalNoteIcon, website: GlobeAltIcon }

// Marketing: o geral dos anúncios e um separador para cada sítio. Pedidos e reservas vêm do Office; gasto e cliques, das contas dos anúncios já ligadas.
export default function MarketingPage() {
  const t = useTextosMarketing()
  const td = useTextosDados()
  const { de, ate, camposPeriodo } = usePeriodo('marketing_periodo', 'd30')
  const [{ canal, comIva }, mudar, pronto] = useFiltroGuardado<{ canal: Sitio | ''; comIva: boolean }>('marketing', { canal: '', comIva: false })
  const iva = comIva ? t.com_iva : t.sem_iva
  const [linhas, setLinhas] = useState<LinhaMarketing[] | null>(null)
  const [campanhas, setCampanhas] = useState<CampanhaMarketing[]>([])
  const [linkedin, setLinkedin] = useState<Retrato | null>(null)
  const [erro, setErro] = useState(false)
  useEffect(() => {
    fetch('/api/crm/marketing').then(r => (r.ok ? r.json() : Promise.reject())).then(j => { setCampanhas(j.campanhas); setLinkedin(j.linkedin); setLinhas(j.linhas) }).catch(() => setErro(true))
  }, [])
  const d = linhas && dadosMarketing(linhas, { de, ate, canal, hoje: hojeISO(), semIva: !comIva }, campanhas)
  // Só há gasto e cliques dos sítios com a conta de anúncios ligada: nos outros mostra-se só o que é verdadeiro
  const comCustos = (linhas ?? []).filter(l => l.gasto || l.impressoes || l.cliques)
  const porLigar = CANAIS.filter(c => !comCustos.some(l => l.canal === c))
  const custos = comCustos.some(l => !canal || l.canal === canal)
  const nome = canal && t.canais[canal]
  const diaDe = (c: Sitio, antes: (a: string, b: string) => boolean) => comCustos.reduce((x, l) => (l.canal === c && (!x || antes(l.dia, x)) ? l.dia : x), '')
  const primeiroMeta = diaDe('meta', (a, b) => a < b)
  const ultimoDia = (c: Sitio) => dataPT(diaDe(c, (a, b) => a > b))
  const lidoEm = linkedin && dataPT(linkedin.lidoEm)
  const linkedinParado = canal === 'linkedin' && custos && !!d && !d.resumo.impressoes && !d.resumo.leads && !d.resumo.reservas
  // No LinkedIn as datas ficam em baixo, fechadas com a única parte que muda com elas: em cima há um só total
  const datasEmCima = canal !== 'linkedin' || (!!linhas && !linkedin)
  const soLinkedin = !canal && linkedin && primeiroMeta ? t.so_linkedin_antes.replace('{m}', dataPT(primeiroMeta)) : ''

  // O dia em que começam os dados, se for depois do princípio destas datas: antes dele "0" seria falso
  const comeca = canal ? (d && (custos || canal === 'website') ? d.desde : '') : primeiroMeta
  const inicio = comeca > de ? comeca : ''
  const semDados = ate < inicio

  const avisoCanal = canal === 'google_ads' ? t.aviso_google : t.aviso_canal.replace('{c}', nome)
  const frase = (dados: DadosMarketing) => {
    const r = dados.resumo
    const f = t.frase
    if (semDados) return (canal || !r.gasto ? f.sem_dados : f.so_linkedin).replace('{d}', dataPT(inicio)).replace('{g}', euros(r.gasto))
    if (!dados.campanhas.length) return nome ? t.vazio_canal.replace('{c}', nome) : t.vazio
    return (canal === 'website' ? f.site : !custos ? (canal ? f.sem_custos : f.sem_custos_geral) : canal ? f.anuncios_em : f.anuncios)
      .replace('{c}', nome).replace('{g}', euros(r.gasto)).replace('{v}', euros(r.retorno)).replace('{iva}', iva)
      .replace('{p}', `${num(r.leads)} ${f.pedidos[r.leads === 1 ? 0 : 1]}`).replace('{r}', `${num(r.reservas)} ${f.reservas[r.reservas === 1 ? 0 : 1]}`)
  }
  const datas = (
    <div className={`flex flex-wrap items-end gap-x-4 gap-y-3 ${datasEmCima ? 'bg-white rounded-lg border border-gray-200 p-4' : 'pt-1'}`}>
      {datasEmCima && <h1 className="mr-auto text-xl font-bold text-gray-900">{nome || t.resumo}</h1>}
      {camposPeriodo}
      <div role="group" aria-label={t.iva_grupo} className={`flex rounded-md border border-gray-300 overflow-hidden text-sm ${pronto ? '' : A_LER_FILTROS}`}>
        {[false, true].map(v => (
          <button key={String(v)} type="button" aria-pressed={comIva === v} onClick={() => mudar({ comIva: v })}
            className={`px-3 py-1.5 whitespace-nowrap ${comIva === v ? 'bg-park-600 text-white font-semibold' : 'bg-white text-gray-700 hover:bg-gray-50'}`}>{v ? t.botao_com_iva : t.botao_sem_iva}</button>
        ))}
      </div>
    </div>
  )

  const doPeriodo = d && (
    <>
      {linkedinParado ? <p className="rounded-lg border border-gray-200 bg-white p-6 text-center text-gray-700">{t.li.parado.replace('{d}', ultimoDia('linkedin'))}</p>
        : d.campanhas.length > 0 && !(canal && semDados) && (() => {
          const Vista = custos ? Painel : SoReais
          return (
            <Vista d={d} canal={canal} iva={iva} soLinkedin={soLinkedin}>
              {!canal && (
                <Cartao titulo={t.sitios} nota={t.sitios_nota}>
                  <Tabela
                    cabecas={[t.c_sitio, t.s_gasto, t.cliques, t.por_clique, t.c_pedidos, t.c_por_pedido, t.reservas, `${t.s_retorno} ${iva}`, t.c_por_euro]}
                    linhas={d.sitios.map(s => {
                      const semCustos = !comCustos.some(l => l.canal === s.canal)
                      return [
                        <button key={s.canal} type="button" onClick={() => { mudar({ canal: s.canal }); window.scrollTo(0, 0) }} className="font-medium text-park-700 hover:underline whitespace-nowrap">{t.canais[s.canal]}</button>,
                        semCustos ? '—' : euros(s.gasto), semCustos ? '—' : num(s.cliques), dinheiro(s.porClique), semSaber(s) ? '—' : num(s.leads), dinheiro(s.porLead), semSaber(s) ? '—' : num(s.reservas), semSaber(s) ? '—' : euros(s.retorno), dinheiro(s.porEuro === null ? null : s.porEuro * 100),
                      ]
                    })}
                  />
                </Cartao>
              )}
            </Vista>
          )
        })()}
      {d.meses.some(m => m.gasto || m.leads || m.reservas) && <MesAMes d={d} custos={custos} iva={iva} />}
    </>
  )

  return (
    <div className="min-h-screen bg-gray-100 font-sans">
      <header className="sticky top-0 z-40 bg-gradient-to-r from-park-700 via-park-600 to-park-500 text-white shadow-md print:hidden">
        <div className="max-w-[1920px] mx-auto flex items-center gap-1.5 sm:gap-3 px-3 sm:px-4 py-3">
          <Voltar className="p-1 text-white/80 hover:text-white" />
          <Link href="/portal" title="Portal" className="shrink-0">
            <Image src="/the-park-logo.png" alt="The Park" width={36} height={36} className="h-9 w-9 rounded-full ring-2 ring-white/40" />
          </Link>
          <div className="leading-tight hidden sm:block">
            <p className="text-lg font-bold tracking-tight">{t.titulo}</p>
            <p className="text-xs text-white/80">{t.subtitulo}</p>
          </div>
          <span className="mr-auto" />
          <Link href="/marketing/campanhas" className="min-w-0 truncate rounded-md border border-white/60 px-2.5 py-1 text-sm font-semibold hover:bg-white/10">{t.cp_titulo}</Link>
          <BotaoSair className="border border-white/60 hover:bg-white/10" />
          <LanguageSwitcher />
        </div>
        <nav aria-label={t.sitios} className={`max-w-[1920px] mx-auto flex gap-1 -mb-px px-3 sm:px-4 overflow-x-auto ${pronto ? '' : A_LER_FILTROS}`}>
          {(['', ...SITIOS] as const).map(s => {
            const Icone = s ? ICONES[s] : ChartBarIcon
            return (
              <button key={s} type="button" onClick={() => mudar({ canal: s })} aria-current={canal === s ? 'page' : undefined}
                className={`flex items-center gap-1.5 px-4 py-2 text-sm rounded-t-xl whitespace-nowrap transition ${canal === s ? 'bg-gray-100 text-park-800 font-semibold' : 'text-white/85 hover:bg-white/10'}`}>
                <Icone className="h-4 w-4" />{s ? t.canais[s] : t.geral}
              </button>
            )
          })}
        </nav>
      </header>

      <main className="p-3 sm:p-4 max-w-[1920px] mx-auto space-y-4">
        {datasEmCima && datas}
        {erro ? <p className="py-16 text-center text-red-700">{td.erro}</p>
          : !d ? <p className="py-16 text-center text-gray-400">{td.a_carregar}</p>
          : <>
            {datasEmCima ? (
              <>
                <Frase texto={frase(d)}>
                  {canal && canal !== 'website' && !custos ? avisoCanal
                    : [!canal && d.resumo.semRasto > 0 && t.li.sem_saber, inicio && (canal ? !semDados && t.so_desde.replace('{d}', dataPT(inicio)) : soLinkedin),
                      custos && !semDados && d.resumo.semValor > 0 && `${t.sem_preco_n.replace('{n}', num(d.resumo.semValor))}.`].filter(Boolean).join(' ')}
                </Frase>
                {doPeriodo}
              </>
            ) : linkedin && (
              <>
                <Linkedin r={linkedin} />
                <Fechado titulo={t.li.nas_datas} nota={t.li.nas_datas_nota}><div className="space-y-4">{datas}{doPeriodo}</div></Fechado>
              </>
            )}
            <Contas custos={custos} site={canal === 'website'}>
              <p>{canal === 'website' ? t.aviso_site
                : canal && !custos ? avisoCanal
                : canal === 'linkedin' ? t.aviso_linkedin.replace('{l}', lidoEm ?? '').replace('{d}', ultimoDia('linkedin'))
                : ultimoDia('meta') ? t.aviso_parte.replace('{d}', ultimoDia('meta')) : t.aviso}</p>
              {!canal && lidoEm && <p>{t.aviso_e_linkedin.replace('{l}', lidoEm)} {soLinkedin}</p>}
              {!canal && porLigar.length > 0 && <p>{t.por_ligar} {porLigar.map(c => t.canais[c]).join(', ')}.</p>}
              {(!d.compara || (custos && !d.comparaGasto)) && d.desde && <p>{t.sem_comparar.replace('{a}', dataPT(d.antesDe)).replace('{d}', dataPT(custos && !d.comparaGasto ? d.desdeGasto : d.desde))}</p>}
            </Contas>
          </>}
      </main>
    </div>
  )
}

type Vista = { d: DadosMarketing; canal: Sitio | ''; iva: string; soLinkedin: string; children: ReactNode }

/** Os gráficos dos 12 meses em números, para se poder conferir */
function MesAMes({ d, custos, iva }: { d: DadosMarketing; custos: boolean; iva: string }) {
  const t = useTextosMarketing()
  const { language } = useLanguage()
  const total = (n: 'gasto' | 'cliques' | 'leads' | 'reservas' | 'semValor' | 'retorno') => d.meses.reduce((s, m) => s + m[n], 0)
  const comPreco = total('reservas') - total('semValor')
  return (
    <Fechado titulo={t.mes_a_mes} nota={t.mes_a_mes_nota}>
      <Tabela
        excel="marketing-meses"
        cabecas={[t.c_mes, ...(custos ? [t.s_gasto, t.cliques] : []), t.leads, t.reservas, t.c_sem_preco, `${t.s_retorno} ${iva}`, t.media]}
        linhas={d.meses.map((m, i) => [`${nomeMes(m.mes, i, language).split(' ')[0]} ${m.mes.slice(0, 4)}`, ...(custos ? [euros(m.gasto), num(m.cliques)] : []), num(m.leads), num(m.reservas), num(m.semValor), euros(m.retorno), dinheiro(m.media)])}
        total={[t.total, ...(custos ? [euros(total('gasto')), num(total('cliques'))] : []), num(total('leads')), num(total('reservas')), num(total('semValor')), euros(total('retorno')), dinheiro(comPreco ? total('retorno') / comPreco : null)]}
      />
    </Fechado>
  )
}

/** O que convém saber destes números, de onde vem cada um e como se faz a conta */
function Contas({ custos, site, children }: { custos: boolean; site: boolean; children: ReactNode }) {
  const t = useTextosMarketing()
  return (
    <Fechado titulo={t.contas_titulo} nota={t.contas_nota}>
      <div className="mb-4 space-y-1 border-b border-gray-100 pb-4 text-sm text-gray-700">{children}</div>
      <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3 text-sm">
        {[...(custos ? t.contas_gasto : []), ...(site ? t.contas_site : t.contas_anuncios), ...t.contas].map(([o, como]) => (
          <div key={o}><dt className="font-semibold text-gray-900">{o}</dt><dd className="text-gray-700">{como}</dd></div>
        ))}
      </dl>
    </Fechado>
  )
}

// O LinkedIn só dá as interações da campanha inteira, não por dia
const interacoes = (canal: string, n: number) => (canal === 'linkedin' ? '—' : num(n))

function Painel({ d, canal, iva, soLinkedin, children }: Vista) {
  const t = useTextosMarketing()
  const { language } = useLanguage()
  const { resumo: r } = d
  // Sem dados completos do período anterior não se compara
  const antes: Partial<DadosMarketing['antes']> = d.compara && d.comparaGasto ? d.antes : {}
  const meses = (valores: (m: DadosMarketing['meses'][number]) => number[]) => d.meses.map((m, i) => ({ nome: nomeMes(m.mes, i, language), valores: valores(m) }))
  const naoSeSabe = semSaber({ canal, ...r })
  const notaMeses = [t.doze, soLinkedin].filter(Boolean).join('. ')
  const passos = [r.impressoes, r.cliques, r.leads, r.reservas]
  const porRender = d.campanhas.filter(c => c.porEuro !== null).sort((a, b) => b.porEuro! - a.porEuro!)
  const porEuro = (n: number | null) => n === null ? '—' : (
    <span className={`inline-flex items-center gap-1 font-semibold ${n >= 1 ? 'text-green-700' : 'text-red-700'}`}>
      {n >= 1 ? <ArrowTrendingUpIcon className="h-4 w-4" /> : <ArrowTrendingDownIcon className="h-4 w-4" />}{euros(Math.round(n * 100))}
    </span>
  )

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Numero titulo={t.gasto} valor={euros(r.gasto)} nota={t.por_dia.replace('{v}', dinheiro(r.gasto / d.diasComGasto))} />
        <Numero titulo={t.leads} valor={naoSeSabe ? '—' : num(r.leads)} n={r.leads} antes={antes.leads} nota={naoSeSabe ? t.li.nao_se_sabe : r.porLead === null ? undefined : `${t.c_por_pedido}: ${dinheiro(r.porLead)}`} />
        <Numero titulo={t.reservas} valor={naoSeSabe ? '—' : num(r.reservas)} n={r.reservas} antes={antes.reservas} nota={naoSeSabe ? t.li.nao_se_sabe : r.semValor > 0 ? t.sem_preco_n.replace('{n}', num(r.semValor)) : undefined} />
        <Numero titulo={`${t.retorno} (${iva})`} valor={naoSeSabe ? '—' : euros(r.retorno)} n={r.retorno} antes={antes.retorno} nota={naoSeSabe ? t.li.nao_se_sabe : t.retorno_nota} />
      </div>
      {children}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Cartao titulo={t.rendem}>
          {r.porEuro !== null && (
            <>
              <p className="text-sm text-gray-600">{t.por_euro_antes}</p>
              <p className="text-4xl font-extrabold tracking-tight text-park-800">{euros(Math.round(r.porEuro * 100))}</p>
              <p className="text-sm text-gray-600">{t.por_euro_depois} ({iva})</p>
            </>
          )}
          <div className="mt-3 space-y-2 text-sm">
            {r.semValor > 0 && <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">{(r.porEuro === null ? t.sem_nenhum_valor : t.sem_valor).replace('{n}', num(r.semValor)).replace('{r}', num(r.reservas))}</p>}
            {r.semRasto > 0 && <p className="text-gray-700">{t.li.sem_rasto.replace('{v}', euros(r.semRasto))}</p>}
            {!r.gasto && <p className="text-gray-700">{t.sem_gasto}</p>}
          </div>
          {porRender.length > 1 && (
            <dl className="mt-3 grid sm:grid-cols-2 lg:grid-cols-1 gap-2 text-sm">
              {([[t.melhor, porRender[0], ArrowTrendingUpIcon], [t.pior, porRender[porRender.length - 1], ArrowTrendingDownIcon]] as const).map(([rotulo, c, Icone]) => (
                <div key={rotulo} className="min-w-0 rounded-md bg-park-50 px-3 py-2">
                  <dt className="flex items-center gap-1.5 text-xs text-gray-600"><Icone className="h-4 w-4" />{rotulo}</dt>
                  <dd className="flex justify-between gap-3 font-semibold text-gray-900"><span className="truncate" title={c.nome}>{c.nome}</span><span className="whitespace-nowrap">{euros(Math.round(c.porEuro! * 100))}</span></dd>
                </div>
              ))}
            </dl>
          )}
        </Cartao>
        <Cartao titulo={t.caminho} nota={t.caminho_nota} className="lg:col-span-2">
          <ol className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            {passos.map((n, i) => (
              <li key={i} className="relative rounded-md bg-park-50 border border-park-100 px-4 py-3">
                {i > 0 && <ChevronRightIcon aria-hidden className="absolute z-10 h-5 w-5 p-0.5 rounded-full bg-park-600 text-white rotate-90 sm:rotate-0 -top-3.5 left-4 sm:top-1/2 sm:-translate-y-1/2 sm:-left-3.5" />}
                <p className="text-xs text-gray-600">{t.passos[i]}</p>
                <p className="text-2xl font-semibold text-gray-900">{naoSeSabe && i > 1 ? '—' : num(n)}</p>
                {/* Sem se saber quem veio do LinkedIn, a parte dos cliques que pediu informações sairia errada */}
                {i > 0 && passos[i - 1] > 0 && !(i === 2 && r.semRasto > 0) && <p className="text-xs text-gray-600">{t.passam.replace('{v}', pct(n / passos[i - 1]))}</p>}
              </li>
            ))}
          </ol>
        </Cartao>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Cartao titulo={t.meses_dinheiro} nota={notaMeses}><Colunas series={[`${t.s_retorno} ${iva}`, t.s_gasto]} formato={redondo} dados={meses(m => [m.retorno, m.gasto])} /></Cartao>
        <Cartao titulo={t.meses_cliques} nota={notaMeses}><Colunas series={[t.cliques]} dados={meses(m => [m.cliques])} /></Cartao>
      </div>

      <Cartao titulo={t.campanhas} nota={d.semNome ? t.sem_nome_nota : undefined}>
        <Dez n={d.campanhas.length}>
          <Tabela
            cabecas={[t.c_campanha, t.s_gasto, t.c_viram, t.interacoes, t.cliques, t.por_clique, t.c_pedidos, t.c_por_pedido, t.reservas, `${t.s_retorno} ${iva}`, t.c_por_euro]}
            linhas={d.campanhas.map(c => [
              <div key={c.id} className="min-w-[11rem]">
                <p className="font-medium">{c.nome || t.sem_campanha}</p>
                <p className="text-xs text-gray-500">{t.canais[c.canal]} {c.ativa !== undefined && <span className={`inline-block rounded-full px-1.5 py-0.5 whitespace-nowrap ${c.ativa ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>{c.ativa ? t.ativa : t.parada}</span>}</p>
              </div>,
              euros(c.gasto), num(c.impressoes), interacoes(c.canal, c.interacoes), num(c.cliques), dinheiro(c.porClique), semSaber(c) ? '—' : num(c.leads), dinheiro(c.porLead), semSaber(c) ? '—' : num(c.reservas), semSaber(c) ? '—' : euros(c.retorno), porEuro(c.porEuro),
            ])}
            total={[t.total, euros(r.gasto), num(r.impressoes), interacoes(canal, r.interacoes), num(r.cliques), dinheiro(r.porClique), naoSeSabe ? '—' : num(r.leads), dinheiro(r.porLead), naoSeSabe ? '—' : num(r.reservas), naoSeSabe ? '—' : euros(r.retorno), porEuro(r.porEuro)]}
          />
        </Dez>
      </Cartao>

      <Fechado titulo={t.mais_numeros} nota={t.mais_numeros_nota}>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
          <Numero titulo={t.impressoes} valor={num(r.impressoes)} n={r.impressoes} antes={antes.impressoes} />
          <Numero titulo={t.cliques} valor={num(r.cliques)} n={r.cliques} antes={antes.cliques} />
          <Numero titulo={t.por_clique} valor={dinheiro(r.porClique)} n={r.porClique} antes={antes.porClique} subirEBom={false} />
          <Numero titulo={t.por_reserva} valor={dinheiro(r.porReserva)} n={r.porReserva} antes={antes.porReserva} subirEBom={false} />
          <Numero titulo={t.interacoes} valor={interacoes(canal, r.interacoes)} n={r.interacoes} antes={antes.interacoes} nota={canal === 'linkedin' ? t.li.so_total : r.semRasto > 0 ? t.li.sem_linkedin : t.interacoes_nota} />
        </div>
      </Fechado>
    </div>
  )
}

/** O site e os anúncios com a conta por ligar: só os pedidos e as reservas que o Office sabe de onde vieram. */
function SoReais({ d, canal, iva, children }: Vista) {
  const t = useTextosMarketing()
  const { language } = useLanguage()
  const { resumo: r } = d
  const antes: Partial<DadosMarketing['antes']> = d.compara ? d.antes : {}
  const meses = d.meses.map((m, i) => ({ nome: nomeMes(m.mes, i, language), valores: [m.leads, m.reservas], extra: euros(m.retorno) }))
  const site = canal === 'website'
  const nome = (c: { nome: string }) => t.site[c.nome] ?? (c.nome || t.sem_campanha)
  // booknow_ e online_ = reservou sozinho no site; o resto pediu informações primeiro
  const online = d.campanhas.filter(c => /^(booknow|online)_/.test(c.nome)).reduce((n, c) => n + c.reservas, 0)
  const fonte = (c: { nome: string }) => c.nome.startsWith('booknow_') ? t.fonte.booknow : c.nome.startsWith('online_') ? t.fonte.online : ['Webform Drupal', 'jotform', 'LP Team Building - The Park'].includes(c.nome) ? t.fonte.salesforce : t.fonte.office
  const barras = (valor: (c: DadosMarketing['campanhas'][number]) => number) => d.campanhas.map(c => ({ nome: nome(c), valor: valor(c) })).filter(x => x.valor > 0).sort((a, b) => b.valor - a.valor)
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Numero titulo={t.leads} valor={num(r.leads)} n={r.leads} antes={antes.leads} nota={site ? t.nota_pedidos : undefined} />
        <Numero titulo={t.reservas} valor={num(r.reservas)} n={r.reservas} antes={antes.reservas} nota={r.semValor > 0 ? `${t.nota_reservas}. ${t.sem_preco_n.replace('{n}', num(r.semValor))}` : t.nota_reservas} />
        <Numero titulo={`${t.retorno} (${iva})`} valor={euros(r.retorno)} n={r.retorno} antes={antes.retorno} nota={t.nota_retorno} />
        {/* No site quase todos reservam sem pedir nada antes: a parte dos pedidos que virou reserva não se tira daqui */}
        {site ? <Numero titulo={`${t.media} (${iva})`} valor={dinheiro(r.media)} nota={t.nota_media.replace('{v}', euros(r.retorno)).replace('{n}', num(r.reservas - r.semValor))} />
          : <Numero titulo={t.viraram} valor={r.leads ? pct(Math.min(r.reservas, r.leads) / r.leads) : '—'} />}
      </div>
      {children}
      <Cartao titulo={t.meses_pedidos} nota={t.doze}><Colunas series={[t.leads, t.reservas]} extra={`${t.faturado} ${iva}`} dados={meses} /></Cartao>
      <div className={`grid grid-cols-1 gap-4 ${site ? 'lg:grid-cols-3' : 'lg:grid-cols-2'}`}>
        {site && <Cartao titulo={t.como_reservaram}><Barras percentagem dados={[{ nome: t.hero_online, valor: online }, { nome: t.hero_pedido, valor: r.reservas - online }]} /></Cartao>}
        <Cartao titulo={t.canal_reservas}><Barras percentagem dados={barras(c => c.reservas)} /></Cartao>
        <Cartao titulo={`${t.canal_retorno} (${iva})`}><Barras percentagem formato={euros} dados={barras(c => c.retorno)} /></Cartao>
      </div>
      <Cartao titulo={site ? t.site_linhas : t.campanhas}>
        <Tabela
          excel="marketing"
          cabecas={[site ? t.c_como : t.c_campanha, t.leads, t.reservas, t.c_parte, t.c_sem_preco, `${t.s_retorno} ${iva}`, t.media]}
          linhas={d.campanhas.map(c => [
            <div key={c.id} className="min-w-[11rem]"><p className="font-medium">{nome(c)}</p>{site && <p className="text-xs text-gray-500">{fonte(c)}</p>}{!canal && <p className="text-xs text-gray-500">{t.canais[c.canal]}</p>}</div>,
            num(c.leads), num(c.reservas), pct(r.reservas ? c.reservas / r.reservas : null), num(c.semValor), euros(c.retorno), dinheiro(c.media),
          ])}
          total={[t.total, num(r.leads), num(r.reservas), pct(r.reservas ? 1 : null), num(r.semValor), euros(r.retorno), dinheiro(r.media)]}
        />
      </Cartao>
    </div>
  )
}
