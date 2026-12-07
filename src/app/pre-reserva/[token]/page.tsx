import type { Metadata } from 'next'
import Image from 'next/image'
import { ligarBD } from '@/lib/ligarBD'
import { estadoPreReserva, idiomaDe, leadDoToken } from '@/lib/crm/preReserva'
import { preencherTemplate } from '@/lib/crm/templates'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'The Park VR Porto', robots: { index: false, follow: false } }

const TXT = {
  pt: {
    aberta: 'Olá {n}, esta é a sua pré-reserva', aberta_txt: 'Guardámos estas horas para si, sem compromisso, até {d}.',
    dia: 'Dia', hora: 'Hora', pessoas: 'Pessoas', aceito: 'Aceito', depois: 'Depois de aceitar, entramos em contacto consigo para tratar do resto.',
    aceite: 'Obrigado, {n}! Pré-reserva aceite', aceite_txt: 'Já recebemos a sua resposta. Vamos entrar em contacto consigo para tratar do resto.',
    acabou: 'O prazo desta pré-reserva terminou', acabou_txt: 'Escreva para porto@thepark.pt e vemos se as horas ainda estão livres.',
    inativa: 'Esta pré-reserva já não está ativa', inativa_txt: 'Se já combinou a reserva connosco, está tudo tratado. Se tiver alguma dúvida, escreva para porto@thepark.pt.',
  },
  en: {
    aberta: 'Hi {n}, this is your pre-booking', aberta_txt: 'We are holding this slot for you, with no commitment, until {d}.',
    dia: 'Date', hora: 'Time', pessoas: 'People', aceito: 'I accept', depois: 'Once you accept, we will get in touch to arrange the rest.',
    aceite: 'Thank you, {n}! Pre-booking accepted', aceite_txt: 'We have received your answer. We will get in touch to arrange the rest.',
    acabou: 'This pre-booking has expired', acabou_txt: 'Write to porto@thepark.pt and we will check if the slot is still free.',
    inativa: 'This pre-booking is no longer active', inativa_txt: 'If you have already arranged your booking with us, you are all set. If you have any questions, write to porto@thepark.pt.',
  },
}

// Página pública: é onde vai dar o botão "Aceito" do email da pré-reserva
export default async function PreReserva({ params }: { params: { token: string } }) {
  await ligarBD()
  const lead = await leadDoToken(params.token)
  const estado = estadoPreReserva(lead)
  const idioma = idiomaDe(lead ?? {})
  const t = TXT[idioma]
  const mostrar = estado === 'aberta' || estado === 'aceite'
  const preencher = (texto: string) => preencherTemplate(texto.replace('{n}', '{{nome}}').replace('{d}', '{{prazo}}'), lead ?? {})

  return (
    <main lang={idioma} className="min-h-screen bg-gradient-to-br from-park-50 via-white to-park-100 font-sans flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-md border border-gray-100 p-6 sm:p-8 text-center space-y-5">
        <Image src="/the-park-logo.png" alt="The Park" width={64} height={64} className="h-16 w-16 rounded-full mx-auto" />
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-gray-900">{preencher(t[estado])}</h1>
          <p className="text-gray-600">{preencher(t[`${estado}_txt`])}</p>
        </div>
        {mostrar && (
          <dl className="rounded-2xl bg-park-50 p-4 text-left divide-y divide-park-100">
            {[
              [t.dia, new Date(`${lead.bloqueio.data}T12:00:00Z`).toLocaleDateString(idioma === 'pt' ? 'pt-PT' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })],
              [t.hora, preencher('{{horario}}')],
              [t.pessoas, lead.bloqueio.pessoas],
            ].map(([nome, valor]) => (
              <div key={nome} className="flex justify-between gap-4 py-2">
                <dt className="text-gray-500">{nome}</dt>
                <dd className="font-semibold text-gray-900 text-right">{valor}</dd>
              </div>
            ))}
          </dl>
        )}
        {estado === 'aberta' && (
          <form method="post" action={`/pre-reserva/${params.token}/aceitar`} className="space-y-3">
            <button type="submit" className="w-full py-4 text-lg font-bold rounded-2xl bg-park-700 text-white hover:bg-park-800">{t.aceito}</button>
            <p className="text-sm text-gray-500">{t.depois}</p>
          </form>
        )}
      </div>
    </main>
  )
}
