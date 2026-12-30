'use client'
import { useState } from 'react'
import Link from 'next/link'
import QRCode from 'react-qr-code'
import { CheckBadgeIcon, UserGroupIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'

type Props = {
  id: string // da cópia em "reservations"
  nome: string; quando: string; pessoas: number
  inscritos: string[]
  fonte?: string; notas?: string
  aoGuardar: (fonte: string, notas: string) => void
  aoFechar: () => void
}

/** Janela do check-in: de onde veio o cliente e, a seguir, o QR que o grupo lê no telemóvel. Usada no Check-in Diário e na página da reserva. */
export default function ModalCheckin({ id, nome, quando, pessoas, inscritos, fonte = '', notas = '', aoGuardar, aoFechar }: Props) {
  const t = translations[useLanguage().language]
  const [origem, setOrigem] = useState(fonte)
  const [detalhes, setDetalhes] = useState(notas)
  const [aGravar, setAGravar] = useState(false)
  const [erro, setErro] = useState('')

  const gravar = async () => {
    setErro('')
    setAGravar(true)
    const r = await fetch('/api/checkin/save-source', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, source: origem, notes: detalhes }),
    }).catch(() => null)
    setAGravar(false)
    if (!r?.ok) return setErro(r ? t.checkin_staff_err_save : t.checkin_staff_err_conn)
    aoGuardar(origem, detalhes)
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in" onClick={aoFechar}>
      <div role="dialog" aria-modal="true" aria-label={`Check-in: ${nome}`} className="bg-white rounded-2xl p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <button type="button" onClick={aoFechar} aria-label={t.checkin_staff_done} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600">✕</button>
        <div className="mb-6 border-b border-gray-100 pb-4">
          <h2 className="text-2xl font-bold text-gray-900">{nome}</h2>
          <p className="text-sm text-gray-500 mt-1">{quando}</p>
        </div>

        {!fonte ? (
          <div className="space-y-6">
            <div>
              <label htmlFor="checkin-origem" className="block text-sm font-bold text-gray-700 mb-2">{t.checkin_staff_where}</label>
              <select id="checkin-origem" value={origem} onChange={e => setOrigem(e.target.value)} className="w-full p-4 border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-park-500 bg-gray-50 text-gray-900 mb-4">
                <option value="" disabled>{t.checkin_staff_select_opt}</option>
                <option value="Google">Google</option>
                <option value="Facebook">Facebook</option>
                <option value="Instagram">Instagram</option>
                <option value="Linkedin">Linkedin</option>
                <option value="Tik Tok">Tik Tok</option>
                <option value="Chat Gpt">Chat Gpt</option>
                <option value="Evento">{t.checkin_staff_event}</option>
                <option value="Festa de Aniversário">{t.checkin_birthday_party}</option>
                <option value="Já visitei o The Park">{t.checkin_staff_visited_before}</option>
                <option value="Amigos ou Família">{t.checkin_staff_friends_family}</option>
                <option value="Vizinhos">{t.checkin_staff_neighbors}</option>
                <option value="Walk - The Park">Walk - The Park</option>
                <option value="Odisseias">Odisseias</option>
                <option value="Tripadvisor">Tripadvisor</option>
                <option value="Outro">{t.checkin_staff_other}</option>
              </select>
              {origem === 'Outro' && (
                <label className="block animate-in fade-in slide-in-from-top-2 duration-300">
                  <span className="block text-sm font-bold text-gray-700 mb-2">{t.checkin_staff_other_details}</span>
                  <textarea
                    value={detalhes} onChange={e => setDetalhes(e.target.value)} placeholder={t.checkin_staff_other_ex} autoFocus
                    className="w-full p-4 border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-park-500 bg-white text-gray-900 placeholder:text-gray-400 min-h-[100px]"
                  />
                </label>
              )}
            </div>
            {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
            <button type="button" onClick={gravar} disabled={!origem || aGravar} className="w-full py-4 bg-park-600 text-white rounded-xl font-bold hover:bg-park-700 disabled:opacity-50 transition-all shadow-lg shadow-park-200 flex items-center justify-center gap-2">
              {aGravar && <span className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin" aria-hidden />}
              {t.checkin_staff_confirm_qr}
            </button>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="flex flex-col items-center text-center space-y-4">
              <div className="bg-white p-4 rounded-xl border-2 border-dashed border-gray-300">
                <QRCode value={`${window.location.origin}/checkin/cliente/${id}`} size={200} />
              </div>
              <div>
                <p className="font-bold text-lg text-gray-900">{t.checkin_staff_show_client}</p>
                <p className="text-sm text-gray-500">{t.checkin_staff_insurance}</p>
              </div>
            </div>
            <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
              <h3 className="font-bold text-gray-800 mb-3 flex justify-between items-center">
                {t.checkin_staff_enrolled}
                <span className="bg-park-100 text-park-800 text-xs px-2 py-1 rounded-full">{inscritos.length} / {pessoas}</span>
              </h3>
              {!inscritos.length ? (
                <p className="text-sm text-gray-400 text-center py-2">{t.checkin_staff_no_enrolled}</p>
              ) : (
                <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  {inscritos.map((n, i) => (
                    <div key={i} className="flex justify-between items-center text-sm bg-white p-2 rounded border border-gray-200 shadow-sm">
                      <span className="font-medium text-gray-700">{n}</span>
                      <CheckBadgeIcon className="w-5 h-5 text-park-600" />
                    </div>
                  ))}
                </div>
              )}
            </div>
            {pessoas > 1 && (
              <Link href={`/portal/checkin/grupos/${id}`} className="w-full py-3 border border-park-600 text-park-700 rounded-xl hover:bg-park-50 font-bold flex items-center justify-center gap-2">
                <UserGroupIcon className="h-5 w-5" />{t.grupos_titulo}
              </Link>
            )}
            <button type="button" onClick={aoFechar} className="w-full py-3 bg-gray-100 text-gray-700 rounded-xl hover:bg-gray-200 font-bold">
              {t.checkin_staff_done}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
