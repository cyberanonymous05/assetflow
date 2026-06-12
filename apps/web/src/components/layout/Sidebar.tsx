import * as React from 'react';
import { NavLink } from 'react-router-dom';
import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  CheckSquare,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  Image,
  LayoutDashboard,
  MapPin,
  Printer,
  ScanLine,
  Settings,
  Trash2,
  Wrench,
} from 'lucide-react';
import { canViewMenu, useAuthStore } from '@/stores/auth';
import { cn } from '@/lib/utils';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  menuKey: string;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV: NavGroup[] = [
  {
    title: 'Overview',
    items: [
      { to: '/', label: 'Dashboard', icon: <LayoutDashboard />, menuKey: 'dashboard' },
      { to: '/analytics', label: 'Analytics', icon: <BarChart3 />, menuKey: 'analytics' },
      { to: '/map', label: 'Map View', icon: <MapPin />, menuKey: 'map' },
    ],
  },
  {
    title: 'Assets',
    items: [
      { to: '/assets', label: 'Asset Register', icon: <Boxes />, menuKey: 'assets.register' },
      { to: '/assets/modify', label: 'Asset Modification', icon: <ClipboardList />, menuKey: 'assets.modify' },
      { to: '/assets/labels', label: 'Print Labels', icon: <Printer />, menuKey: 'assets.labels' },
      { to: '/assets/images', label: 'Image Upload', icon: <Image />, menuKey: 'assets.images' },
      { to: '/assets/movement', label: 'Asset Movement', icon: <ArrowLeftRight />, menuKey: 'assets.movement' },
      { to: '/assets/checkinout', label: 'Check-In / Out', icon: <ArrowLeftRight className="rotate-90" />, menuKey: 'assets.checkinout' },
      { to: '/assets/disposal', label: 'Asset Disposal', icon: <Trash2 />, menuKey: 'assets.disposal' },
      { to: '/assets/import', label: 'Bulk Import', icon: <FileSpreadsheet />, menuKey: 'assets.import' },
      { to: '/maintenance', label: 'Maintenance', icon: <Wrench />, menuKey: 'assets.register' },
      { to: '/scan', label: 'Scan / Audit', icon: <ScanLine />, menuKey: 'scan' },
    ],
  },
  {
    title: 'Workflow',
    items: [{ to: '/approvals', label: 'Approvals', icon: <CheckSquare />, menuKey: 'approvals' }],
  },
  {
    title: 'Masters',
    items: [
      { to: '/masters/users', label: 'Users', icon: <span className="text-xs font-bold">U</span>, menuKey: 'masters.users' },
      { to: '/masters/user-groups', label: 'User Groups', icon: <span className="text-xs font-bold">G</span>, menuKey: 'masters.user-groups' },
      { to: '/masters/categories', label: 'Categories', icon: <span className="text-xs font-bold">C</span>, menuKey: 'masters.categories' },
      { to: '/masters/locations', label: 'Locations', icon: <span className="text-xs font-bold">L</span>, menuKey: 'masters.locations' },
      { to: '/masters/custodians', label: 'Custodians', icon: <span className="text-xs font-bold">Cu</span>, menuKey: 'masters.custodians' },
      { to: '/masters/departments', label: 'Departments', icon: <span className="text-xs font-bold">D</span>, menuKey: 'masters.departments' },
      { to: '/masters/inventory-batches', label: 'Inventory Batches', icon: <span className="text-xs font-bold">I</span>, menuKey: 'masters.inventory-batches' },
      { to: '/masters/suppliers', label: 'Suppliers', icon: <span className="text-xs font-bold">S</span>, menuKey: 'masters.suppliers' },
      { to: '/masters/manufacturers', label: 'Manufacturers', icon: <span className="text-xs font-bold">M</span>, menuKey: 'masters.manufacturers' },
      { to: '/masters/disposal-reasons', label: 'Disposal Reasons', icon: <span className="text-xs font-bold">DR</span>, menuKey: 'masters.disposal-reasons' },
    ],
  },
  {
    title: 'Insights',
    items: [
      { to: '/reports', label: 'Reports', icon: <FileText />, menuKey: 'reports' },
      { to: '/settings', label: 'Settings', icon: <Settings />, menuKey: 'settings' },
    ],
  },
];

export function Sidebar({ collapsed }: { collapsed: boolean }) {
  // subscribe so menu re-filters when permissions load
  useAuthStore((s) => s.permissions);
  useAuthStore((s) => s.user);

  return (
    <aside
      className={cn(
        'sticky top-0 z-50 flex h-screen flex-col border-r bg-card transition-[width] duration-200',
        collapsed ? 'w-14' : 'w-60',
      )}
      aria-label="Main navigation"
    >
      <div className="flex h-14 items-center gap-2 border-b px-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <Boxes className="h-5 w-5" />
        </div>
        {!collapsed && <span className="truncate font-semibold">Smart Assets</span>}
      </div>
      <nav className="flex-1 overflow-y-auto py-2">
        {NAV.map((group) => {
          const items = group.items.filter((i) => canViewMenu(i.menuKey));
          if (!items.length) return null;
          return (
            <div key={group.title} className="mb-2">
              {!collapsed && (
                <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.title}
                </div>
              )}
              {items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/' || item.to === '/assets'}
                  title={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'mx-2 my-0.5 flex items-center gap-3 rounded-md px-2.5 py-2 text-sm transition-colors [&_svg]:size-4 [&_svg]:shrink-0',
                      isActive
                        ? 'bg-primary/10 font-medium text-primary'
                        : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                    )
                  }
                >
                  <span className="flex w-4 items-center justify-center">{item.icon}</span>
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </NavLink>
              ))}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
