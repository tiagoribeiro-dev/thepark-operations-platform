import { Schema, model, models } from 'mongoose'

// Percentagens de comissão de uma pessoa num mês (_id = pessoa:mês), uma por tipo de venda (lib/crm/comissoes CATEGORIAS_COMISSAO). Só valem nesse mês.
const ComissaoSchema = new Schema(
  {
    _id: { type: String, required: true },
    pessoa: { type: String, required: true }, // id do funcionário
    mes: { type: String, required: true }, // AAAA-MM
    percentagens: {
      type: new Schema({ experiencias: Number, festas: Number, teambuilding: Number, play_again: Number, bar: Number }, { _id: false }),
      default: {},
    },
    alteradoPor: { id: String, nome: String },
  },
  { timestamps: true, collection: 'crm_comissoes' },
)

export default models.Comissao || model('Comissao', ComissaoSchema)
