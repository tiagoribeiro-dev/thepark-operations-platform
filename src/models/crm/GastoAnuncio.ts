import { Schema, model, models } from 'mongoose'

// O que cada campanha gastou num dia, como a conta de anúncios o diz. Uma linha por dia, sítio e campanha.
const GastoAnuncioSchema = new Schema(
  {
    dia: { type: String, required: true }, // AAAA-MM-DD
    canal: { type: String, required: true }, // 'meta'...
    campanha: { type: String, required: true },
    gasto: { type: Number, default: 0 }, // cêntimos
    impressoes: { type: Number, default: 0 },
    cliques: { type: Number, default: 0 },
    interacoes: { type: Number, default: 0 },
  },
  { collection: 'crm_gastos_anuncios', versionKey: false },
)
GastoAnuncioSchema.index({ dia: 1, canal: 1, campanha: 1 }, { unique: true })

const GastoAnuncio = models.GastoAnuncio || model('GastoAnuncio', GastoAnuncioSchema)
export default GastoAnuncio
