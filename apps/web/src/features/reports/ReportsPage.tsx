import * as React from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, FileText, Play, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import type { ReportResult } from '@smart-assets/shared';
import { api, apiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { HierarchyPicker } from '@/components/hierarchy/HierarchyPicker';
import { DateRange, OptionSelect, useMasterOptions } from '@/components/filter/AdvancedFilter';
import { cn, formatMoney } from '@/lib/utils';

interface ReportDef {
  key: string;
  name: string;
  group: string;
  params: string[];
}

/** Two-panel reports screen: report tree on the left, parameter form + results right. */
export function ReportsPage() {
  const [selectedKey, setSelectedKey] = React.useState<string | null>(null);
  const [params, setParams] = React.useState<Record<string, any>>({});
  const [result, setResult] = React.useState<ReportResult | null>(null);

  const { data: tree = [] } = useQuery({
    queryKey: ['report-tree'],
    queryFn: async () => (await api.get('/reports/tree')).data as ReportDef[],
  });
  const groups = [...new Set(tree.map((r) => r.group))];
  const report = tree.find((r) => r.key === selectedKey);

  const { data: departments = [] } = useMasterOptions('departments');
  const { data: custodians = [] } = useMasterOptions('custodians');
  const { data: suppliers = [] } = useMasterOptions('suppliers');
  const { data: batches = [] } = useMasterOptions('inventory-batches');

  const run = useMutation({
    mutationFn: async () => (await api.post(`/reports/run/${selectedKey}`, clean(params))).data as ReportResult,
    onSuccess: setResult,
    onError: (e) => toast.error(apiError(e)),
  });

  const exportExcel = useMutation({
    mutationFn: async () => {
      const res = await api.post(`/reports/export/${selectedKey}`, clean(params), { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${selectedKey}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const set = (patch: Record<string, any>) => setParams((p) => ({ ...p, ...patch }));
  const has = (p: string) => report?.params.includes(p);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Reports</h1>
        <Button variant="outline" size="sm" asChild>
          <Link to="/reports/builder"><Wand2 /> Custom Report Builder</Link>
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        {/* report tree */}
        <Card className="h-fit">
          <CardContent className="p-2">
            {groups.map((g) => (
              <div key={g} className="mb-2">
                <div className="px-2 py-1 text-[11px] font-semibold uppercase text-muted-foreground">{g}</div>
                {tree.filter((r) => r.group === g).map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => { setSelectedKey(r.key); setResult(null); }}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-secondary',
                      selectedKey === r.key && 'bg-primary/10 font-medium text-primary',
                    )}
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0" />
                    {r.name}
                  </button>
                ))}
              </div>
            ))}
          </CardContent>
        </Card>

        {/* parameter form + result */}
        <div className="space-y-4">
          {!report ? (
            <Card><CardContent className="py-16 text-center text-sm text-muted-foreground">Pick a report from the tree.</CardContent></Card>
          ) : (
            <>
              <Card>
                <CardHeader><CardTitle>{report.name}</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  {has('assetFilter') && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label>Barcode / Asset Number</Label>
                        <Input value={params.assetCode ?? ''} onChange={(e) => set({ assetCode: e.target.value })} />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Description</Label>
                        <Input value={params.description ?? ''} onChange={(e) => set({ description: e.target.value })} />
                      </div>
                    </div>
                  )}
                  {has('category') && (
                    <div>
                      <Label className="mb-1 block">Category (any of 4 levels)</Label>
                      <HierarchyPicker kind="category" value={params.categoryIds?.[0] ?? null} onChange={(id) => set({ categoryIds: id ? [id] : undefined })} />
                    </div>
                  )}
                  {has('location') && (
                    <div>
                      <Label className="mb-1 block">Location (any of 5 levels)</Label>
                      <HierarchyPicker kind="location" value={params.locationIds?.[0] ?? null} onChange={(id) => set({ locationIds: id ? [id] : undefined })} />
                    </div>
                  )}
                  {has('orgRefs') && (
                    <div className="grid gap-3 sm:grid-cols-3">
                      <OptionSelect label="Department" options={departments} value={params.departmentIds?.[0]} onChange={(id) => set({ departmentIds: id ? [id] : undefined })} />
                      <OptionSelect label="Custodian" options={custodians} value={params.custodianIds?.[0]} onChange={(id) => set({ custodianIds: id ? [id] : undefined })} />
                      <OptionSelect label="Supplier" options={suppliers} value={params.supplierIds?.[0]} onChange={(id) => set({ supplierIds: id ? [id] : undefined })} />
                    </div>
                  )}
                  <div className="grid gap-3 sm:grid-cols-2">
                    {has('createdRange') && <DateRange label="Create Date" from={params.createdFrom} to={params.createdTo} onChange={(f, t) => set({ createdFrom: f, createdTo: t })} />}
                    {has('capitalisedRange') && <DateRange label="Capitalisation Date" from={params.capitalisedFrom} to={params.capitalisedTo} onChange={(f, t) => set({ capitalisedFrom: f, capitalisedTo: t })} />}
                    {has('movedRange') && <DateRange label="Movement Date" from={params.movedFrom} to={params.movedTo} onChange={(f, t) => set({ movedFrom: f, movedTo: t })} />}
                    {has('disposedRange') && <DateRange label="Dispose Date" from={params.disposedFrom} to={params.disposedTo} onChange={(f, t) => set({ disposedFrom: f, disposedTo: t })} />}
                    {has('approvedRange') && <DateRange label="Approve Date" from={params.approvedFrom} to={params.approvedTo} onChange={(f, t) => set({ approvedFrom: f, approvedTo: t })} />}
                    {has('scanRange') && <DateRange label="Scan Date" from={params.scanFrom} to={params.scanTo} onChange={(f, t) => set({ scanFrom: f, scanTo: t })} />}
                    {has('activityRange') && <DateRange label="Activity Date" from={params.activityFrom} to={params.activityTo} onChange={(f, t) => set({ activityFrom: f, activityTo: t })} />}
                    {has('movementType') && (
                      <OptionSelect
                        label="Movement Type"
                        options={[{ id: 'PENDING', name: 'Pending' }, { id: 'APPROVED', name: 'Approved' }, { id: 'REJECTED', name: 'Rejected' }]}
                        value={params.movementType}
                        onChange={(v) => set({ movementType: v })}
                      />
                    )}
                    {has('inventoryBatch') && (
                      <OptionSelect label="Inventory (Audit Batch)" options={batches} value={params.inventoryBatchId} onChange={(v) => set({ inventoryBatchId: v })} />
                    )}
                    {has('activityType') && (
                      <OptionSelect
                        label="Activity Type"
                        options={['CREATE', 'UPDATE', 'DELETE', 'MOVE', 'DISPOSE', 'APPROVE', 'REJECT', 'LOGIN', 'IMPORT', 'SCAN'].map((a) => ({ id: a, name: a }))}
                        value={params.activityType}
                        onChange={(v) => set({ activityType: v })}
                      />
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" onClick={() => { setParams({}); setResult(null); }}>Clear All</Button>
                    <Button onClick={() => run.mutate()} disabled={run.isPending}>
                      <Play /> {run.isPending ? 'Running…' : 'Report'}
                    </Button>
                    <Button variant="outline" onClick={() => exportExcel.mutate()} disabled={exportExcel.isPending}>
                      <Download /> Excel
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {result && <ReportResultTable result={result} />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function ReportResultTable({ result }: { result: ReportResult }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-medium text-muted-foreground">{result.total} row(s)</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="max-h-[28rem] overflow-auto rounded border">
          <Table>
            <TableHeader>
              <TableRow>{result.columns.map((c) => <TableHead key={c.key}>{c.label}</TableHead>)}</TableRow>
            </TableHeader>
            <TableBody>
              {result.rows.map((r, i) => (
                <TableRow key={i}>
                  {result.columns.map((c) => (
                    <TableCell key={c.key} className="text-xs">
                      {c.type === 'image' && r[c.key] ? (
                        <img src={String(r[c.key])} alt="" className="h-10 w-10 rounded object-cover" />
                      ) : c.type === 'currency' ? (
                        formatMoney(r[c.key] as number)
                      ) : c.type === 'date' && r[c.key] ? (
                        String(r[c.key]).slice(0, 10)
                      ) : (
                        String(r[c.key] ?? '')
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function clean(o: Record<string, any>) {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null));
}
