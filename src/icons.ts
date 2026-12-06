import {
  Baby,
  BellRing,
  Car,
  Dog,
  DoorOpen,
  Flame,
  GlassWater,
  LucideIcon,
  PhoneCall,
  Siren,
  Sparkles,
  Speech,
} from 'lucide-react-native';
import { CategoryId } from './native/Seslen';

export interface CategoryVisual {
  icon: LucideIcon;
  color: string;
}

/** Her ses türünün ikonu ve rengi. Tam ekran uyarıdaki (native) ikonlarla aynıdır. */
export const categoryVisuals: Record<CategoryId, CategoryVisual> = {
  door: { icon: DoorOpen, color: '#60A5FA' },
  horn: { icon: Car, color: '#F43F5E' },
  siren: { icon: Siren, color: '#EF4444' },
  alarm: { icon: Flame, color: '#F97316' },
  baby: { icon: Baby, color: '#A78BFA' },
  dog: { icon: Dog, color: '#FBBF24' },
  phone: { icon: PhoneCall, color: '#34D399' },
  glass: { icon: GlassWater, color: '#F472B6' },
  name: { icon: Speech, color: '#2DD4BF' },
  custom: { icon: Sparkles, color: '#FACC15' },
};

export const fallbackVisual: CategoryVisual = { icon: BellRing, color: '#5B8DEF' };

export function visualFor(id: string): CategoryVisual {
  return categoryVisuals[id as CategoryId] ?? fallbackVisual;
}
