import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  Sparkles,
  X,
  AlertCircle,
  ShieldCheck,
  Cloud,
  Smartphone,
} from 'lucide-react';
import { SAMI_LOGO_DATA_URL } from '../constants/logo';

interface AuthModalProps {
  isOpen: boolean;
  onClose?: () => void;
  canDismiss?: boolean;
  requiredMessage?: string;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  canDismiss = true,
  requiredMessage,
}) => {
  const { loginWithGoogle } = useAuth();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      setLoading(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await loginWithGoogle();
      onClose?.();
    } catch (err: any) {
      console.error('Google auth error:', err);
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        // User simply closed the Google window
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg(
          'Tu navegador bloqueó la ventana de Google. Permite las ventanas emergentes e intenta de nuevo.'
        );
      } else {
        setErrorMsg(
          'No se pudo iniciar sesión con Google. Verifica tu conexión o permite las ventanas emergentes e intenta de nuevo.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl border border-neutral-200/80 p-6 sm:p-7 max-w-md w-full shadow-2xl space-y-5 relative max-h-[92vh] overflow-y-auto">
        {canDismiss && onClose && (
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-full transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        {/* Top Brand Header */}
        <div className="text-center space-y-2.5 pt-1">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-white border border-sky-100/90 p-1.5 mx-auto shadow-xl shadow-sky-100 flex items-center justify-center overflow-hidden">
            <img
              src={SAMI_LOGO_DATA_URL}
              alt="Sami Logo Oficial"
              className="w-full h-full object-contain"
            />
          </div>
          <h3 className="text-xl sm:text-2xl font-extrabold text-neutral-900 tracking-tight font-sans">
            Accede a Sami con Google
          </h3>
          <p className="text-xs sm:text-sm text-neutral-500 max-w-xs mx-auto leading-relaxed">
            Inicia sesión o regístrate en un solo toque. Tus finanzas se guardarán permanentemente en la nube.
          </p>
        </div>

        {/* Required Registration Notice Banner */}
        {requiredMessage && (
          <div className="p-3 bg-indigo-50 border border-indigo-200/80 rounded-2xl flex items-start gap-2.5 text-xs text-indigo-900 font-semibold shadow-2xs">
            <Sparkles className="w-4 h-4 shrink-0 text-indigo-600 mt-0.5" />
            <p className="leading-snug">{requiredMessage}</p>
          </div>
        )}

        {/* Clean Error Alert */}
        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200/80 rounded-2xl flex items-start gap-2.5 text-xs text-rose-700 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
            <span className="leading-snug">{errorMsg}</span>
          </div>
        )}

        {/* Single Google Sign-In / Register Button */}
        <div className="space-y-3 pt-1">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full py-3.5 px-4 bg-white hover:bg-neutral-50 border-2 border-indigo-200 hover:border-indigo-500 text-neutral-900 text-sm font-bold rounded-2xl transition-all shadow-sm hover:shadow-md flex items-center justify-center gap-3 cursor-pointer active:scale-98 disabled:opacity-60"
          >
            {loading ? (
              <span className="w-5 h-5 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
            ) : (
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
            )}
            <span>{loading ? 'Conectando con Google...' : 'Continuar con Google'}</span>
          </button>

          {/* Benefits list */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 space-y-2 text-[11px] text-slate-600">
            <div className="flex items-center gap-2">
              <Cloud className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>Tus datos no se borran aunque limpies el caché del celular.</span>
            </div>
            <div className="flex items-center gap-2">
              <Smartphone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Sincronización automática en tiempo real entre celular y PC.</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span>Acceso seguro sin tener que recordar contraseñas.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
