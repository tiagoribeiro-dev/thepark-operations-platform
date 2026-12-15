'use client'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { PlusIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import type { DadosEmpresa } from '@/lib/crm/clientes'
import { EMPRESA_VAZIA } from './CamposEmpresa'
import FormEmpresa from './FormEmpresa'

/** Botão que abre a ficha de uma empresa nova sem sair do sítio. nome = o que já se escreveu; aoCriar recebe o nome da que ficou criada. */
export default function NovaEmpresa({ nome, aoCriar }: { nome: string; aoCriar: (nome: string) => void }) {
  const t = translations[useLanguage().language]
  const [aberto, setAberto] = useState(false)
  const fechar = () => setAberto(false)

  const criar = async (v: DadosEmpresa) => {
    const r = await fetch('/api/crm/empresas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v) })
    if (r.ok) { aoCriar(v.nome.trim()); fechar() }
    return r
  }

  return (
    <>
      <button type="button" onClick={() => setAberto(true)} className="shrink-0 flex items-center gap-1 px-3 py-1.5 text-sm font-semibold border border-park-600 text-park-700 rounded-md hover:bg-park-50">
        <PlusIcon className="h-4 w-4" />{t.crm_create_company}
      </button>
      {/* No body, porque um formulário não pode ficar dentro de outro (o da lead) */}
      {aberto && createPortal(
        <div role="dialog" aria-modal="true" aria-label={t.crm_new_company} onKeyDown={e => e.key === 'Escape' && fechar()} className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center sm:p-4">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-white rounded-t-2xl sm:rounded-2xl shadow-xl p-5">
            <h2 className="text-lg font-bold text-gray-900 mb-4">{t.crm_new_company}</h2>
            <FormEmpresa inicial={{ ...EMPRESA_VAZIA, nome: nome.trim() }} aoGuardar={criar} aoCancelar={fechar} />
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
