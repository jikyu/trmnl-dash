import { useCallback, useEffect, useState } from 'react'
import { api, type ScreenView } from '@/api'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export default function Preview() {
  const [screen, setScreen] = useState<ScreenView>()
  const [error, setError] = useState<string>()

  const load = useCallback(
    () =>
      api<ScreenView>('GET', '/api/device/screen').then(
        (data) => {
          setScreen(data)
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
      {error && (
        <Alert variant="destructive">
          <AlertTitle>{error}</AlertTitle>
        </Alert>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Screen</CardTitle>
          <CardDescription>The image the device receives at its next check-in, at the original TRMNL's 800×480.</CardDescription>
          <CardAction>
            <Button variant="outline" onClick={() => void load()}>
              Refresh
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {screen?.name ? (
            <img src={`/api/device/screen.png?v=${screen.name}`} alt="Device screen" width={800} height={480} className="box-content border" />
          ) : (
            screen && <p className="text-muted-foreground">No screen drawn yet. The first source read has not finished.</p>
          )}
        </CardContent>
      </Card>
      {screen?.name && (
        <Card>
          <CardHeader>
            <CardTitle>Rows</CardTitle>
            <CardDescription>
              The rows the image was drawn from. The title time, {screen.updated}, is when they last changed.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <pre className="overflow-x-auto text-xs">{JSON.stringify(screen.rows, null, 2)}</pre>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
