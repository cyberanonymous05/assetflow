import * as React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Settings,
  Boxes,
  ArrowLeftRight,
  CalendarDays,
  Wrench,
  CheckSquare,
  BarChart3,
  Bell,
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth';
import { cn } from '@/lib/utils';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
}

const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: <LayoutDashboard /> },
  { to: '/setup', label: 'Organization setup', icon: <Settings /> },
  { to: '/assets', label: 'Assets', icon: <Boxes /> },
  { to: '/allocation', label: 'Allocation & Transfer', icon: <ArrowLeftRight /> },
  { to: '/booking', label: 'Resource Booking', icon: <CalendarDays /> },
  { to: '/maintenance', label: 'Maintenance', icon: <Wrench /> },
  { to: '/audit', label: 'Audit', icon: <CheckSquare /> },
  { to: '/reports', label: 'Reports', icon: <BarChart3 /> },
  { to: '/notifications', label: 'Notifications', icon: <Bell /> },
];

export function Sidebar({ collapsed }: { collapsed: boolean }) {
  // Subscribe to user store
  useAuthStore((s) => s.user);

  return (
    <aside
      className={cn(
        'sticky top-0 z-50 flex h-screen flex-col border-r border-border bg-card transition-[width] duration-200',
        collapsed ? 'w-14' : 'w-64',
      )}
      aria-label="Main navigation"
    >
      <div className="flex h-16 items-center gap-3 border-b border-border/50 bg-background/30 px-4 font-bold text-lg relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-primary/10 via-transparent to-primary/5 opacity-50" />
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary/80 to-primary/20 text-sm font-bold text-primary-foreground shadow-lg shadow-primary/20 ring-1 ring-primary/30 relative z-10">
          AF
        </div>
        {!collapsed && <span className="truncate tracking-tight relative z-10 font-bold bg-clip-text text-transparent bg-gradient-to-r from-foreground to-foreground/80">AssetFlow</span>}
      </div>
      <nav className="flex-1 overflow-y-auto py-6 px-3 space-y-1.5 relative z-10 scrollbar-none">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/' || item.to === '/assets'}
            title={collapsed ? item.label : undefined}
            className={({ isActive }) =>
              cn(
                'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200 [&_svg]:size-[18px] [&_svg]:shrink-0 relative overflow-hidden',
                isActive
                  ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
                  : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <div className="absolute inset-0 bg-gradient-to-r from-white/10 to-transparent pointer-events-none" />
                )}
                <span className="flex w-6 items-center justify-center transition-transform duration-200 group-hover:scale-110 relative z-10">{item.icon}</span>
                {!collapsed && <span className="truncate tracking-wide relative z-10">{item.label}</span>}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
