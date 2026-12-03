import { NextResponse } from 'next/server'
import Cliente from '@/models/crm/Cliente'
import Reservation from '@/models/Reservation'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { quem } from '@/lib/crm/historico'

export const dynamic = 'force-dynamic'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DATA = /^\d{4}-\d{2}-\d{2}$/
const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

// POST -> cria no CRM os clientes do check-in que ainda não existem (pelo email). Só admin. Pode repetir-se.
export async function POST() {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'Só o admin pode importar.' }, { status: 403 })

  try {
    await ligarBD()
    const reservas: any[] = await Reservation.find({ 'clients.0': { $exists: true } })
      .select('clients date datetime')
      .lean()

    // Um por email, com a visita mais recente
    const porEmail = new Map<string, any>()
    for (const r of reservas) {
      const data = r.date || (r.datetime ? String(r.datetime).split('T')[0] : '')
      for (const c of r.clients ?? []) {
        const email = txt(c.email, 200).toLowerCase()
        if (!EMAIL.test(email)) continue
        const visita = c.checkInTime ? new Date(c.checkInTime) : data ? new Date(data) : undefined
        const atual = porEmail.get(email)
        if (!atual || (visita && (!atual.ultimaVisita || visita > atual.ultimaVisita))) {
          porEmail.set(email, {
            nome: txt(c.firstName, 80) || '?',
            apelido: txt(c.lastName, 80),
            email,
            telefone: txt(c.phone, 30),
            dataNascimento: DATA.test(c.dob) ? c.dob : '',
            cidade: txt(c.city, 80),
            ultimaVisita: visita,
          })
        }
      }
    }

    const ops = Array.from(porEmail.values()).map(({ ultimaVisita, ...d }) => ({
      updateOne: {
        filter: { email: d.email },
        update: {
          $setOnInsert: { ...d, tipo: 'B2C', origem: 'importacao', criadoPor: quem(sessao) },
          ...(ultimaVisita ? { $max: { ultimaVisita } } : {}),
        },
        upsert: true,
      },
    }))
    const r = ops.length ? await Cliente.bulkWrite(ops, { ordered: false }) : { upsertedCount: 0 }
    const novos = r.upsertedCount ?? 0
    return NextResponse.json({ novos, existentes: ops.length - novos })
  } catch (e) {
    console.error('Erro ao importar clientes:', e)
    return NextResponse.json({ error: 'Erro ao importar' }, { status: 500 })
  }
}
