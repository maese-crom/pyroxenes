import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { classify, guessGroupExporter, parseChat, resolveAttachment, titleFromFileName } from './parser'
import { isCallError, isNoAnswer } from './calls'

const ANDROID = [
  '6/3/21, 10:15 - Los mensajes y las llamadas están cifrados de extremo a extremo. Solo las personas en este chat pueden leerlos.',
  '6/3/21, 10:15 - Ana: Hola *qué tal*',
  'segunda línea',
  '6/3/21, 11:40 - Luis: \u200eSTK-20200921-WA0028.webp (archivo adjunto)',
  '6/3/21, 11:41 - Luis: \u200eIMG-20210306-WA0003.jpg (archivo adjunto)',
  'Pie de foto',
  '6/3/21, 11:42 - Ana: <Multimedia omitido>',
  '6/3/21, 11:43 - Ana: Eliminaste este mensaje.',
  '6/3/21, 11:44 - Luis: Se eliminó este mensaje.',
  '6/3/21, 11:45 - Luis: Vale <Se editó este mensaje.>',
  '13/3/21, 9:02 - Luis: ubicación: https://maps.google.com/?q=37.1,-3.6',
  '13/3/21, 9:03 - Luis: Calle Mayor, 1',
  'Calle Mayor, 1, Granada',
  'ubicación: https://maps.google.com/?q=37.2,-3.5',
  '13/3/21, 9:04 - Ana: ubicación en tiempo real compartida',
  '13/3/21, 9:05 - Luis: Llamada perdida',
  '13/3/21, 9:06 - Ana: \u200ePTT-20210313-WA0001.opus (archivo adjunto)',
  '13/3/21, 9:07 - Ana: \u200eTicket.pdf (archivo adjunto)',
  'Ticket',
  '13/3/21, 9:08 - Ana: \u200eDOC-20250305-WA0074. (archivo adjunto)',
  '13/3/21, 9:09 - Luis: \u200eContacto.vcf (archivo adjunto)',
  '13/3/21, 9:10 - Luis: ',
  '13/3/21, 9:11 - Ana: ENCUESTA:',
  '¿Pizza?',
  'OPCIÓN: Sí (2 votos)',
  'OPCIÓN: No (0 votos)',
  '13/3/21, 21:12 - Ana: null',
].join('\n')

describe('parser Android (es)', () => {
  const chat = parseChat(ANDROID)
  const k = chat.messages.map((m) => m.kind)

  it('detecta formato, orden de fecha y participantes', () => {
    expect(chat.format).toBe('android')
    expect(chat.dateOrder).toBe('DMY')
    expect(chat.participants).toEqual(['Ana', 'Luis'])
  })

  it('clasifica todos los tipos', () => {
    expect(k).toEqual([
      'encryption',
      'text',
      'sticker',
      'image',
      'omitted',
      'deleted',
      'deleted',
      'text',
      'location',
      'location',
      'liveLocation',
      'missedCall',
      'voice',
      'document',
      'document',
      'contact',
      'empty',
      'poll',
      'viewOnce',
    ])
  })

  it('une líneas, pies de foto, ediciones y ubicaciones con nombre', () => {
    const m = chat.messages
    expect(m[1].text).toBe('Hola *qué tal*\nsegunda línea')
    expect(m[3].text).toBe('Pie de foto')
    expect(m[7]).toMatchObject({ text: 'Vale', edited: true })
    expect(m[9].loc).toMatchObject({ lat: 37.2, lng: -3.5, name: 'Calle Mayor, 1', address: 'Calle Mayor, 1, Granada' })
    expect(m[13]).toMatchObject({ title: 'Ticket.pdf' })
    expect(m[13].text).toBeUndefined()
    expect(m[17].poll?.options).toEqual([
      { text: 'Sí', votes: 2 },
      { text: 'No', votes: 0 },
    ])
    expect(new Date(m[18].ts).getHours()).toBe(21)
  })

  it('corrige el tipo de un documento sin extensión con la extensión real', () => {
    const doc = chat.messages[14]
    const fixed = resolveAttachment({ ...doc, kind: 'attachment' }, 'pdf')
    expect(fixed).toMatchObject({ kind: 'document', title: 'DOC-20250305-WA0074.pdf' })
  })
})

