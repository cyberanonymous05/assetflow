import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { changePasswordSchema, type ChangePasswordInput } from '@smart-assets/shared';
import { api, apiError } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUiStore } from '@/stores/ui';
import { useAuthStore } from '@/stores/auth';

export function SettingsPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-xl font-semibold">Settings & Account</h1>
      <Tabs defaultValue="account">
        <TabsList>
          <TabsTrigger value="account">Account</TabsTrigger>
          <TabsTrigger value="2fa">Two-Factor Auth</TabsTrigger>
          <TabsTrigger value="prefs">Preferences</TabsTrigger>
          <TabsTrigger value="org">Organization</TabsTrigger>
        </TabsList>
        <TabsContent value="account"><ChangePasswordCard /></TabsContent>
        <TabsContent value="2fa"><TwoFactorCard /></TabsContent>
        <TabsContent value="prefs"><PreferencesCard /></TabsContent>
        <TabsContent value="org"><OrgCard /></TabsContent>
      </Tabs>
    </div>
  );
}

function ChangePasswordCard() {
  const form = useForm<ChangePasswordInput>({ resolver: zodResolver(changePasswordSchema) });

  async function onSubmit(values: ChangePasswordInput) {
    try {
      await api.post('/auth/change-password', values);
      toast.success('Password changed — other sessions were signed out');
      form.reset();
    } catch (e) {
      toast.error(apiError(e));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><KeyRound className="h-4 w-4" /> Change Password</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={form.handleSubmit(onSubmit)} className="max-w-sm space-y-3" noValidate>
          {(
            [
              ['currentPassword', 'Current password'],
              ['newPassword', 'New password'],
              ['confirmPassword', 'Confirm new password'],
            ] as const
          ).map(([name, label]) => (
            <div key={name} className="space-y-1.5">
              <Label htmlFor={name}>{label}</Label>
              <Input id={name} type="password" autoComplete="new-password" {...form.register(name)} />
              {form.formState.errors[name] && (
                <p className="text-xs text-destructive">{form.formState.errors[name]?.message}</p>
              )}
            </div>
          ))}
          <Button type="submit" disabled={form.formState.isSubmitting}>Update password</Button>
        </form>
      </CardContent>
    </Card>
  );
}

function TwoFactorCard() {
  const queryClient = useQueryClient();
  const [setup, setSetup] = React.useState<{ secret: string; qrDataUrl: string } | null>(null);
  const [code, setCode] = React.useState('');
  const [password, setPassword] = React.useState('');

  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: async () => (await api.get('/auth/me')).data,
  });

  const begin = useMutation({
    mutationFn: async () => (await api.post('/auth/2fa/setup')).data,
    onSuccess: setSetup,
    onError: (e) => toast.error(apiError(e)),
  });

  const enable = useMutation({
    mutationFn: async () => api.post('/auth/2fa/enable', { token: code }),
    onSuccess: () => {
      toast.success('Two-factor authentication enabled');
      setSetup(null);
      setCode('');
      queryClient.invalidateQueries({ queryKey: ['me'] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const disable = useMutation({
    mutationFn: async () => api.post('/auth/2fa/disable', { password }),
    onSuccess: () => {
      toast.success('Two-factor authentication disabled');
      setPassword('');
      queryClient.invalidateQueries({ queryKey: ['me'] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4" /> Two-Factor Authentication
          {me?.twoFactorEnabled && <Badge variant="success">enabled</Badge>}
        </CardTitle>
        <CardDescription>Adds a TOTP authenticator challenge to sign-in.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!me?.twoFactorEnabled && !setup && (
          <Button onClick={() => begin.mutate()} disabled={begin.isPending}>Set up 2FA</Button>
        )}
        {setup && (
          <div className="space-y-3">
            <p className="text-sm">Scan with your authenticator app, then enter the 6-digit code:</p>
            <img src={setup.qrDataUrl} alt="TOTP QR code" className="h-44 w-44 rounded border bg-white p-2" />
            <p className="font-mono text-xs text-muted-foreground">secret: {setup.secret}</p>
            <div className="flex max-w-xs gap-2">
              <Input inputMode="numeric" maxLength={6} placeholder="000000" value={code} onChange={(e) => setCode(e.target.value)} />
              <Button onClick={() => enable.mutate()} disabled={code.length !== 6 || enable.isPending}>Verify</Button>
            </div>
          </div>
        )}
        {me?.twoFactorEnabled && (
          <div className="flex max-w-sm gap-2">
            <Input type="password" placeholder="Confirm password to disable" value={password} onChange={(e) => setPassword(e.target.value)} />
            <Button variant="destructive" onClick={() => disable.mutate()} disabled={!password || disable.isPending}>
              Disable
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function PreferencesCard() {
  const { theme, setTheme } = useUiStore();
  const queryClient = useQueryClient();
  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: async () => (await api.get('/auth/me')).data,
  });

  const setPrefs = useMutation({
    mutationFn: async (prefs: { notifyInApp?: boolean; notifyEmail?: boolean }) =>
      api.put('/settings/notifications', prefs),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['me'] }),
  });

  return (
    <Card>
      <CardHeader><CardTitle>Preferences</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <Label>Dark theme</Label>
            <p className="text-xs text-muted-foreground">Switch between light and dark mode</p>
          </div>
          <Switch checked={theme === 'dark'} onCheckedChange={(v) => setTheme(v ? 'dark' : 'light')} />
        </div>
        <div className="flex items-center justify-between">
          <div>
            <Label>In-app notifications</Label>
            <p className="text-xs text-muted-foreground">Approvals, alerts and reports in the bell menu</p>
          </div>
          <Switch checked={me?.notifyInApp ?? true} onCheckedChange={(v) => setPrefs.mutate({ notifyInApp: v })} />
        </div>
        <div className="flex items-center justify-between">
          <div>
            <Label>Email notifications</Label>
            <p className="text-xs text-muted-foreground">Send the same events to your inbox</p>
          </div>
          <Switch checked={me?.notifyEmail ?? true} onCheckedChange={(v) => setPrefs.mutate({ notifyEmail: v })} />
        </div>
      </CardContent>
    </Card>
  );
}

function OrgCard() {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const { data: org } = useQuery({
    queryKey: ['org-settings'],
    queryFn: async () => (await api.get('/settings/org')).data,
  });
  const [draft, setDraft] = React.useState<any>(null);
  const value = draft ?? org;

  const save = useMutation({
    mutationFn: async () => api.put('/settings/org', value),
    onSuccess: () => {
      toast.success('Organization settings saved');
      setDraft(null);
      queryClient.invalidateQueries({ queryKey: ['org-settings'] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  if (!value) return null;
  const readOnly = user?.userType !== 'ADMIN';

  return (
    <Card>
      <CardHeader>
        <CardTitle>Organization</CardTitle>
        {readOnly && <CardDescription>Only administrators can change these.</CardDescription>}
      </CardHeader>
      <CardContent className="grid max-w-md gap-3">
        <div className="space-y-1.5">
          <Label>Organization name</Label>
          <Input disabled={readOnly} value={value.orgName} onChange={(e) => setDraft({ ...value, orgName: e.target.value })} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Currency</Label>
            <Input disabled={readOnly} value={value.currency} onChange={(e) => setDraft({ ...value, currency: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Warranty alert (days)</Label>
            <Input disabled={readOnly} type="number" value={value.warrantyAlertDays} onChange={(e) => setDraft({ ...value, warrantyAlertDays: Number(e.target.value) })} />
          </div>
        </div>
        {!readOnly && (
          <Button onClick={() => save.mutate()} disabled={!draft || save.isPending}>Save</Button>
        )}
      </CardContent>
    </Card>
  );
}
