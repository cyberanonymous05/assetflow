import * as React from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, FileSpreadsheet, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { IMPORT_TARGET_FIELDS } from '@smart-assets/shared';
import { api, apiError } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';

type Step = 'upload' | 'sheet' | 'mapping' | 'preview' | 'done';

/** Bulk Excel/ERP import: Choose file → Get Sheets → Select Sheet → Map → Preview → Commit. */
export function ImportWizardPage() {
  const [step, setStep] = React.useState<Step>('upload');
  const [uploadId, setUploadId] = React.useState<string | null>(null);
  const [fileName, setFileName] = React.useState('');
  const [sheet, setSheet] = React.useState<string | null>(null);
  const [mapping, setMapping] = React.useState<Record<string, string>>({});
  const [preview, setPreview] = React.useState<any>(null);
  const [result, setResult] = React.useState<any>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const upload = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      const { data } = await api.post('/imports/upload', fd);
      return data as { uploadId: string };
    },
    onSuccess: (data, file) => {
      setUploadId(data.uploadId);
      setFileName(file.name);
      setStep('sheet');
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const { data: sheets = [] } = useQuery({
    queryKey: ['import-sheets', uploadId],
    enabled: !!uploadId && step !== 'upload',
    queryFn: async () => (await api.get(`/imports/${uploadId}/sheets`)).data as string[],
  });

  const { data: columns = [] } = useQuery({
    queryKey: ['import-columns', uploadId, sheet],
    enabled: !!uploadId && !!sheet,
    queryFn: async () =>
      (await api.get(`/imports/${uploadId}/columns`, { params: { sheet } })).data as string[],
  });

  const runPreview = useMutation({
    mutationFn: async () =>
      (await api.post('/imports/preview', { uploadId, sheet, mapping, headerRow: 1 })).data,
    onSuccess: (data) => {
      setPreview(data);
      setStep('preview');
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const commit = useMutation({
    mutationFn: async () =>
      (await api.post('/imports/commit', { uploadId, sheet, mapping, headerRow: 1 })).data,
    onSuccess: (data) => {
      setResult(data);
      setStep('done');
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const mappedCount = Object.keys(mapping).length;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-xl font-semibold">Bulk Excel / ERP Import</h1>
      <StepBar current={step} />

      {step === 'upload' && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12">
            <FileSpreadsheet className="h-10 w-10 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Upload an .xlsx, .xls or .csv file (e.g. a JDE asset extract)</p>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              hidden
              onChange={(e) => e.target.files?.[0] && upload.mutate(e.target.files[0])}
            />
            <Button onClick={() => inputRef.current?.click()} disabled={upload.isPending}>
              <Upload /> {upload.isPending ? 'Uploading…' : 'Choose file'}
            </Button>
          </CardContent>
        </Card>
      )}

      {step === 'sheet' && (
        <Card>
          <CardHeader><CardTitle>Select Sheet — {fileName}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="max-w-xs">
              <Select value={sheet ?? undefined} onValueChange={setSheet}>
                <SelectTrigger><SelectValue placeholder="Pick a worksheet" /></SelectTrigger>
                <SelectContent>
                  {sheets.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Button disabled={!sheet} onClick={() => setStep('mapping')}>Continue</Button>
          </CardContent>
        </Card>
      )}

      {step === 'mapping' && (
        <Card>
          <CardHeader><CardTitle>Column Mapping — {sheet}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Map your spreadsheet columns to asset fields. Asset Number/Code, Description, Category and Location are required.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {columns.map((col) => (
                <div key={col} className="flex items-center gap-2">
                  <span className="w-40 truncate font-mono text-xs" title={col}>{col}</span>
                  <Select
                    value={mapping[col] ?? '__skip__'}
                    onValueChange={(v) =>
                      setMapping((m) => {
                        const next = { ...m };
                        if (v === '__skip__') delete next[col];
                        else next[col] = v;
                        return next;
                      })
                    }
                  >
                    <SelectTrigger className="flex-1"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__skip__">— skip —</SelectItem>
                      {IMPORT_TARGET_FIELDS.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>
            <Button disabled={mappedCount === 0 || runPreview.isPending} onClick={() => runPreview.mutate()}>
              {runPreview.isPending ? 'Validating…' : 'Preview & Validate'}
            </Button>
          </CardContent>
        </Card>
      )}

      {step === 'preview' && preview && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                Preview — {preview.totalRows} row(s)
                <Badge variant="success">{preview.validCount} valid</Badge>
                {preview.errors.length > 0 && <Badge variant="destructive">{preview.errors.length} error(s)</Badge>}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="max-h-64 overflow-auto rounded border">
                <Table>
                  <TableHeader>
                    <TableRow>{preview.columns.map((c: string) => <TableHead key={c}>{c}</TableHead>)}</TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.rows.slice(0, 15).map((r: any, i: number) => (
                      <TableRow key={i}>
                        {preview.columns.map((c: string) => <TableCell key={c} className="text-xs">{String(r[c] ?? '')}</TableCell>)}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          {preview.errors.length > 0 && <ErrorList errors={preview.errors} />}

          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setStep('mapping')}>Back to Mapping</Button>
            <Button onClick={() => commit.mutate()} disabled={preview.validCount === 0 || commit.isPending}>
              {commit.isPending ? 'Importing…' : `Import ${preview.validCount} valid row(s)`}
            </Button>
          </div>
        </div>
      )}

      {step === 'done' && result && (
        <div className="space-y-4">
          <Card>
            <CardContent className="flex items-center gap-4 py-8">
              <CheckCircle2 className="h-10 w-10 text-emerald-500" />
              <div>
                <p className="text-lg font-semibold">Import complete</p>
                <p className="text-sm text-muted-foreground">
                  {result.inserted} inserted · {result.updated} updated via MSSQL MERGE
                  {result.errors.length > 0 && ` · ${result.errors.length} row(s) skipped`}
                </p>
              </div>
            </CardContent>
          </Card>
          {result.errors.length > 0 && <ErrorList errors={result.errors} />}
          <Button onClick={() => { setStep('upload'); setUploadId(null); setSheet(null); setMapping({}); setPreview(null); setResult(null); }}>
            Import another file
          </Button>
        </div>
      )}
    </div>
  );
}

function ErrorList({ errors }: { errors: { referenceNumber: string; error: string }[] }) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-destructive">Error List</CardTitle></CardHeader>
      <CardContent>
        <div className="max-h-56 overflow-auto rounded border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Reference Number</TableHead>
                <TableHead>Error Description</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {errors.map((e, i) => (
                <TableRow key={i}>
                  <TableCell className="font-mono text-xs">{e.referenceNumber}</TableCell>
                  <TableCell className="text-xs">{e.error}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function StepBar({ current }: { current: Step }) {
  const steps: [Step, string][] = [
    ['upload', 'Choose File'],
    ['sheet', 'Select Sheet'],
    ['mapping', 'Map Columns'],
    ['preview', 'Preview'],
    ['done', 'Done'],
  ];
  const idx = steps.findIndex(([s]) => s === current);
  return (
    <ol className="flex flex-wrap items-center gap-2 text-sm">
      {steps.map(([s, label], i) => (
        <li key={s} className="flex items-center gap-2">
          <span
            className={cn(
              'flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold',
              i < idx ? 'bg-primary text-primary-foreground' : i === idx ? 'border-2 border-primary text-primary' : 'border text-muted-foreground',
            )}
          >
            {i + 1}
          </span>
          <span className={i === idx ? 'font-medium' : 'text-muted-foreground'}>{label}</span>
          {i < steps.length - 1 && <span className="text-muted-foreground">—</span>}
        </li>
      ))}
    </ol>
  );
}
