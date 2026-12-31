import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  countSampleLogs,
  getAllDrinks,
  getAppSettings,
  getRecentFrequentDrinks,
  setAppSetting,
} from '../db/repository';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type DrinkLogRecord,
  type DrinkRecord,
} from '../db/types';
import {
  DEFAULT_GEMINI_MODEL,
  getGeminiConfigStatus,
} from '../services/secureKeys';

export interface LogModalOpenOptions {
  drink?: DrinkRecord;
  editLog?: DrinkLogRecord;
  startWithScanner?: boolean;
}

export interface LogModalState extends LogModalOpenOptions {
  visible: boolean;
}

interface AppContextValue {
  ready: boolean;
  settings: AppSettings;
  drinks: DrinkRecord[];
  recentFrequentDrinks: DrinkRecord[];
  sampleCount: number;
  dataVersion: number;
  geminiConfigured: boolean;
  geminiModel: string;
  logModalState: LogModalState;
  updateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => Promise<void>;
  refreshAll: () => Promise<void>;
  refreshGeminiConfig: () => Promise<void>;
  bumpDataVersion: () => Promise<void>;
  openLogModal: (options?: LogModalOpenOptions) => void;
  closeLogModal: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [drinks, setDrinks] = useState<DrinkRecord[]>([]);
  const [recentFrequentDrinks, setRecentFrequentDrinks] = useState<DrinkRecord[]>([]);
  const [sampleCount, setSampleCount] = useState(0);
  const [dataVersion, setDataVersion] = useState(0);
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [geminiModel, setGeminiModel] = useState<string>(DEFAULT_GEMINI_MODEL);
  const [logModalState, setLogModalState] = useState<LogModalState>({ visible: false });

  const refreshGeminiConfig = useCallback(async () => {
    const status = await getGeminiConfigStatus();
    setGeminiConfigured(status.configured);
    setGeminiModel(status.model);
  }, []);

  const refreshAll = useCallback(async () => {
    const [loadedSettings, allDrinks, recent, samples, gemini] = await Promise.all([
      getAppSettings(),
      getAllDrinks(),
      getRecentFrequentDrinks(10),
      countSampleLogs(),
      getGeminiConfigStatus(),
    ]);
    setSettings(loadedSettings);
    setDrinks(allDrinks);
    setRecentFrequentDrinks(recent);
    setSampleCount(samples);
    setGeminiConfigured(gemini.configured);
    setGeminiModel(gemini.model);
    setDataVersion((v) => v + 1);
  }, []);

  const bumpDataVersion = useCallback(async () => {
    const [allDrinks, recent, samples] = await Promise.all([
      getAllDrinks(),
      getRecentFrequentDrinks(10),
      countSampleLogs(),
    ]);
    setDrinks(allDrinks);
    setRecentFrequentDrinks(recent);
    setSampleCount(samples);
    setDataVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await refreshAll();
      } catch (err) {
        console.error('Failed to initialize PourTracker database:', err);
      } finally {
        if (mounted) setReady(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [refreshAll]);

  const updateSetting = useCallback(
    async <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
      setSettings((prev) => ({ ...prev, [key]: value }));
      await setAppSetting(key, String(value));
      setDataVersion((v) => v + 1);
    },
    []
  );

  const openLogModal = useCallback((options?: LogModalOpenOptions) => {
    setLogModalState({
      visible: true,
      drink: options?.drink,
      editLog: options?.editLog,
      startWithScanner: options?.startWithScanner,
    });
  }, []);

  const closeLogModal = useCallback(() => {
    setLogModalState({ visible: false });
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      settings,
      drinks,
      recentFrequentDrinks,
      sampleCount,
      dataVersion,
      geminiConfigured,
      geminiModel,
      logModalState,
      updateSetting,
      refreshAll,
      refreshGeminiConfig,
      bumpDataVersion,
      openLogModal,
      closeLogModal,
    }),
    [
      ready,
      settings,
      drinks,
      recentFrequentDrinks,
      sampleCount,
      dataVersion,
      geminiConfigured,
      geminiModel,
      logModalState,
      updateSetting,
      refreshAll,
      refreshGeminiConfig,
      bumpDataVersion,
      openLogModal,
      closeLogModal,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider.');
  }
  return ctx;
}
