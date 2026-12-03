// Em: lib/auth.ts

import { NextAuthOptions } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import { getEmployeeByNameForAuth, getEmployeeById } from '@/lib/employeeService'
import { normalizarRole, normalizarPermissoes } from '@/lib/permissoes'
import bcrypt from 'bcryptjs'
import { estaBloqueado, registarFalha, limparFalhas, ipDoPedido, ERRO_BLOQUEADO } from '@/lib/limiteLogin'

// De quanto em quanto tempo a sessão volta a ler a role e os quadrados da base de dados.
// Assim, quando o admin muda a role/quadrados de alguém, a mudança chega a essa pessoa
// em cerca de 1 minuto, sem ela ter de sair e voltar a entrar.
const ATUALIZAR_A_CADA_MS = 60 * 1000

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        name: { label: "Nome", type: "text" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials, req) {
        if (typeof credentials?.name !== 'string' || typeof credentials.password !== 'string' ||
            !credentials.name || !credentials.password) {
          return null
        }
        const nome = credentials.name.slice(0, 100)
        const ip = ipDoPedido(req?.headers as Record<string, unknown> | undefined)

        // Demasiadas falhas nos últimos 15 minutos: recusa sem sequer verificar a password
        if (await estaBloqueado(nome, ip)) throw new Error(ERRO_BLOQUEADO)

        const employee = await getEmployeeByNameForAuth(nome);
        const passwordsMatch = !!employee && await bcrypt.compare(credentials.password, employee.password)
        if (!employee || !passwordsMatch) {
          await registarFalha(nome, ip)
          return null
        }
        await limparFalhas(nome)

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
        try {
          const emp = await getEmployeeById(token.id)
          if (emp) {
            token.role = normalizarRole(emp.role)
            token.permissions = normalizarPermissoes(emp.permissions)
          }
          token.atualizadoEm = Date.now()
        } catch {
          // Base de dados indisponível: mantém o que já tinha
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
