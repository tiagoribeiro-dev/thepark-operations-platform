// Vai buscar à caixa de correio (IMAP do Gmail) as respostas dos clientes e junta-as à Enquiry certa.
// Uma resposta pertence a uma Enquiry se o assunto tiver o nº (ENQ-000001) ou se responder a um email nosso.
import { ImapFlow } from 'imapflow'
import { simpleParser } from 'mailparser'
import EmailMensagem from '@/models/crm/EmailMensagem'
import Enquiry from '@/models/crm/Enquiry'
import Atividade from '@/models/crm/Atividade'
import Contador from '@/models/crm/Contador'
import { configEmail } from '@/lib/crm/email'

const INTERVALO_MINIMO_MS = 60 * 1000 // não ir ao Gmail mais de uma vez por minuto
const DIAS_PARA_TRAS = 30
let ultimaVez = 0
let aDecorrer: Promise<number> | null = null

/** Sincroniza (no máximo uma vez por minuto por servidor). Devolve quantos emails novos guardou. */
export function sincronizarEmails(forcar = false): Promise<number> {
  if (!configEmail()) return Promise.resolve(0)
  if (aDecorrer) return aDecorrer
  if (!forcar && Date.now() - ultimaVez < INTERVALO_MINIMO_MS) return Promise.resolve(0)
  ultimaVez = Date.now()
  aDecorrer = sincronizar().finally(() => { aDecorrer = null })
  return aDecorrer
}

async function sincronizar(): Promise<number> {
  const cfg = configEmail()!
  const cliente = new ImapFlow({
    host: 'imap.gmail.com',
    port: 993,
    secure: true,
    auth: { user: cfg.utilizador, pass: cfg.password },
    logger: false,
  })
  let novos = 0
  await cliente.connect()
  const trinco = await cliente.getMailboxLock('INBOX')
  try {
    // Último UID já visto (para não reler a caixa toda de cada vez)
    const estado = await Contador.findById('IMAP_INBOX_UID').lean<{ seq: number }>()
    const desdeUid = estado?.seq ?? 0
    const desde = new Date(Date.now() - DIAS_PARA_TRAS * 24 * 60 * 60 * 1000)

    const uids = ((await cliente.search({ since: desde }, { uid: true })) || []).filter(u => u > desdeUid)
    let maiorUid = desdeUid
    if (uids.length === 0) return 0

    // 1) Ler só os cabeçalhos (o imapflow não deixa fazer outros pedidos a meio de um fetch)
    const candidatos: { uid: number; assunto: string; numero?: string }[] = []
    for await (const msg of cliente.fetch(uids, { uid: true, envelope: true }, { uid: true })) {
      maiorUid = Math.max(maiorUid, msg.uid)
      const assunto = msg.envelope?.subject ?? ''
      const numero = assunto.match(/ENQ-\d{6}/)?.[0]
      // Sem nº no assunto e sem ser resposta: não é de nenhuma Enquiry
      if (numero || msg.envelope?.inReplyTo) candidatos.push({ uid: msg.uid, assunto, numero })
    }

    // 2) Descarregar e guardar os que interessam
    for (const { uid, assunto, numero } of candidatos) {
      const completo = await cliente.fetchOne(String(uid), { source: true }, { uid: true })
      if (!completo || !completo.source) continue
      const email = await simpleParser(completo.source)
      const de = email.from?.value?.[0]?.address?.toLowerCase() ?? ''
      if (de === cfg.utilizador.toLowerCase()) continue // emails nossos
      const messageId = email.messageId
      if (!messageId || (await EmailMensagem.exists({ messageId }))) continue

      // Encontrar a Enquiry: primeiro pela resposta a um email nosso, depois pelo nº no assunto
      let entidadeId: string | undefined
      if (email.inReplyTo) {
        const original = await EmailMensagem.findOne({ messageId: email.inReplyTo }).select('entidadeId').lean<{ entidadeId: string }>()
        entidadeId = original?.entidadeId
      }
      if (!entidadeId && numero) {
        const enq = await Enquiry.findOne({ numero }).select('_id').lean<{ _id: unknown }>()
        entidadeId = enq ? String(enq._id) : undefined
      }
      if (!entidadeId) continue

      const para = Array.isArray(email.to) ? email.to.map(t => t.text).join(', ') : email.to?.text ?? ''
      await EmailMensagem.create({
        entidade: 'enquiry',
        entidadeId,
        direcao: 'recebido',
        de: email.from?.text ?? de,
        para,
        cc: Array.isArray(email.cc) ? email.cc.map(t => t.text).join(', ') : email.cc?.text ?? '',
        assunto: email.subject ?? assunto,
        texto: (email.text ?? '').slice(0, 200000),
        html: typeof email.html === 'string' ? email.html.slice(0, 500000) : '',
        messageId,
        inReplyTo: email.inReplyTo ?? '',
        data: email.date ?? new Date(),
        lido: false,
      })
      await Atividade.create({
        entidade: 'enquiry',
        entidadeId,
        tipo: 'email',
        assunto: email.subject ?? assunto,
        concluida: true,
        utilizador: { id: '', nome: email.from?.text ?? de },
      })
      novos++
    }

    if (maiorUid > desdeUid) {
      await Contador.updateOne({ _id: 'IMAP_INBOX_UID' }, { $set: { seq: maiorUid } }, { upsert: true })
    }
  } finally {
    trinco.release()
    await cliente.logout().catch(() => {})
  }
  return novos
}
