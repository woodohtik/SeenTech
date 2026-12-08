import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase/client';
import { useAuth } from './AuthContext';
import { readPublicBranding } from '../lib/publicBranding';
import { DEFAULT_BRANDING, publicBranding, type PublicBranding } from '../shared/branding';

interface BrandingSettings {
  websiteUrl: string;
  companyName: string;
  storeName?: string;
}

interface BrandingContextType {
  settings: BrandingSettings;
  loading: boolean;
}

export const BrandingContext = createContext<BrandingContextType | undefined>(undefined);

/**
 * The name and the link of «يعمل بنظام سين» from the public route -- for a visitor and for a signed-in
 * user alike (seen-home-order-login-polish-task.md, phase 5). `saas_settings` is closed to a visitor,
 * so the sign-in page used to show a fixed name on a link that went nowhere.
 */
function usePublicBranding() {
  const [settings, setSettings] = useState<PublicBranding>(DEFAULT_BRANDING);
  const [loading, setLoading] = useState(true);
  // A value read from the row itself is newer than the route's cached answer: the route never writes over it.
  const fromRow = useRef(false);
  useEffect(() => {
    let live = true;
    readPublicBranding().then((value) => {
      if (!live) return;
      if (!fromRow.current) setSettings(value);
      setLoading(false);
    });
    return () => { live = false; };
  }, []);
  const setFromRow = useCallback((value: unknown) => {
    fromRow.current = true;
    setSettings(publicBranding(value));
  }, []);
  return { settings, setFromRow, loading };
}

export function BrandingProvider({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { settings, setFromRow, loading } = usePublicBranding();

  // Signed in, as before: the row itself (a change shows without waiting for the route's five minutes)
  // and realtime. Both pass through the same cleaning as the route.
  useEffect(() => {
    if (!userId) return;
    let live = true;
    supabase
      .from('saas_settings')
      .select('value')
      .eq('key', 'branding')
      .maybeSingle()
      .then(({ data }: { data: any }) => {
        if (live && data?.value) setFromRow(data.value);
      }, (error: unknown) => console.error('Error fetching branding settings:', error));

    const channel = supabase
      .channel('saas_settings_branding')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'saas_settings',
        filter: 'key=eq.branding'
      }, (payload: any) => {
        if (payload.new && payload.new.value) setFromRow(payload.new.value);
      })
      .subscribe();

    return () => {
      live = false;
      supabase.removeChannel(channel);
    };
  }, [userId, setFromRow]);

  return (
    <BrandingContext.Provider value={{ settings: { ...settings, storeName: t('common.default_store_name') }, loading }}>
      {children}
    </BrandingContext.Provider>
  );
}

/**
 * For a public page outside the app's providers (the customer's measurements link): the same name and
 * link, from the public route only -- no Supabase read and no realtime channel from a visitor's browser.
 */
export function PublicBrandingProvider({ children }: { children: React.ReactNode }) {
  const { settings, loading } = usePublicBranding();
  return <BrandingContext.Provider value={{ settings, loading }}>{children}</BrandingContext.Provider>;
}

export function useBranding() {
  const context = useContext(BrandingContext);
  if (context === undefined) {
    throw new Error('useBranding must be used within a BrandingProvider');
  }
  return context;
}
