import { Schema, model, models } from 'mongoose'

// Relatórios feitos pela IA. Cada pessoa só vê os seus (os dos admins têm faturação).
const RelatorioSchema = new Schema(
  {
    autor: { id: { type: String, required: true }, nome: String },
    pedido: { type: String, required: true, maxlength: 2000 },
    titulo: String,
    resumo: String,
    blocos: [Schema.Types.Mixed], // ver Bloco em lib/crm/relatorios.ts
  },
  { timestamps: true, collection: 'crm_relatorios' },
)
RelatorioSchema.index({ 'autor.id': 1, createdAt: -1 })

export default models.Relatorio || model('Relatorio', RelatorioSchema)
