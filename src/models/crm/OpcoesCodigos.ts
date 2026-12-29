import { Schema, model, models } from 'mongoose'

// Interruptores dos códigos de desconto (um só documento, _id 'codigos'). Mudam-se na página Códigos (só o admin).
const OpcoesCodigosSchema = new Schema(
  {
    _id: { type: String, default: 'codigos' },
    site: { type: Boolean, default: true }, // os códigos do Office valem no site
    lembrete: { type: Boolean, default: true }, // código de desconto no email da reserva por concluir (só a quem aceitou novidades)
    lembretePercentagem: { type: Number, default: 10, min: 1, max: 50 },
    lembreteDias: { type: Number, default: 7, min: 1, max: 60 }, // quantos dias vale o código
    inquerito: { type: Boolean, default: false }, // email automático depois da visita (o botão "Enviar agora" da reserva funciona sempre)
    inqueritoCodigo: { type: String, default: '', uppercase: true, trim: true, maxlength: 30 }, // código de agradecimento, o mesmo para todos; vazio = sem código
    inqueritoDias: { type: Number, default: 60, min: 1, max: 365 }, // o email diz que vale até à visita + estes dias
    vouchers: { type: Boolean, default: false }, // regras novas: vouchers de compensação, cancelamentos, 48 horas, sinal de 50% e lembretes
    vouchersDesde: { type: Date }, // quando se ligaram: só valem para as reservas criadas a partir daí
    alteradoPor: { id: String, nome: String },
  },
  { timestamps: true, collection: 'crm_opcoes_codigos' },
)

export default models.OpcoesCodigos || model('OpcoesCodigos', OpcoesCodigosSchema)
