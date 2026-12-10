/**
 * CustomerMeasurementsForm — فورم مقاسات عام للعميل (عامة، مبرندة بعلامة «سين»)
 * ---------------------------------------------------------------------------
 * رابط دائم يرسله المحل للعميل (واتساب) ليملأ/يعدّل مقاساته بنفسه، بلا
 * تسجيل دخول وبلا حساب. الحفظ فوري ومباشر -- لا طابور مراجعة.
 *
 * الأمان: لا تستعلم عن جدول customers مباشرة، ولا تستدعي Supabase من
 * المتصفح إطلاقاً. تجلب/تحفظ البيانات عبر GET/POST
 * /api/public/measurements/:token في server.ts (supabaseAdmin يختار
 * الحقول المسموحة فقط) عبر رمز عشوائي غير قابل للتخمين
 * (customers.measurements_token)، بنفس نمط /track/:token تماماً. التفاصيل
 * الكاملة في docs/superpowers/specs/2026-11-08-customer-measurements-public-form-design.md.
 *
 * الواجهة تعيد استخدام VisualMeasurements وThobeMeasurementSelector كما هما
 * -- نفس الفورم الذي يستخدمه الموظف عند تعديل عميل، بلا أي تعديل على
 * المكوّنين.
 */

import { MeasurementSelector } from '../measurements/MeasurementSelector';
import { MeasureGuardProvider } from '../measurements/guard/MeasureGuard';
import { useMeasureGuard } from '../measurements/guard/useMeasureGuard';
import CustomerPrivacyLine from './CustomerPrivacyLine';
import PublicLanguageSwitch from './PublicLanguageSwitch';
import { useUnsavedWork } from '../../lib/unsavedWork';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { XCircle } from 'lucide-react';
import { useDirection } from '../../lib/direction';
import { apiUrl } from '../../lib/apiBase';
import { customerColors, customerFont, customerRadius } from '../../lib/customerAppTheme';
import { PublicBrandingProvider } from '../../contexts/BrandingContext';
import type { Measurements } from '../../types';
import type { MeasurementUnit } from '../../utils/measurementUnits';
import VisualMeasurements from '../VisualMeasurements';
import StyleFigurePicker from '../measurements/StyleFigurePicker';
import type { StyleGroupRow, StyleOptionRow } from '../../constants/styleOptions';
import type { TemplateField } from '../../constants/measurementTemplate';

interface MeasurementsFormResponse {
  customer_name: string;
  shop_name: string;
  shop_logo_url: string | null;
  measurement_unit: MeasurementUnit;
  measurements: Measurements;
  /** The shop's measurement set (thobe / womens), seen-open-verticals-task.md wave 1. */
  measurement_set?: string | null;
  /** The measurements the shop shows its customer (seen-measurement-templates-task.md, question 8). */
  template?: PublicTemplateField[];
  /** The shop's tailoring options (phase 5). */
  style_options?: StyleOptionRow[];
  hidden_style_groups?: string[];
}

type PublicTemplateField = Pick<TemplateField, 'key' | 'storage' | 'labelKey' | 'labels' | 'tier' | 'column' | 'slot' | 'maxCm' | 'required'>;
/** The link's fields as the views read them (they are all entered and shown to the customer). */
const toTemplate = (fields: PublicTemplateField[] | undefined): TemplateField[] | undefined =>
  fields?.map((f) => ({
    ...f, kind: f.labels ? 'custom' : f.storage === 'custom' ? 'library' : 'builtin',
    hidden: false, customerVisible: true, archived: false, zone: null, at: null,
  }));

// ThobeMeasurementSelector (reused unchanged, per spec) renders a <Branding>
// badge internally, which calls useBranding() and throws without a
// BrandingContext.Provider ancestor. The real BrandingProvider makes a live
// Supabase call + opens a realtime channel from the browser -- exactly what
// this public, unauthenticated page must never do. PublicBrandingProvider reads
// the name and the link from GET /api/public/branding only, without touching
// Supabase at all (seen-home-order-login-polish-task.md, phase 5).

function LoadingSkeleton() {
  return (
    <div style={styles.skeletonWrap}>
      <div className="seen-skeleton" style={{ ...styles.skeletonBlock, width: 64, height: 64, borderRadius: customerRadius.card, margin: '0 auto 12px' }} />
      <div className="seen-skeleton" style={{ ...styles.skeletonBlock, width: '60%', height: 20, margin: '0 auto 8px' }} />
      <div className="seen-skeleton" style={{ ...styles.skeletonBlock, width: '40%', height: 14, margin: '0 auto 24px' }} />
      <div className="seen-skeleton" style={{ ...styles.skeletonBlock, width: '100%', height: 200 }} />
    </div>
  );
}

