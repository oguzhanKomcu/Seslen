import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { isSupported, Seslen } from '../native/Seslen';

/**
 * "Diğer uygulamaların üzerinde göster" izni. Bu izin olmadan Android, telefon kullanılırken
 * uyarıyı tam ekran açmaz; yalnızca üstte küçük bir bildirim gösterir.
 * Kullanıcı ayarlardan döndüğünde yeniden kontrol edilir.
 */
export function useOverlayPermission(): boolean | null {
  const [granted, setGranted] = useState<boolean | null>(null);
  useEffect(() => {
    if (!isSupported) {
      return;
    }
    const check = () => Seslen.canDrawOverlays().then(setGranted);
    check();
    const sub = AppState.addEventListener('change', s => s === 'active' && check());
    return () => sub.remove();
  }, []);
  return granted;
}
