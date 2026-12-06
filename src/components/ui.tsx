import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Switch,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { LucideIcon, Minus, Plus } from 'lucide-react-native';
import { colors, radius, soft, space, type } from '../theme';

// ---------------------------------------------------------------------------------------------
// Düzen

export function Screen({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView
      contentContainerStyle={styles.screen}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  );
}

export function Card({
  children,
  style,
  padded = true,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
}) {
  return <View style={[styles.card, padded && styles.cardPadded, style]}>{children}</View>;
}

/** Bölüm başlığı (kartların üstünde, küçük büyük harf). */
export function Section({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionText} accessibilityRole="header">
        {title.toLocaleUpperCase('tr')}
      </Text>
      {right}
    </View>
  );
}

export function Divider() {
  return <View style={styles.divider} />;
}

// ---------------------------------------------------------------------------------------------
// Metin

export function Title({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <Text style={[styles.title, style]} accessibilityRole="header">
      {children}
    </Text>
  );
}

export function Body({
  children,
  dim,
  style,
}: {
  children: React.ReactNode;
  dim?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  return <Text style={[styles.body, dim && styles.dim, style]}>{children}</Text>;
}

export function Caption({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.caption, style]}>{children}</Text>;
}

// ---------------------------------------------------------------------------------------------
// İkon

/** Renkli yumuşak zemin üzerinde ikon. */
export function IconBadge({
  icon: Icon,
  color,
  size = 44,
  filled,
}: {
  icon: LucideIcon;
  color: string;
  size?: number;
  filled?: boolean;
}) {
  return (
    <View
      style={[
        styles.badge,
        { width: size, height: size, borderRadius: size * 0.32, backgroundColor: filled ? color : soft(color) },
      ]}>
      <Icon size={size * 0.5} color={filled ? colors.onColor : color} strokeWidth={2.2} />
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Düğmeler

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'warning';

const buttonColors: Record<ButtonVariant, { bg: string; fg: string; border?: string }> = {
  primary: { bg: colors.primary, fg: colors.onColor },
  warning: { bg: colors.warning, fg: '#1A1200' },
  secondary: { bg: colors.surfaceAlt, fg: colors.text },
  danger: { bg: soft(colors.danger, 0.14), fg: colors.danger },
  ghost: { bg: 'transparent', fg: colors.textDim, border: colors.border },
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon: Icon,
  disabled,
  size = 'md',
  block,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: LucideIcon;
  disabled?: boolean;
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
  accessibilityLabel?: string;
}) {
  const c = buttonColors[variant];
  const pad = size === 'sm' ? 8 : size === 'lg' ? 18 : 13;
  const fs = size === 'sm' ? 14 : size === 'lg' ? 18 : 16;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: c.bg,
          paddingVertical: pad,
          paddingHorizontal: size === 'sm' ? 12 : 18,
          borderWidth: c.border ? 1 : 0,
          borderColor: c.border,
        },
        block && styles.block,
        (pressed || disabled) && { opacity: disabled ? 0.45 : 0.8 },
      ]}>
      {Icon ? <Icon size={fs + 2} color={c.fg} strokeWidth={2.2} /> : null}
      <Text style={[styles.buttonText, { color: c.fg, fontSize: fs }]}>{label}</Text>
    </Pressable>
  );
}

/** Yalnızca ikon içeren küçük yuvarlak düğme. */
export function IconButton({
  icon: Icon,
  onPress,
  label,
  color = colors.textDim,
}: {
  icon: LucideIcon;
  onPress: () => void;
  label: string;
  color?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.iconButton, pressed && { backgroundColor: colors.surfaceRaised }]}>
      <Icon size={20} color={color} strokeWidth={2.2} />
    </Pressable>
  );
}

// ---------------------------------------------------------------------------------------------
// Satırlar

export function Row({
  icon,
  color = colors.primary,
  title,
  subtitle,
  right,
  onPress,
  titleStyle,
}: {
  icon?: LucideIcon;
  color?: string;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  titleStyle?: StyleProp<TextStyle>;
}) {
  const content = (
    <>
      {icon ? <IconBadge icon={icon} color={color} size={40} /> : null}
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, titleStyle]}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      {right}
    </>
  );
  if (!onPress) {
    return <View style={styles.row}>{content}</View>;
  }
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
      {content}
    </Pressable>
  );
}

