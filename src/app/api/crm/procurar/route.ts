import { NextResponse } from 'next/server'
import Cliente from '@/models/crm/Cliente'
import Enquiry from '@/models/crm/Enquiry'
import Booking from '@/models/crm/Booking'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { escaparRegex } from '@/lib/crm/clientes'
import { leadsVisiveis } from '@/lib/crm/acessoLeads'

export const dynamic = 'force-dynamic'

// GET ?q= -> contas, leads e reservas que batem certo com todas as palavras (nome, email, telefone, empresa, NIF ou número)
export async function GET(req: Request) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  const q = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, 100)
  if (q.length < 2) return NextResponse.json({ contas: [], leads: [], reservas: [] })
  // Telefone: os espaços não contam ("912 345" encontra "912345678")
  const palavras = /^[\d\s+]+$/.test(q) ? [q.replace(/\D/g, '').split('').join('\\s*')] : q.split(/\s+/).map(escaparRegex)
  const filtro = (campos: string[]) => ({ $and: palavras.map(s => ({ $or: campos.map(c => ({ [c]: new RegExp(s, 'i') })) })) })
  try {
    await ligarBD()
    const [contas, leads, reservas] = await Promise.all([
      Cliente.find(filtro(['nome', 'apelido', 'email', 'telefone', 'empresa.nome', 'empresa.nif'])).sort({ updatedAt: -1 }).limit(6).select('nome apelido email telefone empresa.nome').lean(),
      Enquiry.find({ ...filtro(['numero', 'nome', 'apelido', 'email', 'telefone', 'empresa']), ...(await leadsVisiveis(sessao)) }).sort({ createdAt: -1 }).limit(6).select('numero nome apelido fase empresa').lean(),
      Booking.find(filtro(['numero', 'nomeCliente', 'emailCliente', 'telefoneCliente', 'empresa.nome', 'empresa.nif'])).sort({ data: -1 }).limit(6).select('numero nomeCliente data hora').lean(),
    ])
    return NextResponse.json({ contas, leads, reservas })
  } catch (e) {
    console.error('Erro na pesquisa:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
