import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Reservation from '@/models/Reservation'
import Cliente from '@/models/crm/Cliente'
import { ligarBD } from '@/lib/ligarBD'
import { mudancasConsentimento } from '@/lib/crm/clientes'
import { translations } from '@/lib/translations'

// POST /api/checkin/save-client -> o cliente regista-se pelo QR code.
// PÚBLICO (o cliente não tem conta), por isso valida tudo o que chega.

const MAX_CLIENTES_POR_RESERVA = 100
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DATA = /^\d{4}-\d{2}-\d{2}$/

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const CHECKIN = { id: '', nome: 'Check-in' }

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  const reservationId = body?.reservationId
  if (!reservationId || !mongoose.Types.ObjectId.isValid(reservationId)) {
    return NextResponse.json({ error: 'Reserva não encontrada. O QR Code pode ser antigo.' }, { status: 404 })
  }

  const cliente = {
    firstName: texto(body.firstName, 80),
    lastName: texto(body.lastName, 80),
    email: texto(body.email, 200).toLowerCase(),
    phone: texto(body.phone, 30),
    dob: texto(body.dob, 10),
    city: texto(body.city, 80),
    checkInTime: new Date(),
  }
  if (!cliente.firstName || !cliente.lastName || !cliente.phone || !EMAIL.test(cliente.email) || !DATA.test(cliente.dob)) {
    return NextResponse.json({ error: 'Verifique os dados e tente novamente.' }, { status: 400 })
  }

  try {
    await ligarBD()
    // Só junta o cliente se a reserva ainda não tiver o limite de registos (evita encher a reserva de lixo)
    const atualizada = await Reservation.findOneAndUpdate(
      { _id: reservationId, [`clients.${MAX_CLIENTES_POR_RESERVA - 1}`]: { $exists: false } },
      { $push: { clients: cliente } },
      { new: true, runValidators: false },
    )
    if (!atualizada) {
      return NextResponse.json({ error: 'Reserva não encontrada. O QR Code pode ser antigo.' }, { status: 404 })
    }
    // Também fica no CRM (um cliente por email). Se já existir, só atualiza a última visita.
    // A caixa "receber novidades" vem desmarcada: marcá-la é uma prova nova, com o texto que a pessoa viu.
    // Não anula um "não contactar": aqui ninguém prova que o email é seu, por isso só a equipa o tira, na conta do cliente.
    // Não a marcar não tira um "sim" dado antes; para deixar de receber há o link em cada email.
    try {
      const idioma = body.idioma === 'en' ? 'en' : 'pt'
      const aceitou = body.novidades === true && !(await Cliente.exists({ email: cliente.email, naoContactar: true }))
      const depois = { aceitaMarketing: true }
      await Cliente.updateOne(
        { email: cliente.email },
        {
          $setOnInsert: {
            nome: cliente.firstName, apelido: cliente.lastName, email: cliente.email, telefone: cliente.phone,
            dataNascimento: cliente.dob, cidade: cliente.city, tipo: 'B2C', origem: 'checkin',
            idioma, criadoPor: CHECKIN,
          },
          $max: { ultimaVisita: cliente.checkInTime },
          ...(aceitou ? {
            $set: depois,
            $push: { consentimentos: { $each: mudancasConsentimento({}, depois, 'checkin', CHECKIN, translations[idioma].checkin_news) } },
          } : {}),
        },
        { upsert: true },
      )
    } catch (e) {
      console.error('Erro ao guardar cliente no CRM:', e) // o check-in já ficou guardado
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Erro ao guardar cliente:', error)
    return NextResponse.json({ error: 'Erro ao guardar, tente novamente.' }, { status: 500 })
  }
}