export default function CustomerMeasurementsForm({ token }: { token: string }) {
  const { t } = useTranslation();
  const { dir } = useDirection();

  const [loading, setLoading] = useState(true);
  // The messages are kept as their keys and translated where shown, so a
  // language switch translates them -- and loading depends on the link only:
  // it once hung on `t` too, and a switch asked the server again and put back
  // the saved values over what the customer had typed.
  const [error, setError] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [shopName, setShopName] = useState('');
  const [shopLogoUrl, setShopLogoUrl] = useState<string | null>(null);
  const [measurementUnit, setMeasurementUnit] = useState<MeasurementUnit>('inch');
  const [measurementSet, setMeasurementSet] = useState<string>('thobe');
  const [template, setTemplate] = useState<TemplateField[] | undefined>(undefined);
  const [styleRows, setStyleRows] = useState<StyleOptionRow[]>([]);
  // The groups the shop hid: not offered here (seen-splash-pickers-style-groups-google-signup-task.md, phase 4).
  const [styleGroups, setStyleGroups] = useState<StyleGroupRow[]>([]);
  const [measurements, setMeasurements] = useState<Measurements>({});
  // What the link opened with: the customer's saved measurements, which its fields show (seen-measure-guard-task.md).
  const [loaded, setLoaded] = useState<Measurements>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  // Changes typed but not sent hold off an update (seen-update-delivery-fix-task.md 3.1).
  const [touched, setTouched] = useState(false);
  useUnsavedWork('public-measurements', touched && !saved);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(apiUrl(`/api/public/measurements/${token}`));
        if (!alive) return;
        if (response.status === 429) {
          setError('public_measurements.rate_limited');
        } else if (response.status === 410) {
          setError('public_measurements.link_expired');
        } else if (!response.ok) {
          setError('public_measurements.not_found');
        } else {
          const data = (await response.json()) as MeasurementsFormResponse;
          setCustomerName(data.customer_name);
          setShopName(data.shop_name);
          setShopLogoUrl(data.shop_logo_url);
          setMeasurementUnit(data.measurement_unit);
          setMeasurementSet(data.measurement_set ?? 'thobe');
          setTemplate(toTemplate(data.template));
          setStyleRows(data.style_options ?? []);
          setStyleGroups((data.hidden_style_groups ?? []).map((key) => ({ group_key: key, hidden: true })));
          setMeasurements(data.measurements || {});
          setLoaded(data.measurements || {});
        }
      } catch {
        if (alive) setError('public_measurements.load_failed');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [token]);

  const handleSave = async () => {
    // Unusual measurements: «تأكد من المقاسات» first; «صحيحة، أرسل» sends them as they are.
    if (guard.ask()) return;
    setSaving(true);
    setSaveError(null);
    try {
      const response = await fetch(apiUrl(`/api/public/measurements/${token}`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ measurements }),
      });
      if (response.status === 429) {
        setSaveError('public_measurements.rate_limited');
      } else if (response.status === 410) {
        setSaveError('public_measurements.link_expired');
      } else if (!response.ok) {
        setSaveError('public_measurements.save_failed');
      } else {
        setSaved(true);
      }
    } catch {
      setSaveError('public_measurements.save_failed');
    } finally {
      setSaving(false);
    }
  };

  const typed = (next: Measurements) => { setMeasurements(next); setSaved(false); setTouched(true); };
  const guard = useMeasureGuard({ set: measurementSet, template, values: measurements, saved: loaded, unit: measurementUnit,
    onChange: typed as (v: never) => void, onConfirm: () => void handleSave(), audience: 'customer' });

  const stylePick = {
    styleRows, styleGroups, values: measurements,
    onChange: (field: string, value: string) => {
      setMeasurements((m) => ({ ...m, [field]: value }));
      setSaved(false);
      setTouched(true);
    },
  };

  return (
    <PublicBrandingProvider>
    {/* VisualMeasurements goes to 4 columns at the sm: breakpoint (640px) and
        ThobeMeasurementSelector switches to a 350px-fixed-column side-by-side
        layout at lg: (1024px) -- both react to the VIEWPORT, not this card's
        own width. A fixed narrow card (fine on a phone, where the viewport
        itself is narrow anyway) left both squeezed into far less room than
        either component expects on an actual desktop screen. */}
    <style>{`
      .seen-measurements-card { max-width: 520px; }
      @media (min-width: 640px) { .seen-measurements-card { max-width: 720px; } }
      @media (min-width: 1024px) { .seen-measurements-card { max-width: 960px; } }
    `}</style>
    <div dir={dir} style={styles.page}>
      <PublicLanguageSwitch className="mb-3" />
      <div className="seen-measurements-card" style={styles.card}>
        <div style={styles.brand}>
          <span style={styles.brandMark}>{t('public_tracking.brand_mark')}</span>
          <span style={styles.brandSub}>{t('public_measurements.title')}</span>
        </div>

        {loading && <LoadingSkeleton />}

        {error && !loading && (
          <div style={styles.errorBox}>
            <XCircle size={32} color={customerColors.dangerText} />
            <p style={styles.error}>{t(error)}</p>
          </div>
        )}

        {!loading && !error && (
          <>
            {shopLogoUrl ? (
              <img src={shopLogoUrl} alt={shopName} style={styles.logo} />
            ) : null}
            <h2 style={styles.shop}>{shopName}</h2>
            <p style={styles.muted}>{customerName}</p>

            <div style={styles.formWrap}>
              {/* seen-thobe-tap-style-prefs-task.md, phase 5: the thobe to press (question 5); the dress keeps the list (question 6). */}
              {measurementSet === 'thobe' ? <StyleFigurePicker {...stylePick} /> : <VisualMeasurements {...stylePick} />}
              <MeasureGuardProvider guard={guard}>
              <MeasurementSelector set={measurementSet}
                values={measurements}
                onChange={typed}
                measurementUnit={measurementUnit}
                // The customer's own phone: the data view (the simplest), with
                // the measurements the shop shows its customer.
                template={template}
                views={['data']}
                // The customer's own phone: the advanced section starts closed
                // unless a value is stored there; no choice is remembered.
                // The tailor's notes are staff only: no note fields here.
                showNotes={false}
              />
              </MeasureGuardProvider>
            </div>

            {saveError && <p style={styles.error}>{t(saveError)}</p>}

            {saved ? (
              <p style={styles.notifySuccess}>{t('public_measurements.save_success')}</p>
            ) : (
              <button style={styles.saveButton} onClick={handleSave} disabled={saving}>
                {saving ? t('public_measurements.saving') : t('public_measurements.save_button')}
              </button>
            )}
            <CustomerPrivacyLine kind="measurements" shopName={shopName} />
          </>
        )}

        <div style={styles.footer}>{t('public_tracking.powered_by')}</div>
      </div>
    </div>
    </PublicBrandingProvider>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: customerColors.bg, fontFamily: customerFont.body, padding: 16,
  },
  card: {
    width: '100%', background: customerColors.surface, borderRadius: customerRadius.card,
    boxShadow: customerColors.shadow, padding: 24, textAlign: 'center',
  },
  brand: { display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: 16 },
  brandMark: { fontFamily: customerFont.display, fontSize: 34, fontWeight: 700, color: customerColors.navy, lineHeight: 1 },
  brandSub: { fontSize: 13, color: customerColors.accentText, marginTop: 4 },
  logo: { width: 64, height: 64, objectFit: 'contain', borderRadius: customerRadius.sm, margin: '0 auto 8px' },
  shop: { fontFamily: customerFont.display, fontSize: 18, fontWeight: 700, color: customerColors.navy, margin: '4px 0' },
  muted: { color: customerColors.textMuted, fontSize: 14, margin: '4px 0 16px' },
  errorBox: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, margin: '16px 0' },
  error: { color: customerColors.dangerText, fontSize: 15, margin: '8px 0' },
  formWrap: { textAlign: 'right', margin: '16px 0' },
  notifySuccess: { color: customerColors.successText, fontSize: 15, fontWeight: 600, margin: '16px 0' },
  saveButton: {
    width: '100%', padding: '14px 16px', borderRadius: customerRadius.sm, border: 'none',
    background: customerColors.blue, color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer',
    marginTop: 8,
  },
  footer: { marginTop: 20, paddingTop: 14, borderTop: `1px solid ${customerColors.border}`, color: customerColors.textMuted, fontSize: 12 },
  skeletonWrap: { padding: '4px 0' },
  skeletonBlock: { borderRadius: 6 },
};
