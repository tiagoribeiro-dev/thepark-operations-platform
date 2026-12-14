import { Schema, model, models } from 'mongoose'

// Histórico de alterações de qualquer registo do CRM (quem mudou o quê e quando),
// como o "History" do Salesforce.
const HistoricoSchema = new Schema(
  {
    entidade: { type: String, required: true }, // 'cliente', 'enquiry', 'reserva'...
    entidadeId: { type: String, required: true },
    acao: { type: String, enum: ['criado', 'alterado', 'apagado', 'exportado', 'anonimizado'], required: true },
    alteracoes: [{ _id: false, campo: String, de: Schema.Types.Mixed, para: Schema.Types.Mixed }],
    utilizador: { id: String, nome: String },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'crm_historico' },
)

HistoricoSchema.index({ entidade: 1, entidadeId: 1, createdAt: -1 })

const Historico = models.Historico || model('Historico', HistoricoSchema)
export default Historico
