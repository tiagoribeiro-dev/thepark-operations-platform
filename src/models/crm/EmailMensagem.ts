import { Schema, model, models } from 'mongoose'

// Um email enviado ou recebido, ligado a um registo do CRM (por agora, Enquiries).
const EmailMensagemSchema = new Schema(
  {
    entidade: { type: String, required: true }, // 'enquiry'
    entidadeId: { type: String, required: true },
    direcao: { type: String, enum: ['enviado', 'recebido'], required: true },
    de: { type: String, maxlength: 300 },
    para: { type: String, maxlength: 1000 },
    cc: { type: String, maxlength: 1000, default: '' },
    bcc: { type: String, maxlength: 1000, default: '' }, // só nos enviados por nós
    assunto: { type: String, maxlength: 500 },
    texto: { type: String, maxlength: 200000, default: '' }, // versão texto (para mostrar e pesquisar)
    html: { type: String, maxlength: 500000, default: '' },
    anexos: { type: [new Schema({ nome: String, tamanho: Number }, { _id: false })], default: undefined }, // só os nomes; os ficheiros ficam na pasta Enviados
    messageId: { type: String }, // Message-ID do email (liga respostas à conversa)
    inReplyTo: { type: String, default: '' },
    data: { type: Date, default: Date.now },
    lido: { type: Boolean, default: false },
    utilizador: { id: String, nome: String }, // quem enviou (enviados)
    templateId: { type: String, default: '' },
  },
  { timestamps: true, collection: 'crm_emails' },
)

EmailMensagemSchema.index({ entidade: 1, entidadeId: 1, data: -1 })
EmailMensagemSchema.index({ messageId: 1 }, { unique: true, sparse: true })
EmailMensagemSchema.index({ direcao: 1, lido: 1 })

const EmailMensagem = models.EmailMensagem || model('EmailMensagem', EmailMensagemSchema)
export default EmailMensagem
