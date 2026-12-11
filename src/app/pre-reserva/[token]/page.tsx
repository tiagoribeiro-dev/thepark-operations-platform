import type { Metadata } from 'next'
import Image from 'next/image'
import { ligarBD } from '@/lib/ligarBD'
import { CONTACTOS, estadoPreReserva, idiomaDe, leadDoToken } from '@/lib/crm/preReserva'
import { totais } from '@/lib/crm/precos'
import { preencherTemplate } from '@/lib/crm/templates'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'The Park VR Porto', robots: { index: false, follow: false } }

const TXT = {
  pt: {
    aberta: 'Olá {n}, esta é a sua pré-reserva', aberta_txt: 'Guardámos estas horas para si, sem compromisso, até {d}.',
    dia: 'Dia', hora: 'Hora', pessoas: 'Pessoas', aceito: 'Confirmar a pré-reserva', depois: 'Ao confirmar, entramos em contacto consigo para tratar do resto.',
    produtos: 'O que inclui', desconto: 'Desconto', total: 'Total', iva: 'Valores com IVA incluído.',
    aceite: 'Obrigado, {n}! Pré-reserva confirmada', aceite_txt: 'Já recebemos a sua confirmação. Vamos entrar em contacto consigo para tratar do resto.',
    acabou: 'O prazo desta pré-reserva terminou', acabou_txt: 'Escreva para porto@thepark.pt e vemos se as horas ainda estão livres.',
    inativa: 'Esta pré-reserva já não está ativa', inativa_txt: 'Se já combinou a reserva connosco, está tudo tratado. Se tiver alguma dúvida, escreva para porto@thepark.pt.',
  },
  en: {
    aberta: 'Hi {n}, this is your pre-booking', aberta_txt: 'We are holding this slot for you, with no commitment, until {d}.',
    dia: 'Date', hora: 'Time', pessoas: 'People', aceito: 'Confirm the pre-booking', depois: 'Once you confirm, we will get in touch to arrange the rest.',
    produtos: 'What is included', desconto: 'Discount', total: 'Total', iva: 'Prices include VAT.',
    aceite: 'Thank you, {n}! Pre-booking confirmed', aceite_txt: 'We have received your confirmation. We will get in touch to arrange the rest.',
    acabou: 'This pre-booking has expired', acabou_txt: 'Write to porto@thepark.pt and we will check if the slot is still free.',
    inativa: 'This pre-booking is no longer active', inativa_txt: 'If you have already arranged your booking with us, you are all set. If you have any questions, write to porto@thepark.pt.',
  },
}

// Página pública: é onde vai dar o botão do email da pré-reserva. O cliente vê o que inclui, com preços, e confirma.
export default async function PreReserva({ params }: { params: { token: string } }) {
  await ligarBD()
  const lead = await leadDoToken(params.token)
  const estado = estadoPreReserva(lead)
  const idioma = idiomaDe(lead ?? {})
  const t = TXT[idioma]
  const mostrar = estado === 'aberta' || estado === 'aceite'
  const preencher = (texto: string) => preencherTemplate(texto.replace('{n}', '{{nome}}').replace('{d}', '{{prazo}}'), lead ?? {})
  const eur = (c: number) => (c / 100).toLocaleString(idioma === 'pt' ? 'pt-PT' : 'en-GB', { style: 'currency', currency: 'EUR' })
  const linhas: { nome: string; quantidade: number; precoCentimos: number; taxaIva: number; descontoCentimos?: number }[] = mostrar ? lead.bloqueio.linhas ?? [] : []
  const conta = totais({ linhas })

  return (
    <main lang={idioma} className="min-h-screen bg-gradient-to-br from-park-50 via-white to-park-100 font-sans flex flex-col items-center justify-center gap-5 p-4">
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
        {linhas.length > 0 && (
          <div className="text-left space-y-2">
            <h2 className="font-semibold text-gray-900">{t.produtos}</h2>
            <ul className="rounded-2xl border border-gray-100 px-4 divide-y divide-gray-100">
              {linhas.map((l, i) => (
                <li key={i} className="flex justify-between gap-4 py-2.5">
                  <span className="text-gray-700"><b className="text-gray-900">{l.quantidade} ×</b> {l.nome}</span>
                  <span className="font-semibold text-gray-900 whitespace-nowrap">{eur(l.quantidade * l.precoCentimos)}</span>
                </li>
              ))}
              {conta.desconto > 0 && (
                <li className="flex justify-between gap-4 py-2.5 text-park-800"><span>{t.desconto}</span><span className="font-semibold whitespace-nowrap">−{eur(conta.desconto)}</span></li>
              )}
              <li className="flex justify-between gap-4 py-3 text-lg font-bold text-gray-900"><span>{t.total}</span><span className="whitespace-nowrap">{eur(conta.bruto)}</span></li>
            </ul>
            <p className="text-xs text-gray-500">{t.iva}</p>
          </div>
        )}
        {estado === 'aberta' && (
          <form method="post" action={`/pre-reserva/${params.token}/aceitar`} className="space-y-3">
            <button type="submit" className="w-full py-4 text-lg font-bold rounded-2xl bg-park-700 text-white hover:bg-park-800">{t.aceito}</button>
            <p className="text-sm text-gray-500">{t.depois}</p>
          </form>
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
