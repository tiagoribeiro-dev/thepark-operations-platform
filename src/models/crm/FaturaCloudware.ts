import { Schema, model, models } from 'mongoose'

// Cópia das faturas e notas de crédito do Cloudware, só com os valores (sem o nome nem o NIF do cliente), para a Gestão Financeira.
// Valores em cêntimos; nas notas de crédito são negativos. Quem manda é o Cloudware: isto só se escreve ao ler de lá.
const FaturaCloudwareSchema = new Schema(
  {
    _id: { type: Number, required: true }, // o id do documento no Cloudware
    numero: { type: String, required: true },
    dia: { type: String, required: true, index: true }, // AAAA-MM-DD
    quando: { type: String, default: '' }, // AAAA-MM-DD HH:MM:SS em Lisboa: decide o escalão das comissões
    anulada: { type: Boolean, default: false },
    bruto: { type: Number, required: true },
    liquido: { type: Number, required: true },
    porPagar: { type: Number, default: 0 },
    vence: { type: String, default: '' },
    taxas: [{ _id: false, taxa: Number, base: Number, iva: Number }],
    itens: [{ _id: false, grupo: String, titulo: String, qtd: Number, bruto: Number, liquido: Number }],
    vistaEm: { type: Date, default: Date.now }, // a última vez que se confirmou com o Cloudware
  },
  { collection: 'crm_faturas_cloudware', versionKey: false },
)

const FaturaCloudware = models.FaturaCloudware || model('FaturaCloudware', FaturaCloudwareSchema)
export default FaturaCloudware
