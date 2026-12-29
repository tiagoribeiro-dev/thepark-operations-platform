import { Schema, model, models } from 'mongoose'

// Booking = reserva (como o Bnow__Booking__c do Salesforce/BookNow). Valores em cêntimos.
export const ESTADOS_BOOKING = ['provisional', 'booked', 'completed', 'no_show', 'cancelled'] as const
export const TIPOS_BOOKING = ['experience', 'kids_party', 'teambuilding', 'school', 'room_rental', 'other', 'sale'] as const // sale = venda ao balcão
export const ORIGENS_BOOKING = ['website', 'phone', 'email', 'whatsapp', 'walk_in', 'enquiry', 'other'] as const
export const METODOS_PAGAMENTO = ['cash', 'card', 'mbway', 'transfer', 'stripe', 'voucher', 'other'] as const

const LinhaSchema = new Schema(
  {
    produto: { type: Schema.Types.ObjectId, ref: 'Produto' },
    nome: { type: String, required: true, maxlength: 150 },
    quantidade: { type: Number, required: true, min: 1, max: 10000 },
    precoCentimos: { type: Number, required: true, min: 0 }, // unitário, com IVA
    taxaIva: { type: Number, required: true, min: 0, max: 100 },
    descontoCentimos: { type: Number, min: 0, default: 0 }, // desconto só desta linha (no total dela)
    hora: { type: String, default: '' },
    utilizador: { id: String, nome: String }, // quem juntou
  },
  { _id: true },
)

const PagamentoSchema = new Schema(
  {
    valorCentimos: { type: Number, required: true }, // negativo = reembolso
    metodo: { type: String, enum: METODOS_PAGAMENTO, required: true },
    data: { type: Date, default: Date.now },
    nota: { type: String, maxlength: 300, default: '' },
    fatura: { type: String, maxlength: 60, default: '' }, // nº da fatura deste pagamento
    voucher: { type: String, maxlength: 20 }, // código do voucher de compensação
    emissao: { type: Boolean }, // com valor negativo: este dinheiro saiu da reserva para esse voucher (novo, ou o que cá tinha sido usado)
    utilizador: { id: String, nome: String },
  },
  { _id: true },
)

// Mensagens da reserva: o que é importante saber (pedido do cliente, nº da fatura, ...)
export const TIPOS_MENSAGEM = ['equipa', 'cliente', 'sistema'] as const
const MensagemSchema = new Schema(
  {
    texto: { type: String, required: true, maxlength: 2000 },
    tipo: { type: String, enum: TIPOS_MENSAGEM, default: 'equipa' }, // cliente = escrita pelo cliente no site
    importante: { type: Boolean, default: false },
    data: { type: Date, default: Date.now },
    utilizador: { id: String, nome: String },
  },
  { _id: true },
)

// Bebidas servidas do bar aberto ou do pack de bebidas: já pagas no pack, saem do stock do Cloudware sem fatura.
// stock: a_tirar -> saiu | nao_controla (o produto lá não tem stock) | falhou
export const PACKS_BEBIDAS = ['bar-aberto', 'bebidas'] as const
const BebidaSchema = new Schema(
  {
    pack: { type: String, enum: PACKS_BEBIDAS, required: true },
    produto: { type: Schema.Types.ObjectId, ref: 'Produto' },
    posId: Number,
    nome: { type: String, maxlength: 150 },
    quantidade: { type: Number, min: 1, max: 1000 },
    data: { type: Date, default: Date.now },
    stock: { type: String, default: 'a_tirar' },
    utilizador: { id: String, nome: String },
  },
  { _id: true },
)

// Cartão presente vendido no Office: o código que se criou no site para uma unidade da linha
const CartaoSchema = new Schema(
  { linha: Schema.Types.ObjectId, nome: String, valorCentimos: Number, codigo: String, validade: String, data: Date, utilizador: { id: String, nome: String } },
  { _id: false },
)

