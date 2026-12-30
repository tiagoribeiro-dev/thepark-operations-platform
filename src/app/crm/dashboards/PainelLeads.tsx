'use client'
import Link from '@/app/components/LinkLista'
import { useLanguage } from '@/context/LanguageContext'
import type { DadosLeads } from '@/lib/crm/dadosDashboards'
import { Barras, Cartao, Colunas, Numero, Tabela, num, pct } from '../Graficos'
import { useTextosDados } from '../textosDados'
import { useTextosEnquiry, dataPT } from '../leads/textos'

/** "2026-12" -> "dez" (ou "dez 26" em janeiro e no primeiro) */
export const nomeMes = (mes: string, i: number, lingua: string) => {
  const d = new Date(`${mes}-15T12:00:00Z`)
  const nome = d.toLocaleDateString(lingua === 'en' ? 'en-GB' : 'pt-PT', { month: 'short' }).replace('.', '')
  return i === 0 || mes.endsWith('-01') ? `${nome} ${mes.slice(2, 4)}` : nome
}

export default function PainelLeads({ d, periodo }: { d: DadosLeads; periodo: string }) {
  const t = useTextosDados()
  const tl = useTextosEnquiry()
  const { language } = useLanguage()
  const r = d.resumo
  const horas = (h: number | null) => (h === null ? '—' : h < 1 ? t.un_min.replace('{n}', num(h * 60)) : h < 72 ? t.un_horas.replace('{n}', num(h, h < 10 ? 1 : 0)) : t.un_dias.replace('{n}', num(h / 24, 1)))
  const dias = (n: number | null) => (n === null ? '—' : t.un_dias.replace('{n}', num(n, 1)))

  type Grupo = DadosLeads['origem']
  const grupos = (titulo: string, lista: Grupo, nome: (k: string) => string) => (
    <Cartao titulo={titulo}>
      <Tabela
        excel={`${titulo} ${periodo}`}
        cabecas={['', t.c_recebidas, t.c_ganhas, t.c_perdidas, t.c_abertas, t.c_conversao, t.c_contacto]}
        linhas={lista.map(g => [nome(g.chave) || t.sem_nome, g.recebidas, g.ganhas, g.perdidas, g.abertas, pct(g.conversao), horas(g.horasContacto)])}
      />
    </Cartao>
  )
  const listaLeads = (titulo: string, lista: { _id: string; nome: string; empresa: string; fase: string; responsavel: string; extra: string }[], cabeca: string) => (
    <Cartao titulo={`${titulo} (${lista.length})`}>
      {lista.length === 0 ? <p className="text-sm text-gray-400">{t.l_nenhuma}</p> : (
        <div className="max-h-80 overflow-y-auto">
          <Tabela excel={titulo} cabecas={[t.c_lead, t.c_fase, t.f_responsavel, cabeca]} linhas={lista.map(l => [
            <Link key={l._id} href={`/crm/leads/${l._id}`} className="text-park-700 hover:underline">{l.nome}{l.empresa && <span className="text-gray-500"> · {l.empresa}</span>}</Link>,
            tl.fases[l.fase] ?? l.fase, l.responsavel || '—', l.extra,
          ])} />
        </div>
      )}
    </Cartao>
  )
  const faixa = (p: DadosLeads['paradas'][number]) =>
    p.desde === 0 ? t.l_dias_zero : p.ate === null ? t.l_dias_mais.replace('{n}', String(p.desde)) : p.ate === p.desde ? t.l_dias_um.replace('{n}', String(p.desde)) : t.l_dias_entre.replace('{a}', String(p.desde)).replace('{b}', String(p.ate))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 2xl:grid-cols-8 gap-3">
        <Numero titulo={t.l_recebidas} valor={num(r.recebidas)} n={r.recebidas} antes={d.antes.recebidas} />
        <Numero titulo={t.l_contacto} valor={horas(r.horasContacto)} n={r.horasContacto} antes={d.antes.horasContacto} subirEBom={false} />
        <Numero titulo={t.l_24h} valor={pct(r.em24h)} n={r.em24h} antes={d.antes.em24h} />
        <Numero titulo={t.l_conversao} valor={pct(r.conversao)} n={r.conversao} antes={d.antes.conversao} nota={t.l_conversao_nota.replace('{v}', pct(r.conversaoFechadas))} />
        <Numero titulo={t.l_ganhar} valor={dias(r.diasGanhar)} n={r.diasGanhar} antes={d.antes.diasGanhar} subirEBom={false} />
        <Numero titulo={t.l_perdidas} valor={`${num(r.perdidas)} (${pct(r.taxaPerda)})`} n={r.taxaPerda} antes={d.antes.taxaPerda} subirEBom={false} />
        <Numero titulo={t.l_abertas} valor={num(d.agora.abertas)} />
        <Numero titulo={t.l_paradas7} valor={num(d.agora.paradas7)} />
      </div>

      {/* A taxa de conversão ao contrário: o que aconteceu às que não foram ganhas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Cartao titulo={t.l_nao_fecharam} nota={t.l_nao_fecharam_nota.replace('{n}', num(r.recebidas - r.ganhas)).replace('{t}', num(r.recebidas)).replace('{p}', pct(r.recebidas ? 1 - (r.conversao ?? 0) : null))}>
          <Barras percentagem vazio={t.l_nenhuma} dados={d.naoFechadas.map(x => {
            const [tipo, k] = x.chave.split(':')
            return { nome: tipo === 'semMotivo' ? t.l_perdida_fase.replace('{f}', tl.fases[k] ?? k) : tipo === 'lost' ? t.l_perdida.replace('{m}', tl.motivos[k] ?? t.l_sem_motivo) : t.l_aberta.replace('{f}', tl.fases[k] ?? k), valor: x.n }
          })} />
        </Cartao>
        {listaLeads(t.l_escritos, d.motivosEscritos.map(l => ({ ...l, extra: l.texto })), t.c_motivo)}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4">
        <Cartao titulo={t.l_funil} nota={t.l_funil_nota}>
          <Barras dados={d.funil.map(f => ({ nome: tl.fases[f.fase], valor: f.n, nota: [pct(f.doTotal), f.daAnterior === null ? '' : pct(f.daAnterior)].filter(Boolean).join(' · ') }))} />
        </Cartao>
        <Cartao titulo={t.l_meses}>
          <Colunas series={[t.c_recebidas, t.c_ganhas]} dados={d.meses.map((m, i) => ({ nome: nomeMes(m.mes, i, language), valores: [m.recebidas, m.ganhas] }))} />
        </Cartao>
        <Cartao titulo={t.l_paradas}>
          <Barras percentagem dados={d.paradas.map(p => ({ nome: faixa(p), valor: p.n }))} vazio={t.l_nenhuma} />
        </Cartao>
        {listaLeads(t.l_lista_paradas, d.listaParadas.map(l => ({ ...l, extra: String(l.dias) })), t.c_dias)}
        {listaLeads(t.l_data_passada, d.dataPassada.map(l => ({ ...l, extra: dataPT(l.data) })), t.c_data)}
        <Cartao titulo={t.l_fases}><Barras percentagem dados={d.fases.map(f => ({ nome: tl.fases[f.chave], valor: f.n }))} /></Cartao>
        {grupos(t.l_origem, d.origem, k => tl.origens[k] ?? k)}
        {grupos(t.l_evento, d.tipoEvento, k => tl.tiposEvento[k] ?? k)}
        {grupos(t.l_cliente, d.tipoCliente, k => (k === 'B2B' ? tl.empresarial : tl.particular))}
        {grupos(t.l_responsavel, d.responsavel, k => k)}
        {d.campanha.length > 0 && grupos(t.l_campanha, d.campanha, k => k)}
        {d.formulario.length > 0 && grupos(t.l_formulario, d.formulario, k => k)}
        <Cartao titulo={t.l_trabalho} nota={t.l_trabalho_nota}>
          <Tabela excel={`${t.l_trabalho} ${periodo}`} cabecas={['', t.c_chamadas, t.c_atendidas, t.c_emails, t.c_notas, t.c_tarefas, t.c_feitas, t.c_atrasadas]} linhas={d.trabalho.map(x => [x.nome, x.chamadas, x.atendidas, x.emails, x.notas, x.tarefas, x.feitas, x.atrasadas])} />
        </Cartao>
        <Cartao titulo={t.l_motivos}><Barras percentagem dados={d.perdas.motivos.map(m => ({ nome: tl.motivos[m.chave] ?? t.sem_nome, valor: m.n }))} /></Cartao>
        <Cartao titulo={t.l_perdas_fase}><Barras percentagem dados={d.perdas.fases.map(f => ({ nome: tl.fases[f.chave] ?? f.chave, valor: f.n }))} /></Cartao>
        <Cartao titulo={t.l_tempos} nota={t.l_tempos_nota}><Barras dados={d.temposFase.map(f => ({ nome: tl.fases[f.fase], valor: f.dias, nota: `(${f.n})` }))} formato={n => num(n, 1)} /></Cartao>
        <Cartao titulo={t.l_semana}><Colunas rotulos series={[t.c_recebidas]} dados={d.semana.map((n, i) => ({ nome: t.dias[i], valores: [n] }))} /></Cartao>
        <Cartao titulo={t.l_horas}><Colunas series={[t.c_recebidas]} dados={d.horas.map((n, i) => ({ nome: String(i), valores: [n] }))} /></Cartao>
      </div>
    </div>
  )
}
