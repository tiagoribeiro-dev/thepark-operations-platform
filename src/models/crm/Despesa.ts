import { Schema, model, models } from 'mongoose'
import { CATEGORIAS_DESPESA, TAXAS_IVA } from '@/lib/crm/financas'

// Uma despesa escrita à mão na Gestão Financeira. Os salários, as comissões e os anúncios não se escrevem: já se sabem.
const DespesaSchema = new Schema(
  {
    nome: { type: String, required: true, trim: true, maxlength: 80 },
    categoria: { type: String, enum: CATEGORIAS_DESPESA, required: true },
    valorCentimos: { type: Number, required: true, min: 1, max: 100_000_000 }, // com IVA
    taxaIva: { type: Number, enum: TAXAS_IVA, required: true }, // o IVA que se pode descontar; 0 = nenhum
    mensal: { type: Boolean, required: true }, // repete-se todos os meses
    dia: { type: String, required: true }, // AAAA-MM-DD: o dia da despesa, ou desde quando se paga todos os meses
    fim: { type: String, default: '' }, // só nas mensais: o último dia
    criadoPor: { id: String, nome: String },
  },
  { collection: 'crm_despesas', timestamps: true },
)

const Despesa = models.Despesa || model('Despesa', DespesaSchema)
export default Despesa
