import { useCallback, useEffect, useState } from 'react'
import { api, formatTime, type DeviceView } from '@/api'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'

const REFRESH_MS = 5000

export default function Trmnl() {
  const [device, setDevice] = useState<DeviceView>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(
    () =>
      api<DeviceView>('GET', '/api/device').then(
        (view) => {
          setDevice(view)
          setError(undefined)
        },
        (err: Error) => setError(err.message),
      ),
    [],
  )

  useEffect(() => {
    void refresh()
    const timer = setInterval(() => void refresh(), REFRESH_MS)
    return () => clearInterval(timer)
  }, [refresh])

  const approve = async (mac: string) => {
    setBusy(true)
    setError(undefined)
    try {
      await api('POST', '/api/device/approve', { mac })
      await refresh()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const waiting = device?.waiting
  const registered = device?.registered
  const checkIn = device?.lastCheckIn

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <Alert variant="destructive">
          <AlertTitle>{error}</AlertTitle>
        </Alert>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Server address</CardTitle>
          <CardDescription>
            Enter this address as the server in the device's setup page, under Advanced, then Server. Or run the
            bind-trmnl-device skill on this Mac.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {device?.serverUrl ? (
            <code>{device.serverUrl}</code>
          ) : (
            device && (
              <Alert variant="destructive">
                <AlertTitle>No home-network address found.</AlertTitle>
                <AlertDescription>Connect this Mac to Wi-Fi or Ethernet.</AlertDescription>
              </Alert>
            )
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Waiting device</CardTitle>
          <CardDescription>A device that asked this server for a key. It gets no key and no screen until you approve it.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-1">
          {waiting ? (
            <>
              <p>
                MAC <code>{waiting.mac}</code>
              </p>
              {(waiting.model || waiting.firmware) && (
                <p className="text-muted-foreground">
                  {[waiting.model, waiting.firmware && `firmware ${waiting.firmware}`].filter(Boolean).join(', ')}
                </p>
              )}
              <p className="text-muted-foreground">Asked {formatTime(waiting.at)}</p>
              {registered && (
                <p>
                  Approving replaces <code>{registered.mac}</code>, which then stops receiving screens.
                </p>
              )}
            </>
          ) : (
            <p className="text-muted-foreground">No device is waiting.</p>
          )}
        </CardContent>
        {waiting && (
          <CardFooter>
            <Button onClick={() => approve(waiting.mac)} disabled={busy}>
              {registered ? 'Approve and replace' : 'Approve'}
            </Button>
          </CardFooter>
        )}
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Registered device</CardTitle>
          <CardDescription>The device this server sends its screen to.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-1">
          {registered ? (
            <>
              <p>
                MAC <code>{registered.mac}</code>
              </p>
              <p className="text-muted-foreground">Approved {formatTime(registered.approvedAt)}</p>
              {checkIn ? (
                <p>
                  Last check-in {formatTime(checkIn.at)}
                  {checkIn.batteryVoltage !== undefined && `, battery ${checkIn.batteryVoltage} V`}
                  {checkIn.rssi !== undefined && `, signal ${checkIn.rssi} dBm`}
                </p>
              ) : (
                <p className="text-muted-foreground">No check-in since this server started.</p>
              )}
            </>
          ) : (
            <p className="text-muted-foreground">No device registered.</p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
