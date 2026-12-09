/// <reference types="vitest/config" />
import { readFileSync, readdirSync, statSync } from 'node:fs'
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

// Il sito è pubblicato su https://lucapontaaa.github.io/black_board/
export default defineConfig({
  base: '/black_board/',
  plugins: [react(), classCatalog()],
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
