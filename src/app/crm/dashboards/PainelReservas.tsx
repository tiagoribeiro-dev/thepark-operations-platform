'use client'
import { useLanguage } from '@/context/LanguageContext'
import type { DadosReservas } from '@/lib/crm/dadosDashboards'
import { Barras, Cartao, Colunas, MapaCalor, Numero, Tabela, num, pct } from '../Graficos'
import { useTextosDados } from '../textosDados'
import { useTextosEnquiry } from '../leads/textos'
import { useTextosBooking, euros } from '@/app/bookings/textos'
import { nomeMes } from './PainelLeads'

const HORAS = ['10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20']

export default function PainelReservas({ d, periodo }: { d: DadosReservas; periodo: string }) {
  const t = useTextosDados()
  const tl = useTextosEnquiry()
  const tb = useTextosBooking()
  const { language } = useLanguage()
  const r = d.resumo
  const dinheiro = (n: number | null) => (n === null ? '—' : euros(Math.round(n)))
  const redondo = (n: number) => (n / 100).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })

  type Grupo = DadosReservas['origem']
  const grupos = (titulo: string, lista: Grupo, nome: (k: string) => string) => (
    <Cartao titulo={titulo}>
      <Tabela excel={`${titulo} ${periodo}`} cabecas={['', t.r_n, t.r_pessoas, t.r_c_valor]} linhas={lista.map(g => [nome(g.chave), g.n, g.pessoas, euros(g.valor)])} />
    </Cartao>
  )
  // O lanche próprio acabou a 23/12/2026: só aparece se o período ainda tiver festas com ele
  const PARTES = ['experiencia', 'comBolo', 'semBolo', 'proprio', 'outros'].filter(p => p !== 'proprio' || d.festas.some(f => f.partes[p].qtd > 0))
  const festas = d.festas.map(f => [
    f.fds ? t.r_fds : t.r_uteis, f.n, f.pessoas,
    ...PARTES.map(p => <span key={p}>{num(f.partes[p].qtd)}<span className="block text-xs text-gray-500">{euros(f.partes[p].valor)}</span></span>),
    euros(f.valor),
  ])
  const soma = (f: (x: DadosReservas['festas'][number]) => number) => d.festas.reduce((s, x) => s + f(x), 0)

  return (
    <div className="space-y-4">
      {d.antigas > 0 && <p className="rounded-md bg-amber-50 border border-amber-200 text-amber-900 px-4 py-2 text-sm">{t.r_antigas.replace('{n}', num(d.antigas))}</p>}
      <div className="grid grid-cols-2 md:grid-cols-4 2xl:grid-cols-7 gap-3">
        <Numero titulo={t.r_n} valor={num(r.n)} n={r.n} antes={d.antes.n} />
        <Numero titulo={t.r_pessoas} valor={num(r.pessoas)} n={r.pessoas} antes={d.antes.pessoas} />
        <Numero titulo={t.r_valor} valor={euros(r.valor)} n={r.valor} antes={d.antes.valor} nota={t.r_sem_iva.replace('{v}', euros(r.liquido))} />
        <Numero titulo={t.r_pago} valor={euros(r.pago)} />
        <Numero titulo={t.r_receber} valor={euros(r.emFalta)} />
        <Numero titulo={t.r_vendas} valor={euros(d.vendas.valor)} n={d.vendas.valor} antes={d.vendas.antes} nota={t.r_vendas_n.replace('{n}', num(d.vendas.n))} />
        <Numero titulo={t.r_ticket} valor={dinheiro(r.ticket)} n={r.ticket} antes={d.antes.ticket} />
        <Numero titulo={t.r_por_pessoa} valor={dinheiro(r.porPessoa)} n={r.porPessoa} antes={d.antes.porPessoa} />
        <Numero titulo={t.r_media} valor={num(r.media, 1)} n={r.media} antes={d.antes.media} />
        <Numero titulo={t.r_cancel} valor={pct(r.taxaCancelamento)} n={r.taxaCancelamento} antes={d.antes.taxaCancelamento} subirEBom={false} nota={t.r_cancel_nota.replace('{a}', String(r.canceladas)).replace('{b}', String(r.naoVieram))} />
        <Numero titulo={t.r_ocupacao} valor={pct(d.ocupacao)} nota={t.r_ocupacao_nota} />
        <Numero titulo={t.r_antecedencia} valor={d.antecedencia === null ? '—' : t.un_dias.replace('{n}', num(d.antecedencia, 1))} />
        <Numero titulo={t.r_novos} valor={num(d.clientes.novos)} nota={t.r_voltaram.replace('{n}', num(d.clientes.voltaram))} />
        <Numero titulo={t.r_desconto} valor={euros(r.desconto)} n={r.desconto} antes={d.antes.desconto} subirEBom={false} />
      </div>

      <Cartao titulo={t.r_atividades}>
        <Tabela
          excel={`${t.r_atividades} ${periodo}`}
          cabecas={[t.r_atividade, ...t.dias, t.total, t.r_peso, t.r_pessoas, t.r_c_media, t.r_c_valor, t.r_c_ticket, t.r_c_pp]}
          linhas={d.atividades.map(a => [tb.tipos[a.tipo] ?? a.tipo, ...a.dias.map(n => n || '·'), <b key="n">{a.n}</b>, pct(a.peso), num(a.pessoas), num(a.media, 1), euros(a.valor), dinheiro(a.ticket), dinheiro(a.porPessoa)])}
          total={d.atividades.length ? [t.total, ...t.dias.map((_, i) => d.atividades.reduce((s, a) => s + a.dias[i], 0)), r.n, '100%', num(r.pessoas), num(r.media, 1), euros(r.valor), dinheiro(r.ticket), dinheiro(r.porPessoa)] : undefined}
        />
      </Cartao>

      <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4">
        <Cartao titulo={t.r_meses_n}><Colunas rotulos series={[t.r_n]} dados={d.meses.map((m, i) => ({ nome: nomeMes(m.mes, i, language), valores: [m.n] }))} /></Cartao>
        <Cartao titulo={t.r_meses_pessoas}><Colunas rotulos series={[t.r_pessoas]} dados={d.meses.map((m, i) => ({ nome: nomeMes(m.mes, i, language), valores: [m.pessoas] }))} /></Cartao>
        <Cartao titulo={t.r_meses_valor}><Colunas series={[t.r_n, t.r_vendas]} formato={redondo} dados={d.meses.map((m, i) => ({ nome: nomeMes(m.mes, i, language), valores: [m.valor, m.vendas] }))} /></Cartao>
        <Cartao titulo={t.r_festas} nota={t.r_festas_nota} className="lg:col-span-2">
          <Tabela
            excel={`${t.r_festas} ${periodo}`}
            cabecas={['', t.r_festas_n, t.r_pessoas, ...PARTES.map(p => t.r_partes[p]), t.r_c_valor]}
            linhas={festas}
            total={[t.total, soma(f => f.n), soma(f => f.pessoas), ...PARTES.map(p => num(soma(f => f.partes[p].qtd))), euros(soma(f => f.valor))]}
          />
        </Cartao>
        <Cartao titulo={t.r_mapa} nota={t.r_mapa_nota}><MapaCalor linhas={t.dias} colunas={HORAS} valor={(l, c) => d.mapa[l][c] ?? 0} /></Cartao>
        <Cartao titulo={t.r_produtos} nota={t.r_produtos_nota} className="2xl:row-span-2">
          <Tabela excel={`${t.r_produtos} ${periodo}`} cabecas={[t.r_produto, t.r_qtd, t.r_c_valor]} linhas={d.produtos.map(p => [p.nome, num(p.qtd), euros(p.valor)])} />
        </Cartao>
        <Cartao titulo={t.r_categorias}><Barras percentagem formato={euros} dados={d.categorias.map(c => ({ nome: tb.categorias[c.chave] ?? c.chave, valor: c.valor }))} /></Cartao>
        <Cartao titulo={t.r_metodos} nota={t.r_metodos_nota}><Barras percentagem formato={euros} dados={d.metodos.map(m => ({ nome: tb.metodos[m.chave] ?? m.chave, valor: m.valor }))} /></Cartao>
        {grupos(t.r_origem, d.origem, k => tb.origens[k] ?? k)}
        {grupos(t.r_cliente, d.tipoCliente, k => (k === 'B2B' ? tl.empresarial : tl.particular))}
        {grupos(t.r_equipa, d.equipa, k => k || t.r_site)}
        <Cartao titulo={t.r_iva}>
          <Tabela excel={`${t.r_iva} ${periodo}`} cabecas={[t.r_iva_taxa, t.r_iva_base, t.r_iva_valor]} linhas={d.iva.map(x => [`${x.taxa}%`, euros(x.base), euros(x.iva)])} />
        </Cartao>
        {d.codigos.length > 0 && (
          <Cartao titulo={t.r_codigos}><Tabela excel={`${t.r_codigos} ${periodo}`} cabecas={[t.r_codigo, t.r_n, t.r_c_desconto, t.r_c_valor]} linhas={d.codigos.map(c => [c.chave, c.n, euros(c.desconto), euros(c.valor)])} /></Cartao>
        )}
        {d.autoconsumo.length > 0 && (
          <Cartao titulo={t.r_auto} nota={t.r_auto_nota}><Tabela excel={`${t.r_auto} ${periodo}`} cabecas={[t.c_nome, t.r_qtd, t.r_c_valor]} linhas={d.autoconsumo.map(c => [c.nome, num(c.qtd), euros(c.valor)])} /></Cartao>
        )}
      </div>
    </div>
  )
}
