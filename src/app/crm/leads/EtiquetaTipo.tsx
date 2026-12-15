import { tipoLead } from '@/lib/crm/tipoLead'

const CORES: Record<string, string> = { B2B: 'bg-indigo-100 text-indigo-800', B2C: 'bg-gray-100 text-gray-700', ST: 'bg-sky-100 text-sky-800' }

export default function EtiquetaTipo({ lead, className = '' }: { lead: { tipoCliente?: string; tipoEvento?: string }; className?: string }) {
  const tipo = tipoLead(lead)
  return <span className={`text-xs font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${CORES[tipo]} ${className}`}>{tipo === 'ST' ? 'School trip' : tipo}</span>
}