export function ToggleRow({
  icon,
  color,
  title,
  subtitle,
  value,
  onChange,
}: {
  icon?: LucideIcon;
  color?: string;
  title: string;
  subtitle?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={title}
      style={styles.row}>
      {icon ? <IconBadge icon={icon} color={color ?? colors.primary} size={40} /> : null}
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.primary, false: colors.surfaceRaised }}
        thumbColor={colors.onColor}
      />
    </Pressable>
  );
}

/** Kaydırıcı yerine erişilebilir +/- adım düğmeleri. */
export function Stepper({
  icon,
  color,
  title,
  subtitle,
  value,
  display,
  step,
  min,
  max,
  onChange,
}: {
  icon?: LucideIcon;
  color?: string;
  title: string;
  subtitle?: string;
  value: number;
  display: string;
  step: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  const clamp = (v: number) => Math.round(Math.min(max, Math.max(min, v)) * 1000) / 1000;
  return (
    <View style={styles.stepperWrap}>
      <View style={styles.row}>
        {icon ? <IconBadge icon={icon} color={color ?? colors.primary} size={40} /> : null}
        <View style={styles.rowText}>
          <Text style={styles.rowTitle}>{title}</Text>
          {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
        </View>
      </View>
      <View style={styles.stepper}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${title} azalt`}
          style={({ pressed }) => [styles.stepBtn, pressed && { backgroundColor: colors.surfaceRaised }]}
          onPress={() => onChange(clamp(value - step))}>
          <Minus size={20} color={colors.text} />
        </Pressable>
        <View style={styles.stepTrack}>
          <View style={[styles.stepFill, { width: `${((value - min) / (max - min)) * 100}%` }]} />
          <Text style={styles.stepValue}>{display}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${title} artır`}
          style={({ pressed }) => [styles.stepBtn, pressed && { backgroundColor: colors.surfaceRaised }]}
          onPress={() => onChange(clamp(value + step))}>
          <Plus size={20} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Bilgi kutusu

export function Banner({
  icon: Icon,
  color,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  color: string;
  title: string;
  text?: string;
  action?: React.ReactNode;
}) {
  return (
    <View style={[styles.banner, { backgroundColor: soft(color, 0.12), borderColor: soft(color, 0.4) }]}>
      <View style={styles.bannerHead}>
        <Icon size={22} color={color} strokeWidth={2.2} />
        <Text style={[styles.bannerTitle, { color }]}>{title}</Text>
      </View>
      {text ? <Text style={styles.bannerText}>{text}</Text> : null}
      {action ? <View style={styles.bannerAction}>{action}</View> : null}
    </View>
  );
}

/** Küçük renkli etiket. */
export function Chip({ label, color = colors.textDim }: { label: string; color?: string }) {
  return (
    <View style={[styles.chip, { backgroundColor: soft(color, 0.14) }]}>
      <Text style={[styles.chipText, { color }]}>{label}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { padding: space.lg, paddingBottom: space.xxl * 2, gap: space.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  cardPadded: { padding: space.lg },
  section: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.md,
    paddingHorizontal: space.xs,
  },
  sectionText: { ...type.overline, color: colors.textFaint },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: space.xs },
  title: { ...type.title, color: colors.text, marginBottom: space.sm },
  body: { ...type.body, color: colors.text },
  dim: { color: colors.textDim },
  caption: { ...type.caption, color: colors.textDim },
  badge: { alignItems: 'center', justifyContent: 'center' },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    borderRadius: radius.md,
  },
  block: { alignSelf: 'stretch' },
  buttonText: { fontWeight: '700' },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, minHeight: 56 },
  rowText: { flex: 1 },
  rowTitle: { ...type.headline, color: colors.text },
  rowSubtitle: { ...type.caption, color: colors.textDim, marginTop: 2, lineHeight: 18 },
  stepperWrap: { paddingVertical: space.xs },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xs },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTrack: {
    flex: 1,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  stepFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: soft(colors.primary, 0.35) },
  stepValue: { ...type.headline, color: colors.text, textAlign: 'center' },
  banner: { borderRadius: radius.lg, borderWidth: 1, padding: space.lg, gap: space.sm },
  bannerHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  bannerTitle: { ...type.headline, fontWeight: '700', flex: 1 },
  bannerText: { ...type.body, color: colors.textDim, fontSize: 15 },
  bannerAction: { flexDirection: 'row', marginTop: space.xs },
  chip: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { ...type.caption, fontWeight: '700' },
});
