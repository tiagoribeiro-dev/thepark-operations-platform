import { NextResponse } from 'next/server'
import Seguranca from '@/models/Seguranca'
import { ligarBD } from '@/lib/ligarBD'
import { exigirDono } from '@/lib/permissoesServidor'

export const dynamic = 'force-dynamic'

// GET ?todas=1 (com as entradas normais) -> { ontem: { tipo: vezes }, entradas, erros, gasto }. Só a conta que trata do Office.
export async function GET(req: Request) {
  const { erro } = await exigirDono()
  if (erro) return erro
  const todas = new URL(req.url).searchParams.get('todas') === '1'
  try {
    await ligarBD()
    const [ontem, entradas, erros, gasto] = await Promise.all([
      Seguranca.aggregate([{ $match: { ultimo: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } } }, { $group: { _id: '$tipo', n: { $sum: '$vezes' } } }]),
      Seguranca.find({ tipo: { $nin: ['erro', 'gasto', ...(todas ? [] : ['entrou'])] } }).sort({ ultimo: -1 }).limit(200).lean(),
      Seguranca.find({ tipo: 'erro' }).sort({ ultimo: -1 }).limit(50).lean(),
      Seguranca.findOne({ tipo: 'gasto' }).sort({ ultimo: -1 }).lean(),
    ])
    return NextResponse.json({ ontem: Object.fromEntries(ontem.map(x => [x._id, x.n])), entradas, erros, gasto })
  } catch (e) {
    console.error('Erro ao ler a segurança:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
