import { Schema, model, models } from 'mongoose'

// Campanha de email para um grupo de clientes (Marketing > Campanhas). Só vai para quem aceitou receber marketing por email.
// Envia-se aos poucos (o Office pede lotes até acabar); destinatarios guarda a quem já foi, para nunca repetir.
const CampanhaSchema = new Schema(
  {
    nome: { type: String, required: true, trim: true, maxlength: 120 },
    assunto: { type: String, required: true, maxlength: 300 },
    texto: { type: String, required: true, maxlength: 20000 },
    // O grupo: quem fez uma reserva deste tipo entre estas datas (vazio = todos) e fala esta língua
    grupo: { tipoReserva: String, de: String, ate: String, idioma: String },
    destinatarios: {
      type: [new Schema({ cliente: Schema.Types.ObjectId, email: String, nome: String, apelido: String, enviadoEm: Date, erro: String }, { _id: false })],
      default: [],
    },
    aEnviarAte: Date, // um lote de cada vez
    criadoPor: { id: String, nome: String },
  },
  { timestamps: true, collection: 'crm_campanhas' },
)
CampanhaSchema.index({ createdAt: -1 })

const Campanha = models.Campanha || model('Campanha', CampanhaSchema)
export default Campanha
