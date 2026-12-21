'use client'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { ArrowUpTrayIcon, CheckCircleIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { normalizarRole } from '@/lib/permissoes'
import { CAMPOS_IMPORTACAO, mapearColunas, normalizarCabecalho, type TipoImportacao, type CampoImportacao } from '@/lib/crm/camposImportacao'

// Data Import: importação única dos dados antigos (Excel/CSV exportado do Salesforce/BookNow).
// O ficheiro é lido aqui no browser; as colunas ligam-se sozinhas pelos nomes do Salesforce
// e podem ser corrigidas antes de importar. Importar duas vezes o mesmo ficheiro não duplica.

const pt = {
  titulo: 'Importar dados',
  desc: 'Importe os dados antigos (Salesforce / BookNow) a partir de um Excel ou CSV. Pode importar o mesmo ficheiro outra vez: o que já existe não é duplicado.',
  so_admin: 'Só o admin pode importar dados.',
  passo1: '1. O que vai importar?', passo2: '2. Escolha o ficheiro', passo3: '3. Confirme as colunas', passo4: '4. Pré-visualização',
  tipos: {
    accounts: ['Contas', 'Clientes (pessoas e empresas)'],
    enquiries: ['Leads', 'Pedidos de orçamento'],
    bookings: ['Reservas', 'As antigas e as futuras (estas entram também nos horários e no check-in)'],
  } as Record<TipoImportacao, [string, string]>,
  ficheiro: 'Excel (.xlsx, .xls) ou CSV', linhas: '{n} linhas encontradas na folha "{f}"', cabecalho: 'Cabeçalho na linha {n}',
  campo: 'Campo no CRM', coluna: 'Coluna no ficheiro', exemplo: 'Exemplo', nao_importar: '— não importar —',
  ligadas: '{n} colunas ligadas automaticamente',
  importar: 'Importar {n} linhas', a_importar: 'A importar... {p} de {n}',
  feito: 'Importação concluída', criados: 'Criados', existiam: 'Já existiam (ignorados)', com_erro: 'Com erro',
  linha: 'Linha {n} do ficheiro', ver: 'Ver {t}', outro: 'Importar outro ficheiro',
  erro_ficheiro: 'Não foi possível ler este ficheiro.', erro_vazio: 'O ficheiro não tem linhas.', erro_geral: 'Ocorreu um erro na importação.',
  erros: {
    obrigatorio: 'Falta o nome ou um contacto (email/telefone)', email: 'Email inválido', data_hora: 'Falta a data ou a hora',
    invalido: 'Linha inválida', erro: 'Erro ao gravar',
  } as Record<string, string>,
  falta_essencial: 'Ligue pelo menos estas colunas: {c}',
}
const en: typeof pt = {
  ...pt, titulo: 'Import data',
  desc: 'Import the old data (Salesforce / BookNow) from an Excel or CSV file. Importing the same file again is safe: existing records are not duplicated.',
  so_admin: 'Only the admin can import data.',
  passo1: '1. What are you importing?', passo2: '2. Choose the file', passo3: '3. Check the columns', passo4: '4. Preview',
  tipos: {
    accounts: ['Accounts', 'Customers (people and companies)'],
    enquiries: ['Leads', 'Quote requests'],
    bookings: ['Bookings', 'Bookings (future ones also go to the schedule and check-in)'],
  },
  ficheiro: 'Excel (.xlsx, .xls) or CSV', linhas: '{n} rows found in sheet "{f}"', cabecalho: 'Header on row {n}',
  campo: 'CRM field', coluna: 'File column', exemplo: 'Example', nao_importar: '— do not import —',
  ligadas: '{n} columns matched automatically',
  importar: 'Import {n} rows', a_importar: 'Importing... {p} of {n}',
  feito: 'Import finished', criados: 'Created', existiam: 'Already existed (skipped)', com_erro: 'With errors',
  linha: 'File row {n}', ver: 'Open {t}', outro: 'Import another file',
  erro_ficheiro: 'Could not read this file.', erro_vazio: 'The file has no rows.', erro_geral: 'Something went wrong while importing.',
  erros: {
    obrigatorio: 'Missing name or a contact (email/phone)', email: 'Invalid email', data_hora: 'Missing date or time',
    invalido: 'Invalid row', erro: 'Error saving',
  },
  falta_essencial: 'Match at least these columns: {c}',
}

// Sem estas colunas a importação não faz sentido
const ESSENCIAIS: Record<TipoImportacao, string[][]> = {
  accounts: [['nomeCompleto', 'nome']],
  enquiries: [['nomeCompleto', 'nome']],
  bookings: [['data'], ['hora'], ['nomeCompleto', 'nome']],
}

type XLSX = typeof import('xlsx')
type Folha = { nome: string; linhas: unknown[][] }
type Resultado = { criados: number; jaExistiam: number; erros: { linha: number; erro: string }[] }

const POR_LOTE = 200
const DATA_ISO = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`

function converter(XLSX: XLSX, formato: CampoImportacao['formato'], v: unknown): unknown {
  if (v == null || v === '') return ''
  if (formato === 'data') {
    if (typeof v === 'number') {
      const d = XLSX.SSF.parse_date_code(v)
      return d ? DATA_ISO(d.y, d.m, d.d) : ''
    }
    const t = String(v).trim()
    let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
    if (m) return DATA_ISO(+m[1], +m[2], +m[3])
    m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/) // dd/mm/aaaa (Portugal)
    if (m) return DATA_ISO(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1])
    return ''
  }
  if (formato === 'hora') {
    if (typeof v === 'number') {
      const min = Math.round((v - Math.floor(v)) * 1440) % 1440
      return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
    }
    const m = String(v).match(/(\d{1,2})[:h.](\d{2})\s*(am|pm)?/i)
    if (!m) return ''
    let h = +m[1]
    if (m[3]?.toLowerCase() === 'pm' && h < 12) h += 12
    if (m[3]?.toLowerCase() === 'am' && h === 12) h = 0
    return h < 24 ? `${String(h).padStart(2, '0')}:${m[2]}` : ''
  }
  if (formato === 'numero') {
    const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.').replace(/[^\d.-]/g, ''))
    return Number.isFinite(n) ? n : ''
  }
  if (formato === 'dinheiro') {
    if (typeof v === 'number') return Math.round(v * 100)
    let t = String(v).replace(/[^\d,.-]/g, '')
    if (t.includes(',') && t.includes('.')) t = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')
    else if (t.includes(',')) t = t.replace(',', '.')
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
    const n = parseFloat(t)
    return Number.isFinite(n) ? Math.round(n * 100) : ''
  }
  if (formato === 'sim_nao') return ['true', 'yes', 'sim', '1', 'x', 'checked', 'verdadeiro', 'y', 's'].includes(String(v).trim().toLowerCase())
  return String(v).trim()
}

/** A linha de cabeçalho é a que tem mais nomes de coluna conhecidos (os relatórios trazem títulos por cima). */
function acharCabecalho(tipo: TipoImportacao, linhas: unknown[][]) {
  const conhecidos = new Set(CAMPOS_IMPORTACAO[tipo].flatMap(c => c.nomes))
  let melhor = 0
  let pontos = -1
  linhas.slice(0, 30).forEach((l, i) => {
    const p = l.filter(c => conhecidos.has(normalizarCabecalho(c))).length
    if (p > pontos) { pontos = p; melhor = i }
  })
  return melhor
}

/** Linhas de totais/rodapé dos relatórios do Salesforce não são registos. */
function eLixo(l: unknown[]) {
  const cheias = l.filter(c => c !== '' && c != null)
  if (cheias.length <= 1) return true
  return /^(grand total|total|subtotal|count|contagem|confidential|copyright)/i.test(String(cheias[0]).trim())
}

export default function DataImport() {
  const { language } = useLanguage()
  const t = language === 'en' ? en : pt
  const { data: session, status } = useSession()
  const isAdmin = normalizarRole(session?.user?.role) === 'admin'

  const [tipo, setTipo] = useState<TipoImportacao>('bookings')
  const [xlsx, setXlsx] = useState<XLSX | null>(null)
  const [nomeFicheiro, setNomeFicheiro] = useState('')
  const [folha, setFolha] = useState<Folha | null>(null)
  const [iCab, setICab] = useState(0)
  const [mapa, setMapa] = useState<Record<string, number>>({})
  const [erro, setErro] = useState('')
  const [progresso, setProgresso] = useState<number | null>(null)
  const [resultado, setResultado] = useState<Resultado | null>(null)

  const campos = CAMPOS_IMPORTACAO[tipo]
  const cabecalho = useMemo(() => (folha?.linhas[iCab] ?? []).map(c => String(c ?? '').trim()), [folha, iCab])

  const preparar = (f: Folha, novoTipo: TipoImportacao) => {
    const i = acharCabecalho(novoTipo, f.linhas)
    setICab(i)
    setMapa(mapearColunas(novoTipo, (f.linhas[i] ?? []).map(c => String(c ?? ''))))
  }

  const escolherTipo = (novo: TipoImportacao) => {
    setTipo(novo)
    setResultado(null)
    if (folha) preparar(folha, novo)
  }

  const lerFicheiro = async (f: File) => {
    setErro('')
    setResultado(null)
    setFolha(null)
    try {
      const X = xlsx ?? (await import('xlsx'))
      setXlsx(X)
      const csv = /\.csv$/i.test(f.name)
      // No CSV as datas ficam em texto (dd/mm/aaaa) para não serem lidas à americana
      const livro = X.read(await f.arrayBuffer(), { type: 'array', raw: csv })
      const nome = livro.SheetNames[0]
      const linhas = X.utils.sheet_to_json<unknown[]>(livro.Sheets[nome], { header: 1, defval: '', raw: true, blankrows: true })
      if (linhas.length < 2) return setErro(t.erro_vazio)
      const nova = { nome, linhas }
      setNomeFicheiro(f.name)
      setFolha(nova)
      preparar(nova, tipo)
    } catch {
      setErro(t.erro_ficheiro)
    }
  }

  // Linhas já convertidas para os campos do CRM (com o nº da linha no ficheiro)
  const registos = useMemo(() => {
    if (!folha || !xlsx) return []
    const saida: { linhaFicheiro: number; dados: Record<string, unknown> }[] = []
    let ultimaData: unknown = ''
    folha.linhas.slice(iCab + 1).forEach((l, j) => {
      if (eLixo(l)) return
      const dados: Record<string, unknown> = {}
      for (const c of campos) {
        const i = mapa[c.chave]
        if (i !== undefined) dados[c.chave] = converter(xlsx, c.formato, l[i])
      }
      // Relatório do BookNow: a data só aparece na 1.ª reserva de cada dia
      if (tipo === 'bookings' && mapa.data !== undefined) {
        if (dados.data) ultimaData = dados.data
        else dados.data = ultimaData
      }
      if (Object.values(dados).some(v => v !== '' && v !== false)) saida.push({ linhaFicheiro: iCab + j + 2, dados })
    })
    return saida
  }, [folha, xlsx, iCab, mapa, campos, tipo])

  const faltam = ESSENCIAIS[tipo].filter(grupo => !grupo.some(k => mapa[k] !== undefined))

  const importar = async () => {
    setErro('')
    const total: Resultado = { criados: 0, jaExistiam: 0, erros: [] }
    setProgresso(0)
    try {
      for (let i = 0; i < registos.length; i += POR_LOTE) {
        const lote = registos.slice(i, i + POR_LOTE)
        const r = await fetch('/api/crm/importar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tipo, inicio: i, linhas: lote.map(x => x.dados) }),
        })
        if (!r.ok) throw new Error()
        const j: Resultado = await r.json()
        total.criados += j.criados
        total.jaExistiam += j.jaExistiam
        total.erros.push(...j.erros.map(e => ({ ...e, linha: registos[e.linha]?.linhaFicheiro ?? e.linha })))
        setProgresso(Math.min(registos.length, i + POR_LOTE))
      }
      setResultado(total)
    } catch {
      setErro(t.erro_geral)
      setResultado(total)
    } finally {
      setProgresso(null)
    }
  }

  const recomecar = () => {
    setFolha(null)
    setResultado(null)
    setNomeFicheiro('')
  }

  if (status === 'loading') return null
  if (!isAdmin) return <p className="text-center text-gray-500 py-12">{t.so_admin}</p>

  // Primeiro valor da coluna já convertido (para se ver se a data/hora/valor foi bem lida)
  const exemplo = (c: CampoImportacao) => {
    const i = mapa[c.chave]
    const l = folha?.linhas.slice(iCab + 1).find(x => !eLixo(x) && x[i] !== '' && x[i] != null)
    if (!l || !xlsx) return ''
    const v = converter(xlsx, c.formato, l[i])
    if (c.formato === 'dinheiro' && typeof v === 'number') return `${(v / 100).toFixed(2)} €`
    if (c.formato === 'data' && typeof v === 'string') return v.split('-').reverse().join('/')
    return String(v).slice(0, 40)
  }
  const caixa = 'px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-park-500'
  const rotas: Record<TipoImportacao, string> = { accounts: '/crm/accounts', enquiries: '/crm/leads?vista=todas&atalho=1', bookings: '/bookings?vista=todas' }

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <div className="bg-white rounded-lg border border-gray-200 p-5">
        <h1 className="text-xl font-bold text-gray-900">{t.titulo}</h1>
        <p className="text-sm text-gray-500 mt-1">{t.desc}</p>
      </div>

      {erro && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">{erro}</p>}

      {resultado ? (
        <div className="bg-white rounded-lg border border-gray-200 p-5 space-y-4">
          <h2 className="font-semibold text-gray-800 flex items-center gap-2"><CheckCircleIcon className="h-5 w-5 text-green-600" />{t.feito}</h2>
          <dl className="grid grid-cols-3 gap-4 text-center">
            <div className="rounded-lg bg-green-50 p-3"><dt className="text-xs text-gray-600">{t.criados}</dt><dd className="text-2xl font-bold text-green-800">{resultado.criados}</dd></div>
            <div className="rounded-lg bg-gray-50 p-3"><dt className="text-xs text-gray-600">{t.existiam}</dt><dd className="text-2xl font-bold text-gray-700">{resultado.jaExistiam}</dd></div>
            <div className="rounded-lg bg-red-50 p-3"><dt className="text-xs text-gray-600">{t.com_erro}</dt><dd className="text-2xl font-bold text-red-700">{resultado.erros.length}</dd></div>
          </dl>
          {resultado.erros.length > 0 && (
            <ul className="text-sm max-h-64 overflow-y-auto divide-y divide-gray-100 border border-gray-200 rounded-md">
              {resultado.erros.map((e, i) => (
                <li key={i} className="px-3 py-1.5 flex gap-3">
                  <span className="text-gray-500 w-32 shrink-0">{t.linha.replace('{n}', String(e.linha))}</span>
                  <span className="text-red-700">{t.erros[e.erro] ?? e.erro}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <Link href={rotas[tipo]} className="px-3 py-1.5 text-sm bg-park-600 text-white rounded-md hover:bg-park-700">{t.ver.replace('{t}', t.tipos[tipo][0])}</Link>
            <button onClick={recomecar} className="px-3 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-50">{t.outro}</button>
          </div>
        </div>
      ) : (
        <>
          <section className="bg-white rounded-lg border border-gray-200 p-5">
            <h2 className="font-semibold text-gray-800 mb-3">{t.passo1}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(Object.keys(t.tipos) as TipoImportacao[]).map(k => (
                <button
                  key={k}
                  onClick={() => escolherTipo(k)}
                  className={`text-left rounded-lg border p-3 ${tipo === k ? 'border-park-600 ring-2 ring-park-200 bg-park-50' : 'border-gray-200 hover:border-park-300'}`}
                >
                  <p className="font-semibold text-gray-900">{t.tipos[k][0]}</p>
                  <p className="text-xs text-gray-500">{t.tipos[k][1]}</p>
                </button>
              ))}
            </div>
          </section>

          <section className="bg-white rounded-lg border border-gray-200 p-5">
            <h2 className="font-semibold text-gray-800 mb-3">{t.passo2}</h2>
            <label className="flex items-center gap-3 border-2 border-dashed border-gray-300 rounded-lg p-4 cursor-pointer hover:border-park-400">
              <ArrowUpTrayIcon className="h-6 w-6 text-gray-400" />
              <span className="text-sm text-gray-600">{nomeFicheiro || t.ficheiro}</span>
              <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) lerFicheiro(f); e.target.value = '' }} />
            </label>
            {folha && (
              <p className="text-xs text-gray-500 mt-2">
                {t.linhas.replace('{n}', String(registos.length)).replace('{f}', folha.nome)} · {t.cabecalho.replace('{n}', String(iCab + 1))} ·{' '}
                {t.ligadas.replace('{n}', String(Object.keys(mapa).length))}
              </p>
            )}
          </section>

          {folha && (
            <>
              <section className="bg-white rounded-lg border border-gray-200 p-5">
                <h2 className="font-semibold text-gray-800 mb-3">{t.passo3}</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs uppercase text-gray-500 bg-gray-50">
                      <tr><th className="px-3 py-2">{t.campo}</th><th className="px-3 py-2">{t.coluna}</th><th className="px-3 py-2">{t.exemplo}</th></tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {campos.map(c => (
                        <tr key={c.chave}>
                          <td className="px-3 py-1.5 text-gray-900 whitespace-nowrap">{c.rotulo}</td>
                          <td className="px-3 py-1.5">
                            <select
                              value={mapa[c.chave] ?? ''}
                              onChange={e => setMapa(m => {
                                const n = { ...m }
                                if (e.target.value === '') delete n[c.chave]
                                else n[c.chave] = Number(e.target.value)
                                return n
                              })}
                              className={`${caixa} w-full max-w-xs ${mapa[c.chave] !== undefined ? 'border-park-400' : ''}`}
                            >
                              <option value="">{t.nao_importar}</option>
                              {cabecalho.map((h, i) => h && <option key={i} value={i}>{h}</option>)}
                            </select>
                          </td>
                          <td className="px-3 py-1.5 text-gray-500 text-xs">{mapa[c.chave] !== undefined ? exemplo(c) : ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="bg-white rounded-lg border border-gray-200 p-5">
                <h2 className="font-semibold text-gray-800 mb-3">{t.passo4}</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="text-left text-gray-500 bg-gray-50">
                      <tr>{campos.filter(c => mapa[c.chave] !== undefined).map(c => <th key={c.chave} className="px-2 py-1.5 whitespace-nowrap">{c.rotulo}</th>)}</tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {registos.slice(0, 5).map(r => (
                        <tr key={r.linhaFicheiro}>
                          {campos.filter(c => mapa[c.chave] !== undefined).map(c => {
                            const v = r.dados[c.chave]
                            const txt = c.formato === 'dinheiro' && typeof v === 'number' ? (v / 100).toFixed(2) : v === true ? '✓' : v === false ? '' : String(v ?? '')
                            return <td key={c.chave} className="px-2 py-1.5 text-gray-800 whitespace-nowrap max-w-[200px] truncate">{txt}</td>
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {faltam.length > 0 && (
                  <p className="mt-3 text-sm text-amber-700">
                    {t.falta_essencial.replace('{c}', faltam.map(g => g.map(k => campos.find(c => c.chave === k)?.rotulo).join(' / ')).join(', '))}
                  </p>
                )}
                <div className="mt-4 flex items-center gap-3">
                  <button
                    onClick={importar}
                    disabled={progresso !== null || faltam.length > 0 || registos.length === 0}
                    className="px-4 py-2 text-sm bg-park-600 text-white rounded-md hover:bg-park-700 disabled:opacity-40"
                  >
                    {progresso !== null
                      ? t.a_importar.replace('{p}', String(progresso)).replace('{n}', String(registos.length))
                      : t.importar.replace('{n}', String(registos.length))}
                  </button>
                </div>
              </section>
            </>
          )}
        </>
      )}
    </div>
  )
}
