import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import { Bell } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export function NotificationsBell() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((s) => s.accessToken);

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get('/notifications')).data,
    refetchInterval: 60_000,
  });

  // real-time push
  React.useEffect(() => {
    if (!accessToken) return;
    const socket: Socket = io('/ws', { auth: { token: accessToken }, transports: ['websocket', 'polling'] });
    socket.on('notification', (n: any) => {
      toast(n.title, { description: n.body ?? undefined });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    });
    return () => {
      socket.disconnect();
    };
  }, [accessToken, queryClient]);

  const unread = notifications.filter((n: any) => !n.readAt).length;

  async function markAllRead() {
    await api.post('/notifications/read-all');
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Notifications (${unread} unread)`} className="relative">
          <Bell />
          {unread > 0 && (
            <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
              {unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-2">
        <div className="mb-1 flex items-center justify-between px-2">
          <span className="text-sm font-semibold">Notifications</span>
          {unread > 0 && (
            <Button variant="ghost" size="sm" onClick={markAllRead}>
              Mark all read
            </Button>
          )}
        </div>
        <div className="max-h-96 overflow-y-auto">
          {notifications.length === 0 && (
            <div className="p-4 text-center text-sm text-muted-foreground">All caught up</div>
          )}
          {notifications.map((n: any) => (
            <button
              key={n.id}
              type="button"
              className="block w-full rounded-md px-2 py-2 text-left hover:bg-secondary"
              onClick={async () => {
                await api.post('/notifications/read', { ids: [n.id] });
                queryClient.invalidateQueries({ queryKey: ['notifications'] });
                if (n.link) navigate(n.link);
              }}
            >
              <div className="flex items-start gap-2">
                {!n.readAt && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />}
                <div className={n.readAt ? 'opacity-60' : ''}>
                  <div className="text-sm font-medium">{n.title}</div>
                  {n.body && <div className="text-xs text-muted-foreground">{n.body}</div>}
                  <div className="text-[11px] text-muted-foreground">{new Date(n.createdAt).toLocaleString()}</div>
                </div>
              </div>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
