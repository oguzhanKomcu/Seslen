/**
 * Seslen tasarım sistemi.
 * Koyu lacivert zemin, yüksek kontrastlı metin; renk yalnızca anlam taşıdığında kullanılır
 * (ses türü, tehlike, durum). İşitme engelli kullanıcılar için görsel netlik önceliklidir.
 */
export const colors = {
  bg: '#0A0F1E',
  surface: '#121A2E',
  surfaceAlt: '#1A2440',
  surfaceRaised: '#232F52',
  border: 'rgba(148, 163, 184, 0.14)',
  text: '#F4F6FB',
  textDim: '#A3AEC4',
  textFaint: '#6F7A93',
  primary: '#5B8DEF',
  accent: '#2DD4BF',
  success: '#22C55E',
  danger: '#F43F5E',
  warning: '#F59E0B',
  onColor: '#FFFFFF',
};

/** Rengin yarı saydam hâli (ikon zeminleri, rozetler). */
export function soft(hex: string, alpha = 0.16): string {
  const a = Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex}${a}`;
}

export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 };

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const type = {
  display: { fontSize: 30, fontWeight: '800' as const, letterSpacing: -0.5 },
  title: { fontSize: 20, fontWeight: '700' as const, letterSpacing: -0.2 },
  headline: { fontSize: 17, fontWeight: '600' as const },
  body: { fontSize: 16, fontWeight: '400' as const, lineHeight: 22 },
  caption: { fontSize: 13, fontWeight: '500' as const },
  overline: { fontSize: 12, fontWeight: '700' as const, letterSpacing: 1.2 },
};

