import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useAuth } from "@/contexts/auth-context";
import i18n from "@/i18n/config";
import { DEFAULT_PREFERENCES } from "@/lib/format";
import type { DisplayPreferences } from "@/lib/format";
import { updateMyPreferences } from "@/services/platform";

interface PreferencesContextValue {
  preferences: DisplayPreferences;
  setPreferences: (next: Partial<DisplayPreferences>) => Promise<void>;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

/**
 * The current user's display preferences (Module 12). Seeded from
 * GET /auth/me (the user object carries `preferences`), changed via
 * PUT /me/preferences. Defaults are Gregorian + Western numerals.
 */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [preferences, setLocal] = useState<DisplayPreferences>(DEFAULT_PREFERENCES);
  const hydratedUserIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (user?.preferences) {
      if (hydratedUserIdRef.current !== user.id) {
        hydratedUserIdRef.current = user.id;
        setLocal(user.preferences);
        if (user.preferences.locale && i18n.resolvedLanguage !== user.preferences.locale) {
          void i18n.changeLanguage(user.preferences.locale);
        }
      }
    } else if (!user) {
      hydratedUserIdRef.current = null;
      setLocal(DEFAULT_PREFERENCES);
    }
  }, [user]);

  const setPreferences = useCallback(
    async (next: Partial<DisplayPreferences>) => {
      const saved = await updateMyPreferences(next);
      setLocal(saved);
    },
    [],
  );

  const value = useMemo(
    () => ({ preferences, setPreferences }),
    [preferences, setPreferences],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesContextValue {
  const context = useContext(PreferencesContext);
  if (!context) {
    throw new Error("usePreferences must be used inside PreferencesProvider");
  }
  return context;
}
