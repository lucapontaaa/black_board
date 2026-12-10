// PROTOTIPO usa e getta per "Prova: coordinate delle figure del materiale" (#52).
// Domanda: i punti delle parti che Gemini trova sulle figure del materiale sono abbastanza giusti?
// Per ogni pagina: la pagina diventa un'immagine (come farà il sito), Gemini restituisce le figure con
// il riquadro e i punti delle parti; la pagina li disegna e lo Studente segna ogni punto giusto o sbagliato.
import { geminiComplete } from '../../ai/adapters/gemini.ts'
import { PROVIDERS } from '../../ai/providers.ts'
import { renderPages, shrinkPhoto, countPages } from '../browser.ts'
import { parseRange } from '../plan.ts'
import type { Attachment } from '../../ai/types.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const status = (text: string) => ($('status').textContent = text)

for (const m of PROVIDERS.gemini.models) $('model').insertAdjacentHTML('beforeend', `<option>${m}</option>`)

const SCHEMA = {
  type: 'object',
  required: ['figures'],
  properties: {
    figures: {
      type: 'array',
      items: {
        type: 'object',
        required: ['caption', 'meaning', 'box_2d', 'parts'],
        properties: {
          caption: { type: 'string' },
          meaning: { type: 'string', description: 'What the figure shows and which idea of the page text it supports.' },
          box_2d: { type: 'array', items: { type: 'integer' }, description: '[ymin, xmin, ymax, xmax] normalized to 0-1000 on the whole page.' },
          parts: {
            type: 'array',
            items: {
              type: 'object',
              required: ['name', 'point', 'printedLabel'],
              properties: {
                name: { type: 'string' },
                point: { type: 'array', items: { type: 'integer' }, description: '[y, x] normalized to 0-1000 on the whole page: a point ON the structure itself, not on its label.' },
                printedLabel: { type: 'boolean', description: 'true if the figure has this name printed as a label.' },
              },
            },
          },
        },
      },
    },
  },
} as const

const SYSTEM = `You look at one page of a student's study material (slides, textbook, notes).
Find every FIGURE on the page (drawings, diagrams, schemes, photos of structures; not plain text, not logos, not tables of text).
For each figure give its caption (or a short title), what it shows and which idea of the page text it supports, and its bounding box "box_2d" [ymin, xmin, ymax, xmax] normalized to 0-1000 on the whole page.
Then list the parts a tutor would point at while explaining it (up to 12): the labelled structures first, then other clearly visible structures.
For each part give "point" [y, x] normalized to 0-1000 on the whole page, placed ON the structure (inside it, near its centre), not on the printed label and not on a leader line.
If you are not sure where a part is, leave it out.`

interface Part { name: string; point: [number, number]; printedLabel: boolean }
interface Fig { caption: string; meaning: string; box_2d: [number, number, number, number]; parts: Part[] }

const verdicts = new Map<string, boolean>()
const score = () => {
  const v = [...verdicts.values()]
  const ok = v.filter(Boolean).length
  $('score').textContent = v.length ? `Punti giusti: ${ok} su ${v.length} (${Math.round((100 * ok) / v.length)}%)` : ''
}

async function pagesOf(file: File, range: string): Promise<{ n: number; image: Attachment }[]> {
  if (file.type !== 'application/pdf') return [{ n: 1, image: await shrinkPhoto(file) }]
  const bytes = new Uint8Array(await file.arrayBuffer())
  const total = await countPages(bytes)
  const [from, to] = parseRange(range) ?? [1, Math.min(total, 10)]
  const images = await renderPages(bytes, Math.min(from, total), Math.min(to, total))
  return images.map((image, i) => ({ n: from + i, image }))
}

