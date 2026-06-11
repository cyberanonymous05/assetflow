import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { Camera, CloudOff, RefreshCw, Send, SquareCheck } from 'lucide-react';
import { toast } from 'sonner';
import { api, apiError } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { OptionSelect, useMasterOptions } from '@/components/filter/AdvancedFilter';

interface QueuedScan {
  barcode: string;
  scannedAt: string;
}

const QUEUE_KEY = 'smart-assets-scan-queue';

function loadQueue(): QueuedScan[] {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]');
  } catch {
    return [];
  }
}

/** Camera barcode/QR scanning for physical audits, with an offline-first queue. */
export function ScanPage() {
  const queryClient = useQueryClient();
  const [batchId, setBatchId] = React.useState<string | undefined>();
  const [queue, setQueue] = React.useState<QueuedScan[]>(loadQueue);
  const [scanning, setScanning] = React.useState(false);
  const [manual, setManual] = React.useState('');
  const [online, setOnline] = React.useState(navigator.onLine);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const controlsRef = React.useRef<{ stop: () => void } | null>(null);
  const lastScanRef = React.useRef<{ code: string; at: number }>({ code: '', at: 0 });

  const { data: batches = [] } = useMasterOptions('inventory-batches');

  const { data: progress } = useQuery({
    queryKey: ['scan-progress', batchId],
    enabled: !!batchId && online,
    queryFn: async () => (await api.get(`/scans/progress/${batchId}`)).data,
    refetchInterval: 15_000,
  });

  React.useEffect(() => {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  }, [queue]);

  React.useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  function addScan(barcode: string) {
    const now = Date.now();
    // debounce: cameras emit the same code repeatedly
    if (lastScanRef.current.code === barcode && now - lastScanRef.current.at < 3000) return;
    lastScanRef.current = { code: barcode, at: now };
    setQueue((q) => [...q, { barcode, scannedAt: new Date().toISOString() }]);
    if (navigator.vibrate) navigator.vibrate(80);
    toast.success(`Scanned ${barcode}`, { duration: 1200 });
  }

  async function startCamera() {
    if (!videoRef.current) return;
    setScanning(true);
    try {
      const reader = new BrowserMultiFormatReader();
      const controls = await reader.decodeFromVideoDevice(undefined, videoRef.current, (result) => {
        if (result) addScan(result.getText());
      });
      controlsRef.current = controls;
    } catch (e: any) {
      toast.error(`Camera unavailable: ${e.message}`);
      setScanning(false);
    }
  }

  function stopCamera() {
    controlsRef.current?.stop();
    controlsRef.current = null;
    setScanning(false);
  }

  React.useEffect(() => () => controlsRef.current?.stop(), []);

  const sync = useMutation({
    mutationFn: async () =>
      (await api.post('/scans', { inventoryBatchId: batchId, scans: queue })).data,
    onSuccess: (data) => {
      toast.success(`Synced: ${data.scanned} matched, ${data.invalid} invalid`);
      setQueue([]);
      queryClient.invalidateQueries({ queryKey: ['scan-progress'] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="text-xl font-semibold">Scan / Physical Audit</h1>
        {!online && (
          <Badge variant="warning" className="gap-1">
            <CloudOff className="h-3 w-3" /> offline — scans are queued
          </Badge>
        )}
      </div>

      <Card>
        <CardContent className="space-y-4 p-4">
          <div className="max-w-sm">
            <OptionSelect label="Inventory (Audit Batch)" options={batches} value={batchId} onChange={setBatchId} />
          </div>

          {progress && (
            <div className="flex flex-wrap gap-3 text-sm">
              <Badge variant="success">{progress.scanned} scanned</Badge>
              <Badge variant="warning">{progress.missing} missing</Badge>
              <Badge variant="destructive">{progress.invalid} invalid</Badge>
              <span className="text-muted-foreground">of {progress.totalAssets} assets</span>
            </div>
          )}

          <div className="overflow-hidden rounded-lg border bg-black">
            {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
            <video ref={videoRef} className="aspect-video w-full" />
          </div>
          <div className="flex flex-wrap gap-2">
            {!scanning ? (
              <Button onClick={startCamera}>
                <Camera /> Start camera
              </Button>
            ) : (
              <Button variant="secondary" onClick={stopCamera}>
                Stop camera
              </Button>
            )}
            <div className="flex flex-1 items-center gap-2">
              <Input
                placeholder="…or type a barcode"
                value={manual}
                onChange={(e) => setManual(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && manual) {
                    addScan(manual);
                    setManual('');
                  }
                }}
              />
              <Button variant="outline" onClick={() => { if (manual) { addScan(manual); setManual(''); } }} aria-label="Add manual barcode">
                <SquareCheck />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>Queued scans ({queue.length})</span>
            <Button
              size="sm"
              disabled={!queue.length || !batchId || !online || sync.isPending}
              onClick={() => sync.mutate()}
            >
              {sync.isPending ? <RefreshCw className="animate-spin" /> : <Send />}
              Sync to server
            </Button>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!queue.length ? (
            <p className="text-sm text-muted-foreground">
              Nothing queued. Scans are stored locally and survive offline use — sync when you're back online.
            </p>
          ) : (
            <ul className="max-h-64 space-y-1 overflow-y-auto text-sm">
              {queue.map((s, i) => (
                <li key={i} className="flex items-center justify-between rounded border px-2 py-1">
                  <span className="font-mono text-xs">{s.barcode}</span>
                  <span className="text-xs text-muted-foreground">{new Date(s.scannedAt).toLocaleTimeString()}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
