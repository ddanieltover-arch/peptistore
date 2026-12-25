import { create } from 'zustand';
import type { User } from '@supabase/supabase-js';

export interface UserProfile {
  id: string;
  email: string;
  display_name: string | null;
  photo_url: string | null;
  role: 'admin' | 'customer';
  created_at?: string;
}

interface AuthState {
  user: User | null;
  profile: UserProfile | null;
  isAuthReady: boolean;
  isProfileLoading: boolean;
  loadedProfileUserId: string | null;
  setUser: (user: User | null) => void;
  setProfile: (profile: UserProfile | null) => void;
  setAuthReady: (isReady: boolean) => void;
  fetchProfile: (uid: string, email: string, displayName: string | null, photoURL: string | null) => Promise<void>;
}

const adminEmails = (import.meta.env.VITE_ADMIN_EMAILS || 'admin@researchpeptide.co.uk,peptistore3@gmail.com')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

export function isConfiguredAdminEmail(email: string | undefined | null) {
  if (!email) return false;
  return adminEmails.includes(email.toLowerCase());
}

export function isAdminUser(
  email: string | undefined | null,
  role?: UserProfile['role'] | null,
) {
  return role === 'admin' || isConfiguredAdminEmail(email);
}

export function getPostLoginPath(
  email: string | undefined | null,
  role?: UserProfile['role'] | null,
  requestedRedirect?: string | null,
) {
  const safeRedirect =
    requestedRedirect &&
    requestedRedirect.startsWith('/') &&
    !requestedRedirect.startsWith('//')
      ? requestedRedirect
      : null;
  if (safeRedirect) return safeRedirect;
  return isAdminUser(email, role) ? '/admin' : '/profile';
}

function isAdminEmail(email: string | undefined | null) {
  return isConfiguredAdminEmail(email);
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  profile: null,
  isAuthReady: false,
  isProfileLoading: false,
  loadedProfileUserId: null,
  setUser: (user) =>
    set((state) =>
      user
        ? {
            user,
            isProfileLoading: state.loadedProfileUserId !== user.id,
          }
        : {
            user: null,
            profile: null,
            isProfileLoading: false,
            loadedProfileUserId: null,
          },
    ),
  setProfile: (profile) =>
    set({
      profile,
      ...(profile ? { loadedProfileUserId: profile.id, isProfileLoading: false } : {}),
    }),
  setAuthReady: (isReady) => set({ isAuthReady: isReady }),
  fetchProfile: async (id, email, displayName, photoURL) => {
    set({ isProfileLoading: true });
    try {
      const { supabase } = await import('../supabase');
      const { data: existingUser } = await supabase
        .from('users')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (existingUser) {
        set({ profile: existingUser });
      } else {
        const newProfile = {
          id,
          email,
          display_name: displayName,
          photo_url: photoURL,
          role: isAdminEmail(email) ? ('admin' as const) : ('customer' as const)
        };
        const { data: inserted } = await supabase
          .from('users')
          .insert(newProfile)
          .select()
          .single();

        if (inserted) {
          set({ profile: inserted });
        }
      }
    } catch (error) {
      console.error('Error fetching/creating user profile:', error);
    } finally {
      set({ isProfileLoading: false, loadedProfileUserId: id });
    }
  },
}));
