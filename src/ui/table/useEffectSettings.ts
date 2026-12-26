import { useEffect, useState } from 'preact/hooks';
import type { EffectSettings } from '../../application/effects/effectSettings';
import { useServices } from '../services/ServicesProvider';

/** Every place that reads it stays in step. */
export function useEffectSettings() {
  const { effectSettings } = useServices();
  const [settings, setSettings] = useState<EffectSettings>(effectSettings.get);
  useEffect(() => {
    setSettings(effectSettings.get());
    return effectSettings.subscribe(setSettings);
  }, [effectSettings]);
  return { settings, change: effectSettings.update };
}
