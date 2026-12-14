import { Schema, model, models } from 'mongoose'

// Horas fechadas nos campos de jogo (página Slots): nessas horas ninguém marca, nem no Office nem no site. Contam em lib/crm/disponibilidade.
const FechoSchema = new Schema(
  {
    de: { type: String, required: true }, // AAAA-MM-DD, primeiro dia
    ate: { type: String, required: true }, // último dia (igual a "de" se é só um)
    horaDe: { type: String, required: true }, // HH:MM
    horaAte: { type: String, required: true }, // HH:MM; 24:00 = até ao fim do dia
    campos: { type: [Number], default: [] }, // 1 a 3; vazio = todos
    motivo: { type: String, trim: true, maxlength: 120, default: '' },
    criadoPor: { id: String, nome: String },
  },
  { timestamps: true, collection: 'crm_fechos' },
)

FechoSchema.index({ ate: 1, de: 1 })

export default models.Fecho || model('Fecho', FechoSchema)
