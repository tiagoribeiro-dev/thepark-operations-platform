import { NextResponse } from 'next/server'
import HorasMarcacao from '@/models/HorasMarcacao'
import HorasCorrecao from '@/models/HorasCorrecao'
import HorasLivro from '@/models/HorasLivro'
import { ligarBD, exigirAdmin, semCache } from '@/lib/horas/servidor'

export const dynamic = 'force-dynamic'

// DELETE /api/horas/mes?month=2026-11&tipo=relogio -> apaga as marcações do relógio desse mês
//                                                     (e as correções manuais dessas marcações)
// DELETE /api/horas/mes?month=2026-11&tipo=excel   -> apaga os livros de ponto (Excel) desse mês
// Para quando o chefe se engana a importar e quer começar o mês do zero.
export async function DELETE(req: Request) {
  const { erro } = await exigirAdmin()
  if (erro) return erro

  const { searchParams } = new URL(req.url)
  const month = searchParams.get('month') ?? ''
  const tipo = searchParams.get('tipo')
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || (tipo !== 'relogio' && tipo !== 'excel')) {
    return NextResponse.json({ error: 'Pedido inválido.', code: 'bad_request' }, { status: 400 })
  }

  try {
    await ligarBD()
    if (tipo === 'relogio') {
      // As datas são "AAAA-MM-DD": todas as do mês começam por "AAAA-MM-"
      const doMes = { date: { $gte: `${month}-01`, $lte: `${month}-31` } }
      const chaves = (await HorasMarcacao.find(doMes, { key: 1 }).lean<{ key: string }[]>()).map(m => m.key)
      const correcoes = chaves.length ? await HorasCorrecao.deleteMany({ key: { $in: chaves } }) : { deletedCount: 0 }
      const marcacoes = await HorasMarcacao.deleteMany(doMes)
      return NextResponse.json(
        { apagadas: marcacoes.deletedCount, correcoes: correcoes.deletedCount },
        { headers: semCache },
      )
    }
    const livros = await HorasLivro.deleteMany({ month })
    return NextResponse.json({ apagadas: livros.deletedCount }, { headers: semCache })
  } catch (e) {
    console.error('Erro ao apagar mês:', e)
    return NextResponse.json({ error: 'Não foi possível apagar.', code: 'delete_failed' }, { status: 500 })
  }
}
