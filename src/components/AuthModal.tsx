import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { firebaseOAuthClientId } from '../services/firebase';
import { loadGoogleIdentityServices } from '../services/googleIdentity';
import {
  Sparkles,
  X,
  AlertCircle,
  ShieldCheck,
  Cloud,
  Smartphone,
  ExternalLink,
  ArrowRight,
} from 'lucide-react';
import { SAMI_LOGO_DATA_URL } from '../constants/logo';

interface AuthModalProps {
  isOpen: boolean;
  onClose?: () => void;
  canDismiss?: boolean;
  requiredMessage?: string;
}

function formatGoogleAuthError(err: any): { title: string; detail?: string } | null {
  const code = String(err?.code || '');
  const rawMessage = String(err?.message || '');
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return null;
  }

  if (code === 'auth/redirect-blocked-by-browser') {
    return {
      title:
        'Tu navegador bloqueó las cookies de retorno automático (muy común en Safari de iPhone). Permite las ventanas emergentes en los ajustes del navegador o abre Sami en Chrome y toca "Continuar con Google".',
      detail: code,
    };
  }

  if (code === 'auth/popup-blocked') {
    return {
      title:
        'Tu celular bloqueó la ventana emergente de Google. Toca el botón "Entrar en esta misma pestaña" de abajo, o habilita ventanas emergentes para este sitio en Chrome/Safari.',
      detail: code,
    };
  }

  if (code === 'auth/unauthorized-domain') {
    return {
      title: `El dominio actual (${hostname}) no está autorizado en Firebase Authentication. Agrégalo en Firebase Console → Authentication → Settings → Authorized domains.`,
      detail: `${code} (${hostname})`,
    };
  }

  if (rawMessage.toLowerCase().includes('requests-from-referer')) {
    return {
      title: `La clave API de Firebase bloqueó el acceso desde ${hostname}. Agrega este dominio en Google Cloud Console → APIs & Services → Credentials.`,
      detail: code || 'requests-from-referer-blocked',
    };
  }

  if (code === 'auth/operation-not-allowed') {
    return {
      title:
        'El inicio de sesión con Google no está habilitado en tu proyecto de Firebase (Authentication → Sign-in method → Google).',
      detail: code,
    };
  }

  if (
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/web-storage-unsupported'
  ) {
    return {
      title:
        'Este navegador restringe el acceso con Google. Abre el enlace directamente en Chrome o Safari (no desde el visor interno de WhatsApp u otra app).',
      detail: code,
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      title:
        'Error de red al conectar con Google. Revisa tu conexión a internet e intenta de nuevo.',
      detail: code,
    };
  }

  return {
    title:
      'No se pudo abrir la confirmación de Google. Si estás dentro de WhatsApp o una vista previa, abre este enlace directamente en Chrome o Safari.',
    detail: code || rawMessage || 'error-desconocido',
  };
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  canDismiss = true,
  requiredMessage,
}) => {
  const {
    loginWithGoogle,
    loginWithGoogleRedirect,
    loginWithGoogleIdToken,
    redirectError,
    clearRedirectError,
    redirectPending,
    isMobile,
    isEmbedded,
  } = useAuth();

  const loginIdTokenRef = useRef(loginWithGoogleIdToken);
  const onCloseRef = useRef(onClose);
  loginIdTokenRef.current = loginWithGoogleIdToken;
  onCloseRef.current = onClose;

  const [loading, setLoading] = useState(false);
  const [errorInfo, setErrorInfo] = useState<{
    title: string;
    detail?: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (redirectError) {
        setErrorInfo(formatGoogleAuthError(redirectError));
        clearRedirectError();
      } else {
        setErrorInfo(null);
      }
      setLoading(false);
    }
  }, [isOpen, redirectError, clearRedirectError]);

  // Silently offer Google's native One-Tap / FedCM sheet on standalone mobile Chrome
  // while keeping our primary button a native DOM button (never a cross-origin GIS iframe that swallows taps).
  useEffect(() => {
    if (!isOpen || !firebaseOAuthClientId || isEmbedded) return;

    let cancelled = false;

    loadGoogleIdentityServices().then((gis) => {
      if (cancelled || !gis) return;
      try {
        gis.initialize({
          client_id: firebaseOAuthClientId,
          auto_select: false,
          cancel_on_tap_outside: true,
          itp_support: true,
          use_fedcm_for_prompt: true,
          callback: async (response) => {
            if (cancelled || !response?.credential) return;
            setErrorInfo(null);
            setLoading(true);
            try {
              await loginIdTokenRef.current(response.credential);
              onCloseRef.current?.();
            } catch (err: any) {
              const formatted = formatGoogleAuthError(err);
              if (formatted) setErrorInfo(formatted);
            } finally {
              if (!cancelled) setLoading(false);
            }
          },
        });
        gis.prompt();
      } catch {
        // Non-fatal; user still has native buttons below
      }
    });

    return () => {
      cancelled = true;
      try {
        window.google?.accounts?.id?.cancel();
      } catch {
        // ignore
      }
    };
  }, [isOpen, isEmbedded]);

  if (!isOpen) return null;

  // Direct synchronous call on user tap so mobile Safari/Chrome recognize the user gesture
  const handlePopupSignIn = () => {
    setErrorInfo(null);
    setLoading(true);
    loginWithGoogle()
      .then(() => {
        onClose?.();
      })
      .catch((err: any) => {
        console.error('Google popup auth error:', err);
        const formatted = formatGoogleAuthError(err);
        if (formatted) {
          setErrorInfo(formatted);
        }
      })
      .finally(() => {
        setLoading(false);
      });
  };

  // Full-page redirect sign-in (never opens a pop-up window)
  const handleRedirectSignIn = () => {
    setErrorInfo(null);
    setLoading(true);
    loginWithGoogleRedirect().catch((err: any) => {
      console.error('Google redirect auth error:', err);
      const formatted = formatGoogleAuthError(err);
      if (formatted) {
        setErrorInfo(formatted);
      }
      setLoading(false);
    });
  };

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '#';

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
            Inicia sesión o regístrate con tu cuenta de Google para respaldar tus finanzas permanentemente en la nube.
          </p>
        </div>

        {/* Required Registration Notice Banner */}
        {requiredMessage && (
          <div className="p-3 bg-indigo-50 border border-indigo-200/80 rounded-2xl flex items-start gap-2.5 text-xs text-indigo-900 font-semibold shadow-2xs">
            <Sparkles className="w-4 h-4 shrink-0 text-indigo-600 mt-0.5" />
            <p className="leading-snug">{requiredMessage}</p>
          </div>
        )}

        {/* Specific Diagnostic Error Alert */}
        {errorInfo && (
          <div className="p-3.5 bg-rose-50 border border-rose-200/90 rounded-2xl flex items-start gap-2.5 text-xs text-rose-800">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <p className="font-semibold leading-snug">{errorInfo.title}</p>
              {errorInfo.detail && (
                <p className="text-[10px] font-mono text-rose-600/90 break-all">
                  Código: {errorInfo.detail}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="space-y-2.5 pt-1">
          {/* Primary Native Button (direct trusted click for popup) */}
          <button
            type="button"
            onClick={handlePopupSignIn}
            disabled={loading || redirectPending}
            className="w-full py-3.5 px-4 bg-white hover:bg-neutral-50 border-2 border-indigo-200 hover:border-indigo-500 text-neutral-900 text-sm font-bold rounded-2xl transition-all shadow-sm hover:shadow-md flex items-center justify-center gap-3 cursor-pointer active:scale-98 disabled:opacity-60"
          >
            {loading || redirectPending ? (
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
            <span>
              {loading || redirectPending
                ? 'Conectando con Google...'
                : 'Continuar con Google'}
            </span>
          </button>

          {/* Direct No-Popup Same-Tab Redirect option on standalone browsers, or Full-Tab launcher when inside an iframe */}
          {!isEmbedded ? (
            <button
              type="button"
              onClick={handleRedirectSignIn}
              disabled={loading || redirectPending}
              className="w-full py-2.5 px-4 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold rounded-2xl transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98 disabled:opacity-60"
            >
              <span>¿No abre la ventana? Entrar en esta misma pestaña</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          ) : (
            <a
              href={currentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 px-4 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold rounded-2xl transition-all flex items-center justify-center gap-2"
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              <span>Abrir en Chrome / Safari (pantalla completa)</span>
            </a>
          )}

          {/* Helpful mobile tip when popups are blocked by OS */}
          {isMobile && (
            <div className="bg-amber-50/90 border border-amber-200/80 rounded-2xl p-3 text-[11px] text-amber-900 leading-snug">
              <strong>Consejo en celular:</strong> Si abriste el enlace desde WhatsApp, toca el menú <strong>⋮</strong> y elige <strong>Abrir en Chrome / Safari</strong>. En iPhone, asegúrate de permitir ventanas emergentes en <em>Ajustes → Safari</em>.
            </div>
          )}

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
              <span>Acceso seguro con tu cuenta de Google, sin contraseñas.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
