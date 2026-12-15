import { NextResponse } from 'next/server'
import Cliente from '@/models/crm/Cliente'
import Empresa, { limparNif } from '@/models/crm/Empresa'
import { ligarBD } from '@/lib/ligarBD'
import { exigirGestorCrm } from '@/lib/permissoesServidor'
import { lerEmpresa } from '@/lib/crm/clientes'
import { ligarEmpresa, mesmoNome } from '@/lib/crm/empresas'
import { quem } from '@/lib/crm/historico'

export const dynamic = 'force-dynamic'

// GET -> todas as empresas, por ordem alfabética, com quantas pessoas tem cada uma
export async function GET() {
  const { erro } = await exigirGestorCrm()
  if (erro) return erro
  try {
    await ligarBD()
    const [empresas, pessoas] = await Promise.all([
      Empresa.find().collation({ locale: 'pt', strength: 1 }).sort({ nome: 1 }).select('nome nif email morada codigoPostal cidade pais').lean<any[]>(),
      Cliente.aggregate<{ _id: unknown; n: number }>([{ $match: { empresaId: { $exists: true } } }, { $group: { _id: '$empresaId', n: { $sum: 1 } } }]),
    ])
    const quantas = new Map(pessoas.map(p => [String(p._id), p.n]))
    return NextResponse.json({ empresas: empresas.map(e => ({ ...e, pessoas: quantas.get(String(e._id)) ?? 0 })) })
  } catch (e) {
    console.error('Erro ao listar empresas:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// POST -> nova empresa
export async function POST(req: Request) {
  const { sessao, erro } = await exigirGestorCrm()
  if (erro) return erro
  const dados = lerEmpresa(await req.json().catch(() => null))
  if (!dados.nome) return NextResponse.json({ error: 'nome_empresa' }, { status: 400 })
  try {
    await ligarBD()
    if (await Empresa.exists({ nome: mesmoNome(dados.nome) })) return NextResponse.json({ error: 'empresa_existe' }, { status: 409 })
    if (limparNif(dados.nif) && (await Empresa.exists({ nif: limparNif(dados.nif) }))) return NextResponse.json({ error: 'nif_existe' }, { status: 409 })
    const { empresaId } = await ligarEmpresa(dados, quem(sessao))
    return NextResponse.json({ _id: String(empresaId) }, { status: 201 })
  } catch (e) {
    console.error('Erro ao criar empresa:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
