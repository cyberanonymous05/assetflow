import * as React from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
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

  const location = useLocation();

  async function handleLogout() {
    try {
      await api.post('/auth/logout', { refreshToken });
    } finally {
      logout();
      navigate('/login');
    }
  }

  return (
    <div className="flex min-h-screen bg-background relative selection:bg-primary/20 selection:text-primary">
      {/* Ambient Background Glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] rounded-full bg-primary/5 blur-[120px]" />
        <div className="absolute bottom-[-20%] right-[-10%] w-[40%] h-[50%] rounded-full bg-primary/10 blur-[120px]" />
      </div>

      <Sidebar collapsed={sidebarCollapsed} />
      
      <div className="flex min-w-0 flex-1 flex-col relative z-10">
        <header className="sticky top-0 z-40 flex h-16 items-center gap-4 border-b border-border/50 bg-background/60 px-6 backdrop-blur-xl transition-all">
          <Button variant="ghost" size="icon" onClick={toggleSidebar} aria-label="Toggle sidebar" className="hover:bg-primary/10 hover:text-primary">
            <Menu className="h-5 w-5" />
          </Button>
          
          <div className="flex-1 max-w-xl">
            <OmniSearch />
          </div>

          <div className="ml-auto flex items-center gap-2">
            <NotificationsBell />
            <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme" className="hover:bg-primary/10 hover:text-primary rounded-full">
              {theme === 'light' ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
            </Button>
            
            <div className="hidden h-8 w-px bg-border/50 mx-2 sm:block"></div>

            <div className="mx-2 hidden text-right text-sm sm:block">
              <div className="font-semibold leading-tight tracking-tight">{user?.fullName}</div>
              <div className="text-xs text-muted-foreground/80 font-medium tracking-wide uppercase">{user?.userType}</div>
            </div>
            
            <Button variant="ghost" size="icon" onClick={handleLogout} aria-label="Log out" className="hover:bg-destructive/10 hover:text-destructive rounded-full text-muted-foreground">
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </header>
        <AnimatePresence mode="wait">
          <motion.main
            key={location.pathname}
            className="flex-1 p-6 md:p-8 overflow-x-hidden"
            initial={{ opacity: 0, y: 10, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.99 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
          >
            <Outlet />
          </motion.main>
        </AnimatePresence>
      </div>
    </div>
  );
}
