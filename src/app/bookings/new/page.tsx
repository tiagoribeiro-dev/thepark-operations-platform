'use client'
import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { MinusIcon, PlusIcon, CheckIcon, ArrowLeftIcon, CalendarDaysIcon, UserIcon, SparklesIcon, BanknotesIcon } from '@heroicons/react/24/outline'
import { useTextosBooking, euros, hojeISO, somarDias, dataPT } from '../textos'
import { verHora, horasLivres, hhmm, type Ocupacao } from '@/lib/crm/campos'
import { useCarrinho, EscolherProdutos, ResumoCarrinho, Metodos, OpcaoFatura, ATIVIDADES, BALCAO, caixa, postJSON } from '../Loja'

const TIPO_POR_CATEGORIA: Record<string, string> = { party: 'kids_party', teambuilding: 'teambuilding', school: 'school', room: 'room_rental' }
const ORIGENS = ['walk_in', 'phone', 'email', 'other'] as const
const HORAS = Array.from({ length: 41 }, (_, i) => hhmm(600 + i * 15)) // 10:00 .. 20:00
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const ICONES = [SparklesIcon, CalendarDaysIcon, UserIcon, BanknotesIcon]
type ClienteCRM = { _id: string; nome: string; apelido?: string; email?: string; telefone?: string }