// Documento do Office no Cloudware: fatura-recibo (FR) ou, em conta-corrente, fatura (FT), nota de crédito (NC) e recibo (RG).
// a_emitir = pedido a meio; modo tests = não conta para as Finanças; linhas e pagamentos = o que está nele; itens = quanto ficou em cada linha (FT e NC)
const FaturaSchema = new Schema(
  {
    estado: String, modo: String, id: Number, numero: String, totalCentimos: Number, data: Date, utilizador: { id: String, nome: String },
    linhas: { type: [Schema.Types.ObjectId], default: undefined }, pagamentos: { type: [Schema.Types.ObjectId], default: undefined },
    itens: { type: [new Schema({ linha: Schema.Types.ObjectId, fila: Number, posId: Number, quantidade: Number, precoCentimos: Number, centimos: Number }, { _id: false })], default: undefined },
  },
  { _id: false },
)

const BookingSchema = new Schema(
  {
    numero: { type: String, required: true, unique: true }, // BKN-0000000001
    estado: { type: String, enum: ESTADOS_BOOKING, default: 'booked' },
    tipo: { type: String, enum: TIPOS_BOOKING, default: 'experience' },
    origem: { type: String, enum: ORIGENS_BOOKING, default: 'other' },
    data: { type: String, required: true }, // AAAA-MM-DD
    hora: { type: String, required: true }, // HH:MM
    horas: { type: Number, min: 0, max: 24, default: 1 }, // Number of Hours
    horasMarcadas: { type: Boolean, default: false }, // a hora de fim foi escolhida na disponibilidade: ocupa os campos as horas todas
    campos: { type: [Number], default: [] }, // campos de jogo escolhidos (1 a 3); vazio = os que estiverem livres
    pessoas: { type: Number, min: 0, max: 10000, default: 0 },
    descricao: { type: String, maxlength: 500, default: '' }, // ex. "2x Mission Planet X"

    cliente: { type: Schema.Types.ObjectId, ref: 'Cliente' },
    nomeCliente: { type: String, maxlength: 160, default: '' },
    emailCliente: { type: String, lowercase: true, maxlength: 200, default: '' },
    telefoneCliente: { type: String, maxlength: 30, default: '' },
    tipoCliente: { type: String, enum: ['B2C', 'B2B'], default: 'B2C' },
    enquiry: { type: Schema.Types.ObjectId, ref: 'Enquiry' },
    reservaDe: { type: Schema.Types.ObjectId, ref: 'Booking' }, // numa venda: a reserva a que está ligada (no Play Again, a de quem o comprou)
    codigoPromocional: { type: String, maxlength: 50, default: '' },

    linhas: { type: [LinhaSchema], default: [] }, // Booking Products
    descontoCentimos: { type: Number, min: 0, default: 0 },
    valorInicialCentimos: { type: Number }, // o total com que a reserva foi criada
    pagamentos: { type: [PagamentoSchema], default: [] },
    mensagens: { type: [MensagemSchema], default: [] },
    barAbertoInicio: { type: Date }, // carregou-se em "Começar bar aberto"
    barAbertoMinutos: { type: Number }, // tempo vendido, gravado ao começar (sem isto, o do produto)
    barAbertoPausa: { type: Date }, // em pausa desde esta hora
    barAbertoFim: { type: Date }, // carregou-se em STOP: acabou antes do tempo
    barAbertoPausadoMs: { type: Number }, // tempo das pausas que já acabaram (não conta para o bar aberto)
    bebidasPacks: { type: [BebidaSchema], default: [] },

    // Encomenda do site (WooCommerce) que criou esta Booking
    encomenda: {
      id: Number,
      numero: String,
      estado: String, // processing, completed, cancelled, refunded...
      metodoPagamento: String, // nome que o cliente viu (ex. "Cartão de crédito")
      totalCentimos: Number,
      notaCliente: String,
      criadaEm: Date,
      pagaEm: Date,
      oferta: String, // ex. mission-planet-x
    },
    // Reserva do site que veio de um anúncio ou do ChatGPT (pelo endereço de entrada no site): conta na página Marketing
    proveniencia: { canal: String, campanha: String, pagina: String },

    fatura: { type: FaturaSchema, default: undefined }, // a última
    documentos: { type: [String], default: undefined }, // nºs dos feitos no Cloudware e juntados à mão (FT, OT, PF, NC...)
    faturasAntigas: { type: [FaturaSchema], default: undefined }, // as anteriores (ex. antes de se juntarem mais pessoas)

    cartoes: { type: [CartaoSchema], default: undefined, select: false }, // códigos = dinheiro: só vêm quando se pedem (ver cartoesVisiveis)
    cartoesDesde: { type: Date }, // estão a ser criados agora

    // Birthday Party
    festa: {
      aniversariante: { type: String, maxlength: 100, default: '' },
      idade: { type: Number, min: 0, max: 150 },
      horaChegada: { type: String, default: '' },
      comida: { type: String, maxlength: 1000, default: '' },
      dietas: { type: String, maxlength: 1000, default: '' },
      extras: { type: String, maxlength: 1000, default: '' },
    },
    // Organisation Booking
    empresa: {
      nome: { type: String, maxlength: 200, default: '' },
      email: { type: String, maxlength: 200, default: '' },
      morada: { type: String, maxlength: 300, default: '' },
      cidade: { type: String, maxlength: 80, default: '' },
      codigoPostal: { type: String, maxlength: 20, default: '' },
      nif: { type: String, maxlength: 30, default: '' },
      po: { type: String, maxlength: 50, default: '' },
      pais: { type: String, maxlength: 2, default: 'PT' },
    },

    notas: { type: String, maxlength: 5000, default: '' },
    motivoCancelamento: { type: String, maxlength: 500, default: '' },
    dataCancelamento: { type: Date },
    // Como se cancelou: aTempo = pedido até 48 horas antes; nossa = foi o The Park; direito = tem direito a voucher; emitido = quanto já saiu em voucher
    cancelamento: { type: new Schema({ pedidoEm: Date, aTempo: Boolean, nossa: Boolean, excecao: Boolean, tudo: Boolean, direito: Boolean, emitido: { type: Number, default: 0 }, por: { id: String, nome: String } }, { _id: false }), default: undefined },
    lembretes: { pessoas: Date, pagamento: Date, tentativas: Number }, // emails automáticos antes da visita (lib/crm/lembretes)
    responsavel: { id: String, nome: String },
    partilha: { type: [new Schema({ id: String, nome: String }, { _id: false, id: false })], default: undefined }, // a lead era de várias pessoas: os 70% da comissão dividem-se por estas (ver vendasPagas)
    criouLead: { id: String, nome: String }, // quem criou a lead de onde veio a reserva: fica com 30% da comissão; id vazio = pedido no site (ver criadorDaLead)
    equipa: { type: [new Schema({ id: String, nome: String }, { _id: false, id: false })], default: [] }, // quem acompanha o grupo (pode não ser quem marcou)
    // Outros contactos (ex. professor, quem paga). Os emails da reserva vão só para o principal (emailCliente).
    contactos: {
      type: [new Schema({ nome: { type: String, maxlength: 100 }, telefone: { type: String, maxlength: 30 }, email: { type: String, maxlength: 200 }, funcao: { type: String, maxlength: 60 } }, { _id: false })],
      default: [],
    },
    criadoPor: { id: String, nome: String },
    // Inquérito de satisfação (lib/crm/inquerito): o link do email leva o token; tarefa = já se criou a tarefa da nota baixa
    inquerito: { token: String, enviadoEm: Date, tentativas: Number, nota: Number, comentario: String, respondidoEm: Date, tarefa: Boolean },
    reservaOperacional: { type: Schema.Types.ObjectId }, // cópia em "reservations" (check-in e horários)
    referenciaExterna: { type: String }, // ex. encomenda do WooCommerce
  },
  { timestamps: true, collection: 'crm_bookings' },
)

BookingSchema.index({ data: 1, hora: 1 })
BookingSchema.index({ estado: 1, data: 1 })
BookingSchema.index({ cliente: 1 })
BookingSchema.index({ enquiry: 1 })
BookingSchema.index({ reservaDe: 1 }, { sparse: true }) // vendas de uma reserva
BookingSchema.index({ referenciaExterna: 1 }, { unique: true, sparse: true })
BookingSchema.index({ 'encomenda.id': 1 }, { sparse: true }) // encomendas do site
BookingSchema.index({ 'inquerito.token': 1 }, { sparse: true })
BookingSchema.index({ 'pagamentos.data': 1 }) // dashboards: pagamentos do período

const Booking = models.Booking || model('Booking', BookingSchema)
export default Booking
