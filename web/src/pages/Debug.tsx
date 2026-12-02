import { useCallback, useEffect, useState } from 'react'
import { api, formatTime, type DebugSource } from '@/api'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

function DebugCard({ source }: { source: DebugSource }) {
  const [showRaw, setShowRaw] = useState(false)
  return (
    <Card>
      <CardHeader>
        <CardTitle>{source.label}</CardTitle>
        <CardDescription>
          {source.capturedAt ? `Captured ${formatTime(source.capturedAt)}` : 'No capture yet'}
          {source.checkedAt && source.checkedAt !== source.capturedAt && ` · last read ${formatTime(source.checkedAt)}`}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {!source.ok && source.error && (
          <Alert variant="destructive">
            <AlertTitle>The last read failed</AlertTitle>
            <AlertDescription>{source.error}</AlertDescription>
          </Alert>
        )}
        {source.summary.length > 0 && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {source.summary.map((fact) => (
              <div key={fact.label} className="contents">
                <dt className="text-muted-foreground">{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {source.raw && (
          <div className="flex flex-col gap-2">
            <div>
              <Button variant="outline" aria-expanded={showRaw} onClick={() => setShowRaw((v) => !v)}>
                {showRaw ? 'Hide raw capture' : 'Show raw capture'}
              </Button>
            </div>
            {showRaw && <pre className="max-h-96 overflow-auto text-xs">{JSON.stringify(source.raw, null, 2)}</pre>}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export default function Debug() {
  const [sources, setSources] = useState<DebugSource[]>()
  const [error, setError] = useState<string>()

  const load = useCallback(
    () =>
      api<DebugSource[]>('GET', '/api/debug').then(
        (data) => {
          setSources(data)
          setError(undefined)
        },
        (err: Error) => setError(err.message),
      ),
    [],
  )

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Everything each source captured</CardTitle>
          <CardDescription>
            A summary of each source's last good read, and the raw capture it came from. Session ids, tokens and keys are
            dropped before anything is kept, and none of this goes to the device beyond its row.
          </CardDescription>
          <CardAction>
            <Button variant="outline" onClick={() => void load()}>
              Refresh
            </Button>
          </CardAction>
        </CardHeader>
      </Card>
      {error && (
        <Alert variant="destructive">
          <AlertTitle>Cannot reach the TRMNL Dash server</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {sources?.length === 0 && <p className="text-muted-foreground">No sources yet. Add one on the Sources tab.</p>}
      {sources?.map((source) => <DebugCard key={source.id} source={source} />)}
    </div>
  )
}
