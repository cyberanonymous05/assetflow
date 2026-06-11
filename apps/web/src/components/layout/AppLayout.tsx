import * as React from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { LogOut, Menu, Moon, Sun } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';
import { useUiStore } from '@/stores/ui';
import { Button } from '@/components/ui/button';
import { Sidebar } from './Sidebar';
import { OmniSearch } from './OmniSearch';
import { NotificationsBell } from './NotificationsBell';

export function AppLayout() {
  const navigate = useNavigate();
  const { user, logout, setPermissions, refreshToken } = useAuthStore();
  const { theme, toggleTheme, sidebarCollapsed, toggleSidebar } = useUiStore();

  // hydrate permissions for menu filtering
  useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      const { data } = await api.get('/auth/me');
      setPermissions(data.userGroup?.permissions ?? []);
      return data;
    },
    staleTime: 60_000,
  });

  async function handleLogout() {
    try {
      await api.post('/auth/logout', { refreshToken });
    } finally {
      logout();
      navigate('/login');
    }
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar collapsed={sidebarCollapsed} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b bg-card/80 px-4 backdrop-blur">
          <Button variant="ghost" size="icon" onClick={toggleSidebar} aria-label="Toggle sidebar">
            <Menu />
          </Button>
          <OmniSearch />
          <div className="ml-auto flex items-center gap-1">
            <NotificationsBell />
            <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme">
              {theme === 'light' ? <Moon /> : <Sun />}
            </Button>
            <div className="mx-2 hidden text-right text-sm sm:block">
              <div className="font-medium leading-tight">{user?.fullName}</div>
              <div className="text-xs text-muted-foreground">{user?.userType}</div>
            </div>
            <Button variant="ghost" size="icon" onClick={handleLogout} aria-label="Log out">
              <LogOut />
            </Button>
          </div>
        </header>
        <motion.main
          className="flex-1 p-4 md:p-6"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
        >
          <Outlet />
        </motion.main>
      </div>
    </div>
  );
}
