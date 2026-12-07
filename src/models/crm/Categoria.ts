import { Schema, model, models } from 'mongoose'

// Categorias de produtos criadas pela equipa, além das que já vêm com a aplicação (CATEGORIAS_PRODUTO).
// O _id é o próprio nome, e é ele que fica em Produto.categoria.
const CategoriaSchema = new Schema({ _id: { type: String, required: true } }, { collection: 'crm_categorias' })

export default models.Categoria || model('Categoria', CategoriaSchema)
