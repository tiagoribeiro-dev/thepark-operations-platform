// Imagens e ficheiros HTML que se metem num modelo de email (só no browser).
import { IMAGENS_EMAIL, MAX_IMAGEM } from '@/lib/crm/templates'

const LADO_MAX = 1200

/** Põe a imagem num tamanho bom para email. As que já servem ficam como estão. */
async function preparar(ficheiro: Blob): Promise<{ imagem: Blob; largura: number }> {
  const bitmap = await createImageBitmap(ficheiro) // falha se não for uma imagem
  const escala = Math.min(1, LADO_MAX / Math.max(bitmap.width, bitmap.height))
  const serve = ['image/png', 'image/jpeg', 'image/gif'].includes(ficheiro.type) && ficheiro.size <= MAX_IMAGEM
  // Um GIF redesenhado perdia a animação
  if (serve && (escala === 1 || ficheiro.type === 'image/gif')) return { imagem: ficheiro, largura: bitmap.width }
  const tela = document.createElement('canvas')
  tela.width = Math.round(bitmap.width * escala)
  tela.height = Math.round(bitmap.height * escala)
  const c = tela.getContext('2d')!
  c.drawImage(bitmap, 0, 0, tela.width, tela.height)
  const gravar = (tipo: string) => new Promise<Blob>((sim, nao) => tela.toBlob(b => (b ? sim(b) : nao(new Error('imagem'))), tipo, 0.85))
  let imagem = await gravar(ficheiro.type === 'image/jpeg' ? 'image/jpeg' : 'image/png') // PNG para não perder o fundo transparente
  if (imagem.size > MAX_IMAGEM) {
    c.globalCompositeOperation = 'destination-over'
    c.fillStyle = '#fff'
    c.fillRect(0, 0, tela.width, tela.height)
    imagem = await gravar('image/jpeg')
  }
  return { imagem, largura: tela.width }
}

/** Guarda a imagem no Office e devolve o endereço e a largura dela. */
export async function enviarImagem(ficheiro: Blob): Promise<{ url: string; largura: number }> {
  const { imagem, largura } = await preparar(ficheiro)
  const corpo = new FormData()
  corpo.append('imagem', imagem, 'imagem')
  const r = await fetch('/api/crm/email-templates/imagens', { method: 'POST', body: corpo })
  if (!r.ok) throw new Error('imagem')
  return { url: (await r.json()).url, largura }
}

export function porLargura(img: HTMLImageElement, largura: number) {
  img.removeAttribute('height')
  img.setAttribute('width', String(largura)) // o Outlook só olha para este
  Object.assign(img.style, { width: `${largura}px`, maxWidth: '100%', height: 'auto' })
}

/** Nos ficheiros do Word e do Outlook os acentos podem não vir em UTF-8. */
async function lerTexto(f: File) {
  const dados = await f.arrayBuffer()
  try { return new TextDecoder('utf-8', { fatal: true }).decode(dados) } catch { return new TextDecoder('windows-1252').decode(dados) }
}

/** O último pedaço de um caminho: "assinatura_files/logo%20novo.png" -> "logo novo.png" */
const nomeDe = (src: string) => {
  const nome = src.split(/[?#]/)[0].split(/[\\/]/).pop() ?? ''
  try { return decodeURIComponent(nome).toLowerCase() } catch { return nome.toLowerCase() }
}

/** Lê um ficheiro HTML (ex. uma assinatura) e guarda as imagens dele no Office. `outros` = as imagens escolhidas ao mesmo tempo.
 *  faltam = imagens que estavam noutro ficheiro e não vieram; comLink = as de outro site que não se conseguiram copiar. */
export async function lerHtml(ficheiro: File, outros: File[]) {
  const d = new DOMParser().parseFromString(await lerTexto(ficheiro), 'text/html')
  d.querySelectorAll('script,iframe,object,embed,base,link').forEach(x => x.remove())
  d.querySelectorAll('*').forEach(x => Array.from(x.attributes).forEach(a => { if (/^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)) x.removeAttribute(a.name) }))
  // O Word repete cada imagem num comentário só para o Outlook, com um caminho do computador de quem a fez
  const comentarios = d.createTreeWalker(d, NodeFilter.SHOW_COMMENT)
  const fora: Comment[] = []
  while (comentarios.nextNode()) if (/v:imagedata|\bvml\b/i.test((comentarios.currentNode as Comment).data)) fora.push(comentarios.currentNode as Comment)
  fora.forEach(c => c.remove())

  let faltam = 0
  let comLink = 0
  const guardadas = new Map<string, { url: string; largura: number }>()
  for (const img of Array.from(d.images)) {
    const src = img.getAttribute('src') ?? ''
    if (src.startsWith(IMAGENS_EMAIL)) continue
    const deFora = /^(https?:)?\/\//i.test(src)
    const daqui = /^(data|blob):/i.test(src) ? undefined : outros.find(f => f.name.toLowerCase() === nomeDe(src))
    try {
      if (!daqui && !deFora && !src.startsWith('data:')) throw new Error('falta')
      const nova = guardadas.get(src) ?? await enviarImagem(daqui ?? await (await fetch(src.replace(/^\/\//, 'https://'))).blob())
      guardadas.set(src, nova)
      img.src = nova.url
      img.removeAttribute('srcset')
      if (!img.getAttribute('width') && !img.style.width) porLargura(img, Math.min(nova.largura, 600))
    } catch {
      if (deFora) comLink++
      else { faltam++; img.remove() }
    }
  }
  const estilos = Array.from(d.head.querySelectorAll('style'), s => s.outerHTML).join('')
  return { html: estilos + d.body.innerHTML.trim(), faltam, comLink }
}
