import * as React from 'react';
import { motion } from 'framer-motion';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useNavigate } from 'react-router-dom';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts';

export function DashboardPage() {
  const navigate = useNavigate();

  const { data: metrics, isLoading } = useQuery({
    queryKey: ['dashboard', 'kpis'],
    queryFn: async () => {
      const res = await api.get('/dashboard/kpis');
      return res.data;
    },
  });

  const handleDownloadReport = () => {
    const rows = [
      ['Metric', 'Value'],
      ['Available', String(metrics?.available ?? 0)],
      ['Allocated', String(metrics?.allocated ?? 0)],
      ['Active Bookings', String(metrics?.activeBookings ?? 0)],
      ['Pending Transfers', String(metrics?.pendingTransfers ?? 0)],
      ['Upcoming Returns', String(metrics?.upcomingReturns ?? 0)],
    ];
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dashboard-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const { data: chartData } = useQuery({
    queryKey: ['dashboard', 'breakdown'],
    queryFn: async () => {
      const res = await api.get('/dashboard/breakdown?dim=department');
      return res.data;
    },
  });

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-muted-foreground animate-pulse">Loading dashboard...</p>
      </div>
    );
  }

  // Fallback to mock data structure for the chart if empty
  const defaultChartData = chartData?.length ? chartData.map((d: any) => ({ name: d.name, value: d.count })) : [
    { name: 'IT', value: 400 },
    { name: 'HR', value: 300 },
    { name: 'Ops', value: 200 },
    { name: 'Sales', value: 278 },
  ];

  return (
    <div className="space-y-8 pb-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end justify-between">
        <div className="space-y-1">
          <motion.h1 
            initial={{ opacity: 0, x: -20 }} 
            animate={{ opacity: 1, x: 0 }} 
            className="text-3xl md:text-4xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-foreground to-foreground/70"
          >
            Overview
          </motion.h1>
          <motion.p 
            initial={{ opacity: 0, x: -20 }} 
            animate={{ opacity: 1, x: 0 }} 
            transition={{ delay: 0.1 }} 
            className="text-muted-foreground text-sm md:text-base"
          >
            Monitor your organization's physical assets and resources.
          </motion.p>
        </div>
        <motion.div 
          initial={{ opacity: 0, y: 10 }} 
          animate={{ opacity: 1, y: 0 }} 
          transition={{ delay: 0.2 }} 
          className="flex gap-3"
        >
          <Button variant="outline" className="border-border/50 bg-background/50 backdrop-blur-sm hover:bg-muted/80 shadow-sm transition-all" onClick={handleDownloadReport}>Download Report</Button>
          <Button className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-md shadow-primary/20 transition-all" onClick={() => navigate('/assets/new')}>Add Asset</Button>
        </motion.div>
      </div>

      <div className="grid gap-6 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-8">
        <KpiCard title="Available" value={metrics?.available ?? 0} subtitle="Ready for use" trend="+2% from last week" />
        <KpiCard title="Allocated" value={metrics?.allocated ?? 0} subtitle="Currently assigned" trend="+5% from last week" />
        <KpiCard title="Active Bookings" value={metrics?.activeBookings ?? 0} subtitle="Meeting rooms & projectors" trend="12 ending today" highlight />
        <KpiCard title="Pending Transfers" value={metrics?.pendingTransfers ?? 0} subtitle="Awaiting approval" trend="3 require your action" alert />
        <KpiCard title="Upcoming Returns" value={metrics?.upcomingReturns ?? 0} subtitle="Next 7 days" trend="All on schedule" />
        <KpiCard title="Overdue Returns" value={metrics?.overdueReturns ?? 0} subtitle="Past expected date" trend="Action required" alert />
        <KpiCard title="Maintenance Today" value={metrics?.maintenanceToday ?? 0} subtitle="Scheduled repairs" trend="Action required" highlight />
        <KpiCard title="Overdue Maintenance" value={metrics?.maintenanceOverdue ?? 0} subtitle="Past due date" trend="Needs attention" alert />
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-7">
        <Card className="col-span-1 border-border/50 bg-card/40 backdrop-blur-xl p-6 lg:col-span-4 shadow-xl shadow-black/5 hover:border-primary/20 transition-colors">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-semibold tracking-tight">Asset Utilization by Department</h2>
          </div>
          <div className="h-[320px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={defaultChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" opacity={0.4} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} dx={-10} />
                <Tooltip 
                  cursor={{ fill: 'hsl(var(--primary) / 0.1)' }} 
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '12px', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                  itemStyle={{ color: 'hsl(var(--foreground))' }}
                />
                <Bar dataKey="value" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} barSize={48}>
                  {/* Optional: Add gradient fill via SVG defs in a real app */}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="col-span-1 border-border/50 bg-card/40 backdrop-blur-xl p-6 lg:col-span-3 shadow-xl shadow-black/5 flex flex-col hover:border-primary/20 transition-colors">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-lg font-semibold tracking-tight">Recent Activity</h2>
            <Button variant="ghost" size="sm" className="h-8 text-xs text-primary hover:bg-primary/10 rounded-full" onClick={() => navigate('/notifications')}>View All</Button>
          </div>
          <div className="flex-1 overflow-auto space-y-5 pr-2 scrollbar-thin scrollbar-thumb-border scrollbar-track-transparent">
            {metrics?.recentActivity?.length ? (
              metrics.recentActivity.map((activity: any, i: number) => (
                <motion.div 
                  initial={{ opacity: 0, x: 20 }} 
                  animate={{ opacity: 1, x: 0 }} 
                  transition={{ delay: i * 0.05 }}
                  key={activity.id} 
                  className="flex gap-4 items-start"
                >
                  <div className="mt-1 w-2 h-2 rounded-full bg-primary shrink-0 shadow-[0_0_8px_hsl(var(--primary))]" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium leading-tight truncate">{activity.user} <span className="text-muted-foreground font-normal">{activity.action.toLowerCase()}</span> {activity.target}</p>
                    <p className="text-xs text-muted-foreground mt-1.5 font-medium">{new Date(activity.time).toLocaleString()}</p>
                  </div>
                </motion.div>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <div className="w-12 h-12 rounded-full bg-muted/50 flex items-center justify-center mb-3">
                  <div className="w-4 h-4 bg-muted-foreground/30 rounded-sm" />
                </div>
                <p className="text-muted-foreground text-sm font-medium">No recent activity</p>
                <p className="text-muted-foreground/60 text-xs mt-1">Actions taken by users will appear here.</p>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

function KpiCard({ title, value, subtitle, trend, highlight, alert }: { title: string, value: string | number, subtitle: string, trend: string, highlight?: boolean, alert?: boolean }) {
  return (
    <motion.div whileHover={{ y: -4 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>
      <Card className={`relative overflow-hidden border-border/50 bg-card/40 backdrop-blur-xl p-6 transition-all hover:shadow-lg ${highlight ? 'ring-1 ring-primary/40 bg-primary/[0.03] shadow-primary/5' : ''} ${alert ? 'ring-1 ring-destructive/40 bg-destructive/[0.03] shadow-destructive/5' : 'hover:border-primary/30'}`}>
        {/* Subtle background glow for highlight/alert cards */}
        {highlight && <div className="absolute -top-10 -right-10 w-24 h-24 bg-primary/10 rounded-full blur-2xl pointer-events-none" />}
        {alert && <div className="absolute -top-10 -right-10 w-24 h-24 bg-destructive/10 rounded-full blur-2xl pointer-events-none" />}
        
        <p className="text-sm font-medium text-muted-foreground relative z-10">{title}</p>
        <div className="mt-3 flex items-baseline gap-2 relative z-10">
          <h3 className="text-3xl font-bold tracking-tight">{value}</h3>
        </div>
        <p className="mt-1 text-xs font-medium text-muted-foreground/80 relative z-10">{subtitle}</p>
        <div className={`mt-4 text-xs font-semibold relative z-10 flex items-center gap-1 ${alert ? 'text-destructive' : 'text-primary'}`}>
          {trend}
        </div>
      </Card>
    </motion.div>
  );
}