describe('parser iPhone (en, 12 h)', () => {
  const IOS = [
    '[3/14/22, 9:05:01\u202fPM] Mom: \u200eMessages and calls are end-to-end encrypted.',
    '[3/14/22, 9:05:10\u202fPM] Mom: Hi honey',
    '[3/14/22, 9:06:00\u202fPM] Tom: \u200e<attached: 00000012-PHOTO-2022-03-14-21-06-00.jpg>',
    '[3/14/22, 9:07:00\u202fPM] Tom: \u200eimage omitted',
    '[3/14/22, 9:08:00\u202fPM] Tom: \u200e<attached: 00000013-AUDIO-2022-03-14-21-08-00.opus>',
    '[3/14/22, 9:09:00\u202fAM] Mom: \u200eThis message was deleted.',
    '[3/14/22, 12:10:00\u202fAM] Tom: \u200eMissed video call',
  ].join('\n')
  const chat = parseChat(IOS)

  it('detecta mes/día, 12 h y avisos de sistema', () => {
    expect(chat.format).toBe('ios')
    expect(chat.dateOrder).toBe('MDY')
    expect(chat.messages.map((m) => m.kind)).toEqual([
      'encryption',
      'text',
      'image',
      'omitted',
      'voice',
      'deleted',
      'missedCall',
    ])
    expect(chat.messages[0].author).toBeNull()
    expect(new Date(chat.messages[1].ts).getHours()).toBe(21)
    expect(new Date(chat.messages[6].ts).getHours()).toBe(0)
    expect(chat.messages[3].omitted).toBe('image')
    expect(chat.messages[6].video).toBe(true)
  })
})

describe('parser Android (en, EE. UU.)', () => {
  const chat = parseChat(
    [
      '3/14/22, 9:05\u202fPM - Messages and calls are end-to-end encrypted. Only people in this chat can read, listen to, or share them. Learn more.',
      '3/14/22, 9:05\u202fPM - Mom: Hi honey',
      '3/14/22, 9:06\u202fPM - Tom: IMG-20220314-WA0001.jpg (file attached)',
      '3/14/22, 9:07\u202fPM - Tom: <Media omitted>',
      '3/14/22, 9:08\u202fPM - Mom: This message was deleted',
      '3/14/22, 9:09\u202fPM - Tom: Missed voice call',
      '3/15/22, 8:00\u202fAM - Mom: Good morning <This message was edited>',
      '3/15/22, 8:01\u202fAM - Tom: PTT-20220315-WA0002.opus (file attached)',
    ].join('\n'),
  )

  it('fecha mes/día y 12 h', () => {
    expect(chat.format).toBe('android')
    expect(chat.dateOrder).toBe('MDY')
    expect(chat.participants).toEqual(['Mom', 'Tom'])
    const d = new Date(chat.messages[6].ts)
    expect([d.getMonth() + 1, d.getDate(), d.getHours()]).toEqual([3, 15, 8])
    expect(new Date(chat.messages[1].ts).getHours()).toBe(21)
  })

  it('clasifica los avisos en inglés', () => {
    expect(chat.messages.map((m) => m.kind)).toEqual(['encryption', 'text', 'image', 'omitted', 'deleted', 'missedCall', 'text', 'voice'])
    expect(chat.messages[6]).toMatchObject({ text: 'Good morning', edited: true })
  })
})

