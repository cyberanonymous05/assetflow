import * as React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Plus, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { api, apiError } from '@/lib/api';
import { Badge, statusVariant } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { DataGrid, type GridColumn } from '@/components/grid/DataGrid';
import { useGridState, useListQuery } from '@/components/grid/useGrid';
import { formatDate } from '@/lib/utils';

interface MaintRow {
  id: string;
  title: string;
  dueDate: string;
  intervalDays: number;
  status: string;
  notes?: string | null;
  asset: { id: string; assetCode: string; description: string };
}

export function MaintenancePage() {
  const queryClient = useQueryClient();
  const [state, setState] = useGridState({ sortBy: 'dueDate' });
  const { data, isLoading } = useListQuery<MaintRow>('/maintenance', state);
  const [creating, setCreating] = React.useState(false);
  const [draft, setDraft] = React.useState({ assetCode: '', title: '', dueDate: '', intervalDays: 0, notes: '' });

  const create = useMutation({
    mutationFn: async () => {
      const { data: asset } = await api.get(`/assets/by-barcode/${encodeURIComponent(draft.assetCode)}`);
      if (!asset) throw new Error(`No asset found for code/barcode '${draft.assetCode}'`);
      return api.post('/maintenance', {
        assetId: asset.id,
        title: draft.title,
        dueDate: draft.dueDate,
        intervalDays: Number(draft.intervalDays) || 0,
        notes: draft.notes || null,
      });
    },
    onSuccess: () => {
      toast.success('Maintenance scheduled');
      setCreating(false);
      setDraft({ assetCode: '', title: '', dueDate: '', intervalDays: 0, notes: '' });
      queryClient.invalidateQueries({ queryKey: ['/maintenance'] });
    },
    onError: (e: any) => toast.error(e?.message ?? apiError(e)),
  });

  const action = useMutation({
    mutationFn: async ({ id, verb }: { id: string; verb: 'complete' | 'cancel' }) =>
      api.post(`/maintenance/${id}/${verb}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['/maintenance'] }),
    onError: (e) => toast.error(apiError(e)),
  });

  const columns: GridColumn<MaintRow>[] = [
    { key: 'asset', label: 'Asset', sortable: false, render: (r) => <span className="font-mono text-xs">{r.asset.assetCode}</span> },
    { key: 'title', label: 'Task' },
    { key: 'dueDate', label: 'Due', render: (r) => formatDate(r.dueDate) },
    { key: 'intervalDays', label: 'Repeats', render: (r) => (r.intervalDays ? `every ${r.intervalDays}d` : 'one-off') },
    { key: 'status', label: 'Status', render: (r) => <Badge variant={statusVariant(r.status)}>{r.status}</Badge> },
    {
      key: 'actions',
      label: '',
      sortable: false,
      filterable: false,
      render: (r) =>
        ['SCHEDULED', 'DUE', 'OVERDUE'].includes(r.status) ? (
          <span className="flex gap-1">
            <Button variant="ghost" size="icon" className="h-7 w-7 text-emerald-600" onClick={(e) => { e.stopPropagation(); action.mutate({ id: r.id, verb: 'complete' }); }} aria-label="Mark done">
              <CheckCircle2 />
            </Button>
            <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={(e) => { e.stopPropagation(); action.mutate({ id: r.id, verb: 'cancel' }); }} aria-label="Cancel">
              <XCircle />
            </Button>
          </span>
        ) : null,
    },
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Maintenance Scheduling</h1>
      <DataGrid
        columns={columns}
        rows={data?.rows ?? []}
        total={data?.total ?? 0}
        state={state}
        onStateChange={setState}
        loading={isLoading}
        exportName="maintenance"
        toolbar={
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus /> Schedule
          </Button>
        }
      />

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader><DialogTitle>Schedule Maintenance</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Asset Code / Barcode</Label>
              <Input value={draft.assetCode} onChange={(e) => setDraft({ ...draft, assetCode: e.target.value })} placeholder="AST-00001" />
            </div>
            <div className="space-y-1.5">
              <Label>Task Title</Label>
              <Input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Due Date</Label>
                <Input type="date" value={draft.dueDate} onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Repeat every (days, 0 = once)</Label>
                <Input type="number" min={0} value={draft.intervalDays} onChange={(e) => setDraft({ ...draft, intervalDays: Number(e.target.value) })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Textarea rows={2} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCreating(false)}>Cancel</Button>
            <Button onClick={() => create.mutate()} disabled={!draft.assetCode || !draft.title || !draft.dueDate || create.isPending}>
              {create.isPending ? 'Saving…' : 'Schedule'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
