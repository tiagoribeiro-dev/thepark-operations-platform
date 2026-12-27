import { Schema, model, models } from 'mongoose'

// As campanhas de cada conta de anúncios, também as desativadas e as que nunca gastaram nada. O gasto por dia está em GastoAnuncio.
const CampanhaAnuncioSchema = new Schema(
  {
    canal: { type: String, required: true }, // 'meta'...
    nome: { type: String, required: true },
    ativa: { type: Boolean, default: false },
  },
  { collection: 'crm_campanhas_anuncios', versionKey: false },
)
CampanhaAnuncioSchema.index({ canal: 1, nome: 1 }, { unique: true })

const CampanhaAnuncio = models.CampanhaAnuncio || model('CampanhaAnuncio', CampanhaAnuncioSchema)
export default CampanhaAnuncio