describe('parser iPhone (es, registro de llamadas)', () => {
  const IOS_ES = [
    '[14/6/17, 18:02:11] Ana: Hola',
    '[14/6/17, 18:03:00] Luis: \u200eVideollamada. 4 min',
    '[14/6/17, 18:04:00] Ana: \u200eLlamada. 30 s',
    '[14/6/17, 18:05:00] Ana: \u200eVideollamada. Sin respuesta',
    '[14/6/17, 18:06:00] Luis: \u200eError en la llamada. Reintentar',
    '[14/6/17, 18:07:00] Luis: \u200eEsta cuenta de empresa ahora se ha registrado como una cuenta estándar.',
    '[14/6/17, 18:08:00] Luis: Llamada. 5 min',
    '[14/6/17, 18:09:00] Luis: \u200eVideollamada perdida',
  ].join('\n')
  const chat = parseChat(IOS_ES)

  it('las llamadas conservan quién llamó; los avisos de verdad no', () => {
    expect(chat.messages.map((m) => [m.kind, m.author, m.text ?? null, m.video ?? false])).toEqual([
      ['text', 'Ana', 'Hola', false],
      ['call', 'Luis', '4 min', true],
      ['call', 'Ana', '30 s', false],
      ['call', 'Ana', 'Sin respuesta', true],
      ['call', 'Luis', 'Error en la llamada', false],
      ['system', null, 'Esta cuenta de empresa ahora se ha registrado como una cuenta estándar.', false],
      // Escrito a mano (sin la marca U+200E): es un mensaje normal.
      ['text', 'Luis', 'Llamada. 5 min', false],
      ['missedCall', 'Luis', null, true],
    ])
    expect(chat.participants).toEqual(['Ana', 'Luis'])
  })

  it('reconoce «sin respuesta»', () => {
    expect(isNoAnswer('Sin respuesta')).toBe(true)
    expect(isNoAnswer('4 min')).toBe(false)
    expect(isNoAnswer(undefined)).toBe(false)
    expect(isCallError('Error en la llamada')).toBe(true)
    expect(isCallError('4 min')).toBe(false)
  })
})

describe('parser iPhone (es, adjuntos con texto delante)', () => {
  const chat = parseChat(
    [
      '[17/1/25, 17:20:00] Ana: ‎Factura.pdf • ‎3 páginas ‎<adjunto: 00005319-Factura.pdf>',
      '[18/1/25, 9:27:00] Ana: También hay 3 más ‎<adjunto: 00005325-PHOTO-2025-01-18-09-27-16.jpg>',
      '[18/1/25, 9:28:00] Luis: ‎<adjunto: 00005326-PHOTO-2025-01-18-09-28-00.jpg>',
      '[18/1/25, 9:29:00] Luis: Primera línea',
      'segunda ‎<adjunto: 00005327-VIDEO-2025-01-18-09-29-00.mp4>',
      '[18/1/25, 9:30:00] Ana: ‎Notas.docx ‎<adjunto: 00005328-Notas.docx>',
      '[18/1/25, 9:31:00] Ana: ‎<adjunto: 00005329-Contrato.pdf>',
      '[18/1/25, 9:32:00] Ana: ‎<adjunto: 00005330-foto-editada.jpg>',
    ].join('\n'),
  )
  const [doc, captioned, plain, multi, docx, bare, edited] = chat.messages

  it('reconoce el adjunto aunque lleve texto delante', () => {
    expect(chat.messages.map((m) => m.kind)).toEqual(['document', 'image', 'image', 'video', 'document', 'document', 'image'])
  })

  it('documentos: el nombre que se ve, sin el número del zip ni «• 3 páginas»', () => {
    expect(doc).toMatchObject({ file: '00005319-Factura.pdf', title: 'Factura.pdf' })
    expect(doc.text).toBeUndefined()
    expect(docx).toMatchObject({ title: 'Notas.docx' })
    expect(docx.text).toBeUndefined()
    expect(bare).toMatchObject({ title: 'Contrato.pdf' })
  })

  it('fotos y vídeos: el texto de delante es el pie', () => {
    expect(captioned).toMatchObject({ file: '00005325-PHOTO-2025-01-18-09-27-16.jpg', text: 'También hay 3 más' })
    expect(plain.text).toBeUndefined()
    expect(multi.text).toBe('Primera línea\nsegunda')
    expect(edited).toMatchObject({ file: '00005330-foto-editada.jpg' })
    expect(edited.edited).toBeUndefined()
  })
})

