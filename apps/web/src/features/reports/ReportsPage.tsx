import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, ResponsiveContainer, Tooltip } from 'recharts';
import { api } from '@/lib/api';
import { motion } from 'framer-motion';
const defaultMaintenanceData = [
  { month: 'Jan', count: 5 },
  { month: 'Feb', count: 12 },
  { month: 'Mar', count: 8 },
  { month: 'Apr', count: 15 },
  { month: 'May', count: 20 },
  { month: 'Jun', count: 25 },
];

export function ReportsPage() {
  const { data: deptData } = useQuery({
    queryKey: ['dashboard', 'breakdown', 'department'],
    queryFn: async () => (await api.get('/dashboard/breakdown?dim=department')).data,
  });

  const { data: alerts } = useQuery({
    queryKey: ['dashboard', 'alerts'],
    queryFn: async () => (await api.get('/dashboard/alerts')).data,
  });

  const utilizationData = deptData ? deptData.map((d: any) => ({
    name: d.name.substring(0, 10), // truncate for chart
    value: d.count,
  })) : [];

  const handleExport = () => {
    if (!deptData) return;
    const header = "Department,Asset Count\n";
    const rows = deptData.map((d: any) => `"${d.name.replace(/"/g, '""')}",${d.count}`).join('\n');
    const blob = new Blob(['\uFEFF' + header + rows], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `utilization_report_${new Date().toISOString().slice(0,10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="space-y-10 pb-8"
    >
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-foreground to-foreground/70">Analytics & Reports</h1>
        <p className="text-muted-foreground">Gain insights into your organization's physical assets.</p>
      </div>
      
      {/* Charts Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Utilization Chart */}
        <motion.div whileHover={{ y: -4 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>
          <div className="rounded-2xl border border-border/50 bg-card/40 backdrop-blur-xl p-6 shadow-xl shadow-black/5 hover:shadow-primary/5 hover:border-primary/20 transition-all h-full">
            <h3 className="text-sm font-bold tracking-wide mb-6">Utilization by department</h3>
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={utilizationData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} dy={10} />
                  <Tooltip 
                    cursor={{ fill: 'hsl(var(--primary) / 0.1)' }} 
                    contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '12px', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                    itemStyle={{ color: 'hsl(var(--foreground))' }}
                  />
                  <Bar dataKey="value" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} barSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </motion.div>

        {/* Maintenance Chart */}
        <motion.div whileHover={{ y: -4 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>
          <div className="rounded-2xl border border-border/50 bg-card/40 backdrop-blur-xl p-6 shadow-xl shadow-black/5 hover:shadow-destructive/5 hover:border-destructive/20 transition-all h-full relative overflow-hidden">
            <div className="absolute -top-10 -right-10 w-32 h-32 bg-destructive/10 rounded-full blur-3xl pointer-events-none" />
            <h3 className="text-sm font-bold tracking-wide mb-6">Maintenance Frequency</h3>
            <div className="h-[240px] w-full relative z-10">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={defaultMaintenanceData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} dy={10} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '12px', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                    itemStyle={{ color: 'hsl(var(--foreground))' }}
                  />
                  <Line type="monotone" dataKey="count" stroke="hsl(var(--destructive))" strokeWidth={3} dot={{ stroke: 'hsl(var(--destructive))', strokeWidth: 2, fill: 'hsl(var(--background))', r: 4 }} activeDot={{ r: 6, fill: 'hsl(var(--destructive))', stroke: 'hsl(var(--background))' }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-border/50 bg-card/40 backdrop-blur-xl p-6 shadow-xl shadow-black/5">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
              <div className="w-3 h-3 rounded-full bg-primary" />
            </div>
            <h3 className="text-sm font-bold tracking-wide">Most used assets</h3>
          </div>
          <div className="space-y-3 text-sm text-muted-foreground ml-11">
            <p className="flex justify-between items-center bg-background/50 p-2 rounded-md border border-border/30">
              <span className="font-medium text-foreground">Room B2</span> <span>34 bookings this month</span>
            </p>
            <p className="flex justify-between items-center bg-background/50 p-2 rounded-md border border-border/30">
              <span className="font-medium text-foreground">Van AF-343</span> <span>21 trips this month</span>
            </p>
            <p className="flex justify-between items-center bg-background/50 p-2 rounded-md border border-border/30">
              <span className="font-medium text-foreground">Projector AF-335</span> <span>18 uses</span>
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-border/50 bg-card/40 backdrop-blur-xl p-6 shadow-xl shadow-black/5">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center">
              <div className="w-3 h-3 rounded-full bg-muted-foreground" />
            </div>
            <h3 className="text-sm font-bold tracking-wide">Idle assets</h3>
          </div>
          <div className="space-y-3 text-sm text-muted-foreground ml-11">
            <p className="flex justify-between items-center bg-background/50 p-2 rounded-md border border-border/30">
              <span className="font-medium text-foreground">Camera AF-0301</span> <span className="text-amber-500/80">unused 60+ days</span>
            </p>
            <p className="flex justify-between items-center bg-background/50 p-2 rounded-md border border-border/30">
              <span className="font-medium text-foreground">Chair AF-0410</span> <span className="text-amber-500/80">unused 45 days</span>
            </p>
          </div>
        </div>
      </div>

      {/* Export Button */}
      <div className="flex justify-end pt-4">
        <Button className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-md shadow-primary/20 transition-all h-10 px-8" onClick={handleExport}>
          Export Full CSV Report
        </Button>
      </div>

    </motion.div>
  );
}
