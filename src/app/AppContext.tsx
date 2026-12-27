import React, { createContext, useContext, useEffect, useState } from 'react';
import { DEMO_USERS, DEMO_USER_1_ID } from '../seed-content/demo-users';
import { openUserDb, UserDb } from '../data/local/db';
import { seedDemoUser } from '../data/local/seed';
import type { ProfileRecord, GoalRecord, PreferenceRecord } from '../data/local/schema';

export type NavTab = 'today' | 'plan' | 'training' | 'exercises' | 'nutrition' | 'progress' | 'profile' | 'timer';

interface AppContextValue {
  activeUserId: string;
  setActiveUserId: (id: string) => void;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  isMayaOpen: boolean;
  setIsMayaOpen: (open: boolean) => void;
  theme: 'dark' | 'light';
  setTheme: (t: 'dark' | 'light') => void;
  toggleTheme: () => void;
  db: UserDb;
  profile: ProfileRecord | null;
  goal: GoalRecord | null;
  preferences: PreferenceRecord | null;
  refreshData: () => Promise<void>;
  isLoading: boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeUserId, setActiveUserIdState] = useState<string>(() => {
    return localStorage.getItem('fe_active_user_id') || DEMO_USER_1_ID;
  });
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [isMayaOpen, setIsMayaOpen] = useState(false);
  const [theme, setThemeState] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('fe_theme');
    return saved === 'light' ? 'light' : 'dark';
  });
  const [isLoading, setIsLoading] = useState(true);

  const [db, setDb] = useState<UserDb>(() => openUserDb(activeUserId));
  const [profile, setProfile] = useState<ProfileRecord | null>(null);
  const [goal, setGoal] = useState<GoalRecord | null>(null);
  const [preferences, setPreferences] = useState<PreferenceRecord | null>(null);

  // Cargar y garantizar siempre un perfil válido para evitar fallos silenciosos al guardar
  const loadUser = async (userId: string) => {
    setIsLoading(true);
    try {
      const userDb = openUserDb(userId);
      setDb(userDb);

      try {
        await seedDemoUser(userId);
      } catch (seedErr) {
        console.warn('Aviso durante inicialización de datos semilla (continuando carga de perfil):', seedErr);
      }

      let p = await userDb.profiles.get(userId);
      if (!p) {
        const fallbackDemo = DEMO_USERS.find((d) => d.id === userId) ?? DEMO_USERS[0]!;
        const now = new Date().toISOString();
        p = {
          id: userId,
          userId,
          firstName: fallbackDemo.firstName,
          lastName: fallbackDemo.lastName,
          birthDate: fallbackDemo.birthDate,
          sex: fallbackDemo.sex,
          heightCm: fallbackDemo.heightCm,
          initialWeightKg: fallbackDemo.initialWeightKg,
          level: fallbackDemo.level,
          trainingDaysPerWeek: fallbackDemo.trainingDaysPerWeek,
          dailyActivity: fallbackDemo.dailyActivity,
          avgSleepHours: fallbackDemo.avgSleepHours,
          avgDailySteps: fallbackDemo.avgDailySteps,
          bmrMethod: 'mifflin_st_jeor',
          role: 'user',
          onboardingCompleted: true,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          version: 1,
        };
        await userDb.profiles.put(p);
      }

      const g = (await userDb.goals.toArray()).find((x) => x.active && !x.deletedAt) || null;
      const pref = (await userDb.preferences.toArray())[0] || null;

      setProfile(p);
      setGoal(g);
      setPreferences(pref);
    } catch (err) {
      console.error('Error cargando datos de usuario:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    localStorage.setItem('fe_active_user_id', activeUserId);
    loadUser(activeUserId);
  }, [activeUserId]);

  useEffect(() => {
    localStorage.setItem('fe_theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const setActiveUserId = (id: string) => {
    setActiveUserIdState(id);
  };

  const setTheme = (t: 'dark' | 'light') => {
    setThemeState(t);
  };

  const toggleTheme = () => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const refreshData = async () => {
    await loadUser(activeUserId);
  };

  return (
    <AppContext.Provider
      value={{
        activeUserId,
        setActiveUserId,
        activeTab,
        setActiveTab,
        isMayaOpen,
        setIsMayaOpen,
        theme,
        setTheme,
        toggleTheme,
        db,
        profile,
        goal,
        preferences,
        refreshData,
        isLoading,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp debe usarse dentro de un AppProvider');
  return context;
}
