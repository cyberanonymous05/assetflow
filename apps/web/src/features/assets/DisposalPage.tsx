import * as React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, apiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { AssetPickerGrid } from '@/components/AssetPickerGrid';
import { OptionSelect, useMasterOptions } from '@/components/filter/AdvancedFilter';

export function DisposalPage() {
  const queryClient = useQueryClient();
  const [selected, setSelected] = React.useState<string[]>([]);
  const [disposalReasonId, setDisposalReasonId] = React.useState<string | undefined>();
  const [remarks, setRemarks] = React.useState('');
  const { data: reasons = [] } = useMasterOptions('disposal-reasons');

  const dispose = useMutation({
    mutationFn: async () =>
      api.post('/disposals', { assetIds: selected, disposalReasonId, remarks: remarks || null }),
    onSuccess: () => {
      toast.success('Disposal request submitted for approval');
      setSelected([]);
      setRemarks('');
      queryClient.invalidateQueries({ queryKey: ['/assets'] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Asset Disposal</h1>
      <p className="text-sm text-muted-foreground">
        Disposal requests follow the maker-checker workflow; assets are marked DISPOSED only after approval.
      </p>

      <AssetPickerGrid selected={selected} onSelectedChange={setSelected} status="ACTIVE" exportName="disposal" />

      <Card>
        <CardHeader><CardTitle>Disposal Details</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="max-w-sm">
            <OptionSelect label="Disposal Reason *" options={reasons} value={disposalReasonId} onChange={setDisposalReasonId} />
          </div>
          <div className="space-y-1.5">
            <Label>Remarks</Label>
            <Textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          </div>
          <div className="flex justify-end">
            <Button
              variant="destructive"
              onClick={() => dispose.mutate()}
              disabled={!selected.length || !disposalReasonId || dispose.isPending}
            >
              <Trash2 /> {dispose.isPending ? 'Submitting…' : `Dispose ${selected.length} asset(s)`}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
