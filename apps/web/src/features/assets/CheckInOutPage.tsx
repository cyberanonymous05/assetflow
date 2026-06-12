import * as React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowDownToLine, ArrowUpFromLine } from 'lucide-react';
import { toast } from 'sonner';
import { api, apiError } from '@/lib/api';
import { Badge, statusVariant } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { AssetPickerGrid } from '@/components/AssetPickerGrid';
import { OptionSelect, useMasterOptions } from '@/components/filter/AdvancedFilter';
import { DataGrid, type GridColumn } from '@/components/grid/DataGrid';
import { useGridState, useListQuery } from '@/components/grid/useGrid';
import { formatDate } from '@/lib/utils';

/** Check-In/Out — modernizes legacy Asset CheckInOut + Issue/Receive Tools. */
export function CheckInOutPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Check-In / Out</h1>
      <Tabs defaultValue="issue">
        <TabsList>
          <TabsTrigger value="issue">Check Out (Issue)</TabsTrigger>
          <TabsTrigger value="loans">Loans & Returns</TabsTrigger>
        </TabsList>
        <TabsContent value="issue"><IssueTab /></TabsContent>
        <TabsContent value="loans"><LoansTab /></TabsContent>
      </Tabs>
    </div>
  );
}

function IssueTab() {
  const queryClient = useQueryClient();
  const [selected, setSelected] = React.useState<string[]>([]);
  const [open, setOpen] = React.useState(false);
  const [custodianId, setCustodianId] = React.useState<string | undefined>();
  const [form, setForm] = React.useState({ dueDate: '', refNo: '', workOrderNo: '', remarks: '' });
  const { data: custodians = [] } = useMasterOptions('custodians');

  const issue = useMutation({
    mutationFn: async () =>
      api.post('/loans/issue', {
        assetIds: selected,
        custodianId,
        dueDate: form.dueDate || null,
        refNo: form.refNo || null,
        workOrderNo: form.workOrderNo || null,
        remarks: form.remarks || null,
      }),
    onSuccess: () => {
      toast.success(`Checked out ${selected.length} asset(s)`);
      setOpen(false);
      setSelected([]);
      setForm({ dueDate: '', refNo: '', workOrderNo: '', remarks: '' });
      queryClient.invalidateQueries({ queryKey: ['/assets'] });
      queryClient.invalidateQueries({ queryKey: ['/loans'] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Select available assets and issue them to a custodian (tools, equipment loans, work orders).
      </p>
      <AssetPickerGrid
        selected={selected}
        onSelectedChange={setSelected}
        status="ACTIVE"
        exportName="check-out"
        bulkActions={
          <Button size="sm" onClick={() => setOpen(true)}>
            <ArrowUpFromLine /> Check Out ({selected.length})
          </Button>
        }
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Check Out {selected.length} asset(s)</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <OptionSelect label="Issue To (Custodian) *" options={custodians} value={custodianId} onChange={setCustodianId} />
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="loan-due">Due back</Label>
                <Input id="loan-due" type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="loan-ref">Reference No</Label>
                <Input id="loan-ref" value={form.refNo} onChange={(e) => setForm({ ...form, refNo: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="loan-wo">Work Order No</Label>
              <Input id="loan-wo" value={form.workOrderNo} onChange={(e) => setForm({ ...form, workOrderNo: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="loan-remarks">Remarks</Label>
              <Textarea id="loan-remarks" rows={2} value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => issue.mutate()} disabled={!custodianId || issue.isPending}>
              {issue.isPending ? 'Issuing…' : 'Confirm Check Out'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface LoanRow {
  id: string;
  status: string;
  overdue: boolean;
  issueDate: string;
  dueDate?: string | null;
  returnDate?: string | null;
  refNo?: string | null;
  workOrderNo?: string | null;
  asset: { assetCode: string; description: string };
  custodian: { name: string };
  issuedBy: { fullName: string };
  returnedBy?: { fullName: string } | null;
}

function LoansTab() {
  const queryClient = useQueryClient();
  const [state, setState] = useGridState({ sortBy: 'issueDate', sortDir: 'desc' });
  const { data, isLoading } = useListQuery<LoanRow>('/loans', state);
  const [selected, setSelected] = React.useState<string[]>([]);

  const ret = useMutation({
    mutationFn: async () => api.post('/loans/return', { loanIds: selected }),
    onSuccess: ({ data }) => {
      toast.success(`Checked in ${data.returned} asset(s)`);
      setSelected([]);
      queryClient.invalidateQueries({ queryKey: ['/loans'] });
      queryClient.invalidateQueries({ queryKey: ['/assets'] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const columns: GridColumn<LoanRow>[] = [
    { key: 'asset', label: 'Asset', sortable: false, render: (r) => <span className="font-mono text-xs">{r.asset.assetCode}</span> },
    { key: 'description', label: 'Description', sortable: false, render: (r) => r.asset.description },
    { key: 'custodian', label: 'Issued To', sortable: false, render: (r) => r.custodian.name },
    { key: 'issuedBy', label: 'Issued By', sortable: false, render: (r) => r.issuedBy.fullName },
    { key: 'issueDate', label: 'Issued', render: (r) => formatDate(r.issueDate) },
    {
      key: 'dueDate',
      label: 'Due',
      render: (r) => (
        <span className={r.overdue ? 'font-medium text-destructive' : undefined}>
          {formatDate(r.dueDate)}{r.overdue && ' (overdue)'}
        </span>
      ),
    },
    { key: 'returnDate', label: 'Returned', render: (r) => formatDate(r.returnDate) },
    { key: 'refNo', label: 'Ref No' },
    { key: 'status', label: 'Status', render: (r) => <Badge variant={statusVariant(r.overdue ? 'OVERDUE' : r.status)}>{r.status}</Badge> },
  ];

  return (
    <DataGrid
      columns={columns}
      rows={data?.rows ?? []}
      total={data?.total ?? 0}
      state={state}
      onStateChange={setState}
      loading={isLoading}
      selectable
      selected={selected}
      onSelectedChange={setSelected}
      exportName="check-in-out"
      bulkActions={
        <Button size="sm" onClick={() => ret.mutate()} disabled={ret.isPending}>
          <ArrowDownToLine /> Check In ({selected.length})
        </Button>
      }
    />
  );
}
