import { Schema, model, models } from 'mongoose'

// Activity Timeline do Salesforce: tarefas, chamadas registadas, notas e emails ligados a um registo.
export const TIPOS_ATIVIDADE = ['task', 'call', 'note', 'email'] as const

const AtividadeSchema = new Schema(
  {
    entidade: { type: String, required: true }, // 'enquiry', 'cliente', 'reserva'
    entidadeId: { type: String, required: true },
    tipo: { type: String, enum: TIPOS_ATIVIDADE, required: true },
    assunto: { type: String, maxlength: 200, required: true },
    descricao: { type: String, maxlength: 5000, default: '' },
    dataLimite: { type: String, default: '' }, // tarefas: AAAA-MM-DD
    concluida: { type: Boolean, default: false },
    utilizador: { id: String, nome: String },
  },
  { timestamps: true, collection: 'crm_atividades' },
)

AtividadeSchema.index({ entidade: 1, entidadeId: 1, createdAt: -1 })
AtividadeSchema.index({ tipo: 1, concluida: 1, dataLimite: 1 })

const Atividade = models.Atividade || model('Atividade', AtividadeSchema)
export default Atividade
