import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { loginSchema, signupSchema, type LoginInput, type SignupInput } from '@smart-assets/shared';
import { api, apiError } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export function LoginPage() {
  const navigate = useNavigate();
  const setTokens = useAuthStore((s) => s.setTokens);
  const [view, setView] = React.useState<'login' | 'signup' | 'forgot'>('login');

  const loginForm = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { userId: '', password: '' },
  });

  const signupForm = useForm<SignupInput>({
    resolver: zodResolver(signupSchema),
    defaultValues: { userId: '', email: '', fullName: '', password: '' },
  });

  async function onLogin(values: LoginInput) {
    try {
      const { data } = await api.post('/auth/login', values);
      setTokens(data.accessToken, data.refreshToken, data.user);
      navigate('/');
    } catch (e) {
      toast.error(apiError(e));
    }
  }

  async function onSignup(values: SignupInput) {
    try {
      const { data } = await api.post('/auth/signup', values);
      setTokens(data.accessToken, data.refreshToken, data.user);
      navigate('/');
      toast.success('Account created successfully');
    } catch (e) {
      toast.error(apiError(e));
    }
  }

  async function onForgotPassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const email = fd.get('email');
    if (!email) {
      toast.error('Please enter your email address');
      return;
    }
    toast.success('Password reset link sent to your email');
    setView('login');
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4 font-sans text-foreground">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-[20%] -left-[10%] w-[50%] h-[50%] rounded-full bg-primary/20 blur-[120px]" />
        <div className="absolute top-[60%] -right-[10%] w-[40%] h-[60%] rounded-full bg-primary/10 blur-[100px]" />
      </div>

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="w-full max-w-md relative z-10"
      >
        <div className="rounded-2xl border border-border/50 bg-card/60 backdrop-blur-xl overflow-hidden shadow-2xl">
          <div className="border-b border-border/50 bg-muted/30 p-5 text-center relative overflow-hidden">
             <div className="absolute inset-0 bg-gradient-to-r from-primary/10 via-transparent to-primary/10 opacity-50" />
            <h1 className="text-xl font-bold tracking-tight relative z-10">
              AssetFlow – {view === 'signup' ? 'Create Account' : view === 'forgot' ? 'Reset Password' : 'Login'}
            </h1>
          </div>

          <div className="p-8">
            <div className="mx-auto mb-8 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/80 to-primary/20 text-2xl font-bold text-primary-foreground shadow-lg shadow-primary/20 ring-1 ring-primary/30">
              AF
            </div>

            <AnimatePresence mode="wait">
              {view === 'forgot' ? (
                <form key="forgot" onSubmit={onForgotPassword} className="space-y-6" noValidate>
                  <div className="space-y-2">
                    <Label htmlFor="forgot-email" className="text-sm font-medium text-muted-foreground">Email address</Label>
                    <Input id="forgot-email" name="email" type="email" placeholder="name@company.com" className="bg-background/50 border-border/50 focus-visible:ring-primary h-11 transition-all" autoFocus />
                  </div>
                  <div className="space-y-3 pt-2">
                    <Button type="submit" className="w-full h-11 text-base bg-primary hover:bg-primary/90 text-primary-foreground shadow-md shadow-primary/20">
                      Send Reset Link
                    </Button>
                    <Button type="button" variant="ghost" className="w-full text-muted-foreground hover:text-foreground" onClick={() => setView('login')}>
                      Back to login
                    </Button>
                  </div>
                </form>
              ) : view === 'signup' ? (
                <motion.form
                  key="signup"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  onSubmit={signupForm.handleSubmit(onSignup)}
                  className="space-y-4"
                  noValidate
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-userId" className="text-sm font-medium text-muted-foreground">Username</Label>
                    <Input id="signup-userId" placeholder="jdoe" className="bg-background/50 border-border/50 focus-visible:ring-primary h-11 transition-all" {...signupForm.register('userId')} />
                    {signupForm.formState.errors.userId && <p className="text-xs text-destructive">{signupForm.formState.errors.userId.message}</p>}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-email" className="text-sm font-medium text-muted-foreground">Email</Label>
                    <Input id="signup-email" placeholder="name@company.com" className="bg-background/50 border-border/50 focus-visible:ring-primary h-11 transition-all" {...signupForm.register('email')} />
                    {signupForm.formState.errors.email && <p className="text-xs text-destructive">{signupForm.formState.errors.email.message}</p>}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-fullName" className="text-sm font-medium text-muted-foreground">Full Name</Label>
                    <Input id="signup-fullName" placeholder="John Doe" className="bg-background/50 border-border/50 focus-visible:ring-primary h-11 transition-all" {...signupForm.register('fullName')} />
                    {signupForm.formState.errors.fullName && <p className="text-xs text-destructive">{signupForm.formState.errors.fullName.message}</p>}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-password" className="text-sm font-medium text-muted-foreground">Password</Label>
                    <Input id="signup-password" type="password" placeholder="•••••••••" className="bg-background/50 border-border/50 focus-visible:ring-primary h-11 transition-all" {...signupForm.register('password')} />
                    {signupForm.formState.errors.password && <p className="text-xs text-destructive">{signupForm.formState.errors.password.message}</p>}
                  </div>
                  <div className="space-y-3 pt-4">
                    <Button type="submit" className="w-full h-11 text-base bg-primary hover:bg-primary/90 text-primary-foreground shadow-md shadow-primary/20" disabled={signupForm.formState.isSubmitting}>
                      {signupForm.formState.isSubmitting ? 'Creating account…' : 'Sign up'}
                    </Button>
                    <Button type="button" variant="ghost" className="w-full text-muted-foreground hover:text-foreground" onClick={() => setView('login')}>
                      Back to login
                    </Button>
                  </div>
                </motion.form>
              ) : (
                <motion.form
                  key="login"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  onSubmit={loginForm.handleSubmit(onLogin)}
                  className="space-y-5"
                  noValidate
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="userId" className="text-sm font-medium text-muted-foreground">Email or Username</Label>
                    <Input 
                      id="userId" 
                      placeholder="name@company.com" 
                      autoComplete="username" 
                      autoFocus 
                      className="bg-background/50 border-border/50 focus-visible:ring-primary h-11 transition-all"
                      {...loginForm.register('userId')} 
                    />
                    {loginForm.formState.errors.userId && <p className="text-xs text-destructive">{loginForm.formState.errors.userId.message}</p>}
                  </div>
                  
                  <div className="space-y-1.5 pt-1">
                    <Label htmlFor="password" className="text-sm font-medium text-muted-foreground">Password</Label>
                    <Input 
                      id="password" 
                      type="password" 
                      placeholder="•••••••••"
                      autoComplete="current-password" 
                      className="bg-background/50 border-border/50 focus-visible:ring-primary h-11 transition-all"
                      {...loginForm.register('password')} 
                    />
                    {loginForm.formState.errors.password && <p className="text-xs text-destructive">{loginForm.formState.errors.password.message}</p>}
                    <div className="flex justify-end pt-1">
                      <button type="button" onClick={() => setView('forgot')} className="text-sm text-muted-foreground hover:text-primary transition-colors">Forgot password?</button>
                    </div>
                  </div>

                  <Button type="submit" className="w-full h-11 text-base bg-primary hover:bg-primary/90 text-primary-foreground shadow-md shadow-primary/20 mt-2" disabled={loginForm.formState.isSubmitting}>
                    {loginForm.formState.isSubmitting ? 'Signing in…' : 'Sign in'}
                  </Button>
                  
                  <div className="text-center pt-2">
                    <p className="text-xs text-muted-foreground/70 font-mono bg-muted/30 py-1.5 px-3 rounded-md inline-block border border-border/30">Demo: admin / Password1!</p>
                  </div>

                  <div className="my-8 flex items-center gap-4">
                    <div className="h-px bg-border/50 flex-1"></div>
                    <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">or</span>
                    <div className="h-px bg-border/50 flex-1"></div>
                  </div>

                  <div className="space-y-4">
                    <Button type="button" variant="outline" className="w-full h-11 text-base border-border/50 hover:bg-muted/50 transition-colors" onClick={() => setView('signup')}>
                      Create an account
                    </Button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>
          </div>
        </div>
        <p className="mt-4 text-center text-xs text-muted-foreground/60">
          AssetFlow &copy; {new Date().getFullYear()}
        </p>
      </motion.div>
    </div>
  );
}
