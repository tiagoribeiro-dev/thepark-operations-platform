'use client'
import { Suspense, useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { MinusIcon, PlusIcon, CheckIcon, ArrowLeftIcon, UserIcon, SparklesIcon, BanknotesIcon } from '@heroicons/react/24/outline'
import { useTextosBooking, euros, hojeISO, somarDias, dataPT } from '../textos'
import { useSession } from 'next-auth/react'
import { criadorDaLead, responsaveisDe, textoDivisao } from '@/lib/crm/responsaveis'
import { feriado, fimDeSemana } from '@/lib/crm/feriados'
import { eGrupo, faltaAoGrupo, MENUS_FESTA, MIN_GRUPO, PRODUTOS_PACK, TB_SOB_CONSULTA } from '@/lib/crm/grupos'
import { hhmm, horasLivres, minutos, preReservaNoCaminho, verHora, type Ocupacao } from '@/lib/crm/campos'
import Disponibilidade from '@/app/components/Disponibilidade'
import { HORAS } from '@/app/components/SeletorHora'
import {
  useCarrinho, usePagamento, EscolherProdutos, Cartoes, ResumoCarrinho, Pagamento, DadosFatura, Confirmar, FISCAL_VAZIO, ATIVIDADES, BALCAO, caixa, postJSON, emitirFatura, type Fiscal, type Produto,
} from '../Loja'

const TIPO_POR_CATEGORIA: Record<string, string> = { party: 'kids_party', teambuilding: 'teambuilding', school: 'school', room: 'room_rental' }
const CATEGORIA_POR_TIPO: Record<string, string> = { kids_party: 'party', teambuilding: 'teambuilding', school: 'school', room_rental: 'room', experience: 'experience' }
const FESTA = { semana: 'aniversarios-semana', fds: 'aniversarios-fim-de-semana' }
const CATERING = ['coffee-break', 'sandochas', 'sandochas-vegan', 'volante', 'volante-vegan']
const ORIGENS = ['walk_in', 'phone', 'whatsapp', 'email', 'other'] as const
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const ICONES = [SparklesIcon, UserIcon, BanknotesIcon]
type ClienteCRM = { _id: string; nome: string; apelido?: string; email?: string; telefone?: string; tipo?: string; empresa?: Partial<Fiscal>; nif?: string; morada?: string; codigoPostal?: string; cidade?: string }

const agoraArredondado = () => {
  const d = new Date()
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export default function Pagina() {
  return (
    <Suspense>
      <NovaReserva />
    </Suspense>
  )
}

// Nova reserva em 3 passos: atividade e hora (no mesmo ecrã), cliente, pagamento
function NovaReserva() {
  const t = useTextosBooking()
  const router = useRouter()
  const params = useSearchParams()
  const carrinho = useCarrinho(2)
  const { produtos, itens, pessoas, mudarPessoas, total, trocar } = carrinho
  const [passo, setPasso] = useState(0)
  const [categoria, setCategoria] = useState('experience')
  const [comExtras, setComExtras] = useState(false)
  const [nome, setNome] = useState('')
  const [telefone, setTelefone] = useState('')
  const [email, setEmail] = useState('')
  const [fiscal, setFiscal] = useState<Fiscal>(FISCAL_VAZIO)
  const [notas, setNotas] = useState('')
  const [aniversariante, setAniversariante] = useState('')
  const [idade, setIdade] = useState('')
  // Vindo do Calendário: já com o dia escolhido
  const [data, setData] = useState(/^\d{4}-\d{2}-\d{2}$/.test(params.get('data') ?? '') ? params.get('data')! : hojeISO())
  const [hora, setHora] = useState(() => (HORAS.includes(agoraArredondado()) ? agoraArredondado() : '15:00'))
  const [duracao, setDuracao] = useState(0) // minutos, quando se arrasta o bloco na disponibilidade
  const [camposDela, setCamposDela] = useState<number[]>([]) // campos de jogo escolhidos, de 1 a 3
  const marcarHora = (h: string, d: number, c: number[]) => { setHora(h); setDuracao(d); setCamposDela(c) }
  const [origem, setOrigem] = useState<string>('walk_in')
  const [sugestoes, setSugestoes] = useState<ClienteCRM[]>([])
  const [doDia, setDoDia] = useState<(Ocupacao & { nome: string; preReserva?: boolean; fechado?: boolean })[] | null>(null)
  const [sinal, setSinal] = useState<{ como: '%' | 'pessoas' | '€'; valor: string }>({ como: '%', valor: '' }) // quanto paga agora; vazio = tudo
  const [mensagem, setMensagem] = useState('')
  const [aConfirmar, setAConfirmar] = useState(false)
  const [aCriar, setACriar] = useState(false)
  const [erro, setErro] = useState('')

  const n = Number(sinal.valor.replace(',', '.')) || 0
  // "Pagou 10 pessoas" é a parte do total de 10 das pessoas da reserva
  const parte = sinal.como === '%' ? (total * n) / 100 : sinal.como === 'pessoas' ? (total * n) / pessoas : n * 100
  const agora = parte > 0 && parte < total ? Math.round(parte) : total
  const sinalTexto = sinal.como === '%' ? `${sinal.valor}%` : sinal.como === 'pessoas' ? t.pessoas_n.replace('{n}', sinal.valor) : euros(agora)
  const pag = usePagamento(carrinho.faturacao, agora, agora !== total && !carrinho.faturacao?.sinal)

  // Conta empresarial: a fatura vai para a empresa; pessoal: para a própria pessoa (se já tiver NIF)
  const faturarA = (c: ClienteCRM) => {
    const a = c.tipo === 'B2B' ? c.empresa : { ...c, nome: [c.nome, c.apelido].filter(Boolean).join(' ') }
    if (a?.nif) setFiscal(f => ({ ...f, nome: a.nome ?? '', nif: a.nif ?? '', morada: a.morada ?? '', codigoPostal: a.codigoPostal ?? '', cidade: a.cidade ?? '', email: a.email ?? '', pais: (c.tipo === 'B2B' && c.empresa?.pais) || 'PT' }))
  }

  // Vindo de uma lead (Fazer a reserva): já com os dados do cliente, o dia, a hora e a atividade
  const lead = params.get('lead') ?? ''
  const [daLead, setDaLead] = useState<any>(null)
  const eu = useSession().data?.user
  // Quem fecha é quem faz a reserva, ou as pessoas da lead se forem várias (ver vendasPagas)
  const dividida = daLead ? textoDivisao(criadorDaLead(daLead), daLead.outrosResponsaveis?.length ? responsaveisDe(daLead) : [{ id: eu?.id ?? '', nome: eu?.name ?? '' }]) : ''
  useEffect(() => {
    if (!lead) return
    fetch(`/api/crm/enquiries/${lead}`).then(r => (r.ok ? r.json() : null)).then(j => {
      const e = j?.enquiry
      if (!e) return
      setDaLead(e)
      setNome([e.nome, e.apelido].filter(Boolean).join(' '))
      setEmail(e.email ?? '')
      setTelefone(e.telefone ?? '')
      if (e.tipoCliente === 'B2B') setFiscal(f => ({ ...f, nome: e.empresa ?? '' }))
      if (e.cliente) faturarA(e.cliente)
      const dia = e.bloqueio?.data || e.dataPretendida
      const h = e.bloqueio?.hora || e.horaPretendida
      if (dia) setData(dia)
      if (HORAS.includes(h)) marcarHora(h, e.bloqueio?.minutos || 0, e.bloqueio?.campos ?? [])
      if (e.bloqueio?.pessoas || e.pessoas) mudarPessoas(e.bloqueio?.pessoas || e.pessoas)
      if (CATEGORIA_POR_TIPO[e.tipoEvento]) setCategoria(CATEGORIA_POR_TIPO[e.tipoEvento])
      // Os produtos que o cliente confirmou na pré-reserva, com o mesmo desconto
      const linhas: { produto: string; quantidade: number; descontoCentimos?: number }[] = e.bloqueio?.linhas ?? []
      if (linhas.length) carrinho.encher(linhas.map(l => ({ produtoId: String(l.produto), quantidade: l.quantidade })))
      const desconto = linhas.reduce((s, l) => s + (l.descontoCentimos || 0), 0)
      if (desconto) {
        carrinho.setEmPercentagem(false)
        carrinho.setDesconto((desconto / 100).toFixed(2).replace('.', ','))
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lead])

  // O que já ocupa os campos nesse dia: reservas e pré-reservas das leads
  useEffect(() => {
    let atual = true
    setDoDia(null)
    fetch(`/api/crm/disponibilidade?${new URLSearchParams({ de: data, ate: data, lead })}`)
      .then(r => (r.ok ? r.json() : { dias: {} }))
      .then(j => atual && setDoDia(j.dias[data] ?? []))
    return () => { atual = false }
  }, [data, lead])

  // Festas: o preço certo (semana ou fim de semana e feriados) segue o dia escolhido
  const codigoFesta = fimDeSemana(data) ? FESTA.fds : FESTA.semana
  useEffect(() => {
    const outro = itens.find(x => Object.values(FESTA).includes(x.produto.codigo ?? '') && x.produto.codigo !== codigoFesta)
    const certo = produtos?.find(p => p.codigo === codigoFesta)
    if (outro && certo) trocar(outro.produto._id, certo)
  }, [codigoFesta, itens, produtos, trocar])
  const visivel = useCallback((p: Produto) => p.categoria !== 'party' || !Object.values(FESTA).includes(p.codigo ?? '') || p.codigo === codigoFesta, [codigoFesta])
  const grupo = eGrupo(itens)
  useEffect(() => {
    if (grupo && pessoas < MIN_GRUPO) mudarPessoas(MIN_GRUPO)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grupo])
  const faltaGrupo = faltaAoGrupo(itens, pessoas)

  // Procura no CRM enquanto se escreve o nome, email ou telemóvel
  const procura = [email, telefone, nome].map(s => s.trim()).find(s => s.length >= 3) ?? ''
  useEffect(() => {
    if (!procura) return setSugestoes([])
    const id = setTimeout(() => {
      fetch(`/api/crm/clientes?q=${encodeURIComponent(procura)}`)
        .then(r => (r.ok ? r.json() : { clientes: [] }))
        .then(j => setSugestoes((j.clientes ?? []).slice(0, 4)))
    }, 300)
    return () => clearTimeout(id)
  }, [procura])
  const outros = sugestoes.filter(c => (c.email ?? '') !== email.trim().toLowerCase()) // o escolhido já não aparece
  const escolherCliente = (c: ClienteCRM) => {
    setNome([c.nome, c.apelido].filter(Boolean).join(' '))
    setEmail(c.email ?? '')
    setTelefone(c.telefone ?? '')
    faturarA(c)
    setSugestoes([])
  }

  const tipo = itens.map(x => TIPO_POR_CATEGORIA[x.produto.categoria]).find(Boolean) ?? 'experience'
  const soSala = itens.some(x => x.produto.categoria === 'room') && !itens.some(x => ['experience', 'party', 'teambuilding', 'school'].includes(x.produto.categoria))
  const campos = !soSala && doDia ? verHora(doDia, hora, pessoas, duracao || undefined) : null
  // Por cima de uma pré-reserva avisa e deixa criar; as horas fechadas não
  const bloqueada = !soSala && doDia ? preReservaNoCaminho(doDia, { hora, pessoas, minutos: duracao || undefined, campos: camposDela }) : undefined
  const motivoBloqueio = bloqueada && (bloqueada.fechado ? t.k_fechada : t.k_bloqueada.replace('{n}', bloqueada.nome))
  const livres = campos && campos.rondas !== 1 ? horasLivres(doDia!, hora, pessoas, 4, '10:00', '20:00', duracao || undefined) : []
  const emailMau = !!email.trim() && !EMAIL.test(email.trim())
  const clienteOk = nome.trim() && telefone.trim() && email.trim() && !emailMau
  const marcada = !soSala && duracao > 0
  const horas = marcada ? duracao / 60 : Math.max(0.25, Math.max(0, ...itens.map(x => x.produto.duracaoMinutos || 0)) / 60 || 1)
  const paga = !!pag.metodo && total > 0
  const ultimo = itens.length > 0 && total === 0 ? 1 : 2 // sem nada a pagar (Free Try Out) não há passo do pagamento

  const criar = async (forcar = !!bloqueada): Promise<void> => {
    setAConfirmar(false)
    setErro('')
    setACriar(true)
    try {
      const r = await postJSON('/api/crm/bookings', {
        ...(lead ? { enquiryId: lead } : {}), estado: 'booked', tipo, origem: lead ? 'enquiry' : origem, data, hora, horas, horasMarcadas: marcada, campos: soSala ? [] : camposDela, pessoas, forcar,
        nomeCliente: nome.trim(), telefoneCliente: telefone.trim(), emailCliente: email.trim(), notas: notas.trim(),
        tipoCliente: fiscal.nif.startsWith('5') ? 'B2B' : 'B2C', empresa: fiscal,
        codigoPromocional: carrinho.codigo?.codigo ?? '',
        ...(tipo === 'kids_party' ? { festa: { aniversariante: aniversariante.trim(), idade } } : {}),
        descricao: itens.map(x => `${x.quantidade}x ${x.produto.nome}`).join(', ').slice(0, 500),
        itens: carrinho.paraGravar,
        ...(paga ? { pagamento: { partes: pag.pagamentos, nota: agora < total ? `${t.k_sinal} ${sinalTexto}` : '' } } : {}),
      })
      const j = await r.json().catch(() => ({}))
      // Pré-reserva feita entretanto: ainda não tinha visto o aviso
      if (j.error === 'pre_reserva' && confirm(`${t.k_bloqueada.replace('{n}', j.nome)} ${t.c_mesmo_assim}`)) return criar(true)
      if (!r.ok) throw new Error(j.error === 'fechado' ? t.k_fechada : j.error === 'pre_reserva' ? t.k_bloqueada.replace('{n}', j.nome) : t.erro)
      if (j.jaExistia) return router.push(`/bookings/${j._id}`) // a lead já tinha reserva
      if (mensagem.trim()) await postJSON(`/api/crm/bookings/${j._id}/mensagens`, { texto: mensagem.trim(), importante: true })
      if (paga && pag.saiJa) {
        // Se a fatura falhar a reserva já existe: o motivo aparece na página dela, onde se tenta outra vez
        const f = await emitirFatura(j._id, { nif: fiscal.nif, nome: fiscal.nome.trim() || nome.trim() })
        if (f.erro !== undefined) sessionStorage.setItem(`fatura-${j._id}`, f.erro || t.erro)
      }
      router.push(`/bookings/${j._id}`)
    } catch (e: any) {
      setErro(e?.message || t.erro)
      setACriar(false)
    }
  }

  // Cada passo só deixa avançar quando está completo
  const falta = (p: number) =>
    p === 0
      ? !itens.some(x => ATIVIDADES.includes(x.produto.categoria)) ? t.n_escolha : faltaGrupo ? t.k_falta_grupo[faltaGrupo] : !data || !hora ? t.data_hora : motivoBloqueio ? motivoBloqueio : ''
      : p === 1 ? (clienteOk ? '' : emailMau ? t.w_email_mau : t.w_falta_cliente)
      : paga ? pag.falta : ''
  // Vai para o passo p se os anteriores estiverem completos (a seguir ao último: acabar)
  const irPara = (p: number) => {
    for (let i = 0; i < p; i++) {
      const e = falta(i)
      if (e) { setPasso(i); setErro(e); return }
    }
    setErro('')
    if (p > ultimo) return setAConfirmar(true)
    setPasso(p)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const hoje = hojeISO()
  const porCodigo = (codigos: string[]) => codigos.flatMap(c => produtos?.filter(p => p.codigo === c) ?? [])
  const bloco = (titulo: string, lista: Produto[]) => lista.length > 0 && (
    <div>
      <h3 className="font-bold text-gray-900 mb-2">{titulo}</h3>
      <Cartoes carrinho={carrinho} lista={lista} />
    </div>
  )
  // O que se oferece a seguir a cada atividade
  const aSeguir = (c: string) => (
    <div className="space-y-5">
      {c === 'party' && (
        <p className="text-sm text-gray-600">
          {fimDeSemana(data) ? t.k_preco_fds : t.k_preco_semana}{feriado(data) ? ` · ${t.k_feriado.replace('{n}', feriado(data))}` : ''} · {t.k_regras_festa}
        </p>
      )}
      {c === 'teambuilding' && <p className="text-sm text-gray-600">{t.k_regras_tb}</p>}
      {c === 'teambuilding' && pessoas >= TB_SOB_CONSULTA && <p className="rounded-xl bg-amber-50 text-amber-900 px-3 py-2 text-sm font-medium">{t.k_tb_consulta}</p>}
      {c === 'party' && bloco(t.k_menus, porCodigo(MENUS_FESTA))}
      {c === 'teambuilding' && bloco(t.k_bebidas, porCodigo(PRODUTOS_PACK))}
      {c === 'teambuilding' && bloco(t.k_catering, porCodigo(CATERING))}
      <div className="border-t border-gray-100 pt-4 space-y-4">
        <button type="button" onClick={() => setComExtras(!comExtras)} aria-expanded={comExtras} className="flex items-center gap-2 font-semibold text-park-700 hover:text-park-900">
          {comExtras ? <MinusIcon className="h-5 w-5" /> : <PlusIcon className="h-5 w-5" />}
          {t.k_snacks}
        </button>
        {comExtras && <EscolherProdutos carrinho={carrinho} permitidas={BALCAO} />}
      </div>
    </div>
  )
  const cartao = 'bg-white rounded-3xl shadow-sm border border-gray-100 p-4 sm:p-6'
  const redondo = 'h-11 w-11 rounded-full border-2 border-park-200 text-park-700 flex items-center justify-center hover:bg-park-50'

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <h1 className="text-2xl font-bold text-gray-900 shrink-0">{t.nova}</h1>
        <ol className={`grid ${ultimo === 1 ? 'grid-cols-2' : 'grid-cols-3'} gap-2 flex-1 lg:max-w-3xl lg:ml-auto`}>
          {t.n_passos.slice(0, ultimo + 1).map((n, i) => {
            const Icone = i < passo ? CheckIcon : ICONES[i]
            return (
              <li key={n}>
                <button
                  onClick={() => irPara(i)}
                  aria-current={i === passo ? 'step' : undefined}
                  className={`w-full h-full flex items-center justify-center gap-2 py-2.5 px-1 rounded-2xl font-semibold text-xs sm:text-base border-2 transition ${
                    i === passo ? 'bg-park-600 border-park-600 text-white shadow-md' : i < passo ? 'bg-park-100 border-park-200 text-park-800' : 'bg-white border-gray-100 text-gray-500'
                  }`}
                >
                  <Icone className="h-5 w-5 shrink-0" />
                  {n}
                </button>
              </li>
            )
          })}
        </ol>
      </div>

      <div className={`grid grid-cols-1 gap-4 items-start ${passo === 0 ? 'lg:grid-cols-[minmax(0,1fr)_24rem] 2xl:grid-cols-[minmax(0,1fr)_27rem_21rem]' : 'max-w-5xl mx-auto lg:grid-cols-[minmax(0,1fr)_22rem]'}`}>
        {passo === 0 && (
          <>
            <section className={`${cartao} lg:row-span-2 2xl:row-span-1`}>
              <EscolherProdutos carrinho={carrinho} permitidas={ATIVIDADES} inicial={categoria} so={visivel} depois={aSeguir} />
            </section>
            <section className={`${cartao} space-y-4`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-bold text-gray-900">{t.n_quantas}</h2>
                <div className="flex items-center gap-2">
                  <button onClick={() => mudarPessoas(pessoas - 1)} aria-label="-1" className={redondo}><MinusIcon className="h-5 w-5" /></button>
                  <input value={pessoas} onChange={e => mudarPessoas(Number(e.target.value) || 1)} inputMode="numeric" aria-label={t.n_quantas} className="w-14 text-center text-2xl font-bold focus:outline-none" />
                  <button onClick={() => mudarPessoas(pessoas + 1)} aria-label="+1" className={redondo}><PlusIcon className="h-5 w-5" /></button>
                </div>
              </div>
              {soSala ? (
                <div className="grid grid-cols-2 gap-3">
                  <input type="date" value={data} min={hoje} onChange={e => e.target.value && setData(e.target.value)} aria-label={t.data} className={caixa} />
                  <select value={hora} onChange={e => setHora(e.target.value)} aria-label={t.hora} className={caixa}>{HORAS.map(h => <option key={h}>{h}</option>)}</select>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    {[[hoje, t.hoje], [somarDias(hoje, 1), t.n_amanha]].map(([d, n]) => (
                      <button key={d} onClick={() => setData(d)} aria-pressed={data === d} className={`py-2 rounded-xl border-2 font-semibold ${data === d ? 'bg-park-600 border-park-600 text-white' : 'border-park-200 text-park-800 hover:border-park-500'}`}>{n}</button>
                    ))}
                  </div>
                  <Disponibilidade data={data} aoData={setData} hora={hora} duracao={duracao} campos={camposDela} aoHora={marcarHora} pessoas={pessoas} lead={lead} />
                </>
              )}
              {campos && (bloqueada || campos.rondas !== 1) && (
                <div className={`rounded-xl px-3 py-2 text-sm ${campos.rondas && !bloqueada ? 'bg-amber-50 text-amber-900' : 'bg-red-50 text-red-800'}`}>
                  <p className="font-medium">{motivoBloqueio ? motivoBloqueio : campos.rondas ? t.c_rondas.replace('{l}', String(campos.livres)).replace('{r}', String(campos.rondas)) : t.c_cheio.replace('{h}', hora)}</p>
                  {livres.length > 0 && (
                    <p className="mt-1 flex flex-wrap items-center gap-1">
                      <span>{t.c_sugestoes}</span>
                      {livres.map(h => <button key={h} onClick={() => setHora(h)} className="px-2 py-0.5 rounded-full bg-white border border-current/20 font-semibold hover:bg-gray-50">{h}</button>)}
                    </p>
                  )}
                  {(bloqueada ? !bloqueada.fechado : !campos.rondas) && <p className="text-xs mt-1">{t.c_mesmo_assim}</p>}
                </div>
              )}
            </section>
          </>
        )}

        {passo === 1 && (
          <section className={`${cartao} space-y-4`}>
            <h2 className="text-xl font-bold text-gray-900">{t.n_cliente}</h2>
            <input value={nome} onChange={e => setNome(e.target.value)} placeholder={`${t.w_nome_ph} *`} aria-label={t.w_nome_ph} maxLength={160} className={caixa} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input type="tel" value={telefone} onChange={e => setTelefone(e.target.value)} placeholder={`${t.telefoneCliente} *`} aria-label={t.telefoneCliente} maxLength={30} className={caixa} />
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email *" aria-label="Email" maxLength={200} className={caixa} />
            </div>
            {outros.length > 0 && (
              <div className="rounded-xl border border-park-100 bg-park-50/60 p-2">
                <p className="text-xs text-gray-500 mb-1">{t.w_existe}</p>
                {outros.map(c => (
                  <button key={c._id} onClick={() => escolherCliente(c)} className="block w-full text-left px-2 py-1.5 rounded-lg hover:bg-white text-sm">
                    <span className="font-medium text-gray-900">{[c.nome, c.apelido].filter(Boolean).join(' ')}</span>
                    <span className="text-gray-500 text-xs"> · {[c.telefone, c.email].filter(Boolean).join(' · ')}</span>
                  </button>
                ))}
              </div>
            )}
            {tipo === 'kids_party' && (
              <div className="grid grid-cols-3 gap-4">
                <input value={aniversariante} onChange={e => setAniversariante(e.target.value)} placeholder={t.aniversariante} aria-label={t.aniversariante} maxLength={100} className={`${caixa} col-span-2`} />
                <input value={idade} onChange={e => setIdade(e.target.value.replace(/\D/g, ''))} inputMode="numeric" maxLength={3} placeholder={t.idade} aria-label={t.idade} className={caixa} />
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {!lead && (
                <select value={origem} onChange={e => setOrigem(e.target.value)} aria-label={t.w_origem} className={caixa}>
                  {ORIGENS.map(o => <option key={o} value={o}>{t.w_origem} {t.origens[o]}</option>)}
                </select>
              )}
              <input value={notas} onChange={e => setNotas(e.target.value)} maxLength={5000} placeholder={t.notas} aria-label={t.notas} className={caixa} />
            </div>
            <textarea value={mensagem} onChange={e => setMensagem(e.target.value)} rows={2} maxLength={2000} placeholder={t.w_mensagem_ph} aria-label={t.w_mensagem_ph} className={caixa} />
            <details className="rounded-2xl border border-gray-200 p-4">
              <summary className="font-semibold text-gray-800 cursor-pointer">{t.k_dados_fatura}</summary>
              <div className="mt-3"><DadosFatura v={fiscal} aoMudar={setFiscal} copiar={{ nome: nome.trim(), email: email.trim() }} /></div>
            </details>
          </section>
        )}

        {passo === 2 && (
          <section className={`${cartao} space-y-5`}>
            <h2 className="text-xl font-bold text-gray-900">{t.n_pagamento}</h2>
            <Pagamento p={pag} extras={[['', t.w_ainda_nao]]} />
            {paga && (
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700">{t.k_quanto}</p>
                <div className="flex flex-wrap items-center gap-2">
                  {['', '10', '20', '30', '50'].map(x => {
                    const escolhido = sinal.como === '%' && sinal.valor === x
                    return <button key={x || 'tudo'} onClick={() => setSinal({ como: '%', valor: x })} aria-pressed={escolhido} className={`px-4 py-2 rounded-xl border-2 font-semibold ${escolhido ? 'bg-park-600 text-white border-park-600' : 'border-park-200 text-park-800 hover:border-park-500'}`}>{x ? `${x}%` : t.k_tudo}</button>
                  })}
                  <span className="ml-auto text-xl font-bold text-gray-900">{euros(agora)}</span>
                </div>
                {/* Ou escreve-se: a percentagem, quantas pessoas pagou, ou quanto pagou */}
                <div className="flex flex-wrap items-center gap-3 text-sm text-gray-600">
                  {([['%', '%', 5, /[^\d.,]/g], ['pessoas', t.k_sinal_pessoas, 3, /\D/g], ['€', '€', 8, /[^\d.,]/g]] as const).map(([como, rotulo, max, fora]) => (
                    <label key={como} className="flex items-center gap-1">
                      <input value={sinal.como === como ? sinal.valor : ''} onChange={e => setSinal({ como, valor: e.target.value.replace(fora, '') })} inputMode={como === 'pessoas' ? 'numeric' : 'decimal'} maxLength={max} aria-label={`${t.k_sinal} (${rotulo})`} className="w-20 px-3 py-2 text-right border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500" />{rotulo}
                    </label>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        <aside className="lg:sticky lg:top-28 bg-white rounded-3xl shadow-md border border-gray-100 p-5 space-y-4">
          <p className="font-bold text-gray-900">{t.w_carrinho}</p>
          <ul className="text-sm text-gray-700 space-y-0.5 border-b border-gray-100 pb-3">
            <li>{t.pessoas_n.replace('{n}', String(pessoas))} · {dataPT(data)} · <b>{hora}{marcada && `–${hhmm(minutos(hora) + duracao)}`}</b>{!soSala && camposDela.length > 0 && ` · ${t.camposJogo} ${camposDela.join(', ')}`}</li>
            {nome.trim() && <li className="font-medium">{nome}</li>}
          </ul>
          <ResumoCarrinho carrinho={carrinho} dividida={dividida} quando={{ data, hora }} />
          {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
          <div className="flex gap-2">
            {passo > 0 && (
              <button onClick={() => { setErro(''); setPasso(passo - 1) }} aria-label={t.n_voltar} className="px-4 rounded-2xl border-2 border-gray-200 text-gray-600 hover:bg-gray-50"><ArrowLeftIcon className="h-5 w-5" /></button>
            )}
            <button onClick={() => irPara(passo + 1)} disabled={aCriar} className="flex-1 py-4 text-base font-bold rounded-2xl bg-park-600 text-white hover:bg-park-700 disabled:opacity-40 shadow">
              {passo < ultimo ? t.n_continuar : aCriar ? t.w_a_criar : t.w_criar}
            </button>
          </div>
        </aside>
      </div>

      {aConfirmar && (
        <Confirmar
          texto={`${nome} · ${dataPT(data)} ${hora}. ${paga ? t.k_conf_pago.replace('{v}', euros(agora)).replace('{m}', pag.resumo) : total > 0 ? t.k_conf_sem.replace('{v}', euros(total)) : ''}`}
          aoNao={() => setAConfirmar(false)}
          aoSim={() => criar()}
        />
      )}
    </div>
  )
}
