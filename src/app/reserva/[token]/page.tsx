import type { Metadata } from 'next'
import Image from 'next/image'
import { ligarBD } from '@/lib/ligarBD'
import { CONTACTOS } from '@/lib/crm/preReserva'
import { ehPack, encomendaDoToken, MAX_PESSOAS, PRAZO_HORAS, podeAlterar, reservasDaEncomenda } from '@/lib/crm/alterarReserva'
import FormAlterar from './FormAlterar'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'A tua reserva · The Park VR Porto', robots: { index: false, follow: false } }

const longa = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

// Página pública (link no email da encomenda do site): o cliente vê a reserva e muda o dia, a hora ou junta pessoas até 48h antes.
// shortcut: só em português (os emails da loja também são); traduzir quando houver clientes estrangeiros a usar
export default async function AlterarReserva({ params, searchParams }: { params: { token: string }; searchParams: { alterada?: string } }) {
  const id = encomendaDoToken(params.token)
  await ligarBD()
  const reservas = id ? await reservasDaEncomenda(id) : []
  // Daqui a 2 dias, em Lisboa: antes disso nenhuma hora chega às 48h
  const minData = new Date(Date.now() + 2 * 86400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' })

  return (
    <main lang="pt" className="min-h-screen bg-gradient-to-br from-park-50 via-white to-park-100 font-sans flex flex-col items-center justify-center gap-5 p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-md border border-gray-100 p-6 sm:p-8 space-y-5">
        <Image src="/the-park-logo.png" alt="The Park" width={64} height={64} className="h-16 w-16 rounded-full mx-auto" />
        {!reservas.length ? (
          <div className="text-center space-y-2">
            <h1 className="text-2xl font-bold text-gray-900">Não encontrámos a reserva</h1>
            <p className="text-gray-600">Confirma o link do email ou escreve-nos para {CONTACTOS.email}.</p>
          </div>
        ) : (
          <>
            <div className="text-center space-y-2">
              <h1 className="text-2xl font-bold text-gray-900">A tua reserva</h1>
              <p className="text-gray-600">Podes mudar o dia, a hora ou juntar pessoas até {PRAZO_HORAS} horas antes, se houver lugar.</p>
            </div>
            {searchParams.alterada && <p role="status" className="rounded-2xl bg-emerald-50 text-emerald-800 px-4 py-3 font-medium text-center">Reserva alterada. Até breve!</p>}
            {reservas.map(b => (
              <section key={String(b._id)} className="space-y-4">
                <dl className="rounded-2xl bg-park-50 p-4 divide-y divide-park-100">
                  {[
                    ['Reserva', b.numero],
                    ['O quê', b.descricao],
                    ['Dia', longa(b.data)],
                    ['Hora', b.hora],
                    ['Pessoas', b.pessoas],
                  ].map(([nome, valor]) => (
                    <div key={nome} className="flex justify-between gap-4 py-2">
                      <dt className="text-gray-500">{nome}</dt>
                      <dd className="font-semibold text-gray-900 text-right">{valor}</dd>
                    </div>
                  ))}
                </dl>
                {b.estado === 'cancelled' ? (
                  <p className="text-center text-gray-600">Esta reserva foi cancelada.</p>
                ) : podeAlterar(b) ? (
                  <FormAlterar
                    key={`${b.data}${b.hora}${b.pessoas}`}
                    token={params.token} id={String(b._id)} data={b.data} hora={b.hora} pessoas={b.pessoas}
                    tipo={b.tipo} minData={minData} maxPessoas={ehPack(b) ? b.pessoas : Math.max(MAX_PESSOAS, b.pessoas)}
                  />
                ) : (
                  <p className="text-center text-gray-600">Já faltam menos de {PRAZO_HORAS} horas, por isso não dá para mudar aqui. Fala connosco pelo telefone {CONTACTOS.telefone}.</p>
                )}
              </section>
            ))}
            <p className="text-xs text-gray-500 text-center">Para ter menos pessoas ou cancelar, fala connosco. As pessoas a mais pagam-se no dia, na receção.</p>
          </>
        )}
      </div>
      <footer className="text-center text-sm text-gray-500 space-y-0.5">
        <p className="font-semibold text-gray-700">{CONTACTOS.nome}</p>
        <p><a href={CONTACTOS.mapa} className="hover:underline">{CONTACTOS.morada}</a></p>
        <p>
          <a href={`mailto:${CONTACTOS.email}`} className="text-park-700 hover:underline">{CONTACTOS.email}</a> · <a href={`tel:${CONTACTOS.telefone.replace(/\s/g, '')}`} className="text-park-700 hover:underline">{CONTACTOS.telefone}</a>
        </p>
      </footer>
    </main>
  )
}
