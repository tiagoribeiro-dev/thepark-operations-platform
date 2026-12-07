import { Schema, model, models } from 'mongoose'

// Percentagem de comissão de uma pessoa num mês (_id = pessoa:mês). Só vale nesse mês. "de" = vendas do mês, sem IVA, em cêntimos.
const ComissaoSchema = new Schema(
  {
    _id: { type: String, required: true },
    pessoa: { type: String, required: true }, // id do funcionário
    mes: { type: String, required: true }, // AAAA-MM
    escaloes: { type: [new Schema({ de: { type: Number, min: 0, required: true }, percentagem: { type: Number, min: 0, max: 100, required: true } }, { _id: false })], default: [] },
    alteradoPor: { id: String, nome: String },
  },
  { timestamps: true, collection: 'crm_comissoes' },
)

export default models.Comissao || model('Comissao', ComissaoSchema)
