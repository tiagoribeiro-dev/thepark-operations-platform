import { Schema, model, models } from 'mongoose'

// O que os trabalhadores consomem do bar (grátis). Não é venda: não entra na faturação.
const AutoconsumoSchema = new Schema(
  {
    quem: { id: { type: String, required: true }, nome: String },
    linhas: [new Schema({ produto: Schema.Types.ObjectId, nome: String, quantidade: Number, precoCentimos: Number }, { _id: false })],
    data: { type: String, required: true }, // AAAA-MM-DD
    hora: { type: String, required: true },
    registadoPor: { id: String, nome: String },
  },
  { timestamps: true, collection: 'crm_autoconsumos' },
)
AutoconsumoSchema.index({ data: -1 })

export default models.Autoconsumo || model('Autoconsumo', AutoconsumoSchema)
