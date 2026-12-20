import React, { useState } from 'react';
import { Lock, Mail, User } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { useAuth } from '../contexts/AuthContext';
import { useSiteConfig } from '../contexts/SiteConfigContext';

export function RegisterPage() {
  const { registerWithEmail, signInWithGoogle, profile, activeProfile } = useAuth();
  const { runtimeSettings, siteConfig } = useSiteConfig();
  const navigate = useNavigate();
  const locale = (activeProfile?.preferredLanguage || profile?.preferredLanguage || 'pt-BR').toLowerCase();
  const tx = (pt: string, en: string, es: string = pt) => locale.startsWith('en') ? en : locale.startsWith('es') ? es : pt;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError(tx('Informe seu nome completo.', 'Enter your full name.', 'Introduce tu nombre completo.'));
      return;
    }
    if (!email.includes('@')) {
      setError(tx('Informe um e-mail válido.', 'Enter a valid email address.', 'Introduce un correo electrónico válido.'));
      return;
    }
    if (password.length < 6) {
      setError(tx('A senha deve ter pelo menos 6 caracteres.', 'Password must be at least 6 characters.', 'La contraseña debe tener al menos 6 caracteres.'));
      return;
    }
    if (password !== confirmPassword) {
      setError(tx('As senhas digitadas não coincidem.', 'The passwords do not match.', 'Las contraseñas no coinciden.'));
      return;
    }
    if (!acceptedTerms) {
      setError(tx('Você precisa aceitar os Termos de Uso para criar sua conta.', 'You must accept the Terms of Use to create an account.', 'Debes aceptar los Términos de uso para crear una cuenta.'));
      return;
    }

    setLoading(true);
    try {
      await registerWithEmail(name.trim(), email.trim(), password);
      navigate('/');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed')) {
        setError(
          tx('Cadastro por e-mail/senha ainda não está habilitado no Firebase Console. Utilize "Cadastrar com Google" ou habilite o provedor E-mail/Senha.', 'Email/password registration is not enabled in Firebase Console. Use “Sign up with Google” or enable the Email/Password provider.', 'El registro con correo y contraseña no está habilitado en Firebase Console. Usa “Registrarse con Google” o habilita el proveedor Correo/Contraseña.')
        );
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleRegister = async () => {
    if (!acceptedTerms) {
      setError(tx('Aceite os Termos de Uso antes de continuar.', 'Accept the Terms of Use before continuing.', 'Acepta los Términos de uso antes de continuar.'));
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : tx('Erro ao registrar com Google.', 'Google sign-up failed.', 'Error al registrarse con Google.'));
    } finally {
      setLoading(false);
    }
  };

  if (!runtimeSettings.allowRegistration) {
    return (
      <div className="max-w-lg mx-auto py-12">
        <div className="ms-glass rounded-3xl p-8 text-center space-y-4">
          <Logo />
          <h1 className="font-display text-2xl font-extrabold text-white pt-2">
            {tx('Novos cadastros desabilitados', 'New registrations are disabled', 'Los nuevos registros están deshabilitados')}
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            {tx(`O administrador de ${siteConfig.siteName} desativou temporariamente o registro de novas contas. Caso já possua acesso, entre com suas credenciais.`, `The administrator of ${siteConfig.siteName} has temporarily disabled new account registration. If you already have access, sign in with your credentials.`, `El administrador de ${siteConfig.siteName} ha desactivado temporalmente el registro de nuevas cuentas. Si ya tienes acceso, inicia sesión con tus credenciales.`)}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <Link
              to="/login"
              className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white"
              style={{ backgroundColor: 'var(--ms-accent)' }}
            >
              {tx('Ir para Login', 'Go to Sign In', 'Ir a iniciar sesión')}
            </Link>
            <Link
              to="/"
              className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-white"
            >
              {tx('Voltar ao Início', 'Back to Home', 'Volver al inicio')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto py-4 sm:py-8">
      <div className="ms-glass rounded-3xl overflow-hidden grid grid-cols-1 md:grid-cols-2 items-stretch shadow-2xl">
        <div className="hidden md:block relative min-h-[520px]">
          <img
            src="/src/assets/images/poster_ocean_avatar_1794602723299.jpg"
            alt="MegaStream Cadastro"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050814] via-[#050814]/40 to-transparent" />
          <div className="relative z-10 p-8 h-full flex flex-col justify-end">
            <p className="font-display text-2xl font-bold text-white">
              {tx('Crie sua conta MegaStream', 'Create your MegaStream account', 'Crea tu cuenta de MegaStream')}
            </p>
            <p className="text-sm text-slate-300 mt-1">
              {tx('Sincronize seus favoritos e histórico em qualquer dispositivo.', 'Sync your favorites and watch history across devices.', 'Sincroniza tus favoritos y tu historial en cualquier dispositivo.')}
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-8 flex flex-col justify-center space-y-5">
          <div className="space-y-1.5">
            <Logo />
            <h1 className="font-display text-2xl font-extrabold text-white pt-2">
              {tx('Crie sua conta', 'Create your account', 'Crea tu cuenta')}
            </h1>
            <p className="text-sm text-slate-400">{tx('É rápido e seguro com Firebase', 'Fast and secure with Firebase', 'Rápido y seguro con Firebase')}</p>
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-xs sm:text-sm text-red-200">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label htmlFor="reg-name" className="block text-xs font-medium text-slate-300 mb-1">
                {tx('Nome completo', 'Full name', 'Nombre completo')}
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="reg-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={tx('Seu nome completo', 'Your full name', 'Tu nombre completo')}
                  required
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-black/40 border text-sm text-white"
                  style={{ borderColor: 'var(--ms-border)' }}
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-medium text-slate-300 mb-1">
                {tx('E-mail', 'Email', 'Correo electrónico')}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="reg-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  required
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-black/40 border text-sm text-white"
                  style={{ borderColor: 'var(--ms-border)' }}
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-pass" className="block text-xs font-medium text-slate-300 mb-1">
                {tx('Senha', 'Password', 'Contraseña')}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="reg-pass"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tx('Mínimo 6 caracteres', 'At least 6 characters', 'Mínimo 6 caracteres')}
                  required
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-black/40 border text-sm text-white"
                  style={{ borderColor: 'var(--ms-border)' }}
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-confirm" className="block text-xs font-medium text-slate-300 mb-1">
                {tx('Confirmar senha', 'Confirm password', 'Confirmar contraseña')}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="reg-confirm"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={tx('Repita sua senha', 'Re-enter your password', 'Repite tu contraseña')}
                  required
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-black/40 border text-sm text-white"
                  style={{ borderColor: 'var(--ms-border)' }}
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-0.5 rounded border-slate-600"
              />
              <span>
                {tx('Li e aceito os Termos de Uso e a Política de Privacidade do MegaStream.', 'I have read and accept the MegaStream Terms of Use and Privacy Policy.', 'He leído y acepto los Términos de uso y la Política de privacidad de MegaStream.')}
              </span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-xl text-sm font-semibold text-white ms-glow transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer"
              style={{ backgroundColor: 'var(--ms-accent)' }}
            >
              {loading ? tx('Cadastrando...', 'Creating account...', 'Creando cuenta...') : tx('Cadastrar', 'Create Account', 'Registrarse')}
            </button>
          </form>

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleRegister}
            className="w-full h-11 rounded-xl bg-white text-slate-900 text-sm font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
          >
            {tx('Cadastrar com Google', 'Sign up with Google', 'Registrarse con Google')}
          </button>

          <p className="text-center text-xs text-slate-400">
            {tx('Já possui conta?', 'Already have an account?', '¿Ya tienes una cuenta?')}{' '}
            <Link to="/login" className="text-sky-400 font-semibold hover:underline">
              {tx('Entrar agora', 'Sign in now', 'Inicia sesión ahora')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