const agoraArredondado = () => {
  const d = new Date()
  const m = Math.ceil(d.getMinutes() / 15) * 15
  d.setMinutes(m, 0, 0)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export default function Pagina() {
  return (
    <Suspense>
      <NovaReserva />
    </Suspense>
  )
}

// Nova reserva em 4 passos: atividade, dia e hora, cliente, pagamento
function NovaReserva() {
  const t = useTextosBooking()
  const router = useRouter()
  const params = useSearchParams()
  const carrinho = useCarrinho(2)
  const { itens, pessoas, mudarPessoas, total, descontoCentimos, faturacao } = carrinho
  const [passo, setPasso] = useState(0)
  const [comExtras, setComExtras] = useState(false)
  const [nome, setNome] = useState('')
  const [telefone, setTelefone] = useState('')
  const [email, setEmail] = useState('')
  const [aniversariante, setAniversariante] = useState('')
  const [idade, setIdade] = useState('')
  // Vindo do Calendário: já com o dia escolhido
  const [data, setData] = useState(/^\d{4}-\d{2}-\d{2}$/.test(params.get('data') ?? '') ? params.get('data')! : hojeISO())
  const [hora, setHora] = useState(() => (HORAS.includes(agoraArredondado()) ? agoraArredondado() : '15:00'))
  const [origem, setOrigem] = useState<string>('walk_in')
  const [sugestoes, setSugestoes] = useState<ClienteCRM[]>([])
  const [doDia, setDoDia] = useState<Ocupacao[] | null>(null)
  const [metodo, setMetodo] = useState('')
  const [mensagem, setMensagem] = useState('')
  const [querFatura, setQuerFatura] = useState(true)
  const [nif, setNif] = useState('')
  const [aCriar, setACriar] = useState(false)
  const [erro, setErro] = useState('')

  // Vindo de uma lead (Fazer a reserva): já com os dados do cliente, o dia e a hora
  const lead = params.get('lead') ?? ''
  useEffect(() => {
    if (!lead) return
    fetch(`/api/crm/enquiries/${lead}`).then(r => (r.ok ? r.json() : null)).then(j => {
      const e = j?.enquiry
      if (!e) return
      setNome([e.nome, e.apelido].filter(Boolean).join(' '))
      setEmail(e.email ?? '')
      setTelefone(e.telefone ?? '')
      if (e.dataPretendida) setData(e.dataPretendida)
      if (HORAS.includes(e.horaPretendida)) setHora(e.horaPretendida)
      if (e.pessoas) mudarPessoas(e.pessoas)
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
    setSugestoes([])
  }

  const tipo = itens.map(x => TIPO_POR_CATEGORIA[x.produto.categoria]).find(Boolean) ?? 'experience'
  const joga = tipo === 'experience' && itens.some(x => x.produto.categoria === 'experience')
  const campos = joga && doDia ? verHora(doDia, hora, pessoas) : null
  const livres = campos && campos.rondas !== 1 ? horasLivres(doDia!, hora, pessoas, 4, '10:00', '20:00') : []
  const clienteOk = nome.trim() && telefone.trim() && EMAIL.test(email.trim())
  const horas = Math.max(0.25, Math.max(0, ...itens.map(x => x.produto.duracaoMinutos || 0)) / 60 || 1)

  const podeFaturar = !!faturacao?.pronta && !!metodo && total > 0
  const faturar = podeFaturar && querFatura

  const criar = async () => {
    setErro('')
    if (!clienteOk) return setErro(email.trim() && !EMAIL.test(email.trim()) ? t.w_email_mau : t.w_falta_cliente)
    setACriar(true)
    try {
      const r = await postJSON('/api/crm/bookings', {
        ...(lead ? { enquiryId: lead } : {}), estado: 'booked', tipo, origem: lead ? 'enquiry' : origem, data, hora, horas, pessoas, descontoCentimos,
        nomeCliente: nome.trim(), telefoneCliente: telefone.trim(), emailCliente: email.trim(),
        ...(tipo === 'kids_party' ? { festa: { aniversariante: aniversariante.trim(), idade } } : {}),
        descricao: itens.map(x => `${x.quantidade}x ${x.produto.nome}`).join(', ').slice(0, 500),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error()
      if (j.jaExistia) return router.push(`/bookings/${j._id}`) // a lead já tinha reserva
      for (const x of itens) await postJSON(`/api/crm/bookings/${j._id}/linhas`, { produtoId: x.produto._id, quantidade: x.quantidade, hora })
      if (metodo && total > 0) await postJSON(`/api/crm/bookings/${j._id}/pagamentos`, { valorCentimos: total, metodo, nota: '' })
      if (mensagem.trim()) await postJSON(`/api/crm/bookings/${j._id}/mensagens`, { texto: mensagem.trim(), importante: true })
      if (faturar) {
        // Se a fatura falhar a reserva já existe: o motivo aparece na página dela, onde se tenta outra vez
        const f = await postJSON(`/api/crm/bookings/${j._id}/fatura`, { nif, nome: nome.trim() }).catch(() => null)
        if (!f?.ok) sessionStorage.setItem(`fatura-${j._id}`, (await f?.json().catch(() => null))?.error ?? t.erro)
      }
      router.push(`/bookings/${j._id}`)
    } catch {
      setErro(t.erro)
      setACriar(false)
    }
  }

  // Cada passo só deixa avançar quando está completo
  const falta = (p: number) =>
    p === 0 ? (itens.some(x => ATIVIDADES.includes(x.produto.categoria)) ? '' : t.n_escolha)
    : p === 1 ? (data && hora ? '' : t.data_hora)
    : p === 2 ? (clienteOk ? '' : email.trim() && !EMAIL.test(email.trim()) ? t.w_email_mau : t.w_falta_cliente)
    : ''
  const irPara = (p: number) => {
    for (let i = 0; i < p; i++) {
      const e = falta(i)
      if (e) { setPasso(i); setErro(e); return }
    }
    setErro('')
    setPasso(p)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const hoje = hojeISO()
  const amanha = somarDias(hoje, 1)
  // Sem nenhum campo livre a essa hora (só interessa nas experiências VR)
  const cheia = (h: string) => joga && !!doDia && verHora(doDia, h, pessoas).rondas === 0
  const daHora = (hh: string) => HORAS.filter(x => x.startsWith(hh))
  const estilo = (escolhida: boolean, ocupada: boolean) =>
    escolhida ? 'bg-park-600 border-park-600 text-white' : ocupada ? 'bg-gray-100 border-gray-100 text-gray-400 line-through' : 'border-park-200 text-park-800 hover:border-park-500'

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">{t.nova}</h1>

      <ol className="grid grid-cols-4 gap-2 sm:gap-3">
        {t.n_passos.map((n, i) => {
          const Icone = i < passo ? CheckIcon : ICONES[i]
          return (
            <li key={n}>
              <button
                onClick={() => irPara(i)}
                aria-current={i === passo ? 'step' : undefined}
                className={`w-full h-full flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 py-3 px-1 rounded-2xl font-semibold text-xs sm:text-base border-2 transition ${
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className="lg:col-span-2 bg-white rounded-3xl shadow-sm border border-gray-100 p-5 sm:p-7 space-y-6 self-start">
          {passo === 0 && (
            <>
              <h2 className="text-xl font-bold text-gray-900">{t.w_o_que}</h2>
              <EscolherProdutos carrinho={carrinho} permitidas={ATIVIDADES} />
              <div className="border-t border-gray-100 pt-5 space-y-5">
                <button onClick={() => setComExtras(!comExtras)} aria-expanded={comExtras} className="flex items-center gap-2 font-semibold text-park-700 hover:text-park-900">
                  {comExtras ? <MinusIcon className="h-5 w-5" /> : <PlusIcon className="h-5 w-5" />}
                  {t.n_extras}
                </button>
                {comExtras && <EscolherProdutos carrinho={carrinho} permitidas={BALCAO} />}
              </div>
            </>
          )}

          {passo === 1 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-bold text-gray-900">{t.n_quantas}</h2>
                <div className="flex items-center gap-3">
                  <button onClick={() => mudarPessoas(pessoas - 1)} aria-label="-1" className="h-12 w-12 rounded-full border-2 border-park-200 text-park-700 flex items-center justify-center hover:bg-park-50"><MinusIcon className="h-5 w-5" /></button>
                  <input value={pessoas} onChange={e => mudarPessoas(Number(e.target.value) || 1)} inputMode="numeric" aria-label={t.n_quantas} className="w-16 text-center text-3xl font-bold focus:outline-none" />
                  <button onClick={() => mudarPessoas(pessoas + 1)} aria-label="+1" className="h-12 w-12 rounded-full border-2 border-park-200 text-park-700 flex items-center justify-center hover:bg-park-50"><PlusIcon className="h-5 w-5" /></button>
                </div>
              </div>
              <h2 className="text-xl font-bold text-gray-900 border-t border-gray-100 pt-5">{t.n_quando}</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[[hoje, t.hoje], [amanha, t.n_amanha]].map(([d, n]) => (
                  <button key={d} onClick={() => setData(d)} aria-pressed={data === d} className={`py-3 rounded-xl border-2 font-semibold ${data === d ? 'bg-park-600 border-park-600 text-white' : 'border-park-200 text-park-800 hover:border-park-500'}`}>
                    {n}
                  </button>
                ))}
                <input type="date" value={data} onChange={e => setData(e.target.value)} aria-label={t.data} className={`${caixa} col-span-2 sm:col-span-1`} />
              </div>
              <div className="sm:columns-2 gap-x-8">
                {Array.from(new Set(HORAS.map(h => h.slice(0, 2)))).map(hh => (
                  <div key={hh} className="flex items-center gap-2 pb-2 break-inside-avoid">
                    <span className={`w-10 shrink-0 text-lg font-bold ${hora.startsWith(hh) ? 'text-park-700' : 'text-gray-700'}`}>{hh}h</span>
                    <div className="grid grid-cols-4 gap-1.5 flex-1">
                      {daHora(hh).map(h => (
                        <button key={h} onClick={() => setHora(h)} aria-label={h} aria-pressed={hora === h} className={`py-2 rounded-lg border-2 font-semibold ${estilo(hora === h, cheia(h))}`}>
                          {h.slice(3)}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
          {campos && (
            <div className={`rounded-xl px-3 py-2 text-sm ${campos.rondas === 1 ? 'bg-green-50 text-green-800' : campos.rondas ? 'bg-amber-50 text-amber-900' : 'bg-red-50 text-red-800'}`}>
              <p className="font-medium">
                {campos.rondas === 1
                  ? t.c_ok.replace('{p}', String(pessoas)).replace('{c}', String(campos.precisa))
                  : campos.rondas
                    ? t.c_rondas.replace('{l}', String(campos.livres)).replace('{r}', String(campos.rondas))
                    : t.c_cheio.replace('{h}', hora)}
              </p>
              {livres.length > 0 && (
                <p className="mt-1 flex flex-wrap items-center gap-1">
                  <span>{t.c_sugestoes}</span>
                  {livres.map(h => (
                    <button key={h} onClick={() => setHora(h)} className="px-2 py-0.5 rounded-full bg-white border border-current/20 font-semibold hover:bg-gray-50">{h}</button>
                  ))}
                </p>
              )}
              {!campos.rondas && <p className="text-xs mt-1">{t.c_mesmo_assim}</p>}
            </div>
          )}
            </>
          )}

          {passo === 2 && (
            <div className="space-y-4">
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
              <select value={origem} onChange={e => setOrigem(e.target.value)} aria-label={t.w_origem} className={caixa}>
                {ORIGENS.map(o => <option key={o} value={o}>{t.w_origem} {t.origens[o]}</option>)}
              </select>
              <textarea value={mensagem} onChange={e => setMensagem(e.target.value)} rows={3} maxLength={2000} placeholder={t.w_mensagem_ph} aria-label={t.w_mensagem_ph} className={caixa} />
            </div>
          )}

          {passo === 3 && (
            <div className="space-y-5">
              <h2 className="text-xl font-bold text-gray-900">{t.n_pagamento}</h2>
              <Metodos valor={metodo} aoMudar={setMetodo} comAindaNao />
              {podeFaturar && <OpcaoFatura modo={faturacao?.modo} quer={querFatura} aoQuerer={setQuerFatura} nif={nif} aoNif={setNif} />}
            </div>
          )}

        </section>

        <aside className="lg:sticky lg:top-4 self-start bg-white rounded-3xl shadow-md border border-gray-100 p-5 space-y-4">
          <p className="font-bold text-gray-900">{t.w_carrinho}</p>
          {passo > 0 && (
            <ul className="text-sm text-gray-700 space-y-1 border-b border-gray-100 pb-3">
              <li>{t.pessoas_n.replace('{n}', String(pessoas))}</li>
              <li>{dataPT(data)} · {hora}</li>
              {nome.trim() && <li className="font-medium">{nome}</li>}
            </ul>
          )}
          <ResumoCarrinho carrinho={carrinho} />
          {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
          <div className="flex gap-2">
            {passo > 0 && (
              <button onClick={() => { setErro(''); setPasso(passo - 1) }} aria-label={t.n_voltar} className="px-4 rounded-2xl border-2 border-gray-200 text-gray-600 hover:bg-gray-50"><ArrowLeftIcon className="h-5 w-5" /></button>
            )}
            <button
              onClick={() => (passo < 3 ? irPara(passo + 1) : falta(0) || falta(1) || falta(2) ? irPara(3) : criar())}
              disabled={aCriar}
              className="flex-1 py-4 text-base font-bold rounded-2xl bg-park-600 text-white hover:bg-park-700 disabled:opacity-40 shadow"
            >
              {passo < 3 ? t.n_continuar : aCriar ? t.w_a_criar : faturar ? t.w_criar_faturar : t.w_criar}
            </button>
          </div>
        </aside>
      </div>
    </div>
  )
}
