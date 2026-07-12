import * as React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { motion } from 'framer-motion';
import { api, apiError } from '@/lib/api';

export function AllocationPage() {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const initialAssetId = searchParams.get('assetId') || '';
  
  const [assetId, setAssetId] = React.useState<string>(initialAssetId);
  const [toCustodianId, setToCustodianId] = React.useState<string>('');
  const [reason, setReason] = React.useState<string>('');
  const [search, setSearch] = React.useState<string>('');

  const { data: assetsRes } = useQuery({
    queryKey: ['assets'],
    queryFn: async () => (await api.get('/assets')).data,
  });
  const assets = assetsRes?.rows || [];
  const filteredAssets = search
    ? assets.filter((a: any) =>
        a.assetCode?.toLowerCase().includes(search.toLowerCase()) ||
        a.description?.toLowerCase().includes(search.toLowerCase())
      )
    : assets;

  const { data: custodiansRes } = useQuery({
    queryKey: ['masters', 'custodians'],
    queryFn: async () => (await api.get('/masters/custodians')).data,
  });
  const custodiansList = custodiansRes?.rows || custodiansRes || [];

  const { data: history } = useQuery({
    queryKey: ['audit', 'Asset', assetId],
    queryFn: async () => (await api.get(`/audit/Asset/${assetId}`)).data,
    enabled: !!assetId,
  });

  const selectedAsset = assets.find((a: any) => a.id === assetId);
  const isAllocated = selectedAsset && selectedAsset.status !== 'ACTIVE';

  const transfer = useMutation({
    mutationFn: async () => {
      const payload = {
        assetIds: [assetId],
        toLocationId: selectedAsset?.locationId,
        toDepartmentId: null,
        toCustodianId,
        reason,
      };
      return (await api.post('/movements', payload)).data;
    },
    onSuccess: () => {
      toast.success('Transfer request submitted successfully!');
      setToCustodianId('');
      setReason('');
      queryClient.invalidateQueries({ queryKey: ['assets'] });
      queryClient.invalidateQueries({ queryKey: ['audit', 'Asset', assetId] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const allocate = useMutation({
    mutationFn: async () => {
      const payload = {
        assetIds: [assetId],
        toLocationId: selectedAsset?.locationId,
        toDepartmentId: null,
        toCustodianId,
        reason: reason || 'Direct allocation',
      };
      return (await api.post('/movements', payload)).data;
    },
    onSuccess: () => {
      toast.success('Asset allocated successfully!');
      setToCustodianId('');
      setReason('');
      queryClient.invalidateQueries({ queryKey: ['assets'] });
      queryClient.invalidateQueries({ queryKey: ['audit', 'Asset', assetId] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  return (
    <div className="max-w-2xl space-y-6">
      <div className="space-y-1.5">
        <Label className="text-muted-foreground">Search Asset</Label>
        <Input 
          placeholder="Search by code or description..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-11"
        />
      </div>

      <div className="space-y-1.5">
        <Label className="text-muted-foreground">Asset</Label>
        <Select value={assetId} onValueChange={setAssetId}>
          <SelectTrigger className="h-11">
            <SelectValue placeholder="Select an Asset..." />
          </SelectTrigger>
          <SelectContent>
            {filteredAssets.map((a: any) => (
              <SelectItem key={a.id} value={a.id}>
                {a.assetCode} - {a.description} ({a.status})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {assetId && isAllocated && (
        <motion.div initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-destructive">
          <p className="font-medium text-sm">Already Allocated (Status: {selectedAsset.status})</p>
          <p className="text-sm">Direct re-allocation is blocked - submit a transfer request below</p>
        </motion.div>
      )}

      {assetId && isAllocated && (
        <div className="space-y-4 pt-2">
          <h3 className="font-medium">Transfer Request</h3>
          
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-muted-foreground">Currently Held By</Label>
              <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm h-11 flex items-center text-foreground font-medium">
                {selectedAsset.custodian?.name || 'Unknown / Location Pool'}
              </div>
            </div>
            
            <div className="space-y-1.5">
              <Label className="text-muted-foreground">Transfer To New Custodian</Label>
              <Select value={toCustodianId} onValueChange={setToCustodianId}>
                <SelectTrigger className="h-11 border-border bg-transparent focus:ring-primary/30">
                  <SelectValue placeholder="Select Employee..." />
                </SelectTrigger>
                <SelectContent>
                  {custodiansList.map((c: any) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5 pt-2">
            <Label className="text-muted-foreground">Reason</Label>
            <textarea 
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Provide a reason for the transfer..."
              className="w-full min-h-[100px] rounded-md border border-border bg-transparent p-3 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <Button 
            className="bg-primary hover:bg-primary/90 text-primary-foreground px-8 py-2 h-auto"
            onClick={() => transfer.mutate()}
            disabled={!toCustodianId || !reason || transfer.isPending}
          >
            {transfer.isPending ? 'Submitting...' : 'Submit Transfer Request'}
          </Button>
        </div>
      )}

      {assetId && !isAllocated && (
        <motion.div initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} className="space-y-4 pt-2">
          <div className="rounded-lg border border-primary/50 bg-primary/10 p-4 text-primary">
            <p className="font-medium text-sm">Asset Available (Status: {selectedAsset?.status})</p>
            <p className="text-sm">You can directly allocate this asset to a custodian</p>
          </div>
          
          <div className="space-y-1.5">
            <Label className="text-muted-foreground">Assign To Custodian</Label>
            <Select value={toCustodianId} onValueChange={setToCustodianId}>
              <SelectTrigger className="h-11 border-border bg-transparent">
                <SelectValue placeholder="Select Employee...." />
              </SelectTrigger>
              <SelectContent>
                {custodiansList.map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-muted-foreground">Reason (optional)</Label>
            <textarea 
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. New employee onboarding"
              className="w-full min-h-[60px] rounded-md border border-border bg-transparent p-3 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <Button 
            className="bg-primary hover:bg-primary/90 text-primary-foreground px-8 py-2 h-auto"
            onClick={() => allocate.mutate()}
            disabled={!toCustodianId || allocate.isPending}
          >
            {allocate.isPending ? 'Allocating...' : 'Allocate Asset'}
          </Button>
        </motion.div>
      )}

      {assetId && (
        <div className="pt-8">
          <h3 className="font-medium mb-4 text-sm text-muted-foreground border-b border-border pb-2">Activity History</h3>
          <div className="space-y-3 text-sm">
            {history?.length === 0 && <p className="text-muted-foreground">No history available.</p>}
            {history?.map((log: any) => (
              <div key={log.id} className="bg-card border border-border rounded-md p-3">
                <p className="font-medium text-foreground">{log.action} <span className="text-muted-foreground font-normal text-xs ml-2">{new Date(log.at).toLocaleString()}</span></p>
                <p className="text-muted-foreground mt-1 text-xs break-all">{log.afterJson}</p>
                <p className="text-muted-foreground mt-1 text-xs">By: {log.userName}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
