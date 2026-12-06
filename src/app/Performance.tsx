import { useEffect, useState } from 'react'
import type { Machine, Session } from '../core/machine'
import { instructionRate } from '../emulator/rate'
import { deviceResources } from '../platform/resources'

const formatRate = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 })

export function Performance({ machine, session }: { machine: Machine; session: Session }) {
  const [rate, setRate] = useState<number>()
  const { memoryGiB, logicalProcessors } = deviceResources()

  useEffect(() => {
    if (session.phase !== 'Running') return
    let previous: { count: number; time: number } | undefined
    const sample = () => {
      const count = document.hidden ? undefined : machine.instructionCount()
      if (count === undefined) {
        previous = undefined
        setRate(undefined)
        return
      }
      const current = { count, time: performance.now() }
      if (previous) setRate(instructionRate(previous.count, current.count, current.time - previous.time))
      previous = current
    }
    const reset = () => {
      previous = undefined
      setRate(undefined)
      sample()
    }
    reset()
    const timer = window.setInterval(sample, 1000)
    document.addEventListener('visibilitychange', reset)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', reset)
    }
  }, [machine, session.id, session.phase])

  const active = ['Starting', 'Running', 'Paused', 'Stopping'].includes(session.phase)
  return <>
    <div className="setting-row"><div><strong>Guest instruction rate</strong><small>Measured from the v86 counter while this page is visible</small></div>
      <span aria-label="Guest instruction rate">{session.phase !== 'Running' ? 'Idle' : rate === undefined ? 'Sampling…' : `${formatRate.format(rate)} instructions/s`}</span></div>
    <div className="setting-row"><div><strong>CPU execution</strong><small>v86 WebAssembly runs on the browser UI thread.</small></div><span className="tag">{session.phase.toUpperCase()}</span></div>
    <div className="setting-row"><strong>Configured guest memory</strong><span>{active ? session.ram : 0} MiB</span></div>
    <div className="setting-row"><strong>Logical processors reported</strong><span>{logicalProcessors ?? 'Unavailable'}</span></div>
    <div className="setting-row"><strong>Device memory estimate</strong><span>{memoryGiB === undefined ? 'Unavailable' : `${memoryGiB} GiB`}</span></div>
    <p className="plain-note">{navigator.locks ? 'One active guest across WEBCORE tabs on this origin.' : 'One active guest per tab. This browser cannot coordinate guest slots across tabs.'}</p>
  </>
}
