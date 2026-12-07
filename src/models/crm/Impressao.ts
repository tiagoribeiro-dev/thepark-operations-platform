import { Schema, model, models } from 'mongoose'

// Talões à espera da impressora do balcão. Apagam-se sozinhos ao fim de 1 dia.
const ImpressaoSchema = new Schema(
  {
    doc: { type: Number, required: true }, // id da fatura no Cloudware
    numero: String,
    html: String, // o talão, se já veio com a fatura (poupa uma ida ao Cloudware)
    modo: { type: String, required: true },
    impressa: { type: Boolean, default: false },
    criadaEm: { type: Date, default: Date.now, expires: 24 * 60 * 60 },
  },
  { collection: 'crm_impressoes', versionKey: false },
)

// O computador do balcão que imprime (só há um). Guarda-se o hash da chave que ficou no cookie dele.
const ImpressoraSchema = new Schema(
  { hash: { type: String, required: true }, visto: Date, utilizador: { id: String, nome: String } },
  { collection: 'crm_impressoras', versionKey: false },
)

export const Impressora = models.Impressora || model('Impressora', ImpressoraSchema)
export default models.Impressao || model('Impressao', ImpressaoSchema)
