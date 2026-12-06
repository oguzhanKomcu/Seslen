import { NativeEventEmitter, NativeModules, Permission, PermissionsAndroid, Platform } from 'react-native';

export type CategoryId =
  | 'door'
  | 'horn'
  | 'siren'
  | 'alarm'
  | 'baby'
  | 'dog'
  | 'phone'
  | 'glass'
  | 'name'
  | 'custom';

export interface Category {
  id: CategoryId;
  title: string;
  emoji: string;
  color: string;
  danger: boolean;
  /** Titreşim zamanlaması (ms): bekle, titreş, bekle, titreş... */
  vibration: number[];
}

export interface SeslenConfig {
  enabled: Record<CategoryId, boolean>;
  /** YAMNet güven eşiği, 0-1 */
  threshold: number;
  /** dBFS; altındaki sesler yok sayılır */
  minDb: number;
  vibrate: boolean;
  flash: boolean;
  fullScreen: boolean;
  nameDetection: boolean;
  names: string[];
  /** İsim → "İsmimi öğret" ile öğrenilen söylenişler */
  nameAliases: Record<string, string[]>;
  customThreshold: number;
  cooldownMs: number;
  /** Pil azalınca yalnızca tehlike seslerini dinle */
  batterySaver: boolean;
  /** Pil tasarrufunun devreye girdiği yüzde */
  lowBatteryLevel: number;
  ignoreSelfPlayback: boolean;
}

export interface PowerState {
  saver: boolean;
  level?: number;
}

export interface Detection {
  category: CategoryId;
  title: string;
  emoji: string;
  label: string;
  score: number;
  timestamp: number;
  danger: boolean;
}

export interface Level {
  db: number;
  top: { label: string; score: number }[];
  /** Telefon kendi hoparlöründen medya çalıyor; algılama duraklatıldı. */
  selfPlaying?: boolean;
}

export interface CustomSound {
  id: string;
  name: string;
  createdAt: number;
}

/** İsmin modelde nasıl dinlendiği; phrase null ise model bu ismi tanıyamıyor. */
export interface NamePlan {
  name: string;
  phrase: string | null;
  aliases: string[];
}

export interface HeardWord {
  word: string;
  /** Modelin güveni, 0-1 */
  conf: number;
}

export type ModelState = 'missing' | 'downloading' | 'extracting' | 'ready' | 'error';

export interface ModelProgress {
  state: ModelState;
  progress: number;
  error?: string;
}

interface NativeSeslen {
  start(): Promise<boolean>;
  stop(): Promise<boolean>;
  isRunning(): Promise<boolean>;
  getPowerState(): Promise<string>;
  getConfig(): Promise<string>;
  setConfig(json: string): Promise<string>;
  getCategories(): Promise<string>;
  getHistory(): Promise<string>;
  clearHistory(): Promise<boolean>;
  testAlert(category: string): Promise<boolean>;
  getCustomSounds(): Promise<string>;
  recordCustomSound(name: string, seconds: number): Promise<string>;
  deleteCustomSound(id: string): Promise<boolean>;
  getNameModelStatus(): Promise<ModelState>;
  downloadNameModel(): Promise<boolean>;
  deleteNameModel(): Promise<boolean>;
  checkNames(namesJson: string): Promise<string>;
  listenForName(seconds: number): Promise<string>;
  canUseFullScreenIntent(): Promise<boolean>;
  openFullScreenIntentSettings(): void;
  openBatterySettings(): void;
  canDrawOverlays(): Promise<boolean>;
  openOverlaySettings(): void;
}

const native: NativeSeslen | undefined = NativeModules.Seslen;

/** iOS yerel modülü henüz yok; arayüz bu bayrakla bilgilendirme gösterir. */
export const isSupported = Platform.OS === 'android' && !!native;

const emitter = native ? new NativeEventEmitter(NativeModules.Seslen) : null;

function n(): NativeSeslen {
  if (!native) {
    throw new Error('Seslen yerel modülü bu platformda henüz desteklenmiyor.');
  }
  return native;
}

function on<T>(event: string, cb: (payload: T) => void) {
  if (!emitter) {
    return () => {};
  }
  const sub = emitter.addListener(event, raw => cb(JSON.parse(String(raw)) as T));
  return () => sub.remove();
}

export const Seslen = {
  start: () => n().start(),
  stop: () => n().stop(),
  isRunning: () => n().isRunning(),
  getPowerState: async (): Promise<PowerState> => JSON.parse(await n().getPowerState()),
  getConfig: async (): Promise<SeslenConfig> => JSON.parse(await n().getConfig()),
  setConfig: async (c: SeslenConfig): Promise<SeslenConfig> =>
    JSON.parse(await n().setConfig(JSON.stringify(c))),
  getCategories: async (): Promise<Category[]> => JSON.parse(await n().getCategories()),
  getHistory: async (): Promise<Detection[]> => JSON.parse(await n().getHistory()),
  clearHistory: () => n().clearHistory(),
  testAlert: (c: CategoryId) => n().testAlert(c),
  getCustomSounds: async (): Promise<CustomSound[]> => JSON.parse(await n().getCustomSounds()),
  recordCustomSound: async (name: string, seconds = 4): Promise<CustomSound> =>
    JSON.parse(await n().recordCustomSound(name, seconds)),
  deleteCustomSound: (id: string) => n().deleteCustomSound(id),
  getNameModelStatus: () => n().getNameModelStatus(),
  downloadNameModel: () => n().downloadNameModel(),
  deleteNameModel: () => n().deleteNameModel(),
  checkNames: async (names: string[]): Promise<NamePlan[]> =>
    JSON.parse(await n().checkNames(JSON.stringify(names))),
  /** Dinlemeyi kısa süre duraklatıp birkaç saniye dinler, modelin duyduğu kelimeleri döndürür. */
  listenForName: async (seconds = 3): Promise<HeardWord[]> => JSON.parse(await n().listenForName(seconds)),
  canUseFullScreenIntent: () => n().canUseFullScreenIntent(),
  openFullScreenIntentSettings: () => n().openFullScreenIntentSettings(),
  openBatterySettings: () => n().openBatterySettings(),
  canDrawOverlays: () => n().canDrawOverlays(),
  openOverlaySettings: () => n().openOverlaySettings(),

  onDetection: (cb: (d: Detection) => void) => on('SeslenDetection', cb),
  onLevel: (cb: (l: Level) => void) => on('SeslenLevel', cb),
  onState: (cb: (s: { running: boolean; error: string | null }) => void) => on('SeslenState', cb),
  onModelProgress: (cb: (p: ModelProgress) => void) => on('SeslenModel', cb),
  onPower: (cb: (p: PowerState) => void) => on('SeslenPower', cb),
};

/** Mikrofon ve bildirim izinlerini ister. Mikrofon verilmezse false döner. */
export async function requestPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }
  const wanted: Permission[] = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
  if (Number(Platform.Version) >= 33) {
    wanted.push(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  }
  const res = await PermissionsAndroid.requestMultiple(wanted);
  return res[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] === PermissionsAndroid.RESULTS.GRANTED;
}