describe('grupos', () => {
  const GROUP_ANDROID = [
    '1/3/25, 10:00 - Los mensajes y las llamadas están cifrados de extremo a extremo. Solo las personas en este chat pueden leerlos.',
    '1/3/25, 10:00 - ‎Ana creó el grupo "Familia"',
    '1/3/25, 10:01 - ‎Ana te añadió',
    '1/3/25, 10:02 - Ana: Hola a todos',
    '1/3/25, 10:03 - Luis: Buenas',
    '1/3/25, 10:04 - Pepe: @Meta AI ¿qué tiempo hace?',
    '1/3/25, 10:04 - Meta AI: Soleado',
    '1/3/25, 10:05 - +34 600 11 22 33: Soy el primo',
    '1/3/25, 10:06 - ‎Ana cambió el ícono de este grupo.',
    '1/3/25, 10:07 - Ana: Otra vez yo',
  ].join('\n')

  it('Meta AI escribe pero no es participante', () => {
    const chat = parseChat(GROUP_ANDROID)
    expect(chat.participants).toEqual(['Ana', 'Luis', 'Pepe', '+34 600 11 22 33'])
    const bot = chat.messages.find((m) => m.text === 'Soleado')
    expect(bot?.author).toBe('Meta AI')
    expect(chat.groupHint).toBe(true)
    expect(chat.messages.filter((m) => m.kind === 'system')).toHaveLength(3)
  })

  it('reconoce un grupo en el que sólo escriben dos', () => {
    const chat = parseChat(
      ['1/3/25, 10:00 - ‎Ana creó el grupo "Dos"', '1/3/25, 10:01 - Ana: Hola', '1/3/25, 10:02 - Luis: Hola'].join('\n'),
    )
    expect(chat.participants).toEqual(['Ana', 'Luis'])
    expect(chat.groupHint).toBe(true)
  })

  it('un chat individual no parece un grupo', () => {
    expect(parseChat(ANDROID).groupHint).toBe(false)
    const chat = parseChat(
      [
        '1/3/25, 10:00 - Ana cambió su número de teléfono a uno nuevo. Toca para enviar un mensaje o añadir el número nuevo.',
        '1/3/25, 10:01 - Ana: Hola',
        '1/3/25, 10:02 - Luis: Hola',
        '1/3/25, 10:03 - Meta AI: Hola',
      ].join('\n'),
    )
    expect(chat.groupHint).toBe(false)
    expect(chat.participants).toEqual(['Ana', 'Luis'])
  })

  it('iPhone: los avisos van firmados por el grupo y no cuentan como participante', () => {
    const chat = parseChat(
      [
        '[1/3/25, 10:00:00] Familia: ‎Los mensajes y las llamadas están cifrados de extremo a extremo.',
        '[1/3/25, 10:00:01] Familia: ‎Ana creó el grupo "Familia"',
        '[1/3/25, 10:00:02] Familia: ‎Ana te añadió',
        '[1/3/25, 10:02:00] Ana: Hola a todos',
        '[1/3/25, 10:03:00] Luis: Buenas',
      ].join('\n'),
    )
    expect(chat.participants).toEqual(['Ana', 'Luis'])
    expect(chat.groupHint).toBe(true)
  })

  it('adivina quién exportó sólo si los avisos dejan un candidato', () => {
    const chat = parseChat(GROUP_ANDROID)
    // Ana sale como sujeto de los avisos; quedan Luis, Pepe y el número: no se sabe.
    expect(guessGroupExporter(chat.messages, chat.participants)).toBeNull()
    expect(guessGroupExporter(chat.messages, ['Ana', 'Luis'])).toBe('Luis')
    // «Ana María» no debe confundirse con «Ana».
    const am = parseChat(['1/3/25, 10:00 - ‎Ana María creó el grupo "X"', '1/3/25, 10:01 - Ana: Hola', '1/3/25, 10:02 - Ana María: Hola'].join('\n'))
    expect(guessGroupExporter(am.messages, am.participants)).toBe('Ana')
  })
})

describe('utilidades', () => {
  it('título desde el nombre del archivo', () => {
    expect(titleFromFileName('Chat de WhatsApp con Ana García.txt')).toBe('Ana García')
    expect(titleFromFileName('WhatsApp Chat - Mamá.zip')).toBe('Mamá')
  })
  it('no confunde etiquetas HTML con ediciones', () => {
    expect(classify('</Pressable>')).toMatchObject({ kind: 'text', text: '</Pressable>' })
  })
})

// Prueba opcional con un export real (fuera del repo): REAL_EXPORT_TXT=/ruta/chat.txt
const real = process.env.REAL_EXPORT_TXT
describe.skipIf(!real)('export real', () => {
  it('se parsea sin perder líneas', () => {
    const txt = readFileSync(real!, 'utf8')
    const chat = parseChat(txt)
    const byKind: Record<string, number> = {}
    for (const m of chat.messages) byKind[m.kind] = (byKind[m.kind] ?? 0) + 1
    console.log(chat.format, chat.dateOrder, chat.participants, chat.messages.length, byKind)
    expect(byKind.attachment).toBeUndefined()
    expect(chat.participants.length).toBeGreaterThan(1)
  })
})
