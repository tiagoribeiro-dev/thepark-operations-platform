'use client'
import { useState } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { PUBLICO, type Retrato } from '@/lib/crm/marketing'
import { euros } from '@/app/bookings/textos'
import { Barras, Cartao, Numero, Tabela, num, pct } from '@/app/crm/Graficos'
import { useTextosMarketing } from './textos'

const data = (dia: string) => dia.split('-').reverse().join('/')
const POUCAS = 20

/** O que se leu no LinkedIn e não muda com as datas de cima: as campanhas desde o início, as empresas que nos viram e quem são. */
export default function Linkedin({ r }: { r: Retrato }) {
  const t = useTextosMarketing()
  const l = t.li
  const { language } = useLanguage()
  const [todas, setTodas] = useState(false)
  const paises = new Intl.DisplayNames([language === 'pt' ? 'pt-PT' : language], { type: 'region' })
  const total = (n: Exclude<keyof Retrato['campanhas'][number], 'nome' | 'de' | 'ate'>) => r.campanhas.reduce((s, c) => s + c[n], 0)
  const viram = total('impressoes')
  const datas = (texto: string) => texto.replace('{de}', data(r.campanhas[0].de)).replace('{ate}', data(r.campanhas[r.campanhas.length - 1].ate)).replace('{l}', data(r.lidoEm))
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-gray-900">{l.titulo}</h2>
        <p className="text-sm text-gray-600">{datas(l.nota)}</p>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Numero titulo={t.gasto} valor={euros(total('gasto'))} nota={`${t.por_clique}: ${euros(Math.round(total('gasto') / total('cliques')))}`} />
        <Numero titulo={t.impressoes} valor={num(viram)} />
        <Numero titulo={l.ao_site} valor={num(total('aoSite'))} nota={l.ao_site_nota.replace('{n}', num(total('cliques')))} />
        <Numero titulo={l.n_empresas} valor={num(r.totalEmpresas)} />
      </div>

      <Cartao titulo={l.recentes} nota={datas(l.recentes_nota)}>
        <Tabela
          excel="linkedin-ultimos-90-dias"
          cabecas={[l.c_empresa, l.c_pais, l.c_pessoas, l.c_vezes, t.interacoes]}
          linhas={r.recentes.map(e => [<span key={e.nome} className="font-medium">{e.nome}</span>, e.pais ? paises.of(e.pais) : '—', e.pessoas || '—', num(e.vezes || null), num(e.interacoes || null)])}
        />
      </Cartao>

      <Cartao titulo={l.empresas} nota={datas(l.empresas_nota).replace('{n}', num(r.totalEmpresas)).replace('{m}', num(r.empresas.length))}>
        <Tabela
          excel="linkedin-empresas"
          cabecas={[l.c_empresa, l.c_vezes, t.cliques]}
          linhas={(todas ? r.empresas : r.empresas.slice(0, POUCAS)).map(e => [<span key={e.nome} className="font-medium">{e.nome}</span>, num(e.vezes), num(e.cliques || null)])}
        />
        <button type="button" onClick={() => setTodas(!todas)} className="mt-3 rounded-md border border-park-600 px-3 py-1.5 text-sm font-semibold text-park-700 hover:bg-park-50">
          {todas ? l.ver_menos : l.ver_todas.replace('{n}', num(r.empresas.length))}
        </button>
      </Cartao>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {PUBLICO.map(p => (
          <Cartao key={p} titulo={l.publico[p]} nota={l.publico_nota}>
            <Barras dados={r.publico[p].map(x => ({ nome: l.nomes[x.nome] ?? x.nome, valor: x.vezes, nota: pct(x.vezes / viram) }))} />
          </Cartao>
        ))}
      </div>

      <Cartao titulo={l.campanhas} nota={l.campanhas_nota}>
        <Tabela
          excel="linkedin-campanhas"
          cabecas={[t.c_campanha, t.s_gasto, t.c_viram, t.cliques, l.ao_site, l.videos, t.interacoes_nota, l.seguidores, l.conversoes, t.c_pedidos]}
          linhas={r.campanhas.map(c => [
            <div key={c.nome} className="min-w-[11rem]"><p className="font-medium">{c.nome}</p><p className="text-xs text-gray-500">{data(c.de)} — {data(c.ate)}</p></div>,
            euros(c.gasto), num(c.impressoes), num(c.cliques), num(c.aoSite), num(c.videos), num(c.interacoes), num(c.seguidores), num(c.conversoes), num(c.pedidos),
          ])}
          total={[t.total, euros(total('gasto')), num(viram), num(total('cliques')), num(total('aoSite')), num(total('videos')), num(total('interacoes')), num(total('seguidores')), num(total('conversoes')), num(total('pedidos'))]}
        />
      </Cartao>
    </div>
  )
}
