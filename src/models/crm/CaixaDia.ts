import { Schema, model, models } from 'mongoose'

const Pessoa = { id: String, nome: String }

// A caixa do balcão: abre-se com o troco contado e fecha-se com o dinheiro contado. As contas estão em lib/crm/caixa.
const CaixaDiaSchema = new Schema(
  {
    aberta: Boolean, // só existe enquanto está aberta: o índice não deixa haver duas
    abertaEm: { type: Date, required: true },
    abertaPor: Pessoa,
    desde: { type: Date, required: true }, // fim da caixa anterior: o que não é dinheiro conta desde aqui, para nada ficar de fora
    trocoCentimos: { type: Number, required: true },
    movimentos: [{ centimos: Number, motivo: String, data: Date, utilizador: Pessoa }], // negativo = saiu da gaveta
    fechadaEm: Date,
    fechadaPor: Pessoa,
    pagamentos: { type: [{ _id: false, metodo: String, valorCentimos: Number, data: Date }], default: undefined }, // como estavam ao fechar
    contadoCentimos: Number,
    ficaCentimos: Number, // o que fica na gaveta para a próxima vez
    terminalCentimos: Number, // total de cartão no terminal (opcional)
    motivo: String, // porque não bateu certo
    corrigida: { por: Pessoa, em: Date },
  },
  { timestamps: true, collection: 'crm_caixas' },
)
CaixaDiaSchema.index({ aberta: 1 }, { unique: true, sparse: true })
CaixaDiaSchema.index({ abertaEm: -1 })

export default models.CaixaDia || model('CaixaDia', CaixaDiaSchema)
