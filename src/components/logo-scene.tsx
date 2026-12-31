import { useId, useState } from 'react'
import { PauseIcon, PlayIcon } from 'lucide-react'
import type { T } from '../lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import './logo-scene.css'

/** Marks on the edge of the table, one every 12 units, a long one every five. */
const TICKS = Array.from({ length: 60 }, (_, i) => 250 - i * 12)

/**
 * The logo acted out on a cutting table: the roll feeds fabric, a cutter slices it, the last piece becomes
 * the mustard scrap and the drawing is the logo, until the next length pushes the scrap off the table.
 * Coordinates are those of `Mark`. Without animation (paused, or reduced motion) it is the plain logo.
 */
export function LogoScene({ t, className }: { t: T; className?: string }) {
  const [playing, setPlaying] = useState(true)
  const id = useId()
  return (
    <div className={cn('relative overflow-hidden bg-sidebar', className)}>
      <svg aria-hidden="true" viewBox="-90 -150 438 540" preserveAspectRatio="xMidYMid slice" className={cn('logo-scene absolute inset-0 size-full', playing && 'is-playing')}>
        <defs>
          <clipPath id={id + 'feed'}><rect x="100" y="152" width="200" height="44" /></clipPath>
          <clipPath id={id + 'cut'}><rect x="120" y="151" width="140" height="45" /></clipPath>
        </defs>

        <rect x="-1000" y="196" width="1262" height="26" className="fill-sidebar-accent" />
        <path d={TICKS.map((x, i) => `M${x} 196v${i % 5 ? 6 : 11}`).join('')} className="stroke-sidebar-foreground/45" strokeWidth="1.5" />

        <path className="scrap" d="M218 152H246V196H174Z" />
        <g clipPath={`url(#${id}feed)`}><rect className="feed" x="80" y="152" width="166" height="44" /></g>
        <rect className="measure" x="140" y="196" width="106" height="4" />
        <path className="roll" fillRule="evenodd" d="M88 44A76 76 0 0 1 156.9 152H184L140 196H88A76 76 0 0 1 88 44ZM88 90A30 30 0 1 0 88 150A30 30 0 1 0 88 90Z" />
        <circle className="stitches" cx="88" cy="120" r="53" pathLength="60" />
        <g clipPath={`url(#${id}cut)`}><path className="gap" d="M212 141L146 207" pathLength="1" /></g>

        <g className="cutter">
          <path d="M157 196L213 140" className="stroke-muted-foreground" strokeWidth="11" strokeLinecap="round" />
          <circle cx="157" cy="196" r="17" className="fill-[#c9ccd1]" />
          <path className="blade fill-sidebar" d="M157 182a14 14 0 0 1 14 14h-8a6 6 0 0 0-6-6ZM157 210a14 14 0 0 1-14-14h8a6 6 0 0 0 6 6Z" />
        </g>
      </svg>
      <Button
        type="button" variant="ghost" size="icon" title={t(playing ? 'pauseAnimation' : 'playAnimation')} aria-label={t(playing ? 'pauseAnimation' : 'playAnimation')}
        className="absolute right-4 bottom-4 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-sidebar-ring motion-reduce:hidden"
        onClick={() => setPlaying(!playing)}
      >
        {playing ? <PauseIcon /> : <PlayIcon />}
      </Button>
    </div>
  )
}
