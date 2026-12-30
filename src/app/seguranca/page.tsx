'use client'
import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowTopRightOnSquareIcon, ExclamationTriangleIcon, ShieldCheckIcon } from '@heroicons/react/24/outline'
import BotaoSair from '@/app/components/BotaoSair'
import Voltar from '@/app/components/Voltar'
import { Cartao, Numero, num } from '@/app/crm/Graficos'
import { useFiltroGuardado } from '@/lib/crm/filtrosGuardados'
import { comoEsta, type LinhaSeguranca, type TipoSeguranca } from '@/lib/seguranca'

type Dados = { ontem: Partial<Record<TipoSeguranca, number>>; entradas: LinhaSeguranca[]; erros: LinhaSeguranca[]; gasto: LinhaSeguranca | null }

const ETIQUETA: Partial<Record<TipoSeguranca, { nome: string; cor: string }>> = {
  falhou: { nome: 'PIN errado', cor: 'bg-amber-100 text-amber-900' },
  bloqueado: { nome: 'Bloqueado', cor: 'bg-red-100 text-red-800' },
  sonda: { nome: 'À procura de falhas', cor: 'bg-red-100 text-red-800' },
  entrou_novo: { nome: 'Aparelho novo', cor: 'bg-sky-100 text-sky-900' },
  entrou: { nome: 'Entrou', cor: 'bg-gray-100 text-gray-700' },
  conta: { nome: 'Contas da equipa', cor: 'bg-violet-100 text-violet-900' },
}

const quando = (d: string) =>
  new Date(d).toLocaleString('pt-PT', { timeZone: 'Europe/Lisbon', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' às')
const vezes = (l: LinhaSeguranca) => (l.vezes > 1 ? `${num(l.vezes)} vezes` : '')

// Segurança: quem tenta entrar, o que mexem nas contas, os erros e os gastos. Só a conta que trata do Office a vê, por isso é só em português.
export default function SegurancaPage() {
  const [{ todas }, mudar, pronto] = useFiltroGuardado('seguranca', { todas: false })
  const [d, setD] = useState<Dados | null>(null)
  const [erro, setErro] = useState(false)
  useEffect(() => {
    if (!pronto) return
    let atual = true
    fetch(`/api/seguranca${todas ? '?todas=1' : ''}`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(j => { if (atual) { setD(j); setErro(false) } })
      .catch(() => { if (atual) setErro(true) })
    return () => { atual = false }
  }, [todas, pronto])
  const estado = d && comoEsta(d.ontem)

  return (
    <div className="min-h-screen bg-gray-100 font-sans">
      <header className="sticky top-0 z-40 bg-gradient-to-r from-park-700 via-park-600 to-park-500 text-white shadow-md">
        <div className="max-w-6xl mx-auto flex items-center gap-1.5 sm:gap-3 px-3 sm:px-4 py-3">
          <Voltar className="p-1 text-white/80 hover:text-white" />
          <Link href="/portal" title="Portal" className="shrink-0">
            <Image src="/the-park-logo.png" alt="The Park" width={36} height={36} className="h-9 w-9 rounded-full ring-2 ring-white/40" />
          </Link>
          <div className="leading-tight mr-auto">
            <h1 className="text-lg font-bold tracking-tight">Segurança</h1>
            <p className="text-xs text-white/80">Só a tua conta vê esta página</p>
          </div>
          <BotaoSair className="border border-white/60 hover:bg-white/10" />
        </div>
      </header>

      <main className="p-3 sm:p-4 max-w-6xl mx-auto space-y-4">
        {erro && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">Não foi possível ler os dados. Atualiza a página.</p>}
        {!d && !erro && <p className="p-8 text-center text-gray-500">A carregar…</p>}
        {d && estado && (
          <>
            <p className={`flex items-center gap-3 rounded-lg border p-4 font-semibold ${estado.alerta ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-900'}`}>
              {estado.alerta ? <ExclamationTriangleIcon className="h-6 w-6 shrink-0" /> : <ShieldCheckIcon className="h-6 w-6 shrink-0" />}
              {estado.texto}
            </p>

            <section aria-label="Últimas 24 horas" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Numero titulo="PINs errados (24 horas)" valor={num(d.ontem.falhou ?? 0)} />
              <Numero titulo="Bloqueios (24 horas)" valor={num(d.ontem.bloqueado ?? 0)} />
              <Numero titulo="À procura de falhas (24 horas)" valor={num(d.ontem.sonda ?? 0)} />
              <Numero titulo="Erros do Office (24 horas)" valor={num(d.ontem.erro ?? 0)} />
            </section>

            <Cartao titulo="Entradas e contas" nota="PINs errados, bloqueios, aparelhos novos e mudanças nas contas da equipa. Fica guardado 90 dias.">
              <label className="mb-3 flex w-fit items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={todas} onChange={e => mudar({ todas: e.target.checked })} className="h-4 w-4 accent-park-600" />
                Mostrar também as entradas normais
              </label>
              <Lista linhas={d.entradas} vazio="Ainda não há nada para mostrar." />
            </Cartao>

            <Cartao titulo="Erros do Office" nota="O que correu mal no servidor. Os emails, números e códigos são tapados.">
              <Lista linhas={d.erros} vazio="Sem erros." />
            </Cartao>

            <Cartao titulo="Gastos da Vercel" nota="A Vercel avisa quando se chega a 50%, 75% e 100% do limite que lá estiver posto.">
              <p className="text-sm text-gray-700">{d.gasto ? <>Último aviso: <strong>{d.gasto.texto}</strong>, a {quando(d.gasto.ultimo)}.</> : 'Ainda não chegou nenhum aviso.'}</p>
              <a href="https://vercel.com/d?to=%2F%5Bteam%5D%2F~%2Fusage" target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-park-600 px-3 py-2 text-sm font-semibold text-white hover:bg-park-700">
                Ver o gasto de agora na Vercel
                <ArrowTopRightOnSquareIcon className="h-4 w-4" />
              </a>
            </Cartao>
          </>
        )}
      </main>
    </div>
  )
}

function Lista({ linhas, vazio }: { linhas: LinhaSeguranca[]; vazio: string }) {
  if (!linhas.length) return <p className="text-sm text-gray-500">{vazio}</p>
  return (
    <ul className="divide-y divide-gray-100">
      {linhas.map(l => {
        const etiqueta = ETIQUETA[l.tipo]
        return (
          <li key={l._id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2.5 text-sm">
            <span className="w-28 shrink-0 tabular-nums text-gray-500">{quando(l.ultimo)}</span>
            {etiqueta && <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${etiqueta.cor}`}>{etiqueta.nome}</span>}
            <span className="min-w-0 flex-1 basis-60 break-words text-gray-900">
              {[l.nome, l.texto].filter(Boolean).join(' · ')}
              {l.tipo !== 'erro' && (
                <span className="block text-xs text-gray-500">
                  {[l.sitio, l.aparelho, l.ip].filter(Boolean).join(' · ')}
                  {l.sitio && !/PT$/.test(l.sitio) && <strong className="text-red-700"> · fora de Portugal</strong>}
                </span>
              )}
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-gray-700">{vezes(l)}</span>
          </li>
        )
      })}
    </ul>
  )
}
