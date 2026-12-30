import { NextRequest, NextResponse } from 'next/server'
import { getEmployees, createEmployee } from '@/lib/employeeService'
import { exigirQuadrado, exigirSessao, eAdmin } from '@/lib/permissoesServidor'
import { camposFuncionario } from '@/lib/camposFuncionario'
import { deOnde, registar } from '@/lib/registarSeguranca'
import { podeVer } from '@/lib/permissoes'

export const dynamic = 'force-dynamic'

// GET: lista de funcionários (usada no horário, criar horários, painel de admin, funcionários) - qualquer sessão.
// Quem não gere a equipa (sem Funcionários, Painel de Admin ou Criar Horários) só recebe nome, código e role:
// emails, telemóveis e indisponibilidades dos colegas ficam de fora.
export async function GET() {
  const { sessao, erro } = await exigirSessao()
  if (erro) return erro
  try {
    // crm = a quem se pode enviar uma lead
    const employees = (await getEmployees()).map(e => ({ ...e, crm: podeVer(e.role, e.permissions, 'crm') }))
    const { role, permissions } = sessao.user
    const geremEquipa = (['funcionarios', 'adminpanel', 'criarHorarios'] as const).some(q => podeVer(role, permissions, q))
    if (!geremEquipa) {
      return NextResponse.json(employees.map(e => ({ id: e.id, name: e.name, code: e.code, role: e.role, crm: e.crm })))
    }
    return NextResponse.json(employees)
  } catch (error) {
    console.error('❌ GET /api/employees - Erro:', error)
    return NextResponse.json({ error: 'Erro ao buscar funcionários' }, { status: 500 })
  }
}

// POST: criar funcionário - precisa do quadrado Gerir Funcionários.
// Só um admin escolhe a role e os quadrados; os outros criam sempre um Host sem quadrados extra.
export async function POST(request: NextRequest) {
  const { sessao, erro } = await exigirQuadrado('funcionarios')
  if (erro) return erro
  try {
    const dados = camposFuncionario(await request.json(), eAdmin(sessao))
    if (!dados.name || !dados.email || !dados.password) {
      return NextResponse.json({ error: 'Nome, email e password são obrigatórios', code: 'missing_fields' }, { status: 400 })
    }
    if (!dados.role) dados.role = 'host'
    const id = await createEmployee(dados as any)
    await registar('conta', { ...deOnde(Object.fromEntries(request.headers)), nome: sessao.user.name ?? '', texto: `Criou a conta de ${dados.name} (${dados.role})` })
    return NextResponse.json({ id }, { status: 201 })
  } catch (error) {
    console.error('❌ POST /api/employees - Erro:', error)
    return NextResponse.json({ error: 'Erro ao criar funcionário' }, { status: 500 })
  }
}
