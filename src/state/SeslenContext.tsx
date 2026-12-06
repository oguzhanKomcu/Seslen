import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Alert } from 'react-native';
import {
  Category,
  Detection,
  isSupported,
  Level,
  requestPermissions,
  Seslen,
  SeslenConfig,
} from '../native/Seslen';

interface SeslenState {
  supported: boolean;
  running: boolean;
  /** Pil tasarruf modu şu an devrede mi */
  saver: boolean;
  level: Level | null;
  history: Detection[];
  config: SeslenConfig | null;
  categories: Category[];
  lastDetection: Detection | null;
  toggleListening: () => Promise<void>;
  updateConfig: (patch: Partial<SeslenConfig>) => Promise<void>;
  clearHistory: () => Promise<void>;
  dismissLast: () => void;
}

const Ctx = createContext<SeslenState | null>(null);

export function SeslenProvider({ children }: { children: React.ReactNode }) {
  const [running, setRunning] = useState(false);
  const [saver, setSaver] = useState(false);
  const [level, setLevel] = useState<Level | null>(null);
  const [history, setHistory] = useState<Detection[]>([]);
  const [config, setConfig] = useState<SeslenConfig | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [lastDetection, setLastDetection] = useState<Detection | null>(null);

  useEffect(() => {
    if (!isSupported) {
      return;
    }
    Seslen.isRunning().then(setRunning);
    Seslen.getPowerState().then(p => setSaver(p.saver));
    Seslen.getConfig().then(setConfig);
    Seslen.getCategories().then(setCategories);
    Seslen.getHistory().then(setHistory);

    const offs = [
      Seslen.onState(s => {
        setRunning(s.running);
        if (!s.running) {
          setLevel(null);
        }
        if (s.error) {
          Alert.alert('Seslen', s.error);
        }
      }),
      Seslen.onLevel(setLevel),
      Seslen.onPower(p => setSaver(p.saver)),
      Seslen.onDetection(d => {
        setLastDetection(d);
        setHistory(h => [d, ...h].slice(0, 100));
      }),
    ];
    return () => offs.forEach(off => off());
  }, []);

  const toggleListening = useCallback(async () => {
    if (running) {
      await Seslen.stop();
      return;
    }
    const ok = await requestPermissions();
    if (!ok) {
      Alert.alert(
        'Mikrofon izni gerekli',
        'Seslen çevrenizdeki sesleri algılayabilmek için mikrofona erişmelidir. Ses kaydedilmez veya gönderilmez; tüm analiz telefonunuzda yapılır.',
      );
      return;
    }
    await Seslen.start();
  }, [running]);

  const updateConfig = useCallback(
    async (patch: Partial<SeslenConfig>) => {
      if (!config) {
        return;
      }
      const next = { ...config, ...patch };
      setConfig(next);
      setConfig(await Seslen.setConfig(next));
    },
    [config],
  );

  const clearHistory = useCallback(async () => {
    await Seslen.clearHistory();
    setHistory([]);
  }, []);

  const value = useMemo<SeslenState>(
    () => ({
      supported: isSupported,
      running,
      saver,
      level,
      history,
      config,
      categories,
      lastDetection,
      toggleListening,
      updateConfig,
      clearHistory,
      dismissLast: () => setLastDetection(null),
    }),
    [running, saver, level, history, config, categories, lastDetection, toggleListening, updateConfig, clearHistory],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSeslen(): SeslenState {
  const v = useContext(Ctx);
  if (!v) {
    throw new Error('useSeslen, SeslenProvider içinde kullanılmalı');
  }
  return v;
}
