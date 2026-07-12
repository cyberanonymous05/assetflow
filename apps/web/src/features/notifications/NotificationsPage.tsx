import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';

/* ── types ─────────────────────────────────────────────── */
type NotifCategory = 'alert' | 'approval' | 'booking' | 'info';

interface Notification {
  id: string;
  message: string;
  color: string;          // tailwind bg-* class for the dot
  category: NotifCategory;
  timestamp: Date;
}

/* ── relative time helper ──────────────────────────────── */
function timeAgo(date: Date): string {
  const now = Date.now();
  const diffMs = now - date.getTime();
  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

/* ── hardcoded fallback data ───────────────────────────── */
const fallbackNotifications: Notification[] = [
  {
    id: 'fb-1',
    message: 'Laptop AF-0014 assigned to Priya Shah',
    color: 'bg-blue-500',
    category: 'info',
    timestamp: new Date(Date.now() - 2 * 60 * 1000),
  },
  {
    id: 'fb-2',
    message: 'Maintenance request AF-0055 approved',
    color: 'bg-emerald-500',
    category: 'approval',
    timestamp: new Date(Date.now() - 18 * 60 * 1000),
  },
  {
    id: 'fb-3',
    message: 'Booking confirmed : Room B2 : 2:00 to 3:00 PM',
    color: 'bg-blue-500',
    category: 'booking',
    timestamp: new Date(Date.now() - 60 * 60 * 1000),
  },
  {
    id: 'fb-4',
    message: 'Transfer approved : AF-0033 to facilities dept',
    color: 'bg-red-500',
    category: 'approval',
    timestamp: new Date(Date.now() - 3 * 60 * 60 * 1000),
  },
  {
    id: 'fb-5',
    message: 'Overdue return : AF-0021 was due 3 days ago',
    color: 'bg-amber-500',
    category: 'alert',
    timestamp: new Date(Date.now() - 24 * 60 * 60 * 1000),
  },
  {
    id: 'fb-6',
    message: 'Audit discrepancy flagged : AF-0088 damaged',
    color: 'bg-orange-500',
    category: 'alert',
    timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
  },
];

/* ── filter config ─────────────────────────────────────── */
type FilterKey = 'all' | 'alerts' | 'approvals' | 'bookings';

const filters: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'alerts', label: 'Alerts' },
  { key: 'approvals', label: 'Approvals' },
  { key: 'bookings', label: 'Bookings' },
];

const filterCategories: Record<FilterKey, NotifCategory[] | null> = {
  all: null,
  alerts: ['alert'],
  approvals: ['approval'],
  bookings: ['booking'],
};

/* ── component ─────────────────────────────────────────── */
export function NotificationsPage() {
  const [activeFilter, setActiveFilter] = React.useState<FilterKey>('all');

  /* Fetch real alerts data */
  const { data: alerts } = useQuery({
    queryKey: ['dashboard', 'alerts'],
    queryFn: async () => (await api.get('/dashboard/alerts')).data,
  });

  /* Fetch KPIs for recent activity */
  const { data: kpis } = useQuery({
    queryKey: ['dashboard', 'kpis'],
    queryFn: async () => (await api.get('/dashboard/kpis')).data,
  });

  /* Map real data into Notification items */
  const realNotifications = React.useMemo<Notification[]>(() => {
    const items: Notification[] = [];

    // Maintenance due → amber dot, "alert" category
    if (alerts?.maintenanceDue) {
      for (const m of alerts.maintenanceDue) {
        items.push({
          id: `maint-${m.id}`,
          message: `${m.assetCode} – ${m.title} : maintenance ${m.status === 'OVERDUE' ? 'overdue' : 'due'} ${new Date(m.dueDate).toLocaleDateString()}`,
          color: m.status === 'OVERDUE' ? 'bg-red-500' : 'bg-amber-500',
          category: 'alert',
          timestamp: new Date(m.dueDate),
        });
      }
    }

    // Warranty expiry → red dot, "alert" category
    if (alerts?.warrantyExpiry) {
      for (const w of alerts.warrantyExpiry) {
        items.push({
          id: `warr-${w.id}`,
          message: `${w.assetCode} – warranty expires ${new Date(w.warrantyEndDate).toLocaleDateString()}`,
          color: 'bg-red-500',
          category: 'alert',
          timestamp: new Date(w.warrantyEndDate),
        });
      }
    }

    // Overdue returns → orange dot, "alert" category
    if (alerts?.overdueReturns) {
      for (const r of alerts.overdueReturns) {
        items.push({
          id: `overdue-${r.id}`,
          message: `${r.assetCode} – Overdue for return by ${r.custodianName} (${r.daysOverdue} days)`,
          color: 'bg-orange-500',
          category: 'alert',
          timestamp: new Date(r.expectedReturnDate),
        });
      }
    }

    // Activity due (pending approvals) → blue dot, "approval" category
    if (alerts?.activityDue) {
      for (const a of alerts.activityDue) {
        items.push({
          id: `act-${a.id}`,
          message: `Pending ${a.type.toLowerCase()} approval from ${a.maker} (level ${a.level})`,
          color: 'bg-blue-500',
          category: 'approval',
          timestamp: new Date(a.createdAt),
        });
      }
    }

    // Recent activity from KPIs → info/booking
    if (kpis?.recentActivity) {
      for (const r of kpis.recentActivity) {
        const action = (r.action as string).toLowerCase();
        const isBooking = action.includes('book');
        items.push({
          id: `ra-${r.id}`,
          message: `${r.user}: ${r.action} on ${r.target}`,
          color: isBooking ? 'bg-blue-500' : 'bg-emerald-500',
          category: isBooking ? 'booking' : 'info',
          timestamp: new Date(r.time),
        });
      }
    }

    // Sort newest first
    items.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
    return items;
  }, [alerts, kpis]);

  /* Use real data if available, fallback otherwise */
  const notifications = realNotifications.length > 0 ? realNotifications : fallbackNotifications;

  /* Apply active filter */
  const filtered = React.useMemo(() => {
    const cats = filterCategories[activeFilter];
    if (!cats) return notifications;
    return notifications.filter((n) => cats.includes(n.category));
  }, [notifications, activeFilter]);

  return (
    <div className="max-w-4xl space-y-8">
      {/* Filters */}
      <div className="flex gap-2 border-b border-border pb-4">
        {filters.map((f) => {
          const isActive = activeFilter === f.key;
          return (
            <Button
              key={f.key}
              variant="outline"
              className={
                isActive
                  ? 'rounded-full border-primary text-primary px-6 h-9 bg-primary/10'
                  : 'rounded-full border-border text-muted-foreground px-6 h-9 bg-transparent hover:text-foreground'
              }
              onClick={() => setActiveFilter(f.key)}
            >
              {f.label}
            </Button>
          );
        })}
      </div>

      {/* List */}
      <div className="space-y-4">
        {filtered.length === 0 && (
          <p className="text-sm text-muted-foreground py-4">No notifications in this category.</p>
        )}

        {filtered.map((n) => (
          <div key={n.id} className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-3 text-sm">
              <div className={`h-2.5 w-2.5 rounded-sm ${n.color}`}></div>
              <span>{n.message}</span>
            </div>
            <div className="text-xs text-muted-foreground font-medium whitespace-nowrap ml-4">
              {timeAgo(n.timestamp)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
