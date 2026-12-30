'use client'
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { 
  QrCodeIcon, 
  CheckBadgeIcon,
  UserGroupIcon,
  ArrowLeftIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronDownIcon,
  CalendarDaysIcon,
  ChartBarIcon
} from '@heroicons/react/24/outline';
import { Reservation as IReservation, EventType } from '@/types/reservation';
import { useLanguage } from '@/context/LanguageContext';
import { translations } from '@/lib/translations';
import LanguageSwitcher from '@/app/components/LanguageSwitcher'
import ModalCheckin from '@/app/components/ModalCheckin'

interface CheckInReservation {
  _id: string; 
  eventType: EventType;
  datetime?: string;
  adults?: number;
  children?: number;
  customerName?: string;
  marketingSource?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  people?: number;
  // Lista de quem já fez check-in
  clients?: {
    firstName: string;
    lastName: string;
    // Só vêm para quem pode ver os contactos
    email?: string;
    phone?: string;
    dob?: string;
    city?: string;
  }[];
  marketingNotes?: string; // NOVO CAMPO: Notas adicionais
}

export default function CheckInDashboard() {
  const [reservations, setReservations] = useState<CheckInReservation[]>([]);
  const [selectedId, setSelectedId] = useState(""); // reserva com a janela do check-in aberta
  const selectedRes = reservations.find(r => r._id === selectedId);
  const [loading, setLoading] = useState(true);
  const [openRes, setOpenRes] = useState(""); // reserva aberta para ver as pessoas do grupo

  const { language, setLanguage } = useLanguage();
  const t = translations[language];

  // DATA SELECIONADA
  const [selectedDate, setSelectedDate] = useState(() => {
    return new Date().toISOString().split('T')[0]; 
  });

  useEffect(() => {
    fetchReservationsByDate(selectedDate);
  }, [selectedDate]);

  const fetchReservationsByDate = async (dateStr: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/reservations/date?date=${dateStr}`); 
      if (res.ok) {
        const data = await res.json();
        setReservations(data);
      }
    } catch (error) {
      console.error("Erro ao buscar reservas", error);
    } finally {
      setLoading(false);
    }
  };

  const changeDay = (days: number) => {
    const current = new Date(selectedDate);
    current.setDate(current.getDate() + days);
    setSelectedDate(current.toISOString().split('T')[0]);
  };

  // HELPER FUNCTIONS
  const getDisplayTime = (res: CheckInReservation) => {
    if (res.startTime) return res.startTime; 
    if (res.datetime && res.datetime.includes('T')) {
        return res.datetime.split('T')[1].substring(0, 5); 
    }
    return "--:--";
  };

  const getTotalPeople = (res: CheckInReservation) => {
      const p = res.people || 0;
      const a = res.adults || 0;
      const c = res.children || 0;
      return Math.max(p, a + c);
  };

  const getDisplayName = (name?: string) => {
      if (!name) return t.checkin_staff_no_name;
      if (/^\d+x/.test(name) || name.includes('Mask of') || name.includes('Mission') || name.includes('Don\'t Scream')) {
          return t.checkin_staff_details;
      }
      return name;
  };

  const isGameDescription = (name?: string) => {
      if (!name) return false;
      return /^\d+x/.test(name) || name.includes('Mask of') || name.includes('Mission');
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      
      {/* HEADER */}
      <div className="max-w-5xl mx-auto mb-8">
        <div className="mb-6 flex justify-between items-center">
            <Link href="/portal" className="inline-flex items-center text-sm text-park-600 hover:text-park-800 font-medium transition-colors">
              <ArrowLeftIcon className="h-4 w-4 mr-2" />
              {t.checkin_staff_back}
            </Link>

            <div className="flex items-center gap-4">
              {/* LANGUAGE TOGGLE */}
              <div className="flex gap-2">
                <LanguageSwitcher />
              </div>

              <Link href="/portal/statistics" className="inline-flex items-center px-4 py-2 bg-park-50 text-park-700 border border-park-200 rounded-lg text-sm font-bold hover:bg-park-100 transition-colors">
                  <ChartBarIcon className="h-5 w-5 mr-2" />
                  {t.checkin_staff_stats}
              </Link>
            </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 rounded-xl shadow-sm border border-gray-200">
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <CheckBadgeIcon className="w-8 h-8 text-park-600" />
              {t.checkin_staff_title}
            </h1>

            <div className="flex items-center gap-2 bg-gray-50 p-1 rounded-lg border border-gray-200">
                <button onClick={() => changeDay(-1)} className="p-2 hover:bg-white hover:shadow-sm rounded-md transition-all text-gray-600">
                    <ChevronLeftIcon className="w-5 h-5" />
                </button>
                <div className="relative flex items-center">
                    <CalendarDaysIcon className="w-5 h-5 text-gray-400 absolute left-3 pointer-events-none" />
                    <input 
                        type="date" 
                        value={selectedDate}
                        onChange={(e) => setSelectedDate(e.target.value)}
                        className="pl-10 pr-4 py-2 bg-transparent font-bold text-gray-700 outline-none cursor-pointer"
                    />
                </div>
                <button onClick={() => changeDay(1)} className="p-2 hover:bg-white hover:shadow-sm rounded-md transition-all text-gray-600">
                    <ChevronRightIcon className="w-5 h-5" />
                </button>
            </div>
        </div>
      </div>

      {/* LISTA DE RESERVAS */}
      <div className="grid gap-4 max-w-5xl mx-auto">
        {loading ? (
            <div className="text-center py-12">
                <div className="w-8 h-8 border-4 border-park-200 border-t-park-600 rounded-full animate-spin mx-auto mb-4"></div>
                <p className="text-gray-500">{t.checkin_staff_loading}</p>
            </div>
        ) : reservations.length === 0 ? (
          <div className="text-center p-12 text-gray-500 bg-white rounded-xl border border-dashed border-gray-300">
            <UserGroupIcon className="w-12 h-12 mx-auto text-gray-300 mb-3" />
            {t.checkin_staff_no_res} <span className="font-bold text-gray-700">{selectedDate}</span>.
          </div>
        ) : (
            reservations.map((res) => (
            <div key={res._id} className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 transition-all hover:shadow-md">
              <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
                <div className="flex items-center gap-6 w-full">
                <div className="bg-park-50 p-3 rounded-full text-park-700 font-bold text-xl min-w-[85px] text-center border border-park-100">
                    {getDisplayTime(res)}
                </div>
                <div className="flex-1">
                    <h3 className="text-xl font-bold text-gray-800">
                        <button type="button" aria-expanded={openRes === res._id} onClick={() => setOpenRes(openRes === res._id ? "" : res._id)} className="flex items-center gap-2 text-left hover:text-park-700">
                          {getDisplayName(res.customerName)}
                          <ChevronDownIcon className={`w-5 h-5 shrink-0 text-gray-400 transition-transform ${openRes === res._id ? 'rotate-180' : ''}`} />
                        </button>
                    </h3>
                    {isGameDescription(res.customerName) && (
                        <p className="text-xs text-gray-500 mb-1 italic">{res.customerName}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 text-sm text-gray-500 mt-1">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold uppercase tracking-wide
                        ${res.eventType === 'birthday' ? 'bg-park-amarelo text-park-navy' : 
                        res.eventType === 'teambuilding' ? 'bg-park-navy text-white' : 
                        'bg-gray-100 text-gray-700'}`}>
                        {res.eventType === 'birthday' ? t.event_birthday : 
                         res.eventType === 'teambuilding' ? t.event_teambuilding :
                         res.eventType === 'vrlocal' ? t.event_vrlocal :
                         res.eventType === 'experiencia' ? t.event_experience : 
                         (res.eventType || t.checkin_staff_event)}
                    </span>
                    <span className="flex items-center gap-1 bg-gray-50 px-2 py-0.5 rounded border border-gray-100">
                        <UserGroupIcon className="w-4 h-4"/> 
                        {/* Mostra quantos já fizeram checkin */}
                        {res.clients?.length || 0} / {getTotalPeople(res)} {t.checkin_staff_registered}
                    </span>
                    {res.marketingSource && (
                        <span className="text-xs text-park-700 flex items-center gap-1 bg-park-50 px-2 py-0.5 rounded border border-park-100">
                        <CheckBadgeIcon className="w-3 h-3"/> {res.marketingSource}
                        </span>
                    )}
                    </div>
                </div>
                </div>
                
                {/* BOTÃO ÚNICO - AMARELO COMO OS DO SITE */}
                <button 
                onClick={() => setSelectedId(res._id)}
                className="bg-park-amarelo hover:brightness-95 text-park-navy px-6 py-4 rounded-xl font-extrabold flex items-center gap-3 shadow-lg transform active:scale-95 transition-all min-w-[140px] justify-center whitespace-nowrap"
                >
                    <QrCodeIcon className="w-6 h-6" />
                    <span>{res.marketingSource ? t.checkin_staff_view_qr : t.checkin_staff_checkin}</span>
                </button>
              </div>
              {/* AS PESSOAS DO GRUPO */}
              {openRes === res._id && (
                <ul className="mt-4 pt-2 border-t border-gray-100 divide-y divide-gray-100 text-sm">
                  {!res.clients?.length && <li className="py-3 text-center text-gray-400">{t.checkin_staff_no_enrolled}</li>}
                  {res.clients?.map((c, i) => (
                    <li key={i} className="py-2 grid grid-cols-1 sm:grid-cols-2 gap-x-4">
                      <div>
                        <p className="font-semibold text-gray-800">{c.firstName} {c.lastName}</p>
                        <p className="text-gray-600 break-all">{c.email}</p>
                        <p className="text-gray-600">{c.phone}</p>
                      </div>
                      <span className="text-gray-600">{[c.dob?.split('-').reverse().join('/'), c.city].filter(Boolean).join(' · ')}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            ))
        )}
      </div>

      {selectedRes && (
        <ModalCheckin
          id={selectedRes._id}
          nome={getDisplayName(selectedRes.customerName)}
          quando={`${selectedDate.split('-').reverse().join('/')} · ${getDisplayTime(selectedRes)}`}
          pessoas={getTotalPeople(selectedRes)}
          inscritos={(selectedRes.clients ?? []).map(c => `${c.firstName} ${c.lastName}`)}
          fonte={selectedRes.marketingSource}
          notas={selectedRes.marketingNotes}
          aoGuardar={(marketingSource, marketingNotes) => setReservations(l => l.map(r => (r._id === selectedId ? { ...r, marketingSource, marketingNotes } : r)))}
          aoFechar={() => setSelectedId("")}
        />
      )}
    </div>
  );
}