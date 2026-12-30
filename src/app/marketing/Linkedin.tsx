'use client'
import { useLanguage } from '@/context/LanguageContext'
import { PUBLICO, type Retrato } from '@/lib/crm/marketing'
import { euros } from '@/app/bookings/textos'
import { Barras, Cartao, Tabela, num, pct } from '@/app/crm/Graficos'
import { Dez, Fechado, Frase } from './Pecas'
import { useTextosMarketing } from './textos'

const data = (dia: string) => dia.split('-').reverse().join('/')

/** O que se leu no LinkedIn e não muda com as datas: as empresas que nos viram, as campanhas desde o início e quem viu os anúncios. */
export default function Linkedin({ r }: { r: Retrato }) {
  const t = useTextosMarketing()
  const l = t.li
  const { language } = useLanguage()
  const paises = new Intl.DisplayNames([language === 'pt' ? 'pt-PT' : language], { type: 'region' })
  const total = (n: Exclude<keyof Retrato['campanhas'][number], 'nome' | 'de' | 'ate'>) => r.campanhas.reduce((s, c) => s + c[n], 0)
  const viram = total('impressoes')
  const datas = (texto: string) => texto.replace('{de}', data(r.campanhas[0].de)).replace('{ate}', data(r.campanhas[r.campanhas.length - 1].ate)).replace('{l}', data(r.lidoEm))
  const porClique = (c: { gasto: number; cliques: number }) => (c.cliques ? euros(Math.round(c.gasto / c.cliques)) : '—')
  return (
    <div className="space-y-4">
      <Frase titulo={l.titulo} texto={datas(l.frase).replace('{g}', euros(total('gasto'))).replace('{n}', num(total('cliques'))).replace('{e}', num(r.totalEmpresas))}>{datas(l.nota)}</Frase>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
        <Cartao titulo={l.recentes} nota={datas(l.recentes_nota)}>
          <Dez n={r.recentes.length}>
            <Tabela
              excel="linkedin-ultimos-90-dias"
              cabecas={[l.c_empresa, l.c_pais, l.c_pessoas, l.c_vezes, t.interacoes]}
              linhas={r.recentes.map(e => [<span key={e.nome} className="font-medium">{e.nome}</span>, e.pais ? paises.of(e.pais) : '—', e.pessoas || '—', num(e.vezes || null), num(e.interacoes || null)])}
            />
          </Dez>
        </Cartao>
        <Cartao titulo={l.empresas} nota={datas(l.empresas_nota).replace('{n}', num(r.totalEmpresas)).replace('{m}', num(r.empresas.length))}>
          <Dez n={r.empresas.length}>
            <Tabela
              excel="linkedin-empresas"
              cabecas={[l.c_empresa, l.c_vezes, t.cliques]}
              linhas={r.empresas.map(e => [<span key={e.nome} className="font-medium">{e.nome}</span>, num(e.vezes), num(e.cliques || null)])}
            />
          </Dez>
        </Cartao>
      </div>

      <Cartao titulo={l.campanhas} nota={l.campanhas_nota}>
        <Tabela
          excel="linkedin-campanhas"
          cabecas={[t.c_campanha, t.s_gasto, t.c_viram, t.cliques, t.por_clique, l.ao_site, l.videos, t.interacoes_nota, l.seguidores, l.conversoes, t.c_pedidos]}
          linhas={r.campanhas.map(c => [
            <div key={c.nome} className="min-w-[11rem]"><p className="font-medium">{c.nome}</p><p className="text-xs text-gray-500">{data(c.de)} — {data(c.ate)}</p></div>,
            euros(c.gasto), num(c.impressoes), num(c.cliques), porClique(c), num(c.aoSite), num(c.videos), num(c.interacoes), num(c.seguidores), num(c.conversoes), num(c.pedidos),
          ])}
          total={[t.total, euros(total('gasto')), num(viram), num(total('cliques')), porClique({ gasto: total('gasto'), cliques: total('cliques') }), num(total('aoSite')), num(total('videos')), num(total('interacoes')), num(total('seguidores')), num(total('conversoes')), num(total('pedidos'))]}
        />
      </Cartao>

      <Fechado titulo={l.quem} nota={l.quem_nota}>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-x-8 gap-y-6">
          {PUBLICO.map(p => (
            <section key={p}>
              <h3 className="mb-2 text-sm font-semibold text-gray-900">{l.publico[p]}</h3>
              <Barras dados={r.publico[p].map(x => ({ nome: l.nomes[x.nome] ?? x.nome, valor: x.vezes, nota: pct(x.vezes / viram) }))} />
            </section>
          ))}
        </div>
      </Fechado>
    </div>
  )
}
