import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase, isDemoMode } from '../lib/supabaseClient';
import {
  demoGetSession,
  demoSignIn,
  demoSignUp,
  demoSignOut,
} from '../lib/demoStore';

interface AuthContextType {
  user: any;
  loading: boolean;
  signUp: (email: string, password: string) => Promise<any>;
  signIn: (email: string, password: string) => Promise<any>;
  signOut: () => Promise<any>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    if (isDemoMode) {
      setUser(demoGetSession());
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data: { session } }: { data: { session: any } }) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event: any, session: any) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });
    return () => {
      listener?.subscription.unsubscribe();
    };
  }, []);

  const value = {
    user,
    loading,
    signUp: async (email: string, password: string) => {
      if (isDemoMode) {
        const { error } = demoSignUp(email, password);
        if (error) return { error };
        setUser(demoGetSession());
        return { error: null };
      }
      return supabase.auth.signUp({ email, password });
    },
    signIn: async (email: string, password: string) => {
      if (isDemoMode) {
        const { error } = demoSignIn(email, password);
        if (error) return { error };
        setUser(demoGetSession());
        return { error: null };
      }
      return supabase.auth.signInWithPassword({ email, password });
    },
    signOut: async () => {
      if (isDemoMode) {
        demoSignOut();
        setUser(null);
        return { error: null };
      }
      return supabase.auth.signOut();
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};