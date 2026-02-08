import { useState } from 'react';
import { Save, Volume2, Globe, Shield } from 'lucide-react';

interface Preferences {
  voiceSpeed: number;
  voicePitch: number;
  language: string;
  confirmActions: boolean;
  autoDescribePages: boolean;
  theme: string;
}

export default function Settings() {
  const [preferences, setPreferences] = useState<Preferences>({
    voiceSpeed: 1.0,
    voicePitch: 1.0,
    language: 'en-US',
    confirmActions: true,
    autoDescribePages: false,
    theme: 'dark',
  });

  const [saved, setSaved] = useState(false);

  const handleSave = async () => {
    // TODO: Save to backend
    console.log('Saving preferences:', preferences);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="space-y-8 max-w-2xl">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold">Settings</h1>
        <p className="text-dark-400 mt-1">Customize your EchoSight experience</p>
      </div>

      {/* Voice Settings */}
      <div className="card">
        <div className="flex items-center gap-3 mb-6">
          <Volume2 className="w-5 h-5 text-primary-500" />
          <h2 className="text-lg font-semibold">Voice Settings</h2>
        </div>

        <div className="space-y-6">
          <div>
            <label className="block text-sm font-medium mb-2">
              Speech Speed: {preferences.voiceSpeed.toFixed(1)}x
            </label>
            <input
              type="range"
              min="0.5"
              max="2"
              step="0.1"
              value={preferences.voiceSpeed}
              onChange={(e) =>
                setPreferences({ ...preferences, voiceSpeed: parseFloat(e.target.value) })
              }
              className="w-full accent-primary-500"
            />
            <div className="flex justify-between text-xs text-dark-400 mt-1">
              <span>Slower</span>
              <span>Faster</span>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">
              Voice Pitch: {preferences.voicePitch.toFixed(1)}
            </label>
            <input
              type="range"
              min="0.5"
              max="1.5"
              step="0.1"
              value={preferences.voicePitch}
              onChange={(e) =>
                setPreferences({ ...preferences, voicePitch: parseFloat(e.target.value) })
              }
              className="w-full accent-primary-500"
            />
            <div className="flex justify-between text-xs text-dark-400 mt-1">
              <span>Lower</span>
              <span>Higher</span>
            </div>
          </div>
        </div>
      </div>

      {/* Language Settings */}
      <div className="card">
        <div className="flex items-center gap-3 mb-6">
          <Globe className="w-5 h-5 text-primary-500" />
          <h2 className="text-lg font-semibold">Language</h2>
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">Speech Language</label>
          <select
            value={preferences.language}
            onChange={(e) => setPreferences({ ...preferences, language: e.target.value })}
            className="input w-full"
          >
            <option value="en-US">English (US)</option>
            <option value="en-GB">English (UK)</option>
            <option value="es-ES">Spanish</option>
            <option value="fr-FR">French</option>
            <option value="de-DE">German</option>
            <option value="it-IT">Italian</option>
            <option value="pt-BR">Portuguese (Brazil)</option>
            <option value="ja-JP">Japanese</option>
            <option value="zh-CN">Chinese (Simplified)</option>
          </select>
        </div>
      </div>

      {/* Behavior Settings */}
      <div className="card">
        <div className="flex items-center gap-3 mb-6">
          <Shield className="w-5 h-5 text-primary-500" />
          <h2 className="text-lg font-semibold">Behavior</h2>
        </div>

        <div className="space-y-4">
          <label className="flex items-center justify-between cursor-pointer">
            <div>
              <p className="font-medium">Confirm before actions</p>
              <p className="text-sm text-dark-400">
                Ask for confirmation before clicking or submitting
              </p>
            </div>
            <input
              type="checkbox"
              checked={preferences.confirmActions}
              onChange={(e) =>
                setPreferences({ ...preferences, confirmActions: e.target.checked })
              }
              className="w-5 h-5 rounded accent-primary-500"
            />
          </label>

          <label className="flex items-center justify-between cursor-pointer">
            <div>
              <p className="font-medium">Auto-describe new pages</p>
              <p className="text-sm text-dark-400">
                Automatically describe pages when you navigate
              </p>
            </div>
            <input
              type="checkbox"
              checked={preferences.autoDescribePages}
              onChange={(e) =>
                setPreferences({ ...preferences, autoDescribePages: e.target.checked })
              }
              className="w-5 h-5 rounded accent-primary-500"
            />
          </label>
        </div>
      </div>

      {/* Save Button */}
      <div className="flex items-center gap-4">
        <button onClick={handleSave} className="btn-primary flex items-center gap-2">
          <Save className="w-4 h-4" />
          Save Settings
        </button>
        {saved && <span className="text-green-500">Settings saved!</span>}
      </div>
    </div>
  );
}
