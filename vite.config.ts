/// <reference types="vitest/config" />
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const LESSONS_DIR = join(import.meta.dirname, 'lezioni')
const CATALOG_ID = 'virtual:class-catalog'

/**
 * Catalogo delle Lezioni di classe, rigenerato a ogni pubblicazione: legge `lezioni/<materia>/`
 * e tiene di ogni lezione solo i dati da mostrare. Il file intero si scarica quando si apre.
 * La validità dei file la controlla il test `src/catalog/class-lessons.test.ts`.
 */
function classCatalog(): Plugin {
  const read = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>
  return {
    name: 'class-catalog',
    resolveId: (id) => (id === CATALOG_ID ? '\0' + CATALOG_ID : undefined),
    // in sviluppo: una lezione aggiunta, cambiata o tolta rigenera il catalogo
    configureServer(server) {
      server.watcher.add(LESSONS_DIR)
      const refresh = (file: string) => {
        if (!file.startsWith(LESSONS_DIR)) return
        const module = server.moduleGraph.getModuleById('\0' + CATALOG_ID)
        if (module) server.moduleGraph.invalidateModule(module)
        server.ws.send({ type: 'full-reload' })
      }
      server.watcher.on('add', refresh).on('change', refresh).on('unlink', refresh)
    },
    load(id) {
      if (id !== '\0' + CATALOG_ID) return
      const subjects = []
      const lessons = []
      for (const subject of readdirSync(LESSONS_DIR).sort()) {
        const dir = join(LESSONS_DIR, subject)
        if (!statSync(dir).isDirectory()) continue
        const info = join(dir, 'materia.json')
        subjects.push({ id: subject, name: String(read(info).name ?? subject) })
        for (const file of readdirSync(dir).filter((f) => f.endsWith('.blackboard.json'))) {
          const data = read(join(dir, file))
          lessons.push({
            path: `${subject}/${file}`,
            subject,
            title: String(data.title ?? ''),
            question: String(data.question ?? ''),
            language: String(data.language ?? ''),
            steps: Array.isArray(data.steps) ? data.steps.length : 0,
            hasReview: Boolean(data.review),
            exportedAt: typeof data.exportedAt === 'number' ? data.exportedAt : 0,
          })
        }
      }
      return `export default ${JSON.stringify({ subjects, lessons })}`
    },
  }
}

/** Solo sviluppo: lo strumento delle figure (figure-tool.html) salva qui i file della Libreria. */
function figureToolSave(): Plugin {
  return {
    name: 'figure-tool-save',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__figures/save', (req, res) => {
        let body = ''
        req.on('data', (chunk) => (body += chunk))
        req.on('end', () => {
          const { id, content } = JSON.parse(body) as { id: string; content: string }
          if (req.method !== 'POST' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) {
            res.statusCode = 400
            return res.end('id non valido')
          }
          JSON.parse(content) // deve essere JSON valido
          writeFileSync(join(import.meta.dirname, 'src/figures/library', `${id}.json`), content)
          res.end('ok')
        })
      })
    },
  }
}

// Il sito è pubblicato su https://lucapontaaa.github.io/black_board/
export default defineConfig({
  base: '/black_board/',
  plugins: [react(), classCatalog(), figureToolSave()],
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
