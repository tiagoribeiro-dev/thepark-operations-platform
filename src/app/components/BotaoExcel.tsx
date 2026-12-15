'use client'
import { useState } from 'react'
import { useSession } from 'next-auth/react'
import { ArrowDownTrayIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import { eGestor } from '@/lib/permissoes'
import { dia, fazerFolha, type Tabela } from '@/lib/excel'

/** Gera um Excel com a listagem. Só para admins e managers: as listagens têm contactos de clientes e valores. */
export default function BotaoExcel({ nome, tabela, className = 'px-3 py-1.5 text-sm border border-gray-300 rounded-md bg-white text-gray-700 hover:bg-gray-50' }: {
  nome: string
  tabela: () => Tabela | Promise<Tabela> // só se lê ao carregar no botão
  className?: string
}) {
  const { language } = useLanguage()
  const t = translations[language]
  const gestor = eGestor(useSession().data?.user?.role)
  const [aFazer, setAFazer] = useState(false)
  if (!gestor) return null

  const gerar = async () => {
    setAFazer(true)
    try {
      const [XLSX, dados] = await Promise.all([import('xlsx'), tabela()])
      const limpo = nome.replace(/[\\/:*?"<>|[\]]/g, ' ').trim() // o Windows e o Excel não aceitam estes sinais nos nomes
      const livro = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(livro, fazerFolha(XLSX, dados), limpo.slice(0, 31))
      const hoje = /\d{4}/.test(limpo) ? '' : ` ${dia(new Date().toISOString())}` // se o nome já diz o mês ou o período, não leva outra data
      XLSX.writeFile(livro, `${limpo}${hoje}.xlsx`)
    } catch (e) {
      console.error('Erro ao gerar o Excel:', e)
      alert(t.crm_error)
    } finally {
      setAFazer(false)
    }
  }
  return (
    <button type="button" onClick={gerar} disabled={aFazer} className={`flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 print:hidden ${className}`}>
      {aFazer ? <span className="h-4 w-4 rounded-full border-2 border-park-200 border-t-park-700 animate-spin" aria-hidden /> : <ArrowDownTrayIcon className="h-4 w-4" />}
      {aFazer ? t.crm_exporting : t.export_excel}
    </button>
  )
}
