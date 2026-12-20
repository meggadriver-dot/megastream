import React, { useState } from 'react';
import { Lock, Mail } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { useAuth } from '../contexts/AuthContext';

export function LoginPage() {
  const { signInWithGoogle, signInWithEmail, resetPassword, profile, activeProfile } = useAuth();
  const navigate = useNavigate();
  const locale = (activeProfile?.preferredLanguage || profile?.preferredLanguage || 'pt-BR').toLowerCase();
  const tx = (pt: string, en: string, es: string = pt) => locale.startsWith('en') ? en : locale.startsWith('es') ? es : pt;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!email.trim() || !password) {
      setError(tx('Informe seu e-mail e senha para entrar.', 'Enter your email and password to sign in.', 'Introduce tu correo y contraseña para iniciar sesión.'));
      return;
    }
    setLoading(true);
    try {
      await signInWithEmail(email.trim(), password);
      if (rememberMe) {
        localStorage.setItem('megastream_last_email', email.trim());
      }
      navigate('/');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed')) {
        setError(
          tx('Login por e-mail/senha ainda não está habilitado no Firebase Console deste projeto. Use "Entrar com Google" ou habilite o provedor E-mail/Senha em Authentication > Sign-in method.', 'Email/password sign-in is not enabled in this project’s Firebase Console. Use “Sign in with Google” or enable the Email/Password provider under Authentication > Sign-in method.', 'El inicio de sesión con correo y contraseña no está habilitado en Firebase Console. Usa “Iniciar sesión con Google” o habilita el proveedor Correo/Contraseña en Authentication > Sign-in method.')
        );
      } else {
        setError(tx('Não foi possível entrar. Verifique e-mail e senha {tx('ou entre com', 'or sign in with', 'o inicia sesión con')} Google.', 'Could not sign in. Check your email and password or use Google.', 'No se pudo iniciar sesión. Comprueba tu correo y contraseña o usa Google.'));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
      navigate('/');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : tx('Erro ao autenticar com o Google.', 'Google authentication failed.', 'Error al autenticar con Google.')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setError(null);
    setInfo(null);
    if (!email.trim()) {
      setError(tx('Digite seu e-mail acima para receber o link de recuperação de senha.', 'Enter your email above to receive a password reset link.', 'Introduce tu correo arriba para recibir un enlace de recuperación de contraseña.'));
      return;
    }
    try {
      await resetPassword(email.trim());
      setInfo(tx('E-mail de redefinição de senha enviado. Verifique sua caixa de entrada.', 'Password reset email sent. Check your inbox.', 'Correo de restablecimiento enviado. Revisa tu bandeja de entrada.'));
    } catch {
      setError(tx('Não foi possível enviar o e-mail de recuperação neste momento.', 'Could not send the recovery email right now.', 'No se pudo enviar el correo de recuperación en este momento.'));
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-4 sm:py-8">
      <div className="ms-glass rounded-3xl overflow-hidden grid grid-cols-1 md:grid-cols-2 items-stretch shadow-2xl">
        <div className="hidden md:block relative min-h-[480px]">
          <img
            src="/src/assets/images/poster_cyber_noir_batman_1794602723138.jpg"
            alt="MegaStream Cinema"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050814] via-[#050814]/40 to-transparent" />
          <div className="relative z-10 p-8 h-full flex flex-col justify-end">
            <p className="font-display text-2xl font-bold text-white">
              {tx('Entretenimento sem limites', 'Entertainment without limits', 'Entretenimiento sin límites')}
            </p>
            <p className="text-sm text-slate-300 mt-1">
              {tx('Acesse sua lista, continue de onde parou e receba recomendações inteligentes.', 'Access your list, pick up where you left off, and get smart recommendations.', 'Accede a tu lista, continúa donde lo dejaste y recibe recomendaciones inteligentes.')}
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-8 flex flex-col justify-center space-y-6">
          <div className="space-y-2">
            <Logo />
            <h1 className="font-display text-2xl font-extrabold text-white pt-2">
              {tx('Bem-vindo de volta!', 'Welcome back!', '¡Bienvenido de nuevo!')}
            </h1>
            <p className="text-sm text-slate-400">{tx('Entre na sua conta para continuar', 'Sign in to continue', 'Inicia sesión para continuar')}</p>
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-xs sm:text-sm text-red-200">
              {error}
            </div>
          )}

          {info && (
            <div role="status" className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs sm:text-sm text-emerald-200">
              {info}
            </div>
          )}

          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                {tx('E-mail', 'Email', 'Correo electrónico')}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                  required
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-black/40 border text-sm text-white placeholder:text-slate-500"
                  style={{ borderColor: 'var(--ms-border)' }}
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                {tx('Senha', 'Password', 'Contraseña')}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-black/40 border text-sm text-white placeholder:text-slate-500"
                  style={{ borderColor: 'var(--ms-border)' }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-slate-600"
                />
                {tx('Lembrar-me', 'Remember me', 'Recordarme')}
              </label>
              <button
                type="button"
                onClick={handleForgotPassword}
                className="text-sky-400 hover:text-sky-300 cursor-pointer"
              >
                {tx('Esqueci minha senha', 'Forgot password?', 'Olvidé mi contraseña')}
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-xl text-sm font-semibold text-white ms-glow transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer"
              style={{ backgroundColor: 'var(--ms-accent)' }}
            >
              {loading ? tx('Entrando...', 'Signing in...', 'Iniciando sesión...') : tx('Entrar', 'Sign In', 'Iniciar sesión')}
            </button>
          </form>

          <div className="relative flex items-center justify-center text-xs text-slate-500">
            <span className="px-3 bg-[#0a1228]">ou entre com</span>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleLogin}
            className="w-full h-11 rounded-xl bg-white text-slate-900 text-sm font-semibold flex items-center justify-center gap-2.5 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
              <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
            </svg>
            {tx('Entrar com Google', 'Sign in with Google', 'Iniciar sesión con Google')}
          </button>

          <p className="text-center text-xs text-slate-400">
            {tx('Ainda não tem conta?', 'Don’t have an account?', '¿Aún no tienes cuenta?')}{' '}
            <Link to="/register" className="text-sky-400 font-semibold hover:underline">
              {tx('Cadastre-se gratuitamente', 'Create a free account', 'Regístrate gratis')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
