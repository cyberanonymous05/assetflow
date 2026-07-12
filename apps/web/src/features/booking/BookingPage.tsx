import * as React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Search, Check, ChevronsUpDown } from 'lucide-react';
import { motion } from 'framer-motion';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { api, apiError } from '@/lib/api';

export function BookingPage() {
  const queryClient = useQueryClient();
  const [assetId, setAssetId] = React.useState<string>('');
  const [title, setTitle] = React.useState<string>('');
  const [startTime, setStartTime] = React.useState<string>('');
  const [endTime, setEndTime] = React.useState<string>('');
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');

  const { data: assetsRes } = useQuery({
    queryKey: ['assets'],
    queryFn: async () => (await api.get('/assets')).data,
  });
  const assets = assetsRes?.rows || [];

  const { data: bookings } = useQuery({
    queryKey: ['bookings', assetId],
    queryFn: async () => (await api.get(`/bookings?assetId=${assetId}`)).data,
    enabled: !!assetId,
  });

  const cancelBooking = useMutation({
    mutationFn: async (bookingId: string) => api.post(`/bookings/${bookingId}/cancel`),
    onSuccess: () => {
      toast.success('Booking cancelled');
      queryClient.invalidateQueries({ queryKey: ['bookings', assetId] });
      queryClient.invalidateQueries({ queryKey: ['dashboard', 'kpis'] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const [rescheduleData, setRescheduleData] = React.useState<{ id: string; start: string; end: string } | null>(null);

  const rescheduleBooking = useMutation({
    mutationFn: async (payload: { id: string; startTime: string; endTime: string }) =>
      api.post(`/bookings/${payload.id}/reschedule`, { startTime: payload.startTime, endTime: payload.endTime }),
    onSuccess: () => {
      toast.success('Booking rescheduled');
      setRescheduleData(null);
      queryClient.invalidateQueries({ queryKey: ['bookings', assetId] });
      queryClient.invalidateQueries({ queryKey: ['dashboard', 'kpis'] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const book = useMutation({
    mutationFn: async () => {
      // Get user ID from the auth store (already populated on login)
      const { useAuthStore } = await import('@/stores/auth');
      const userId = useAuthStore.getState().user?.id || '';
      const payload = {
        assetId,
        title,
        startTime: new Date(startTime).toISOString(),
        endTime: new Date(endTime).toISOString(),
        userId,
      };
      return (await api.post('/bookings', payload)).data;
    },
    onSuccess: () => {
      toast.success('Resource booked successfully!');
      setTitle('');
      setStartTime('');
      setEndTime('');
      queryClient.invalidateQueries({ queryKey: ['bookings', assetId] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  return (
    <div className="max-w-3xl space-y-8">
      <div className="space-y-1.5">
        <Label className="text-muted-foreground">Resource</Label>
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              aria-expanded={open}
              className="w-full sm:w-2/3 justify-between h-11"
            >
              {assetId
                ? (() => {
                    const selected = assets.find((a: any) => a.id === assetId);
                    return selected ? `${selected.assetCode} - ${selected.description}` : "Select a resource...";
                  })()
                : "Select a resource..."}
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-full sm:w-96 p-0" align="start">
            <div className="flex items-center border-b px-3">
              <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
              <input
                className="flex h-11 w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
                placeholder="Search resources..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="max-h-[300px] overflow-y-auto p-1">
              {assets
                .filter((a: any) => 
                  `${a.assetCode} ${a.description}`.toLowerCase().includes(search.toLowerCase())
                )
                .map((a: any) => (
                  <div
                    key={a.id}
                    className={`relative flex w-full cursor-pointer select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none hover:bg-accent hover:text-accent-foreground ${assetId === a.id ? 'bg-accent' : ''}`}
                    onClick={() => {
                      setAssetId(a.id);
                      setOpen(false);
                      setSearch('');
                    }}
                  >
                    <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
                      {assetId === a.id && <Check className="h-4 w-4" />}
                    </span>
                    {a.assetCode} - {a.description}
                  </div>
                ))}
              {assets.filter((a: any) => `${a.assetCode} ${a.description}`.toLowerCase().includes(search.toLowerCase())).length === 0 && (
                <div className="py-6 text-center text-sm text-muted-foreground">
                  No resources found.
                </div>
              )}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {assetId && (
        <>
          <div className="relative border-l border-border ml-10 pl-6 space-y-6 py-4">
            <h3 className="font-medium text-sm text-muted-foreground mb-4">Existing Bookings</h3>
            
            {bookings?.length === 0 && <p className="text-sm text-muted-foreground">No bookings found for this resource.</p>}
            
            {bookings?.map((b: any, index: number) => {
              const st = new Date(b.startTime);
              const et = new Date(b.endTime);
              const isPast = et < new Date();
              const isCancelled = b.status === 'CANCELLED';
              return (
                <div key={b.id} className={`relative mt-4 ${isPast || isCancelled ? 'opacity-60' : ''}`}>
                  <div className="absolute -left-20 top-1 text-xs text-muted-foreground font-medium w-12 text-right">
                    {st.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                  <div className={`rounded-md border p-3 text-sm flex justify-between items-start ${isCancelled ? 'bg-muted/20 border-border text-muted-foreground' : 'bg-primary/20 border-primary/30 text-primary'}`}>
                    <div>
                      <span className="font-semibold uppercase tracking-wider text-xs mr-2 border border-current rounded px-1 pb-0.5">
                        {b.status || 'BOOKED'}
                      </span>
                      {b.title} ({b.user?.fullName || 'Unknown User'})<br/>
                      <span className="text-xs opacity-80">{st.toLocaleString()} to {et.toLocaleString()}</span>
                    </div>
                    {!isPast && !isCancelled && (
                      <div className="flex flex-col gap-2">
                        <Button variant="ghost" size="sm" onClick={() => setRescheduleData({ id: b.id, start: new Date(b.startTime).toISOString().slice(0, 16), end: new Date(b.endTime).toISOString().slice(0, 16) })} className="h-7 text-xs text-blue-500 hover:bg-blue-500/10 hover:text-blue-500">
                          Reschedule
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => cancelBooking.mutate(b.id)} disabled={cancelBooking.isPending} className="h-7 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive">
                          Cancel
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-4 ml-10 space-y-4 max-w-md">
            <h3 className="font-medium text-sm">Book a Slot</h3>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label>Title</Label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Team Meeting" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Start Time</Label>
                  <Input type="datetime-local" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>End Time</Label>
                  <Input type="datetime-local" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
                </div>
              </div>
            </div>
            <Button 
              className="bg-primary hover:bg-primary/90 text-primary-foreground px-8 py-2 h-auto"
              onClick={() => book.mutate()}
              disabled={!title || !startTime || !endTime || book.isPending}
            >
              Book Slot
            </Button>
          </div>
        </>
      )}

      <Dialog open={!!rescheduleData} onOpenChange={(open) => !open && setRescheduleData(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Reschedule Booking</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4 my-4">
            <div className="space-y-1.5">
              <Label>New Start Time</Label>
              <Input type="datetime-local" value={rescheduleData?.start || ''} onChange={(e) => rescheduleData && setRescheduleData({ ...rescheduleData, start: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>New End Time</Label>
              <Input type="datetime-local" value={rescheduleData?.end || ''} onChange={(e) => rescheduleData && setRescheduleData({ ...rescheduleData, end: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRescheduleData(null)}>Cancel</Button>
            <Button onClick={() => rescheduleData && rescheduleBooking.mutate({ id: rescheduleData.id, startTime: new Date(rescheduleData.start).toISOString(), endTime: new Date(rescheduleData.end).toISOString() })} disabled={rescheduleBooking.isPending || !rescheduleData?.start || !rescheduleData?.end}>
              {rescheduleBooking.isPending ? 'Saving...' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
