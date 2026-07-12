import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, GripVertical, Play, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { CUSTOM_REPORT_FIELDS, type ReportResult } from '@smart-assets/shared';
import { api, apiError } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

/** Drag-and-drop custom report builder with saved templates + scheduled email. */
export function ReportBuilderPage() {
  const queryClient = useQueryClient();
  const [name, setName] = React.useState('My Asset Report');
  const [fields, setFields] = React.useState<string[]>(['assetCode', 'description', 'categoryName', 'locationName']);
  const [groupBy, setGroupBy] = React.useState<string | null>(null);
  const [scheduleEnabled, setScheduleEnabled] = React.useState(false);
  const [cron, setCron] = React.useState('0 8 * * 1');
  const [recipients, setRecipients] = React.useState('');
  const [result, setResult] = React.useState<ReportResult | null>(null);
  const [templateId, setTemplateId] = React.useState<string | null>(null);
  const dragItem = React.useRef<string | null>(null);

  const available = CUSTOM_REPORT_FIELDS.filter((f) => !fields.includes(f));

  const { data: templates = [] } = useQuery({
    queryKey: ['report-templates'],
    queryFn: async () => (await api.get('/reports/templates')).data,
  });

  function buildDef() {
    return {
      name,
      fields,
      groupBy: groupBy || null,
      filters: {},
      schedule: scheduleEnabled
        ? { cron, recipients: recipients.split(',').map((r) => r.trim()).filter(Boolean), enabled: true }
        : null,
    };
  }

  const run = useMutation({
    mutationFn: async () => (await api.post('/reports/custom/run', buildDef())).data as ReportResult,
    onSuccess: setResult,
    onError: (e) => toast.error(apiError(e)),
  });

  const exportExcel = useMutation({
    mutationFn: async () => {
      const res = await api.post('/reports/custom/export', buildDef(), { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${name.replace(/\W+/g, '-')}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const save = useMutation({
    mutationFn: async () => {
      if (templateId) return api.put(`/reports/templates/${templateId}`, buildDef());
      return api.post('/reports/templates', buildDef());
    },
    onSuccess: () => {
      toast.success(scheduleEnabled ? 'Template saved & scheduled' : 'Template saved');
      queryClient.invalidateQueries({ queryKey: ['report-templates'] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => api.delete(`/reports/templates/${id}`),
    onSuccess: () => {
      toast.success('Template deleted');
      setTemplateId(null);
      queryClient.invalidateQueries({ queryKey: ['report-templates'] });
    },
  });

  function loadTemplate(t: any) {
    const def = JSON.parse(t.definitionJson);
    setTemplateId(t.id);
    setName(def.name);
    setFields(def.fields);
    setGroupBy(def.groupBy ?? null);
    setScheduleEnabled(!!def.schedule?.enabled);
    setCron(def.schedule?.cron ?? '0 8 * * 1');
    setRecipients((def.schedule?.recipients ?? []).join(', '));
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Custom Report Builder</h1>

      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Report Definition</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="max-w-sm space-y-1.5">
                <Label>Report Name</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} />
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {/* available fields */}
                <div
                  className="min-h-32 rounded-md border border-dashed p-2"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragItem.current) setFields(fields.filter((f) => f !== dragItem.current));
                    dragItem.current = null;
                  }}
                >
                  <div className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Available fields (drag →)</div>
                  <div className="flex flex-wrap gap-1.5">
                    {available.map((f) => (
                      <FieldChip key={f} field={f} onDragStart={() => (dragItem.current = f)} onClick={() => setFields([...fields, f])} />
                    ))}
                  </div>
                </div>
                {/* selected fields */}
                <div
                  className="min-h-32 rounded-md border-2 border-primary/30 bg-primary/5 p-2"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragItem.current && !fields.includes(dragItem.current)) setFields([...fields, dragItem.current]);
                    dragItem.current = null;
                  }}
                >
                  <div className="mb-1 text-xs font-semibold uppercase text-primary">Report columns (in order)</div>
                  <div className="flex flex-wrap gap-1.5">
                    {fields.map((f) => (
                      <FieldChip key={f} field={f} selected onDragStart={() => (dragItem.current = f)} onClick={() => setFields(fields.filter((x) => x !== f))} />
                    ))}
                    {!fields.length && <span className="text-xs text-muted-foreground">Drop fields here</span>}
                  </div>
                </div>
              </div>

              <div className="max-w-sm">
                <Label className="mb-1 block">Group By (optional — yields counts)</Label>
                <Select value={groupBy ?? '__none__'} onValueChange={(v) => setGroupBy(v === '__none__' ? null : v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">No grouping</SelectItem>
                    {CUSTOM_REPORT_FIELDS.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2 rounded-md border p-3">
                <div className="flex items-center gap-2">
                  <Switch checked={scheduleEnabled} onCheckedChange={setScheduleEnabled} id="sched" />
                  <Label htmlFor="sched">Scheduled email delivery</Label>
                </div>
                {scheduleEnabled && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Cron (e.g. 0 8 * * 1 = Mondays 08:00)</Label>
                      <Input value={cron} onChange={(e) => setCron(e.target.value)} className="font-mono" />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Recipients (comma-separated)</Label>
                      <Input value={recipients} onChange={(e) => setRecipients(e.target.value)} placeholder="a@x.com, b@x.com" />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button onClick={() => run.mutate()} disabled={!fields.length || run.isPending}>
                  <Play /> Run
                </Button>
                <Button variant="outline" onClick={() => exportExcel.mutate()} disabled={!fields.length}>
                  <Download /> Excel
                </Button>
                <Button variant="secondary" onClick={() => save.mutate()} disabled={!fields.length || save.isPending}>
                  <Save /> {templateId ? 'Update Template' : 'Save Template'}
                </Button>
              </div>
            </CardContent>
          </Card>

          {result && <ReportResultTable result={result} />}
        </div>

        {/* saved templates */}
        <Card className="h-fit">
          <CardHeader><CardTitle>Saved Templates</CardTitle></CardHeader>
          <CardContent className="space-y-1 p-2">
            {!templates.length && <p className="p-2 text-sm text-muted-foreground">None yet.</p>}
            {templates.map((t: any) => (
              <div key={t.id} className={cn('flex items-center gap-1 rounded-md px-2 py-1.5 text-sm hover:bg-secondary', templateId === t.id && 'bg-primary/10')}>
                <button type="button" className="flex-1 truncate text-left" onClick={() => loadTemplate(t)}>
                  {t.name}
                  {t.scheduleEnabled && <Badge variant="success" className="ml-1 text-[10px]">scheduled</Badge>}
                </button>
                <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" onClick={() => remove.mutate(t.id)} aria-label={`Delete ${t.name}`}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
            {templateId && (
              <Button variant="ghost" size="sm" className="w-full" onClick={() => { setTemplateId(null); setName('My Asset Report'); }}>
                New template
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function FieldChip({ field, selected, onDragStart, onClick }: { field: string; selected?: boolean; onDragStart: () => void; onClick: () => void }) {
  return (
    <button
      type="button"
      draggable
      onDragStart={onDragStart}
      onClick={onClick}
      className={cn(
        'inline-flex cursor-grab items-center gap-1 rounded-md border px-2 py-1 text-xs',
        selected ? 'border-primary/40 bg-card' : 'bg-muted/50 hover:bg-secondary',
      )}
      title={selected ? 'Click to remove' : 'Click or drag to add'}
    >
      <GripVertical className="h-3 w-3 text-muted-foreground" />
      {field}
    </button>
  );
}

function ReportResultTable({ result }: { result: ReportResult }) {
  if (!result.rows.length) return <p className="p-4 text-sm text-muted-foreground">No data returned.</p>;
  
  return (
    <Card className="mt-4">
      <CardHeader>
        <CardTitle className="text-sm font-semibold">Results ({result.total})</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                {result.columns.map((col) => (
                  <th key={col.key} className="px-4 py-2 font-medium">{col.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y border-t">
              {result.rows.map((row, i) => (
                <tr key={i} className="hover:bg-muted/50">
                  {result.columns.map((col) => (
                    <td key={col.key} className="px-4 py-2">{row[col.key] as React.ReactNode ?? ''}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
