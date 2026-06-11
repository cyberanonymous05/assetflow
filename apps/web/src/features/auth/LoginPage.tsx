import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { motion } from 'framer-motion';
import { Boxes } from 'lucide-react';
import { toast } from 'sonner';
import { loginSchema, type LoginInput } from '@smart-assets/shared';
import { api, apiError } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function LoginPage() {
  const navigate = useNavigate();
  const setTokens = useAuthStore((s) => s.setTokens);
  const [needsTotp, setNeedsTotp] = React.useState(false);

  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { userId: '', password: '' },
  });

  async function onSubmit(values: LoginInput) {
    try {
      const { data } = await api.post('/auth/login', values);
      if (data.requiresTotp) {
        setNeedsTotp(true);
        toast.info('Enter your 6-digit authenticator code');
        return;
      }
      setTokens(data.accessToken, data.refreshToken, data.user);
      navigate('/');
    } catch (e) {
      toast.error(apiError(e));
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-teal-50 via-background to-emerald-50 p-4 dark:from-teal-950/40 dark:via-background dark:to-emerald-950/30">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
        <Card className="w-full max-w-sm">
          <CardHeader className="items-center text-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Boxes className="h-7 w-7" />
            </div>
            <CardTitle className="text-xl">Smart Assets</CardTitle>
            <CardDescription>Fixed asset management & tracking</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="userId">User ID</Label>
                <Input id="userId" autoComplete="username" autoFocus {...form.register('userId')} />
                {form.formState.errors.userId && (
                  <p className="text-xs text-destructive">{form.formState.errors.userId.message}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input id="password" type="password" autoComplete="current-password" {...form.register('password')} />
                {form.formState.errors.password && (
                  <p className="text-xs text-destructive">{form.formState.errors.password.message}</p>
                )}
              </div>
              {needsTotp && (
                <div className="space-y-1.5">
                  <Label htmlFor="totp">Authenticator code</Label>
                  <Input id="totp" inputMode="numeric" maxLength={6} placeholder="000000" {...form.register('totp')} />
                </div>
              )}
              <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? 'Signing in…' : 'Sign in'}
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                Demo: admin / maker / approver1 / approver2 — password <code>Password1!</code>
              </p>
            </form>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
