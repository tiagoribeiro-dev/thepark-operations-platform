import { Schema, model, models } from 'mongoose'

// O que se leu à mão numa conta de anúncios e não muda com as datas: os totais de cada campanha, que empresas viram e quem são. Uma ficha por sítio.
const RetratoAnunciosSchema = new Schema(
  {
    canal: { type: String, required: true, unique: true }, // 'linkedin'
    dados: { type: Schema.Types.Mixed, required: true }, // Retrato, em lib/crm/marketing
  },
  { collection: 'crm_retratos_anuncios', versionKey: false },
)

const RetratoAnuncios = models.RetratoAnuncios || model('RetratoAnuncios', RetratoAnunciosSchema)
export default RetratoAnuncios
