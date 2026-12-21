'use client'
import React, { useState } from 'react';
import Image from 'next/image';
import { useParams } from 'next/navigation';
import { useLanguage } from '@/context/LanguageContext';
import { translations } from '@/lib/translations';
import LanguageSwitcher from '@/app/components/LanguageSwitcher'
import type { BlocoLegal } from '@/lib/legal';

// Página que o cliente abre pelo QR code. Não tem links para fora: os termos e a privacidade abrem aqui dentro.
const campo = "w-full p-3 bg-gray-50 border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-park-500 transition-all font-medium text-gray-800"
const rotulo = "text-xs font-bold text-gray-500 mb-1 block"

export default function PaginaWaiverCliente() {
  const params = useParams();
  const reservationId = params?.id ? (Array.isArray(params.id) ? params.id[0] : params.id) : '';

  // Estados para a Data de Nascimento
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');

  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [novidades, setNovidades] = useState(false); // vem desmarcada: só quem a marca passa a aceitar

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    city: ''
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  // Termos ou privacidade abertos por cima do formulário
  const [legal, setLegal] = useState<{ titulo: string; blocos: BlocoLegal[] | null; erro: boolean } | null>(null);

  const { language } = useLanguage();
  const t = translations[language];

  const abrirLegal = async (p: 'termos' | 'privacidade', titulo: string) => {
    setLegal({ titulo, blocos: null, erro: false });
    try {
      const r = await fetch(`/api/checkin/legal?p=${p}`);
      if (!r.ok) throw new Error();
      const j = await r.json();
      setLegal({ titulo, blocos: j.blocos, erro: false });
    } catch {
      setLegal({ titulo, blocos: null, erro: true });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    if(!day || !month || !year) {
        alert(t.checkin_alert_dob);
        setIsSubmitting(false);
        return;
    }
    if (!acceptedTerms) {
        alert(t.checkin_alert_terms);
        setIsSubmitting(false);
        return;
    }

    // Criar a data no formato padrão YYYY-MM-DD
    const finalDob = `${year}-${month}-${day.padStart(2, '0')}`;

    try {
      const res = await fetch('/api/checkin/save-client', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            ...formData,
            dob: finalDob,
            reservationId,
            idioma: language,
            novidades,
            novidadesTexto: t.checkin_news,
        })
      });

      if(res.ok) {
        setDone(true);
      } else {
        const err = await res.json();
        alert(err.error || t.checkin_alert_error);
      }

    } catch (error) {
      alert(t.checkin_alert_conn);
    } finally {
      setIsSubmitting(false);
    }
  };

  const logotipo = <Image src="/the-park-logo.png" alt="The Park" width={72} height={72} className="h-[72px] w-[72px] rounded-full mx-auto" priority />

  if (done) return (
    <div className="min-h-screen bg-park-navy flex flex-col items-center justify-center p-6 text-center text-white font-sans">
      {logotipo}
      <div className="bg-park-500 p-3 rounded-full mt-8 mb-4">
        <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
      </div>
      <h1 className="text-3xl font-bold mb-2">{t.checkin_thanks_title}</h1>
      <p className="text-lg">{t.checkin_thanks_subtitle}</p>
      <div className="w-12 h-1 bg-park-amarelo rounded-full my-6" />
      <p className="text-sm text-white/80">{t.checkin_thanks_msg}</p>
    </div>
  );

  return (
    <div className="min-h-screen bg-park-navy p-4 font-sans flex items-center justify-center relative">
      <div className="absolute top-4 right-4 flex gap-2">
        <LanguageSwitcher variant="dark" />
      </div>

      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl overflow-hidden mt-14 md:mt-0">

        <div className="px-6 pt-7 pb-5 text-center border-b border-gray-100">
          {logotipo}
          <h1 className="mt-3 text-xl font-extrabold text-park-navy">The Park VR Porto</h1>
          <p className="text-sm text-park-700 font-semibold mt-0.5">{t.checkin_client_title}</p>
          <div className="w-10 h-1 bg-park-amarelo rounded-full mx-auto mt-3" />
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="nome" className={rotulo}>{t.checkin_first_name_placeholder}</label>
              <input id="nome" required type="text" autoComplete="given-name" className={campo}
                placeholder={t.checkin_first_name_placeholder}
                value={formData.firstName}
                onChange={e => setFormData({...formData, firstName: e.target.value})} />
            </div>
            <div>
              <label htmlFor="apelido" className={rotulo}>{t.checkin_last_name_placeholder}</label>
              <input id="apelido" required type="text" autoComplete="family-name" className={campo}
                placeholder={t.checkin_last_name_placeholder}
                value={formData.lastName}
                onChange={e => setFormData({...formData, lastName: e.target.value})} />
            </div>
          </div>

          {/* DATA DE NASCIMENTO (3 CAMPOS) */}
          <div>
            <label className={rotulo}>{t.checkin_dob}</label>
            <div className="flex gap-2">
                <input required type="tel" maxLength={2} aria-label={t.checkin_day}
                    placeholder={t.checkin_day}
                    className={`${campo} !w-20 text-center`}
                    value={day}
                    onChange={e => setDay(e.target.value.replace(/\D/g, ''))} />
                <select required aria-label={t.checkin_month}
                    className={`${campo} flex-1`}
                    value={month}
                    onChange={e => setMonth(e.target.value)}>
                    <option value="" disabled>{t.checkin_month}</option>
                    {(['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'] as const).map(m => (
                      <option key={m} value={m}>{t[`month_${m}`]}</option>
                    ))}
                </select>
                <input required type="tel" maxLength={4} aria-label={t.checkin_year}
                    placeholder={t.checkin_year}
                    className={`${campo} !w-24 text-center`}
                    value={year}
                    onChange={e => setYear(e.target.value.replace(/\D/g, ''))} />
            </div>
          </div>

          <div>
            <label htmlFor="cidade" className={rotulo}>{t.checkin_city_label}</label>
            <input id="cidade" required type="text" autoComplete="address-level2" className={campo}
              placeholder={t.checkin_city_placeholder}
              value={formData.city}
              onChange={e => setFormData({...formData, city: e.target.value})} />
          </div>

          <div>
            <label htmlFor="email" className={rotulo}>Email *</label>
            <input id="email" required type="email" autoComplete="email" className={campo}
              placeholder={t.checkin_email_placeholder}
              value={formData.email}
              onChange={e => setFormData({...formData, email: e.target.value})} />
          </div>

          <div>
            <label htmlFor="telefone" className={rotulo}>Telemóvel / Phone *</label>
            <input id="telefone" required type="tel" autoComplete="tel" className={campo}
              placeholder={t.checkin_phone_placeholder}
              value={formData.phone}
              onChange={e => setFormData({...formData, phone: e.target.value})} />
          </div>

          <div className="space-y-3 pt-2">
            <div className="flex items-start gap-3">
              <input id="terms" type="checkbox" required
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="w-5 h-5 mt-0.5 shrink-0 accent-park-600 cursor-pointer" />
              <p className="text-sm text-gray-600 leading-relaxed">
                <label htmlFor="terms" className="cursor-pointer select-none">{t.checkin_terms_prefix}</label>
                <button type="button" onClick={() => abrirLegal('termos', t.checkin_terms_link)} className="text-park-700 font-bold underline hover:text-park-900">{t.checkin_terms_link}</button>
                {t.checkin_terms_and}
                <button type="button" onClick={() => abrirLegal('privacidade', t.checkin_privacy_link)} className="text-park-700 font-bold underline hover:text-park-900">{t.checkin_privacy_link}</button>
                <label htmlFor="terms" className="cursor-pointer select-none">{t.checkin_terms_suffix}</label>
              </p>
            </div>
            <div className="flex items-start gap-3">
              <input id="novidades" type="checkbox"
                  checked={novidades}
                  onChange={(e) => setNovidades(e.target.checked)}
                  className="w-5 h-5 mt-0.5 shrink-0 accent-park-600 cursor-pointer" />
              <label htmlFor="novidades" className="text-sm text-gray-600 cursor-pointer select-none leading-relaxed">{t.checkin_news}</label>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-4 bg-park-amarelo text-park-navy font-extrabold rounded-xl mt-4 hover:brightness-95 transition-all active:scale-95 disabled:opacity-60 shadow-lg inline-flex items-center justify-center gap-2"
          >
            {isSubmitting && <span className="w-4 h-4 border-2 border-park-navy/30 border-t-park-navy rounded-full animate-spin" aria-hidden="true" />}
            {isSubmitting ? t.checkin_saving : t.checkin_confirm}
          </button>
        </form>
      </div>

      {legal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-label={legal.titulo} onClick={() => setLegal(null)}>
          <div className="bg-white w-full max-w-2xl max-h-[88vh] rounded-t-3xl sm:rounded-3xl flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-gray-100">
              <h2 className="font-bold text-park-navy">{legal.titulo}</h2>
              <button type="button" onClick={() => setLegal(null)} className="px-3 py-1.5 rounded-lg bg-gray-100 text-sm font-semibold text-gray-700 hover:bg-gray-200">{t.checkin_close}</button>
            </div>
            <div className="overflow-y-auto px-5 py-4 text-sm text-gray-700 leading-relaxed space-y-3">
              {legal.erro ? <p className="text-red-700">{t.checkin_legal_error}</p>
                : !legal.blocos ? <p className="text-gray-500 inline-flex items-center gap-2"><span className="w-4 h-4 border-2 border-park-200 border-t-park-600 rounded-full animate-spin" aria-hidden="true" />{t.checkin_legal_loading}</p>
                : <>
                    {t.checkin_legal_nota && <p className="text-xs text-gray-500 italic">{t.checkin_legal_nota}</p>}
                    {legal.blocos.map((b, i) => b.tipo === 'h'
                      ? <h3 key={i} className="font-bold text-park-navy pt-2">{b.texto}</h3>
                      : <p key={i} className={`whitespace-pre-line ${b.tipo === 'li' ? 'pl-4 relative before:content-["•"] before:absolute before:left-0' : ''}`}>{b.texto}</p>)}
                  </>}
            </div>
            <div className="px-5 py-3 border-t border-gray-100">
              <button type="button" onClick={() => setLegal(null)} className="w-full py-3 bg-park-navy text-white font-bold rounded-xl hover:bg-black">{t.checkin_close}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
