import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signInWithCredential,
  GoogleAuthProvider,
  getRedirectResult,
  signOut,
} from 'firebase/auth';
import { auth, googleProvider } from '../services/firebase';
import {
  CloudUserSession,
  saveCachedCloudSession,
  CloudUserData,
} from '../services/cloudApi';

interface AuthContextType {
  user: (User | CloudUserSession) | null;
  isFirebaseCloudUser: boolean;
  loading: boolean;
  redirectPending: boolean;
  isMobile: boolean;
  isEmbedded: boolean;
  initialCloudData: CloudUserData | null;
  redirectError: any | null;
  clearRedirectError: () => void;
  loginWithGoogle: () => Promise<void>;
  loginWithGoogleRedirect: () => Promise<void>;
  loginWithGoogleIdToken: (idToken: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const REDIRECT_PENDING_KEY = 'sami_google_redirect_pending';

function detectInsideIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function detectMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
    navigator.userAgent
  );
}

function getPendingFlag(): boolean {
  try {
    return sessionStorage.getItem(REDIRECT_PENDING_KEY) === '1';
  } catch {
    return false;
  }
}

function setPendingFlag(active: boolean) {
  try {
    if (active) {
      sessionStorage.setItem(REDIRECT_PENDING_KEY, '1');
    } else {
      sessionStorage.removeItem(REDIRECT_PENDING_KEY);
    }
  } catch {
    // ignore
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isMobile] = useState<boolean>(() => detectMobileBrowser());
  const [isEmbedded] = useState<boolean>(() => detectInsideIframe());
  const [user, setUser] = useState<(User | CloudUserSession) | null>(null);
  const [isFirebaseCloudUser, setIsFirebaseCloudUser] = useState<boolean>(
    () => Boolean(auth.currentUser)
  );
  const [initialCloudData, setInitialCloudData] = useState<CloudUserData | null>(null);
  const [redirectError, setRedirectError] = useState<any | null>(null);
  const [redirectPending, setRedirectPending] = useState<boolean>(() => getPendingFlag());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const wasPending = getPendingFlag();

    getRedirectResult(auth)
      .then((cred) => {
        if (!active) return;
        setPendingFlag(false);
        setRedirectPending(false);

        if (cred?.user) {
          const session: CloudUserSession = {
            uid: cred.user.uid,
            email: cred.user.email,
            displayName: cred.user.displayName,
            photoURL: cred.user.photoURL,
            emailVerified: cred.user.emailVerified,
          };
          setUser(session);
          setIsFirebaseCloudUser(true);
          saveCachedCloudSession(session);
        } else if (wasPending) {
          setTimeout(() => {
            if (active && !auth.currentUser) {
              setRedirectError({
                code: 'auth/redirect-blocked-by-browser',
                message: 'El navegador bloqueó el retorno automático de sesión.',
              });
            }
          }, 500);
        }
      })
      .catch((err) => {
        if (!active) return;
        setPendingFlag(false);
        setRedirectPending(false);
        console.warn('Google redirect sign-in error:', err);
        setRedirectError(err);
      });

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (!active) return;
      if (currentUser) {
        setPendingFlag(false);
        setRedirectPending(false);
        const session: CloudUserSession = {
          uid: currentUser.uid,
          email: currentUser.email,
          displayName: currentUser.displayName,
          photoURL: currentUser.photoURL,
          emailVerified: currentUser.emailVerified,
        };
        setUser(session);
        setIsFirebaseCloudUser(true);
        saveCachedCloudSession(session);
      } else {
        setUser(null);
        setIsFirebaseCloudUser(false);
        saveCachedCloudSession(null);
      }
      setLoading(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Native FedCM / One-Tap ID-token sign-in (zero popups on supported Chrome browsers)
  const loginWithGoogleIdToken = async (idToken: string) => {
    const credential = GoogleAuthProvider.credential(idToken);
    const cred = await signInWithCredential(auth, credential);
    if (cred.user) {
      const session: CloudUserSession = {
        uid: cred.user.uid,
        email: cred.user.email,
        displayName: cred.user.displayName,
        photoURL: cred.user.photoURL,
        emailVerified: cred.user.emailVerified,
      };
      setUser(session);
      setIsFirebaseCloudUser(true);
      saveCachedCloudSession(session);
    }
  };

  // Direct synchronous popup invocation to preserve mobile/desktop trusted tap gesture
  const loginWithGoogle = async () => {
    const popupPromise = signInWithPopup(auth, googleProvider);
    setRedirectError(null);
    const cred = await popupPromise;
    if (cred.user) {
      const session: CloudUserSession = {
        uid: cred.user.uid,
        email: cred.user.email,
        displayName: cred.user.displayName,
        photoURL: cred.user.photoURL,
        emailVerified: cred.user.emailVerified,
      };
      setUser(session);
      setIsFirebaseCloudUser(true);
      saveCachedCloudSession(session);
    }
  };

  // Full-page redirect sign-in (never opens a pop-up window; works on standalone browser tabs)
  const loginWithGoogleRedirect = async () => {
    setRedirectError(null);
    setPendingFlag(true);
    setRedirectPending(true);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      setPendingFlag(false);
      setRedirectPending(false);
      throw err;
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
      window.google?.accounts?.id?.cancel();
    } catch (e) {
      console.warn('Sign out warning:', e);
    }
    setPendingFlag(false);
    setRedirectPending(false);
    saveCachedCloudSession(null);
    setIsFirebaseCloudUser(false);
    setUser(null);
    setInitialCloudData(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isFirebaseCloudUser,
        loading,
        redirectPending,
        isMobile,
        isEmbedded,
        initialCloudData,
        redirectError,
        clearRedirectError: () => setRedirectError(null),
        loginWithGoogle,
        loginWithGoogleRedirect,
        loginWithGoogleIdToken,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
