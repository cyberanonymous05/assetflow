import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, ArrowLeft, Boxes, Clock, Download, Trash2, Wrench } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DateRange } from '@/components/filter/AdvancedFilter';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate, formatMoney } from '@/lib/utils';
import { exportCsv } from '@/components/grid/export';

const COLORS = ['#0f766e', '#10b981', '#14b8a6', '#059669', '#2dd4bf', '#34d399', '#5eead4', '#6ee7b7'];

type Dim = 'category' | 'location' | 'department';

export function DashboardPage() {
  const navigate = useNavigate();
  const [dim, setDim] = React.useState<Dim>('category');
  const [drill, setDrill] = React.useState<{ id: string; name: string }[]>([]);
  const [from, setFrom] = React.useState<string | undefined>();
  const [to, setTo] = React.useState<string | undefined>();

  const { data: kpis } = useQuery({
    queryKey: ['dash', 'kpis'],
    queryFn: async () => (await api.get('/dashboard/kpis')).data,
  });

  const parentId = drill[drill.length - 1]?.id;
  const { data: breakdown = [], isLoading: chartLoading } = useQuery({
    queryKey: ['dash', 'breakdown', dim, parentId, from, to],
    queryFn: async () =>
      (await api.get('/dashboard/breakdown', { params: { dim, parentId, from, to } })).data,
  });

  const { data: alerts } = useQuery({
    queryKey: ['dash', 'alerts'],
    queryFn: async () => (await api.get('/dashboard/alerts')).data,
  });

  function drillInto(item: any) {
    if (dim !== 'department' && item.drillable) setDrill([...drill, { id: item.id, name: item.name }]);
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold">Dashboard</h1>

      {/* KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard icon={<Boxes />} label="Total Assets" value={kpis?.totalAssets} onClick={() => navigate('/assets')} />
        <KpiCard icon={<Clock />} label="Pending Movements" value={kpis?.pendingMovements} onClick={() => navigate('/approvals')} />
        <KpiCard icon={<Trash2 />} label="Pending Disposals" value={kpis?.pendingDisposals} onClick={() => navigate('/approvals')} />
        <KpiCard icon={<Boxes />} label="Total Value" value={kpis ? formatMoney(kpis.totalValue) : undefined} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* charts */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row flex-wrap items-center justify-between space-y-0 gap-2">
            <CardTitle>Asset Distribution</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <Tabs value={dim} onValueChange={(v) => { setDim(v as Dim); setDrill([]); }}>
                <TabsList>
                  <TabsTrigger value="category">Category</TabsTrigger>
                  <TabsTrigger value="location">Location</TabsTrigger>
                  <TabsTrigger value="department">Department</TabsTrigger>
                </TabsList>
              </Tabs>
              <Button
                variant="outline"
                size="sm"
                onClick={() => exportCsv(
                  [{ key: 'name', label: 'Name' }, { key: 'count', label: 'Assets' }],
                  breakdown,
                  `assets-by-${dim}`,
                )}
                aria-label="Export chart data"
              >
                <Download />
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              {drill.length > 0 && (
                <Button variant="secondary" size="sm" onClick={() => setDrill(drill.slice(0, -1))}>
                  <ArrowLeft /> {drill.map((d) => d.name).join(' / ')}
                </Button>
              )}
              <div className="ml-auto">
                <DateRange label="" from={from} to={to} onChange={(f, t) => { setFrom(f); setTo(t); }} />
              </div>
            </div>
            {chartLoading ? (
              <Skeleton className="h-64 w-full" />
            ) : breakdown.length === 0 ? (
              <p className="py-16 text-center text-sm text-muted-foreground">No data for this selection</p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                <ResponsiveContainer width="100%" height={Math.max(280, breakdown.length * 30)}>
                  <PieChart>
                    <Pie
                      data={breakdown}
                      dataKey="count"
                      nameKey="name"
                      innerRadius={55}
                      outerRadius={90}
                      paddingAngle={2}
                      onClick={(d: any) => drillInto(d?.payload ?? d)}
                      cursor="pointer"
                    >
                      {breakdown.map((_: any, i: number) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                {/* one row of height per bar so long category names never overlap */}
                <ResponsiveContainer width="100%" height={Math.max(280, breakdown.length * 30)}>
                  <BarChart data={breakdown} layout="vertical" margin={{ left: 8, right: 16 }} barCategoryGap={6}>
                    <XAxis type="number" hide />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={170}
                      interval={0}
                      tick={{ fontSize: 11 }}
                      tickFormatter={(v: string) => (v.length > 24 ? `${v.slice(0, 23)}…` : v)}
                    />
                    <Tooltip />
                    <Bar dataKey="count" radius={[0, 4, 4, 0]} onClick={(d: any) => drillInto(d?.payload ?? d)} cursor="pointer">
                      {breakdown.map((_: any, i: number) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
            {dim !== 'department' && (
              <p className="mt-1 text-xs text-muted-foreground">Click a slice or bar to drill down.</p>
            )}
          </CardContent>
        </Card>

        {/* alerts widget */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" /> Alerts
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <AlertSection icon={<Clock className="h-3.5 w-3.5" />} title={`Activity due (${alerts?.activityDue?.length ?? 0})`}>
              {alerts?.activityDue?.slice(0, 5).map((a: any) => (
                <li key={a.id} className="flex justify-between gap-2">
                  <span>{a.type} from {a.maker} (L{a.level})</span>
                  <span className="text-muted-foreground">{formatDate(a.createdAt)}</span>
                </li>
              ))}
            </AlertSection>
            <AlertSection icon={<Wrench className="h-3.5 w-3.5" />} title={`Maintenance due (${alerts?.maintenanceDue?.length ?? 0})`}>
              {alerts?.maintenanceDue?.slice(0, 5).map((m: any) => (
                <li key={m.id} className="flex justify-between gap-2">
                  <span>{m.assetCode} — {m.title}</span>
                  <span className="text-muted-foreground">{formatDate(m.dueDate)}</span>
                </li>
              ))}
            </AlertSection>
            <AlertSection icon={<AlertTriangle className="h-3.5 w-3.5" />} title={`Warranty expiry (${alerts?.warrantyExpiry?.length ?? 0})`}>
              {alerts?.warrantyExpiry?.slice(0, 5).map((w: any) => (
                <li key={w.id} className="flex justify-between gap-2">
                  <span>{w.assetCode} — {w.description}</span>
                  <span className="text-muted-foreground">{formatDate(w.warrantyEndDate)}</span>
                </li>
              ))}
            </AlertSection>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function KpiCard({ icon, label, value, onClick }: { icon: React.ReactNode; label: string; value?: React.ReactNode; onClick?: () => void }) {
  return (
    <motion.div whileHover={onClick ? { y: -2 } : undefined}>
      <Card className={onClick ? 'cursor-pointer' : undefined} onClick={onClick}>
        <CardContent className="flex items-center gap-4 p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary [&_svg]:size-5">
            {icon}
          </div>
          <div>
            <div className="text-sm text-muted-foreground">{label}</div>
            <div className="text-2xl font-semibold">{value ?? <Skeleton className="h-7 w-16" />}</div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

function AlertSection({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 flex items-center gap-1.5 font-medium">{icon}{title}</div>
      <ul className="space-y-1 text-xs">{children ?? <li className="text-muted-foreground">None</li>}</ul>
    </div>
  );
}
