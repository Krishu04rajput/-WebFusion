import type { Library, SavedSnapshot } from '../storage/library'

export function Snapshots({ snapshots, library, perform, refresh }: {
  snapshots: SavedSnapshot[]
  library: Library
  perform: (operation: () => Promise<void>) => void
  refresh: () => Promise<void>
}) {
  return <section aria-label="Disk snapshots">
    <div className="section-head disk-heading"><h2>Disk snapshots</h2></div>
    <p className="plain-note">Restore creates a separate machine with the saved disk. Guest memory and installation media are excluded.</p>
    {[...snapshots].sort((a, b) => b.createdAt - a.createdAt).map(snapshot => <div className="setting-row" key={snapshot.id}>
      <div><strong>{snapshot.name}</strong><small>{snapshot.profile.name} · {snapshot.profile.diskMiB} MiB · {new Date(snapshot.createdAt).toLocaleString()}</small>
        {snapshot.description && <small>{snapshot.description}</small>}
      </div>
      <div className="actions">
        <button className="btn" onClick={() => perform(async () => {
          await library.restoreSnapshot(snapshot.id, crypto.randomUUID())
          await refresh()
        })}>Restore as new machine</button>
        <button className="btn" onClick={() => {
          const name = window.prompt('Snapshot name', snapshot.name)
          if (name !== null) perform(async () => { await library.renameSnapshot(snapshot.id, name); await refresh() })
        }}>Rename snapshot</button>
        <button className="btn" onClick={() => {
          if (window.confirm(`Delete the snapshot “${snapshot.name}”?`)) perform(async () => { await library.removeSnapshot(snapshot.id); await refresh() })
        }}>Delete snapshot</button>
      </div>
    </div>)}
    {!snapshots.length && <p className="empty">No disk snapshots yet.</p>}
  </section>
}
