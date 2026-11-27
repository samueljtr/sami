import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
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
  initialCloudData: CloudUserData | null;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<(User | CloudUserSession) | null>(null);
  const [isFirebaseCloudUser, setIsFirebaseCloudUser] = useState<boolean>(
    () => Boolean(auth.currentUser)
  );
  const [initialCloudData, setInitialCloudData] = useState<CloudUserData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser) {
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

    return () => unsubscribe();
  }, []);

  const loginWithGoogle = async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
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
    } catch (err: any) {
      console.warn('Google sign-in error:', err);
      throw err;
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (e) {
      console.warn('Sign out warning:', e);
    }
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
        initialCloudData,
        loginWithGoogle,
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
