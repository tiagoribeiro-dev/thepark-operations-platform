import { Schema, model, models } from 'mongoose'

// O que corre mal no dia-a-dia (óculos partido, faltam sumos, máquina dos finos avariada), para o turno seguinte e os chefes verem.
const OcorrenciaSchema = new Schema(
  {
    texto: { type: String, required: true, maxlength: 2000 },
    reserva: { id: String, numero: String, nome: String }, // opcional
    foto: { type: Buffer, select: false }, // opcional; só se mostra a quem tem sessão
    fotoTipo: String, // 'jpg' | 'png' | 'gif' (vazio = sem foto)
    criadoPor: { id: String, nome: String },
    resolvida: { por: { id: String, nome: String }, em: Date },
  },
  { timestamps: true, collection: 'crm_ocorrencias' },
)
OcorrenciaSchema.index({ 'resolvida.em': 1, createdAt: -1 })
OcorrenciaSchema.index({ 'reserva.id': 1 })

export default models.Ocorrencia || model('Ocorrencia', OcorrenciaSchema)
