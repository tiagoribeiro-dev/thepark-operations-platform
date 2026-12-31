import { NextResponse } from 'next/server'
import Seguranca from '@/models/Seguranca'
import { ligarBD } from '@/lib/ligarBD'
import { exigirDono } from '@/lib/permissoesServidor'
import { daLoja, deOnde } from '@/lib/registarSeguranca'

export const dynamic = 'force-dynamic'

// GET ?todas=1 (com as entradas normais) -> { ontem: { tipo: vezes }, entradas, erros, gasto, agora: a ligação de quem pergunta, equipa: { ip: quem já entrou dali } }. Só a conta que trata do Office.
export async function GET(req: Request) {
  const { sessao, erro } = await exigirDono()
  if (erro) return erro
  const todas = new URL(req.url).searchParams.get('todas') === '1'
  try {
    await ligarBD()
    const [ontem, entradas, erros, gasto] = await Promise.all([
      Seguranca.aggregate([{ $match: { ultimo: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } } }, { $group: { _id: '$tipo', n: { $sum: '$vezes' } } }]),
      // Os PINs que a própria conta viu (para os lembrar à equipa) ficam registados mas não se mostram
      Seguranca.find({ tipo: { $nin: ['erro', 'gasto', ...(todas ? [] : ['entrou'])] }, $nor: [{ tipo: 'conta', nome: sessao.user.name, texto: /^Viu o PIN de / }] }).sort({ ultimo: -1 }).limit(200).lean(),
      Seguranca.find({ tipo: 'erro' }).sort({ ultimo: -1 }).limit(50).lean(),
      Seguranca.findOne({ tipo: 'gasto' }).sort({ ultimo: -1 }).lean(),
    ])
    const agora = deOnde(Object.fromEntries(req.headers))
    const entraram: { _id: { ip: string; nome: string }; n: number }[] = await Seguranca.aggregate([
      { $match: { tipo: { $in: ['entrou', 'entrou_novo'] }, ip: { $in: [agora.ip, ...entradas.map(x => x.ip)].filter(Boolean) } } },
      { $group: { _id: { ip: '$ip', nome: '$nome' }, n: { $sum: '$vezes' } } },
      { $sort: { n: -1 } },
    ])
    const equipa: Record<string, string[]> = {}
    for (const { _id, n } of entraram) (equipa[_id.ip] ??= []).push(`${_id.nome} (${n})`)
    return NextResponse.json({ ontem: Object.fromEntries(ontem.map(x => [x._id, x.n])), entradas, erros, gasto, agora: { ...agora, loja: await daLoja(agora.ip) }, equipa })
  } catch (e) {
    console.error('Erro ao ler a segurança:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
