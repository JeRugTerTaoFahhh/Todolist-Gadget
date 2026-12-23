import { useLayoutEffect, useRef, useState } from 'react'
import { ITEMS, type Item } from './art'
import { plink } from './sound'

const ROWS = [5, 8, 7, 8, 7, 8, 5]
const SLOTS = ROWS.flatMap((count, row) => Array.from({ length: count }, (_, i) => {
  const seed = (row * 37 + i * 53) % 17
  return { x: 100 + (i - (count - 1) / 2) * 21 + seed / 8 - 1, y: 172 - row * 18 - (seed % 3) / 2, turn: seed * 21, tone: (i * 2 + row) % 3 }
}))
const CAPACITY = SLOTS.length
const POINTS_PER_PIECE_WITHOUT_GOAL = 5
const STAGGER = 70

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const piecesFor = (balance: number, price: number | undefined) => {
  const pieces = Math.min(CAPACITY, Math.floor(price ? (balance / price) * CAPACITY : balance / POINTS_PER_PIECE_WITHOUT_GOAL))
  return balance > 0 ? Math.max(1, pieces) : 0
}

/** Where the next balance change came from or goes to, in viewport coordinates. */
let anchor: DOMRect | null = null
export const moveFrom = (element: Element | null | undefined) => { anchor = element?.getBoundingClientRect() ?? null }

type Props = { balance: number; price?: number; item: Item; level?: number }

export function Jar({ balance, price, item, level }: Props) {
  const target = piecesFor(balance, price)
  const [shown, setShown] = useState(target)
  const before = useRef({ balance, level, target })
  const svg = useRef<SVGSVGElement>(null)

  useLayoutEffect(() => {
    const last = before.current
    before.current = { balance, level, target }
    const pieces = [...svg.current!.querySelectorAll<SVGGElement>('[data-piece]')]
    const from = anchor
    if (balance !== last.balance) anchor = null
    if (calm() || balance === last.balance) return setShown(target)

    if (level !== undefined && last.level !== undefined && level > last.level) hop(pieces)
    if (!from) return setShown(target)
    const box = svg.current!.getBoundingClientRect()
    const offset = (slot: (typeof SLOTS)[number]) => {
      const scale = box.width / 200
      return `translate(${(from.x + from.width / 2 - box.x) / scale - slot.x}px, ${(from.y + from.height / 2 - box.y) / scale - slot.y}px)`
    }

    if (balance > last.balance) {
      setShown(target)
      // A small quest can be worth less than one piece of a big goal; the top piece still drops so the tap is answered.
      const first = Math.min(last.target, target - 1)
      pieces.slice(first, target).forEach((piece, i) => {
        const slot = SLOTS[first + i]!
        piece.animate([
          { transform: offset(slot), easing: 'cubic-bezier(.3,0,.6,1)' },
          { transform: `translate(${(100 - slot.x) * 0.6}px, ${8 - slot.y}px)`, offset: 0.55, easing: 'cubic-bezier(.5,0,.9,.6)' },
          { transform: 'none', offset: 0.88, easing: 'ease-out' },
          { transform: 'translateY(-5px)', offset: 0.94, easing: 'ease-in' },
          { transform: 'none' },
        ], { duration: 720, delay: i * STAGGER, fill: 'backwards' })
        if (i < 8) plink(0.63 + (i * STAGGER) / 1000, i)
      })
      return
    }

    const leaving = pieces.slice(target, last.target)
    if (leaving.length === 0) return setShown(target)
    const pause = Math.min(35, 700 / leaving.length)
    leaving.toReversed().forEach((piece, i) => {
      const slot = SLOTS[last.target - 1 - i]!
      piece.animate([
        { transform: 'none', opacity: 1, easing: 'cubic-bezier(.3,0,.7,1)' },
        { transform: `translate(${(100 - slot.x) * 0.6}px, ${-10 - slot.y}px)`, opacity: 1, offset: 0.45, easing: 'cubic-bezier(.4,0,.2,1)' },
        { transform: `${offset(slot)} scale(.4)`, opacity: 0 },
      ], { duration: 520, delay: i * pause, fill: 'forwards' })
      if (i % 4 === 0) plink((i * pause) / 1000 + 0.2, 8 - i / 4)
    })
    const timer = setTimeout(() => setShown(target), 520 + leaving.length * pause)
    return () => {
      clearTimeout(timer)
      for (const piece of leaving) for (const animation of piece.getAnimations()) animation.cancel()
      setShown(target)
    }
  }, [balance, level, target])

  const visible = Math.max(shown, target)
  return (
    <svg ref={svg} className="jar" viewBox="0 0 200 190" aria-hidden="true">
      <path className="glass" d="M42 12v10C22 28 10 40 10 62v88c0 22 12 36 34 36h112c22 0 34-14 34-36V62c0-22-12-34-32-40V12Z" />
      {SLOTS.slice(0, visible).map((slot, i) => (
        <g key={i} data-piece={i}>
          <g className={`tone${slot.tone}`} transform={`translate(${slot.x - 10.5} ${slot.y - 10.5}) scale(.875) rotate(${slot.turn} 12 12)`}>{ITEMS[item].mark}</g>
        </g>
      ))}
      {price !== undefined && <path className="mark" d="M12 50h176" />}
      <rect className="glass" x="34" y="3" width="132" height="13" rx="6.5" />
    </svg>
  )
}

function hop(pieces: SVGGElement[]) {
  pieces.forEach((piece, i) => {
    const height = 10 + ((i * 7) % 14)
    piece.animate([
      { transform: 'none', easing: 'cubic-bezier(.2,.7,.4,1)' },
      { transform: `translateY(${-height}px) rotate(${(i % 5) - 2}deg)`, easing: 'cubic-bezier(.6,0,.8,.3)' },
      { transform: 'none' },
    ], { duration: 420, delay: 1000 + (i % 8) * 25 })
  })
  for (const [i, step] of [0, 4, 7, 12].entries()) plink(1 + i * 0.09, step)
}
