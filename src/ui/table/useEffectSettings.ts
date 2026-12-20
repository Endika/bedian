import { useEffect, useState } from 'preact/hooks';
import type { EffectSettings } from '../../application/effects/effectSettings';
import { useServices } from '../services/ServicesProvider';

/** What the person chose for the effects and sounds of a fight, and how to change it: every place that reads it follows the others. */
export function useEffectSettings() {
  const { effectSettings } = useServices();
  const [settings, setSettings] = useState<EffectSettings>(effectSettings.get);
  useEffect(() => {
    setSettings(effectSettings.get());
    return effectSettings.subscribe(setSettings);
  }, [effectSettings]);
  return { settings, change: effectSettings.update };
}
