import { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { Mail, Lock, User as UserIcon, ArrowRight, ShieldCheck, KeyRound, ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useStore } from '../store/useStore';
import { YouAppOfficialLogo } from '../components/ui/YouAppOfficialLogo';
import { reclaimSafeLocalStorageSpace } from '../lib/tv/watchContinuityStore';

export default function Login({ social = false }: { social?: boolean } = {}) {
  const location = useLocation();
  const rawReturnTo = new URLSearchParams(location.search).get('returnTo');
  const safeReturnTo = rawReturnTo && rawReturnTo.startsWith('/') && !rawReturnTo.startsWith('//') ? rawReturnTo : null;
  const destination = social ? '/redes' : (safeReturnTo || '/perfil');
  const navigate = useNavigate();
  const { user } = useStore();

  const isRecoveryHash =
    typeof window !== 'undefined' &&
    (window.location.hash.includes('type=recovery') ||
      new URLSearchParams(window.location.search).get('type') === 'recovery' ||
      location.pathname === '/reset-password');

  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'reset'>(
    isRecoveryHash
      ? 'reset'
      : location.pathname === '/registro' || location.pathname === '/register'
        ? 'register'
        : location.pathname === '/forgot-password'
          ? 'forgot'
          : 'login'
  );

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const translateAuthError = (rawMsg?: string): string => {
    const m = String(rawMsg || '').toLowerCase();
    if (m.includes('user already registered') || m.includes('already been registered')) {
      return 'Ese correo ya tiene cuenta en YOUAPP. Tocá «Iniciar sesión» o «¿Olvidaste tu contraseña?».';
    }
    if (m.includes('invalid login credentials')) {
      return 'Correo o contraseña incorrectos. Verificá los datos o tocá «¿Olvidaste tu contraseña?».';
    }
    if (m.includes('email not confirmed')) {
      return 'Tu correo todavía no está confirmado. Revisá tu bandeja de entrada o spam.';
    }
    if (m.includes('invalid format') || m.includes('unable to validate email')) {
      return 'El formato del correo no es válido. Revisá que no tenga espacios ni errores.';
    }
    if (m.includes('rate limit') || m.includes('too many requests')) {
      return 'Demasiados intentos seguidos. Esperá 1 minuto y volvé a intentar.';
    }
    if (m.includes('password should be at least')) {
      return 'La contraseña debe tener al menos 6 caracteres.';
    }
    return rawMsg || 'Error en la autenticación. Probá de nuevo.';
  };

  useEffect(() => {
    if (location.pathname === '/registro' || location.pathname === '/register') {
      setMode('register');
    } else if (location.pathname === '/reset-password') {
      setMode('reset');
    } else if (location.pathname === '/forgot-password') {
      setMode('forgot');
    } else if (location.pathname === '/login') {
      if (mode === 'register') setMode('login');
    }
  }, [location.pathname]);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setMode('reset');
        setError(null);
        setSuccess('Ingresá tu nueva contraseña para recuperar el acceso.');
      }
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  const isLogoutParam =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('logout') === '1';
  const [logoutCleared, setLogoutCleared] = useState(!isLogoutParam);

  useEffect(() => {
    if (!isLogoutParam) return;
    let alive = true;
    void (async () => {
      try {
        await useStore.getState().signOut();
      } catch {
        // noop
      }
      if (alive) setLogoutCleared(true);
    })();
    return () => {
      alive = false;
    };
  }, [isLogoutParam]);

  useEffect(() => {
    if (!social && mode !== 'reset' && logoutCleared && !isLogoutParam && user && user.email) {
      navigate(destination);
    }
  }, [user, navigate, destination, social, mode, logoutCleared, isLogoutParam]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();

    if (mode === 'reset') {
      if (!password || password.length < 6) {
        setError('La nueva contraseña debe tener al menos 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Las contraseñas no coinciden.');
        return;
      }
      try {
        setLoading(true);
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setSuccess('¡Contraseña actualizada! Entrando a tu cuenta...');
        setTimeout(() => navigate(destination), 900);
      } catch (err: any) {
        setError(translateAuthError(err?.message));
      } finally {
        setLoading(false);
      }
      return;
    }

    // Validation
    if (!cleanEmail) {
      setError('Por favor, ingresá tu correo electrónico.');
      return;
    }

    if (mode === 'forgot') {
      try {
        setLoading(true);
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: `${window.location.origin}/login?type=recovery`
        });
        if (error) throw error;
        setSuccess('Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.');
      } catch (err: any) {
        setError(translateAuthError(err?.message));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!password) {
      setError('Por favor, ingresá tu contraseña.');
      return;
    }

    if (mode === 'register') {
      if (password !== confirmPassword) {
        setError('Las contraseñas no coinciden.');
        return;
      }
      if (password.length < 6) {
        setError('La contraseña debe tener al menos 6 caracteres.');
        return;
      }
    }

    try {
      setLoading(true);
      // Liberar solo cachés descartables antes de escribir la sesión en móviles con localStorage al límite
      reclaimSafeLocalStorageSpace(false);

      if (mode === 'login') {
        let loginRes = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (loginRes.error && /quota|setItem|storage/i.test(loginRes.error.message || '')) {
          reclaimSafeLocalStorageSpace(true);
          loginRes = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        }
        if (loginRes.error) throw loginRes.error;
        if (loginRes.data?.user) {
          navigate(destination);
        }
      } else if (mode === 'register') {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/login`,
            data: {
              full_name: cleanName || cleanEmail.split('@')[0]
            }
          }
        });
        if (error) throw error;
        
        if (data?.session) {
          setSuccess('¡Cuenta creada e iniciada exitosamente! Redirigiendo...');
          setTimeout(() => navigate(destination), 1000);
        } else {
          setSuccess('Si hace falta confirmar tu correo, revisá tu bandeja antes de iniciar sesión.');
          setTimeout(() => setMode('login'), 2500);
        }
      }
    } catch (err: any) {
      if (mode === 'login' && /quota|setItem|storage/i.test(err?.message || '')) {
        try {
          reclaimSafeLocalStorageSpace(true);
          const retry = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
          if (!retry.error && retry.data?.user) {
            navigate(destination);
            return;
          }
          if (retry.error) throw retry.error;
        } catch (retryErr: any) {
          setError(translateAuthError(retryErr?.message));
          return;
        }
      }
      setError(translateAuthError(err?.message));
    } finally {
      setLoading(false);
    }
  };

  const isAndroidApk =
    typeof window !== 'undefined' && Boolean((window as any).YouAppAndroidPiP);

  const handleGoogleLogin = async () => {
    setError(null);
    setSuccess(null);
    if (isAndroidApk) {
      setError(
        'En la app Android ingresá con tu correo y contraseña arriba para que la sesión quede guardada en la app. Si antes entrabas con Google, tocá «¿Olvidaste tu contraseña?» una sola vez para crear tu clave.'
      );
      return;
    }
    let releaseTimer: number | null = null;
    try {
      setLoading(true);
      reclaimSafeLocalStorageSpace(false);
      // Timeout anti-tildado: si el usuario vuelve atrás o el navegador cancela la redirección, libera el botón
      releaseTimer = window.setTimeout(() => {
        setLoading(false);
      }, 8000);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}${destination}`
        }
      });
      if (error) throw error;
    } catch (err: any) {
      if (releaseTimer) window.clearTimeout(releaseTimer);
      setError(translateAuthError(err?.message));
      setLoading(false);
    }
  };

  const handleMagicLinkLogin = async () => {
    const cleanEmail = email.trim().toLowerCase();
    setError(null);
    setSuccess(null);
    if (!cleanEmail) {
      setError('Escribí tu correo arriba y tocá de nuevo para recibir el enlace mágico.');
      return;
    }
    try {
      setLoading(true);
      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: {
          emailRedirectTo: `${window.location.origin}${destination}`
        }
      });
      if (error) throw error;
      setSuccess('¡Listo! Te enviamos un enlace directo a tu correo. Abrilo desde el celular para entrar en 1 toque.');
    } catch (err: any) {
      setError(translateAuthError(err?.message));
    } finally {
      setLoading(false);
    }
  };

  const switchTo = (targetMode: 'login' | 'register' | 'forgot' | 'reset') => {
    setMode(targetMode);
    setError(null);
    setSuccess(null);
    setPassword('');
    setConfirmPassword('');
  };

  return (
    <div className="auth-layout">
      <div className="auth-background">
        <div className="glow-orb orb-1"></div>
        <div className="glow-orb orb-2"></div>
      </div>

      <div className="auth-container">
        <div className="auth-card glass-panel">
          
          <div className="brand-header">
            <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'center' }}>
              <YouAppOfficialLogo theme="dark" />
            </div>
            <p className="subtitle">
              {mode === 'login' && (social ? 'Entrá a tu cuenta y continuá con tus redes' : 'Iniciá sesión en tu espacio YOUAPP')}
              {mode === 'register' && (social ? 'Creá tu cuenta YOUAPP con correo y contraseña' : 'Creá tu cuenta gratis y guardá tus señales')}
              {mode === 'forgot' && 'Recuperación de contraseña segura'}
              {mode === 'reset' && 'Elegí tu nueva contraseña para entrar'}
            </p>
          </div>

          {error && (
            <div className="alert error-alert">
              <ShieldCheck size={18} />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="alert success-alert">
              <ShieldCheck size={18} />
              <span>{success}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="auth-form">
            
            <div className={`form-fields ${mode}-mode`}>
              
              {mode === 'register' && (
                <div className="input-wrapper">
                  <UserIcon size={20} className="input-icon" />
                  <input 
                    type="text" 
                    placeholder="Nombre completo" 
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="premium-input"
                  />
                </div>
              )}

              {mode !== 'reset' && (
                <div className="input-wrapper">
                  <Mail size={20} className="input-icon" />
                  <input 
                    id="auth-email"
                    type="email" 
                    name="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    inputMode="email"
                    placeholder="Correo electrónico" 
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="premium-input"
                    required
                  />
                </div>
              )}
              
              {mode !== 'forgot' && (
                <div className="input-wrapper">
                  <Lock size={20} className="input-icon" />
                  <input 
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    placeholder={
                      mode === 'reset'
                        ? 'Nueva contraseña (mín. 6 caracteres)'
                        : mode === 'register'
                          ? 'Contraseña (mín. 6 caracteres)'
                          : 'Contraseña'
                    }
                    minLength={mode === 'login' ? undefined : 6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="premium-input"
                    style={{ paddingRight: '44px' }}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    style={{
                      position: 'absolute',
                      right: 12,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'transparent',
                      border: 'none',
                      color: 'rgba(226, 232, 240, 0.72)',
                      cursor: 'pointer',
                      padding: 4,
                      display: 'inline-flex',
                      alignItems: 'center'
                    }}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              )}

              {(mode === 'register' || mode === 'reset') && (
                <>
                  <div className="input-wrapper">
                    <Lock size={20} className="input-icon" />
                    <input
                      id="auth-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      name="confirmPassword"
                      autoComplete="new-password"
                      placeholder="Confirmar contraseña"
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="premium-input"
                      required
                    />
                  </div>
                  {(password.length > 0 && password.length < 6) && (
                    <p style={{ margin: '-4px 4px 0', fontSize: '12px', color: '#fbbf24' }}>
                      La contraseña debe tener al menos 6 caracteres.
                    </p>
                  )}
                  {(confirmPassword.length > 0 && password !== confirmPassword) && (
                    <p style={{ margin: '-4px 4px 0', fontSize: '12px', color: '#f87171' }}>
                      Las contraseñas no coinciden.
                    </p>
                  )}
                </>
              )}

            </div>

            {mode === 'login' && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '-8px' }}>
                <button
                  type="button"
                  onClick={() => switchTo('forgot')}
                  className="toggle-btn"
                  style={{ fontSize: '13px', opacity: 0.8 }}
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
            )}

            <button type="submit" className="submit-btn" disabled={loading}>
              <span className="btn-text">
                {loading ? 'Procesando...' : (
                  mode === 'login' ? 'Iniciar Sesión' :
                  mode === 'register' ? 'Registrarme' :
                  mode === 'reset' ? 'Guardar nueva contraseña' :
                  'Enviar Enlace de Recuperación'
                )}
              </span>
              {!loading && (mode === 'forgot' ? <KeyRound size={18} className="btn-icon" /> : <ArrowRight size={20} className="btn-icon" />)}
            </button>

            {(mode === 'login' || mode === 'register') && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleGoogleLogin()}
                style={{
                  width: '100%',
                  marginTop: 10,
                  padding: '11px 14px',
                  borderRadius: 12,
                  border: '1px solid rgba(255, 255, 255, 0.22)',
                  background: '#ffffff',
                  color: '#0f172a',
                  fontSize: '13.5px',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 10,
                  cursor: loading ? 'wait' : 'pointer',
                  boxShadow: '0 4px 14px rgba(0, 0, 0, 0.22)'
                }}
              >
                <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"/>
                  <path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"/>
                  <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"/>
                  <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"/>
                </svg>
                <span>{mode === 'register' ? 'Registrarse con Google' : 'Continuar con Google'}</span>
              </button>
            )}

            {mode === 'login' && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleMagicLinkLogin()}
                style={{
                  width: '100%',
                  marginTop: 8,
                  padding: '11px 14px',
                  borderRadius: 12,
                  border: '1px solid rgba(96, 165, 250, 0.4)',
                  background: 'rgba(59, 130, 246, 0.14)',
                  color: '#dbeafe',
                  fontSize: '13px',
                  fontWeight: 650,
                  cursor: loading ? 'wait' : 'pointer'
                }}
              >
                ✉️ Entrar con enlace a mi correo (sin contraseña)
              </button>
            )}

            {mode !== 'forgot' && (
              <p
                style={{
                  margin: '4px 0 0',
                  fontSize: '11.5px',
                  lineHeight: 1.45,
                  textAlign: 'center',
                  color: 'rgba(226, 232, 240, 0.72)'
                }}
              >
                Al {mode === 'register' ? 'registrarte' : 'continuar'}, aceptás los{' '}
                <a
                  href="/terms.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#60a5fa', textDecoration: 'underline' }}
                >
                  Términos de Servicio
                </a>{' '}
                y la{' '}
                <a
                  href="/privacy.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#60a5fa', textDecoration: 'underline' }}
                >
                  Política de Privacidad
                </a>
                .
              </p>
            )}
          </form>

          <div className="auth-footer">
            {mode === 'login' && (
              <>
                <p>¿No tenés cuenta?</p>
                <button type="button" onClick={() => switchTo('register')} className="toggle-btn">
                  Crear cuenta gratis
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => navigate('/')}
              className="toggle-btn"
              style={{ marginTop: 10, opacity: 0.72, fontSize: '12.5px' }}
            >
              ← Volver al inicio
            </button>

            {mode === 'register' && (
              <>
                <p>¿Ya tenés cuenta?</p>
                <button type="button" onClick={() => switchTo('login')} className="toggle-btn">
                  Inicia sesión aquí
                </button>
              </>
            )}

            {mode === 'forgot' && (
              <button 
                type="button" 
                onClick={() => switchTo('login')} 
                className="toggle-btn"
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                <ArrowLeft size={16} /> Volver a Iniciar Sesión
              </button>
            )}
          </div>

        </div>
      </div>

      <style>{`
        .auth-layout {
          min-height: 100vh;
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          background-color: #0f111a;
          position: relative;
          overflow: hidden;
          font-family: 'Inter', system-ui, sans-serif;
        }

        .auth-background {
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          z-index: 0;
          pointer-events: none;
        }

        .glow-orb {
          position: absolute;
          border-radius: 50%;
          filter: blur(80px);
          opacity: 0.5;
        }

        .orb-1 {
          width: 400px;
          height: 400px;
          background: #7928ca;
          top: -100px;
          left: -100px;
          animation: float 10s ease-in-out infinite alternate;
        }

        .orb-2 {
          width: 500px;
          height: 500px;
          background: #ff0080;
          bottom: -200px;
          right: -100px;
          animation: float 12s ease-in-out infinite alternate-reverse;
        }

        @keyframes float {
          0% { transform: translate(0, 0); }
          100% { transform: translate(50px, 50px); }
        }

        .auth-container {
          position: relative;
          z-index: 1;
          width: 100%;
          max-width: 440px;
          padding: 20px;
        }

        .glass-panel {
          background: rgba(255, 255, 255, 0.03);
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
          border: 1px solid rgba(255, 255, 255, 0.05);
          border-radius: 24px;
          box-shadow: 0 30px 60px rgba(0, 0, 0, 0.4);
          padding: 40px;
        }

        .brand-header {
          text-align: center;
          margin-bottom: 32px;
        }

        .logo-container {
          width: 64px;
          height: 64px;
          margin: 0 auto 16px;
          background: linear-gradient(135deg, #7928ca, #ff0080);
          border-radius: 16px;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 10px 20px rgba(121, 40, 202, 0.3);
        }

        .logo-icon {
          color: white;
        }

        .brand-header h1 {
          font-size: 24px;
          font-weight: 800;
          letter-spacing: 2px;
          color: #ffffff;
          margin: 0 0 8px 0;
        }

        .subtitle {
          color: #8b949e;
          font-size: 15px;
          margin: 0;
        }

        .alert {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 14px 16px;
          border-radius: 12px;
          margin-bottom: 24px;
          font-size: 14px;
          font-weight: 500;
          animation: slideDown 0.3s ease-out forwards;
        }

        @keyframes slideDown {
          from { opacity: 0; transform: translateY(-10px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .error-alert {
          background: rgba(255, 59, 48, 0.1);
          color: #ff453a;
          border: 1px solid rgba(255, 59, 48, 0.2);
        }

        .success-alert {
          background: rgba(52, 199, 89, 0.1);
          color: #30d158;
          border: 1px solid rgba(52, 199, 89, 0.2);
        }

        .auth-form {
          display: flex;
          flex-direction: column;
          gap: 24px;
        }

        .form-fields {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .input-wrapper {
          position: relative;
          display: flex;
          align-items: center;
        }

        .input-icon {
          position: absolute;
          left: 16px;
          color: #8b949e;
          transition: color 0.3s ease;
        }

        .premium-input {
          width: 100%;
          padding: 16px 16px 16px 48px;
          background: rgba(0, 0, 0, 0.2);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 14px;
          color: #ffffff;
          font-size: 15px;
          transition: all 0.3s ease;
        }

        .premium-input::placeholder {
          color: #8b949e;
        }

        .premium-input:focus {
          outline: none;
          background: rgba(0, 0, 0, 0.3);
          border-color: #ff0080;
          box-shadow: 0 0 0 4px rgba(255, 0, 128, 0.1);
        }

        .premium-input:focus + .input-icon {
          color: #ff0080;
        }

        .submit-btn {
          width: 100%;
          padding: 16px;
          border-radius: 14px;
          border: none;
          background: linear-gradient(135deg, #7928ca, #ff0080);
          color: white;
          font-size: 16px;
          font-weight: 600;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          cursor: pointer;
          transition: all 0.3s ease;
          position: relative;
          overflow: hidden;
        }

        .submit-btn::before {
          content: '';
          position: absolute;
          top: 0; left: 0; width: 100%; height: 100%;
          background: linear-gradient(135deg, #ff0080, #7928ca);
          opacity: 0;
          transition: opacity 0.3s ease;
          z-index: 1;
        }

        .submit-btn:hover::before {
          opacity: 1;
        }

        .submit-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
          transform: none;
        }

        .btn-text, .btn-icon {
          position: relative;
          z-index: 2;
        }

        .submit-btn:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 10px 20px rgba(255, 0, 128, 0.3);
        }

        .auth-footer {
          margin-top: 32px;
          text-align: center;
          display: flex;
          flex-direction: column;
          gap: 8px;
          color: #8b949e;
          font-size: 14px;
        }

        .toggle-btn {
          background: none;
          border: none;
          color: #ffffff;
          font-weight: 600;
          font-size: 14px;
          cursor: pointer;
          transition: color 0.2s ease;
          text-decoration: underline;
          text-decoration-color: rgba(255,255,255,0.2);
          text-underline-offset: 4px;
        }

        .toggle-btn:hover {
          color: #ff0080;
          text-decoration-color: #ff0080;
        }
      `}</style>
    </div>
  );
}
