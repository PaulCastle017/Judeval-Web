import { useCallback, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { unwrap } from '../../lib/queries'
import { ErrorMessage, Spinner } from '../../components/ui'
import { Segmented } from '../../components/pickers'
import type { Sport } from '../../sport/storage'
import { Lineup, type Assignment } from './Lineup'
import type { SlotId } from './lineupSlots'

type SquadRow = { player_id: string; lineup_slot: string | null }
const SETS = [1, 2, 3] as const
type SetNumber = (typeof SETS)[number]

const filledCount = (a: Assignment | undefined) => Object.values(a ?? {}).filter(Boolean).length

/** Alineación del partido: única en fútbol sala; en voley, una por cada uno de los 3 primeros sets. */
export function MatchLineup({ matchId, squad, sport, readOnly }: { matchId: string; squad: SquadRow[]; sport: Sport; readOnly: boolean }) {
  if (sport === 'voley') return <VolleySetLineups matchId={matchId} squad={squad} readOnly={readOnly} />
  const initial: Assignment = Object.fromEntries(squad.filter((r) => r.lineup_slot).map((r) => [r.lineup_slot as SlotId, r.player_id]))
  return (
    <Lineup
      squad={squad}
      sport="futsal"
      initial={initial}
      readOnly={readOnly}
      heading={(filled, total) => `🧩 Alineación · ${filled}/${total} titulares`}
      onSave={async (slots) => unwrap(await supabase.rpc('set_match_lineup', { p_match_id: matchId, p_slots: slots }))}
    />
  )
}

/**
 * Voley: rotación inicial de los sets 1, 2 y 3 (para prepararla antes del partido).
 * Los tres campos están montados a la vez (solo se ve el del set elegido): así cambiar de
 * pestaña no pierde lo que no se ha guardado, y «Copiar del set anterior» usa lo que se ve.
 */
function VolleySetLineups({ matchId, squad, readOnly }: { matchId: string; squad: SquadRow[]; readOnly: boolean }) {
  const [current, setCurrent] = useState<SetNumber>(1)
  const [live, setLive] = useState<Partial<Record<SetNumber, Assignment>>>({})
  const lineups = useQuery({
    queryKey: ['matches', 'set-lineups', matchId],
    queryFn: async () =>
      unwrap(await supabase.from('match_set_lineups').select('set_number, slot, player_id').eq('match_id', matchId)),
  })
  const savedSet = (n: SetNumber): Assignment =>
    Object.fromEntries((lineups.data ?? []).filter((r) => r.set_number === n).map((r) => [r.slot as SlotId, r.player_id]))

  const reporters = {
    1: useCallback((a: Assignment) => setLive((l) => ({ ...l, 1: a })), []),
    2: useCallback((a: Assignment) => setLive((l) => ({ ...l, 2: a })), []),
    3: useCallback((a: Assignment) => setLive((l) => ({ ...l, 3: a })), []),
  }

  return (
    <section className="card stack-sm">
      <div className="card-head">
        <h2>🧩 Alineaciones por set</h2>
      </div>
      <p className="muted small">Rotación inicial de cada uno de los 3 primeros sets. Puedes prepararlas antes del partido y cambiarlas hasta finalizarlo.</p>
      {lineups.isPending && <Spinner />}
      {lineups.isError && <ErrorMessage error={lineups.error} onRetry={lineups.refetch} />}
      {lineups.isSuccess && (
        <>
          <Segmented
            label="Set"
            value={String(current)}
            onChange={(v) => setCurrent(Number(v) as SetNumber)}
            options={SETS.map((n) => {
              const filled = filledCount(live[n] ?? savedSet(n))
              return { value: String(n), label: `Set ${n} · ${filled}/6${filled === 6 ? ' ✓' : ''}` }
            })}
          />
          {SETS.map((n) => (
            <div key={n} hidden={n !== current}>
              <Lineup
                squad={squad}
                sport="voley"
                initial={savedSet(n)}
                readOnly={readOnly}
                saveLabel={`Guardar alineación del set ${n}`}
                savedMessage={`Alineación del set ${n} guardada.`}
                copyFrom={n > 1 ? { label: `Copiar del set ${n - 1}`, assignment: live[(n - 1) as SetNumber] ?? savedSet((n - 1) as SetNumber) } : undefined}
                onAssignmentChange={reporters[n]}
                onSave={async (slots) =>
                  unwrap(await supabase.rpc('set_match_set_lineup', { p_match_id: matchId, p_set: n, p_slots: slots }))
                }
              />
            </div>
          ))}
        </>
      )}
    </section>
  )
}
