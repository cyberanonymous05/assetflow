import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { PencilLine } from 'lucide-react';
import { toast } from 'sonner';
import { api, apiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AssetPickerGrid } from '@/components/AssetPickerGrid';
import { useMasterOptions } from '@/components/filter/AdvancedFilter';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

/** Pick an asset to edit, or multi-select for batch modification. */
export function AssetModifyListPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [selected, setSelected] = React.useState<string[]>([]);
  const [bulkOpen, setBulkOpen] = React.useState(false);
  const [set, setSet] = React.useState<Record<string, string>>({});
  const { data: suppliers = [] } = useMasterOptions('suppliers');
  const { data: manufacturers = [] } = useMasterOptions('manufacturers');

  const bulk = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {};
      if (set.assetLife) payload.assetLife = Number(set.assetLife);
      if (set.remarks) payload.remarks = set.remarks;
      if (set.supplierId) payload.supplierId = set.supplierId;
      if (set.manufacturerId) payload.manufacturerId = set.manufacturerId;
      if (set.warrantyEndDate) payload.warrantyEndDate = set.warrantyEndDate;
      if (set.serviceEndDate) payload.serviceEndDate = set.serviceEndDate;
      return api.put('/assets/bulk', { assetIds: selected, set: payload });
    },
    onSuccess: ({ data }) => {
      toast.success(`Updated ${data.updated} asset(s)`);
      setBulkOpen(false);
      setSelected([]);
      setSet({});
      queryClient.invalidateQueries({ queryKey: ['/assets'] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Asset Modification</h1>
      <p className="text-sm text-muted-foreground">
        Click an asset to edit it. Location and custodian changes go through Asset Movement.
      </p>
      <AssetPickerGrid
        selected={selected}
        onSelectedChange={setSelected}
        onRowClick={(r) => navigate(`/assets/${r.id}/edit`)}
        exportName="assets-modify"
        bulkActions={
          <Button size="sm" onClick={() => setBulkOpen(true)}>
            <PencilLine /> Bulk Modify ({selected.length})
          </Button>
        }
      />

      <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bulk Modify {selected.length} asset(s)</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Only the fields you fill in are applied.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Asset Life (years)</Label>
              <Input type="number" min={0} value={set.assetLife ?? ''} onChange={(e) => setSet({ ...set, assetLife: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Warranty End</Label>
              <Input type="date" value={set.warrantyEndDate ?? ''} onChange={(e) => setSet({ ...set, warrantyEndDate: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Service End</Label>
              <Input type="date" value={set.serviceEndDate ?? ''} onChange={(e) => setSet({ ...set, serviceEndDate: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Supplier</Label>
              <Select value={set.supplierId} onValueChange={(v) => setSet({ ...set, supplierId: v })}>
                <SelectTrigger><SelectValue placeholder="(unchanged)" /></SelectTrigger>
                <SelectContent>
                  {suppliers.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Manufacturer</Label>
              <Select value={set.manufacturerId} onValueChange={(v) => setSet({ ...set, manufacturerId: v })}>
                <SelectTrigger><SelectValue placeholder="(unchanged)" /></SelectTrigger>
                <SelectContent>
                  {manufacturers.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Remarks</Label>
              <Input value={set.remarks ?? ''} onChange={(e) => setSet({ ...set, remarks: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setBulkOpen(false)}>Cancel</Button>
            <Button onClick={() => bulk.mutate()} disabled={bulk.isPending || Object.values(set).every((v) => !v)}>
              {bulk.isPending ? 'Applying…' : 'Apply to Selected'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
