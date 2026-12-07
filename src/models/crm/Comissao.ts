import { Schema, model, models } from 'mongoose'

// Percentagem de comissão de cada trabalhador (_id = id do funcionário). "de" = vendas do mês, sem IVA, em cêntimos.
const ComissaoSchema = new Schema(
  {
    _id: { type: String, required: true },
    escaloes: { type: [new Schema({ de: { type: Number, min: 0, required: true }, percentagem: { type: Number, min: 0, max: 100, required: true } }, { _id: false })], default: [] },
    alteradoPor: { id: String, nome: String },
  },
  { timestamps: true, collection: 'crm_comissoes' },
)

export default models.Comissao || model('Comissao', ComissaoSchema)
