// La lavagna finale di un passo: tutti i disegni fino a quel passo, senza animazione.
import { useEffect, useRef } from 'react'
import { BOARD_HEIGHT, BOARD_WIDTH, Board } from '../board/index.ts'
import type { PlayableLesson } from '../format/index.ts'

export function BoardSnapshot({ lesson, step, label }: { lesson: PlayableLesson; step: number; label: string }) {
  const svgRef = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    let cancelled = false
    const board = new Board(svg)
    // i riquadri si misurano sulle scritte: prima servono i font
    void (document.fonts?.ready ?? Promise.resolve()).then(() => {
      if (cancelled) return
      board.clear()
      for (const s of lesson.steps.slice(0, step + 1)) for (const { op } of s.ops) board.draw(op, { instant: true })
    })
    return () => {
      cancelled = true
      board.clear()
    }
  }, [lesson, step])
  return (
    <svg
      ref={svgRef}
      className="board snapshot"
      role="img"
      aria-label={label}
      viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`}
      preserveAspectRatio="xMidYMid meet"
    />
  )
}
