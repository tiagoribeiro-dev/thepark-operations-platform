import { Schema, model, models } from 'mongoose'

// Produto que se pode pôr numa Booking (experiências, festas, menus, bar, salas...). "Products" do Salesforce.
// Preços em cêntimos, COM IVA (como aparecem ao cliente).
// As categorias que vêm com a aplicação; as outras cria-as a equipa (models/crm/Categoria.ts)
export const CATEGORIAS_PRODUTO = ['experience', 'party', 'teambuilding', 'school', 'room', 'food', 'snacks', 'ice_cream', 'chocolates', 'drinks', 'gift_card', 'other'] as const
export const TAXAS_IVA = [23, 13, 6, 0] as const

const ProdutoSchema = new Schema(
  {
    nome: { type: String, required: true, trim: true, maxlength: 150 },
    categoria: { type: String, maxlength: 40, default: 'other' },
    precoCentimos: { type: Number, required: true, min: 0, max: 10_000_000 }, // com IVA
    taxaIva: { type: Number, enum: TAXAS_IVA, default: 23 },
    duracaoMinutos: { type: Number, min: 0, max: 1440, default: 0 },
    porPessoa: { type: Boolean, default: false }, // preço por pessoa (quantidade = nº de pessoas)
    escaloes: { type: [new Schema({ de: { type: Number, min: 2, max: 10000 }, precoCentimos: { type: Number, min: 0 } }, { _id: false })], default: undefined }, // preço a partir de X (ex. 20 pessoas)
    desconto: { type: new Schema({ valor: Number, emPercentagem: Boolean, de: String, ate: String }, { _id: false }), default: undefined }, // só deste produto; contas em lib/crm/precos.ts
    stockMinimo: { type: Number, min: 0, max: 100_000 }, // abaixo disto avisa para comprar; vazio = não avisa
    ativo: { type: Boolean, default: true },
    // Em que tipo de comissão conta (colunas em Produtos, mudam os gestores); 'nenhuma' = não dá comissão; vazio = pela categoria (lib/crm/comissoes)
    comissao: { type: String, enum: ['experiencias', 'festas', 'teambuilding', 'play_again', 'bar', 'nenhuma'] },
    subcategoria: { type: String, trim: true, maxlength: 80, default: '' }, // categoria no Cloudware (ex. Vinhos, Cerveja)
    posId: { type: Number }, // id do produto no Cloudware (faturação)
    codigo: { type: String, trim: true, maxlength: 50, default: '' }, // ref. no site / faturação
  },
  { timestamps: true, collection: 'crm_produtos' },
)

ProdutoSchema.index({ ativo: 1, categoria: 1, nome: 1 })

const Produto = models.Produto || model('Produto', ProdutoSchema)
export default Produto
