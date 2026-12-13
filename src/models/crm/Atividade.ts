import { Schema, model, models } from 'mongoose'

// Activity Timeline do Salesforce: tarefas, chamadas registadas, notas e emails ligados a um registo.
export const RESULTADOS_CHAMADA = ['answered', 'no_answer', 'call_back', 'wrong_number'] as const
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
    resultado: { type: String, enum: [...RESULTADOS_CHAMADA, ''], default: '' }, // chamadas
    responsavel: { id: String, nome: String }, // tarefas: quem a tem de fazer
    utilizador: { id: String, nome: String }, // quem a criou
  },
  { timestamps: true, collection: 'crm_atividades' },
)

AtividadeSchema.index({ entidade: 1, entidadeId: 1, createdAt: -1 })
AtividadeSchema.index({ tipo: 1, concluida: 1, dataLimite: 1 })
AtividadeSchema.index({ 'responsavel.id': 1, concluida: 1 })
AtividadeSchema.index({ createdAt: -1 }) // dashboards

const Atividade = models.Atividade || model('Atividade', AtividadeSchema)
export default Atividade
