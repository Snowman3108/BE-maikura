import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { createDefaultParamsMap } from './data/abilities';
import type {
  AbilityParamsMap,
  ActiveTab,
  ElementId,
  WeaponExportMode,
} from './types/addon';
import {
  downloadBehaviorPack,
  downloadMcAddon,
  downloadResourcePack,
} from './lib/bedrockExporter';
import { Viewport3D } from './components/Viewport3D';
import { ParameterEditor } from './components/ParameterEditor';
import { CodeInspector } from './components/CodeInspector';
import { InstallGuide } from './components/InstallGuide';

const STORAGE_KEY = 'elemental-craft-studio-params-v3';
const WEAPON_MODE_KEY = 'elemental-craft-studio-weapon-mode-v1';

function loadInitialWeaponMode(): WeaponExportMode {
  try {
    const saved = localStorage.getItem(WEAPON_MODE_KEY);
    return saved === 'vanilla_hand' ? 'vanilla_hand' : '3d';
  } catch {
    return '3d';
  }
}

function loadInitialParams(): AbilityParamsMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultParamsMap();
    const parsed = JSON.parse(raw) as Partial<AbilityParamsMap>;
    const defaults = createDefaultParamsMap();
    for (const key of Object.keys(defaults) as ElementId[]) {
      const saved = parsed[key];
      if (saved) {
        defaults[key] = {
          bonusHpHearts: saved.bonusHpHearts ?? defaults[key].bonusHpHearts,
          weaponDamage: saved.weaponDamage ?? defaults[key].weaponDamage,
          weaponSwingDelaySec:
            saved.weaponSwingDelaySec ?? defaults[key].weaponSwingDelaySec,
          weaponSwingCooldownSec:
            saved.weaponSwingCooldownSec ?? defaults[key].weaponSwingCooldownSec,
          ultFollowCaster: saved.ultFollowCaster ?? defaults[key].ultFollowCaster,
          ultChargeOffsetForward:
            saved.ultChargeOffsetForward ?? defaults[key].ultChargeOffsetForward,
          skill: { ...defaults[key].skill, ...saved.skill },
          ult: { ...defaults[key].ult, ...saved.ult },
        };
      }
    }
    return defaults;
  } catch {
    return createDefaultParamsMap();
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('preview');
  const [selectedId, setSelectedId] = useState<ElementId>('fire');
  const [paramsMap, setParamsMap] = useState<AbilityParamsMap>(loadInitialParams);
  const [weaponMode, setWeaponMode] = useState<WeaponExportMode>(loadInitialWeaponMode);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(paramsMap));
    } catch {
      // Ignore storage quota restrictions
    }
  }, [paramsMap]);

  useEffect(() => {
    try {
      localStorage.setItem(WEAPON_MODE_KEY, weaponMode);
    } catch {
      // Ignore storage quota restrictions
    }
  }, [weaponMode]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3000);
  }, []);

  const handleDownloadAddon = useCallback(async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await downloadMcAddon(paramsMap, weaponMode);
      showToast('ElementalCraft_PvP.mcaddon をダウンロードしました');
    } catch {
      showToast('書き出しに失敗しました。もう一度お試しください');
    } finally {
      setExporting(false);
    }
  }, [exporting, paramsMap, weaponMode, showToast]);

  const handleDownloadBp = useCallback(async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await downloadBehaviorPack(paramsMap);
      showToast('ElementalCraft_BP.mcpack をダウンロードしました');
    } catch {
      showToast('BP書き出しに失敗しました');
    } finally {
      setExporting(false);
    }
  }, [exporting, paramsMap, showToast]);

  const handleDownloadRp = useCallback(async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await downloadResourcePack(paramsMap, weaponMode);
      showToast('ElementalCraft_RP_Texture.mcpack をダウンロードしました');
    } catch {
      showToast('RP書き出しに失敗しました');
    } finally {
      setExporting(false);
    }
  }, [exporting, paramsMap, weaponMode, showToast]);

  const handleResetAbility = useCallback(
    (id: ElementId) => {
      const defaults = createDefaultParamsMap();
      setParamsMap((prev) => ({
        ...prev,
        [id]: defaults[id],
      }));
      showToast('この属性のパラメータを初期値に戻しました');
    },
    [showToast]
  );

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#0B0E14] text-[#F1F5F9]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-8 border-b border-white/10 bg-[#0D1118] px-6">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('preview')}
          className="whitespace-nowrap shrink-0 font-[var(--font-display)] text-base font-bold tracking-tight text-slate-100"
        >
          Elemental Craft Studio
        </button>

        {/* Zone 2: 4 clean single-line text nav links */}
        <nav className="flex items-center gap-6 text-sm font-medium text-slate-400">
          {(
            [
              ['preview', '3Dプレビュー'],
              ['params', 'パラメータ調整'],
              ['code', 'コード確認'],
              ['guide', '導入ガイド'],
            ] as [ActiveTab, string][]
          ).map(([tab, label]) => {
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`whitespace-nowrap shrink-0 border-b-2 py-4 text-xs transition-colors sm:text-sm ${
                  isActive
                    ? 'border-orange-500 text-white'
                    : 'border-transparent hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            disabled={exporting}
            onClick={handleDownloadAddon}
            className="flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-orange-500 disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? '生成中…' : 'アドオン一括DL'}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="relative flex-1 overflow-hidden">
        {activeTab === 'preview' ? (
          <Viewport3D
            selectedId={selectedId}
            onSelectAbility={setSelectedId}
            paramsMap={paramsMap}
          />
        ) : (
          <div className="h-full overflow-y-auto">
            {activeTab === 'params' && (
              <ParameterEditor
                selectedId={selectedId}
                onSelectAbility={setSelectedId}
                paramsMap={paramsMap}
                onChangeParams={setParamsMap}
                onResetAbility={handleResetAbility}
                weaponMode={weaponMode}
                onChangeWeaponMode={setWeaponMode}
              />
            )}
            {activeTab === 'code' && (
              <CodeInspector
                selectedId={selectedId}
                onSelectAbility={setSelectedId}
                paramsMap={paramsMap}
              />
            )}
            {activeTab === 'guide' && (
              <InstallGuide
                onDownloadAddon={handleDownloadAddon}
                onDownloadBp={handleDownloadBp}
                onDownloadRp={handleDownloadRp}
              />
            )}
          </div>
        )}
      </main>

      {/* Quiet Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed top-[68px] right-6 z-50 rounded-lg border border-white/15 bg-[#161C27] px-4 py-2.5 text-xs font-medium text-slate-100 shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