function show(n: number, image: Attachment, size: { w: number; h: number }, figures: Fig[], raw: string) {
  const page = document.createElement('section')
  page.className = 'page'
  page.innerHTML = `<h2>Pagina ${n}: ${figures.length} figure</h2>`
  if (figures.length === 0) page.insertAdjacentHTML('beforeend', `<pre>${raw.replace(/</g, '&lt;')}</pre>`)
  figures.forEach((f, k) => {
    const [y0, x0, y1, x1] = f.box_2d
    const div = document.createElement('div')
    div.className = 'figure'
    // il ritaglio della figura, con un po' di margine, e i punti riportati nel ritaglio
    const pad = 20
    const [cx0, cy0, cx1, cy1] = [Math.max(0, x0 - pad), Math.max(0, y0 - pad), Math.min(1000, x1 + pad), Math.min(1000, y1 + pad)]
    const id = `${n}-${k}`
    const [cw, ch] = [cx1 - cx0, cy1 - cy0]
    const left = (x: number) => `${(100 * (x - cx0)) / cw}%`
    const top = (y: number) => `${(100 * (y - cy0)) / ch}%`
    div.innerHTML = `
      <div class="stage" style="aspect-ratio: ${cw * size.w} / ${ch * size.h}; overflow: hidden">
        <img src="data:image/jpeg;base64,${image.data}" style="position:absolute; width:${100000 / cw}%; left:${(-100 * cx0) / cw}%; top:${(-100 * cy0) / ch}%; max-width:none" />
        <div style="position:absolute; left:${left(x0)}; top:${top(y0)}; width:${(100 * (x1 - x0)) / cw}%; height:${(100 * (y1 - y0)) / ch}%; border:2px dashed #3b6fd8; box-sizing:border-box"></div>
        ${f.parts
          .map(
            (p, i) =>
              `<div style="position:absolute; left:${left(p.point[1])}; top:${top(p.point[0])}; transform:translate(-50%,-50%); width:14px; height:14px; border-radius:50%; background:#e53935; border:2px solid #fff; box-shadow:0 0 0 1px #e53935"></div><div style="position:absolute; left:${left(p.point[1])}; top:${top(p.point[0])}; transform:translate(9px,-22px); font:700 14px system-ui; color:#e53935; text-shadow:0 0 3px #fff,0 0 3px #fff">${i + 1}</div>`,
          )
          .join('')}
      </div>
      <div>
        <b>${f.caption}</b><p>${f.meaning}</p>
        <ol class="parts">${f.parts
          .map((p, i) => `<li>${p.name}${p.printedLabel ? ' <small>(scritta nella figura)</small>' : ''}<button data-k="${id}-${i}" data-v="1">✓ giusto</button><button data-k="${id}-${i}" data-v="0">✗ sbagliato</button> <span id="v-${id}-${i}"></span></li>`)
          .join('')}</ol>
      </div>`
    page.appendChild(div)
  })
  $('out').appendChild(page)
}

$('out').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button')
  if (!b?.dataset.k) return
  const ok = b.dataset.v === '1'
  verdicts.set(b.dataset.k, ok)
  const span = document.getElementById(`v-${b.dataset.k}`)!
  span.textContent = ok ? 'giusto' : 'sbagliato'
  span.className = ok ? 'ok' : 'ko'
  score()
})

$('go').addEventListener('click', async () => {
  const apiKey = $<HTMLInputElement>('key').value.trim()
  const file = $<HTMLInputElement>('file').files?.[0]
  if (!apiKey || !file) return status('Servono la chiave e un file.')
  $('out').innerHTML = ''
  verdicts.clear()
  score()
  try {
    status('Preparo le pagine…')
    const pages = await pagesOf(file, $<HTMLInputElement>('pages').value)
    for (const { n, image } of pages) {
      status(`Cerco le figure nella pagina ${n}…`)
      const started = performance.now()
      const result = await geminiComplete({
        apiKey,
        model: $<HTMLSelectElement>('model').value,
        system: SYSTEM,
        prompt: `Page ${n} of the material.`,
        attachments: [image],
        schema: SCHEMA,
        schemaName: 'figures',
      })
      const parsed = JSON.parse(result.text) as { figures?: Fig[] }
      const img = new Image()
      img.src = `data:image/jpeg;base64,${image.data}`
      await img.decode()
      show(n, image, { w: img.naturalWidth, h: img.naturalHeight }, parsed.figures ?? [], result.text)
      console.info(`pagina ${n}: ${Math.round(performance.now() - started)} ms`, result.usage)
    }
    status('Fatto: segna ogni punto giusto o sbagliato.')
  } catch (error) {
    status(`Errore: ${error instanceof Error ? error.message : String(error)}`)
  }
})
