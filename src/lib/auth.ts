// Em: lib/auth.ts

import { NextAuthOptions } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import { encode } from 'next-auth/jwt'
import { cookies } from 'next/headers'
import { getEmployeeForAuth, gravarPin } from '@/lib/employeeService'
import { normalizarRole, normalizarPermissoes } from '@/lib/permissoes'
import bcrypt from 'bcryptjs'
import { contarTentativa, ERRO_BLOQUEADO, ERRO_PIN_FRACO } from '@/lib/limiteLogin'
import { COOKIE_APARELHO, decifrarPin, juntarAoAparelho, quemEntrouAqui } from '@/lib/pin'
import { pinValido } from '@/lib/pinValido'
import { deOnde, registar } from '@/lib/registarSeguranca'

// De quanto em quanto tempo a sessão volta a ler a role e os quadrados da base de dados.
// Assim, quando o admin muda a role/quadrados de alguém, a mudança chega a essa pessoa
// em cerca de 1 minuto, sem ela ter de sair e voltar a entrar.
const ATUALIZAR_A_CADA_MS = 60 * 1000

// O next-auth usa a NEXTAUTH_URL como endereço do Office, e a que está na Vercel é a do site (www.thepark.pt)
if (process.env.VERCEL_ENV === 'production') process.env.NEXTAUTH_URL = 'https://office.thepark.pt'

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        id: { label: "Pessoa", type: "text" },
        pin: { label: "PIN", type: "password" },
        password: { label: "Password (só na primeira vez)", type: "password" }
      },
      async authorize(credentials, req) {
        const { id, pin, password } = credentials ?? {}
        if (typeof id !== 'string' || typeof pin !== 'string') return null
        const onde = deOnde(req?.headers as Record<string, unknown> | undefined)
        const employee = await getEmployeeForAuth(id)
        if (!employee) {
          await registar('falhou', { ...onde, texto: 'Conta que não existe' })
          return null
        }

        const aparelho = cookies().get(COOKIE_APARELHO)?.value
        const pinDela = decifrarPin(employee.pin, id)
        // Primeira vez: entra com a password e escolhe o PIN. Depois disso só o PIN é que serve.
        if (!pinDela && !pinValido(pin)) throw new Error(ERRO_PIN_FRACO)

        const modo = !pinDela ? 'password' : quemEntrouAqui(aparelho).includes(id) ? 'conhecido' : 'novo'
        const deuCerto = await contarTentativa(id, onde.ip, modo)
        const quem = { ...onde, nome: employee.name, texto: modo === 'password' ? 'Primeira vez, com a password' : '' }
        if (!deuCerto) {
          await registar('bloqueado', quem)
          throw new Error(ERRO_BLOQUEADO)
        }

        const certo = pinDela
          ? pin === pinDela
          : typeof password === 'string' && (await bcrypt.compare(password, employee.password ?? ''))
        if (!certo) {
          await registar('falhou', quem)
          return null
        }
        if (!pinDela) await gravarPin(id, pin)
        await deuCerto()
        await registar(modo === 'conhecido' ? 'entrou' : 'entrou_novo', quem)
        cookies().set(COOKIE_APARELHO, juntarAoAparelho(aparelho, id), {
          httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 400 * 24 * 60 * 60,
        })

        return {
          id: employee._id.toString(),
          name: employee.name,
          email: employee.email,
          role: normalizarRole(employee.role),
          permissions: normalizarPermissoes(employee.permissions),
        }
      }
    })
  ],
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60, // conta desde a última vez que se usou o site
  },
  jwt: {
    // Os hosts saem ao fim de 5 minutos parados (components/SairParado.tsx). A sessão deles dura mais um bocado,
    // para um relógio adiantado no aparelho não os impedir de entrar
    encode: p => encode({ ...p, maxAge: process.env.NODE_ENV === 'production' && normalizarRole(p.token?.role) === 'host' ? 16 * 60 : p.maxAge }),
  },
  callbacks: {
    async jwt({ token, user }: any) {
      if (user) {
        token.id = user.id
        token.role = user.role
        token.permissions = user.permissions
        token.atualizadoEm = Date.now()
        return token
      }
      // Sessões antigas ou desatualizadas: volta a ler da base de dados
      if (token.id && (!token.atualizadoEm || Date.now() - token.atualizadoEm > ATUALIZAR_A_CADA_MS)) {
        // undefined = base de dados indisponível: mantém o que já tinha
        const emp = await getEmployeeForAuth(token.id).catch(() => undefined)
        // Funcionário apagado: o next-auth apaga o cookie e a sessão acaba logo (não espera que expire)
        if (emp === null) throw new Error('funcionario_apagado')
        if (emp) {
          token.role = normalizarRole(emp.role)
          token.permissions = normalizarPermissoes(emp.permissions)
          token.atualizadoEm = Date.now()
        }
      }
      token.role = normalizarRole(token.role)
      token.permissions = normalizarPermissoes(token.permissions)
      return token
    },
    async session({ session, token }: any) {
      if (token) {
        session.user.id = token.id
        session.user.role = normalizarRole(token.role)
        session.user.permissions = normalizarPermissoes(token.permissions)
      }
      return session
    }
  },
  pages: {
    signIn: '/',
  },
  secret: process.env.NEXTAUTH_SECRET,
}
