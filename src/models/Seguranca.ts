import { Schema, model, models } from 'mongoose'

// O que aparece na página Segurança. Casos iguais na mesma hora ficam numa linha só (vezes). Apagam-se sozinhos ao fim de 90 dias (índice TTL).
const SegurancaSchema = new Schema(
  {
    _id: { type: String, required: true }, // hora + tipo + quem + de onde + texto (ver lib/registarSeguranca.ts)
    tipo: { type: String, required: true },
    nome: String,
    ip: String,
    sitio: String,
    aparelho: String,
    texto: String,
    vezes: Number,
    primeiro: Date,
    ultimo: { type: Date, expires: 90 * 24 * 60 * 60 },
  },
  { collection: 'seguranca', versionKey: false },
)
SegurancaSchema.index({ tipo: 1, ultimo: -1 })

const Seguranca = models.Seguranca || model('Seguranca', SegurancaSchema)
export default Seguranca
