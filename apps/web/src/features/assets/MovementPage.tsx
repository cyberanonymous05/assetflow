import * as React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { api, apiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { AssetPickerGrid } from '@/components/AssetPickerGrid';
import { HierarchyPicker } from '@/components/hierarchy/HierarchyPicker';
import { OptionSelect, useMasterOptions } from '@/components/filter/AdvancedFilter';

/** Select source assets (current category/location shown in grid) + destination panel. */
export function MovementPage() {
  const queryClient = useQueryClient();
  const [selected, setSelected] = React.useState<string[]>([]);
  const [toLocationId, setToLocationId] = React.useState<string | null>(null);
  const [toLocationLevel, setToLocationLevel] = React.useState<number | null>(null);
  const [toDepartmentId, setToDepartmentId] = React.useState<string | undefined>();
  const [toCustodianId, setToCustodianId] = React.useState<string | undefined>();
  const [expectedReturnDate, setExpectedReturnDate] = React.useState('');
  const [reason, setReason] = React.useState('');
  const { data: departments = [] } = useMasterOptions('departments');
  const { data: custodians = [] } = useMasterOptions('custodians');

  const move = useMutation({
    mutationFn: async () =>
      api.post('/movements', {
        assetIds: selected,
        toLocationId,
        toDepartmentId: toDepartmentId ?? null,
        toCustodianId: toCustodianId ?? null,
        expectedReturnDate: expectedReturnDate ? new Date(expectedReturnDate).toISOString() : null,
        reason,
      }),
    onSuccess: () => {
      toast.success('Movement request submitted for approval');
      setSelected([]);
      setReason('');
      queryClient.invalidateQueries({ queryKey: ['/assets'] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const canSubmit = selected.length > 0 && toLocationId && toLocationLevel === 4 && reason.trim();

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Asset Movement</h1>
      <p className="text-sm text-muted-foreground">
        Only ACTIVE assets can be moved. Submitted movements require approval before the location changes.
      </p>

      <AssetPickerGrid selected={selected} onSelectedChange={setSelected} status="ACTIVE" exportName="movement" />

      <Card>
        <CardHeader><CardTitle>Destination</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label className="mb-1 block">To Location (Company → Site → Building → Floor → Room)</Label>
            <HierarchyPicker
              kind="location"
              value={toLocationId}
              onChange={(id, node) => {
                setToLocationId(id);
                setToLocationLevel(node?.level ?? null);
              }}
              requireLeaf
            />
            {toLocationId && toLocationLevel !== 4 && (
              <p className="mt-1 text-xs text-amber-600">Select down to the Room level.</p>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <OptionSelect label="To Department" options={departments} value={toDepartmentId} onChange={setToDepartmentId} />
            <OptionSelect label="To Custodian" options={custodians} value={toCustodianId} onChange={setToCustodianId} />
            <div>
              <Label>Expected Return (optional)</Label>
              <Input
                type="date"
                value={expectedReturnDate}
                onChange={(e) => setExpectedReturnDate(e.target.value)}
                min={new Date().toISOString().split('T')[0]}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Movement Reason *</Label>
            <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why are these assets moving?" />
          </div>
          <div className="flex justify-end">
            <Button onClick={() => move.mutate()} disabled={!canSubmit || move.isPending}>
              <ArrowRight /> {move.isPending ? 'Submitting…' : `Move ${selected.length} asset(s)`}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
