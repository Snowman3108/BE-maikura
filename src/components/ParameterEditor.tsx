import { useEffect, useRef } from 'react';
import { RotateCcw } from 'lucide-react';
import { ABILITIES, ABILITY_BY_ID } from '../data/abilities';
import type {
  AbilityParamsMap,
  CustomMoveParams,
  ElementId,
  WeaponExportMode,
} from '../types/addon';
import {
  createEntityTextureCanvas,
  createItemIconCanvas,
  createWeaponIconCanvas,
} from '../lib/textureGenerator';

interface ParameterEditorProps {
  selectedId: ElementId;
  onSelectAbility: (id: ElementId) => void;
  paramsMap: AbilityParamsMap;
  onChangeParams: (next: AbilityParamsMap) => void;
  onResetAbility: (id: ElementId) => void;
  weaponMode: WeaponExportMode;
  onChangeWeaponMode: (mode: WeaponExportMode) => void;
}

function TexturePreview({ abilityId }: { abilityId: ElementId }) {
  const atlasRef = useRef<HTMLCanvasElement | null>(null);
  const weaponIconRef = useRef<HTMLCanvasElement | null>(null);
  const skillIconRef = useRef<HTMLCanvasElement | null>(null);
  const ultIconRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const ab = ABILITY_BY_ID[abilityId];
    if (atlasRef.current) {
      const src = createEntityTextureCanvas(ab);
      const ctx = atlasRef.current.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, 128, 128);
      ctx.drawImage(src, 0, 0, 128, 128);
    }
    if (weaponIconRef.current) {
      const src = createWeaponIconCanvas(ab);
      const ctx = weaponIconRef.current.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, 48, 48);
      ctx.drawImage(src, 0, 0, 48, 48);
    }
    if (skillIconRef.current) {
      const src = createItemIconCanvas(ab, false);
      const ctx = skillIconRef.current.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, 48, 48);
      ctx.drawImage(src, 0, 0, 48, 48);
    }
    if (ultIconRef.current) {
      const src = createItemIconCanvas(ab, true);
      const ctx = ultIconRef.current.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, 48, 48);
      ctx.drawImage(src, 0, 0, 48, 48);
    }
  }, [abilityId]);

  const ab = ABILITY_BY_ID[abilityId];

  return (
    <div className="flex flex-wrap items-center gap-6 border-t border-white/10 pt-5">
      <div className="flex items-center gap-3">
        <canvas
          ref={atlasRef}
          width={128}
          height={128}
          className="h-16 w-16 rounded border border-white/10 [image-rendering:pixelated]"
        />
        <div className="text-xs leading-relaxed text-slate-400">
          <div className="font-semibold text-slate-200">
            書き出し用 64×64 エンティティテクスチャ
          </div>
          <div>左上：メイン / 右上：サブ / 左下：発光芯 / 右下：暗部</div>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="flex flex-col items-center gap-1">
            <canvas
              ref={weaponIconRef}
              width={48}
              height={48}
              className="h-10 w-10 rounded border border-white/15 bg-[#0B0E14] [image-rendering:pixelated]"
            />
            <span className="text-[10px] text-slate-400">武器</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <canvas
              ref={skillIconRef}
              width={48}
              height={48}
              className="h-10 w-10 rounded border border-white/10 bg-[#0B0E14] [image-rendering:pixelated]"
            />
            <span className="text-[10px] text-slate-400">スキル</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <canvas
              ref={ultIconRef}
              width={48}
              height={48}
              className="h-10 w-10 rounded border border-white/10 bg-[#0B0E14] [image-rendering:pixelated]"
            />
            <span className="text-[10px] text-slate-400">奥義</span>
          </div>
        </div>
        <div className="text-xs leading-relaxed text-slate-400">
          <div className="font-semibold text-slate-200">
            自動配布アイテムアイコン (16×16)
          </div>
          <div>{ab.weapon.nameJa} / {ab.skill.nameJa} / {ab.ult.nameJa}</div>
        </div>
      </div>
    </div>
  );
}

interface SliderRowProps {
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
  note?: string;
  onChange: (v: number) => void;
}

function SliderRow({
  label,
  unit,
  value,
  min,
  max,
  step,
  note,
  onChange,
}: SliderRowProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-medium text-slate-200">{label}</span>
        <span className="font-mono tabular-nums text-slate-100">
          {value.toFixed(step < 1 ? 2 : 0)}
          <span className="ml-0.5 text-slate-400">{unit}</span>
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="studio-slider w-full"
      />
      {note && <p className="text-[11px] text-slate-400">{note}</p>}
    </div>
  );
}

export function ParameterEditor({
  selectedId,
  onSelectAbility,
  paramsMap,
  onChangeParams,
  onResetAbility,
  weaponMode,
  onChangeWeaponMode,
}: ParameterEditorProps) {
  const ab = ABILITY_BY_ID[selectedId];
  const current = paramsMap[selectedId];

  const updateRoleField = (
    field:
      | 'bonusHpHearts'
      | 'weaponDamage'
      | 'weaponSwingDelaySec'
      | 'weaponSwingCooldownSec'
      | 'ultChargeOffsetForward',
    val: number
  ) => {
    onChangeParams({
      ...paramsMap,
      [selectedId]: {
        ...current,
        [field]: val,
      },
    });
  };

  const toggleUltFollow = () => {
    onChangeParams({
      ...paramsMap,
      [selectedId]: {
        ...current,
        ultFollowCaster: !current.ultFollowCaster,
        ultChargeOffsetForward: !current.ultFollowCaster
          ? 0
          : Math.max(1.5, current.ultChargeOffsetForward || 2.4),
      },
    });
  };

  const updateMoveField = (
    kind: 'skill' | 'ult',
    field: keyof CustomMoveParams,
    val: number
  ) => {
    onChangeParams({
      ...paramsMap,
      [selectedId]: {
        ...current,
        [kind]: {
          ...current[kind],
          [field]: val,
        },
      },
    });
  };

  return (
    <div
      className="mx-auto w-full max-w-[1160px] px-6 py-8"
      style={{ ['--slider-accent' as string]: ab.accentHex }}
    >
      {/* Header & Ability Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h2 className="text-xl font-bold text-slate-100">
            パラメータ調整（役職HP・専用武器・反動・当たり判定）
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            ここで変更した数値は、3Dビューの揺れ・当たり判定枠とダウンロードする scripts/main.js の両方に即反映されます。
          </p>
        </div>

        <button
          type="button"
          onClick={() => onResetAbility(selectedId)}
          className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-white/5 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          この属性を初期値に戻す
        </button>
      </div>

      {/* Ability Selector */}
      <div className="mt-5 flex flex-wrap gap-1.5">
        {ABILITIES.map((item) => {
          const active = item.id === selectedId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectAbility(item.id)}
              className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'text-white'
                  : 'bg-[#141923] text-slate-400 hover:text-slate-100'
              }`}
              style={active ? { backgroundColor: item.accentHex } : undefined}
            >
              {item.styleJa}・{item.nameJa}
            </button>
          );
        })}
      </div>

      <p className="mt-4 max-w-3xl text-sm leading-relaxed text-slate-300">
        {ab.descriptionJa}
      </p>

      {/* Role Tag, Max HP Boost & Signature Weapon Config */}
      <section className="mt-5 rounded-xl border border-white/10 bg-[#121721] p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/10 pb-3">
          <div>
            <div className="text-xs text-slate-400">
              役職タグ管理（タグを付けると武器・スキル・HP増加・クールタイム表示が自動有効化）
            </div>
            <h3 className="mt-0.5 text-base font-bold text-slate-100">
              専用武器：{ab.weapon.nameJa}
            </h3>
            <p className="mt-1 text-xs text-slate-400">{ab.weapon.summaryJa}</p>
          </div>
          <code className="rounded bg-white/10 px-2.5 py-1 font-mono text-xs text-slate-100">
            /tag @s add {ab.roleTag}
          </code>
        </div>

        {/* Weapon Export Mode Switch */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0D1118] px-4 py-3">
          <div className="text-xs leading-relaxed text-slate-300">
            <div className="font-semibold text-slate-100">ゲーム内の武器表示・左クリック方式</div>
            <div className="text-[11px] text-slate-400">
              {weaponMode === '3d'
                ? '3D武器モデルを子ボーンに分離し、手首（rightItem）を固定せず通常スイングできるようにしたモードです。'
                : 'Attachableを省いて16×16の標準剣形式で書き出し、どの統合版バージョンでも確実に左クリックで振れるモードです。'}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-[#141923] p-1 text-xs">
            <button
              type="button"
              onClick={() => onChangeWeaponMode('3d')}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 font-medium transition-colors ${
                weaponMode === '3d'
                  ? 'bg-orange-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              3D武器モデル
            </button>
            <button
              type="button"
              onClick={() => onChangeWeaponMode('vanilla_hand')}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 font-medium transition-colors ${
                weaponMode === 'vanilla_hand'
                  ? 'bg-orange-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              標準剣スイング優先
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2">
          <SliderRow
            label="増加する最大HP（ハート数）"
            unit={` ハート (+${current.bonusHpHearts * 2} HP)`}
            value={current.bonusHpHearts}
            min={0}
            max={30}
            step={2}
            note="健康増進（health_boost）で付与します。2ハート刻み（+4 HPずつ）で統合版の実際の増加量と完全一致します。"
            onChange={(v) => updateRoleField('bonusHpHearts', v)}
          />
          <SliderRow
            label="専用3D武器の攻撃力"
            unit=" dmg"
            value={current.weaponDamage}
            min={3}
            max={14}
            step={1}
            note={`アイテムID: ${ab.weapon.itemId}`}
            onChange={(v) => updateRoleField('weaponDamage', v)}
          />
          <SliderRow
            label="振りかぶり待機時間（溜め）"
            unit="秒"
            value={current.weaponSwingDelaySec}
            min={0.05}
            max={0.8}
            step={0.05}
            note="武器を振る前に一瞬タメを作って重みを出し、攻撃を視認しやすくします。"
            onChange={(v) => updateRoleField('weaponSwingDelaySec', v)}
          />
          <SliderRow
            label="次の攻撃までの間隔（クールタイム）"
            unit="秒"
            value={current.weaponSwingCooldownSec}
            min={0.3}
            max={2.0}
            step={0.05}
            note="連打を防ぎ、1発ごとの駆け引きと固有モーションを活かします。"
            onChange={(v) => updateRoleField('weaponSwingCooldownSec', v)}
          />
        </div>
      </section>

      {/* Two-Column Balanced Editor (Skill / Ult) */}
      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-2">
        {/* Normal Skill */}
        <section className="rounded-xl border border-white/10 bg-[#121721] p-6">
          <div className="border-b border-white/10 pb-3">
            <div className="text-xs text-slate-400">通常スキル</div>
            <h3 className="mt-0.5 text-lg font-bold text-slate-100">
              {ab.skill.nameJa}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              {ab.skill.summaryJa}
            </p>
          </div>

          <div className="mt-5 space-y-4">
            <SliderRow
              label="ダメージ"
              unit=" (ハート×0.5)"
              value={current.skill.damage}
              min={2}
              max={20}
              step={1}
              onChange={(v) => updateMoveField('skill', 'damage', v)}
            />
            <SliderRow
              label="クールタイム"
              unit="秒"
              value={current.skill.cooldownSec}
              min={1}
              max={15}
              step={0.5}
              onChange={(v) => updateMoveField('skill', 'cooldownSec', v)}
            />
            <SliderRow
              label="攻撃アニメ再生時間"
              unit="秒"
              value={current.skill.activeDurationSec}
              min={0.5}
              max={2.2}
              step={0.05}
              onChange={(v) => updateMoveField('skill', 'activeDurationSec', v)}
            />
            <SliderRow
              label="前進距離"
              unit="ブロック"
              value={current.skill.travelDistance}
              min={3}
              max={14}
              step={0.5}
              onChange={(v) => updateMoveField('skill', 'travelDistance', v)}
            />
            <SliderRow
              label="ノックバック（横）"
              unit="強さ"
              value={current.skill.knockbackHorizontal}
              min={0.2}
              max={3.5}
              step={0.1}
              onChange={(v) => updateMoveField('skill', 'knockbackHorizontal', v)}
            />

            {/* Self Recoil: Camera Shake & Slowness */}
            <div className="border-t border-white/10 pt-4">
              <div className="mb-3 text-xs font-semibold text-amber-300">
                発動者への反動（画面揺れ＆鈍足）
              </div>
              <div className="grid grid-cols-2 gap-4">
                <SliderRow
                  label="画面揺れの強さ"
                  unit=""
                  value={current.skill.selfShakeIntensity}
                  min={0}
                  max={1.2}
                  step={0.05}
                  onChange={(v) => updateMoveField('skill', 'selfShakeIntensity', v)}
                />
                <SliderRow
                  label="画面揺れの秒数"
                  unit="秒"
                  value={current.skill.selfShakeDurationSec}
                  min={0}
                  max={1.2}
                  step={0.05}
                  onChange={(v) => updateMoveField('skill', 'selfShakeDurationSec', v)}
                />
                <SliderRow
                  label="自分の鈍足時間"
                  unit="秒"
                  value={current.skill.selfSlowDurationSec}
                  min={0}
                  max={2.5}
                  step={0.05}
                  onChange={(v) => updateMoveField('skill', 'selfSlowDurationSec', v)}
                />
                <SliderRow
                  label="鈍足レベル"
                  unit={` (Lv.${current.skill.selfSlowAmplifier + 1})`}
                  value={current.skill.selfSlowAmplifier}
                  min={0}
                  max={4}
                  step={1}
                  onChange={(v) => updateMoveField('skill', 'selfSlowAmplifier', v)}
                />
              </div>
            </div>

            <div className="border-t border-white/10 pt-4">
              <div className="mb-3 text-xs font-semibold text-rose-300">
                3Dモデル連動 当たり判定サイズ（ブロック）
              </div>
              <div className="grid grid-cols-3 gap-4">
                <SliderRow
                  label="横幅 X"
                  unit="m"
                  value={current.skill.hitboxWidth}
                  min={1.0}
                  max={6.5}
                  step={0.2}
                  onChange={(v) => updateMoveField('skill', 'hitboxWidth', v)}
                />
                <SliderRow
                  label="高さ Y"
                  unit="m"
                  value={current.skill.hitboxHeight}
                  min={1.0}
                  max={5.0}
                  step={0.2}
                  onChange={(v) => updateMoveField('skill', 'hitboxHeight', v)}
                />
                <SliderRow
                  label="奥行 Z"
                  unit="m"
                  value={current.skill.hitboxDepth}
                  min={1.0}
                  max={6.0}
                  step={0.2}
                  onChange={(v) => updateMoveField('skill', 'hitboxDepth', v)}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Ultimate */}
        <section className="rounded-xl border border-white/10 bg-[#121721] p-6">
          <div className="border-b border-white/10 pb-3">
            <div className="text-xs font-medium" style={{ color: ab.accentHex }}>
              ウルト奥義（待機モーション付き）
            </div>
            <h3 className="mt-0.5 text-lg font-bold text-slate-100">
              {ab.ult.nameJa}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              {ab.ult.summaryJa}
            </p>
          </div>

          <div className="mt-5 space-y-4">
            <SliderRow
              label="ダメージ"
              unit=" (ハート×0.5)"
              value={current.ult.damage}
              min={6}
              max={36}
              step={1}
              onChange={(v) => updateMoveField('ult', 'damage', v)}
            />
            <SliderRow
              label="クールタイム"
              unit="秒"
              value={current.ult.cooldownSec}
              min={8}
              max={45}
              step={1}
              onChange={(v) => updateMoveField('ult', 'cooldownSec', v)}
            />
            <SliderRow
              label="ウルト待機モーション時間"
              unit="秒"
              value={current.ult.castTimeSec}
              min={0.8}
              max={3.5}
              step={0.1}
              note="相手がモーションを見て何の技か判断・回避できる重要な溜め時間です。"
              onChange={(v) => updateMoveField('ult', 'castTimeSec', v)}
            />
            <SliderRow
              label="攻撃アニメ再生時間"
              unit="秒"
              value={current.ult.activeDurationSec}
              min={0.8}
              max={3.5}
              step={0.1}
              onChange={(v) => updateMoveField('ult', 'activeDurationSec', v)}
            />
            <SliderRow
              label="前進距離"
              unit="ブロック"
              value={current.ult.travelDistance}
              min={4}
              max={18}
              step={0.5}
              onChange={(v) => updateMoveField('ult', 'travelDistance', v)}
            />

            {/* Ult Charge Placement: Follow Caster vs Detached from Start */}
            <div className="space-y-3 rounded-lg border border-white/10 bg-[#0D1118] p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-slate-200">
                    待機モーション中の追従設定
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {current.ultFollowCaster
                      ? '発動準備中は自分についてきて、発射の瞬間に離れて飛びます。'
                      : '紫電の槍のように、最初から前方に離れた場所へ出現して固定されます。'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={toggleUltFollow}
                  className={`whitespace-nowrap shrink-0 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                    current.ultFollowCaster
                      ? 'border-sky-500/50 bg-sky-500/15 text-sky-200'
                      : 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                  }`}
                >
                  {current.ultFollowCaster ? '追従→発射' : '最初から離れて出現'}
                </button>
              </div>
              {!current.ultFollowCaster && (
                <SliderRow
                  label="最初から離して出現させる前方距離"
                  unit="m"
                  value={current.ultChargeOffsetForward}
                  min={0.5}
                  max={5.0}
                  step={0.1}
                  onChange={(v) => updateRoleField('ultChargeOffsetForward', v)}
                />
              )}
            </div>

            {/* Self Recoil: Camera Shake & Slowness */}
            <div className="border-t border-white/10 pt-4">
              <div className="mb-3 text-xs font-semibold text-amber-300">
                発動者への反動（画面揺れ＆鈍足）
              </div>
              <div className="grid grid-cols-2 gap-4">
                <SliderRow
                  label="画面揺れの強さ"
                  unit=""
                  value={current.ult.selfShakeIntensity}
                  min={0}
                  max={1.5}
                  step={0.05}
                  onChange={(v) => updateMoveField('ult', 'selfShakeIntensity', v)}
                />
                <SliderRow
                  label="画面揺れの秒数"
                  unit="秒"
                  value={current.ult.selfShakeDurationSec}
                  min={0}
                  max={1.5}
                  step={0.05}
                  onChange={(v) => updateMoveField('ult', 'selfShakeDurationSec', v)}
                />
                <SliderRow
                  label="自分の鈍足時間"
                  unit="秒"
                  value={current.ult.selfSlowDurationSec}
                  min={0}
                  max={3.5}
                  step={0.1}
                  onChange={(v) => updateMoveField('ult', 'selfSlowDurationSec', v)}
                />
                <SliderRow
                  label="鈍足レベル"
                  unit={` (Lv.${current.ult.selfSlowAmplifier + 1})`}
                  value={current.ult.selfSlowAmplifier}
                  min={0}
                  max={4}
                  step={1}
                  onChange={(v) => updateMoveField('ult', 'selfSlowAmplifier', v)}
                />
              </div>
            </div>

            <div className="border-t border-white/10 pt-4">
              <div className="mb-3 text-xs font-semibold text-rose-300">
                3Dモデル連動 当たり判定サイズ（ブロック）
              </div>
              <div className="grid grid-cols-3 gap-4">
                <SliderRow
                  label="横幅 X"
                  unit="m"
                  value={current.ult.hitboxWidth}
                  min={1.4}
                  max={8.0}
                  step={0.2}
                  onChange={(v) => updateMoveField('ult', 'hitboxWidth', v)}
                />
                <SliderRow
                  label="高さ Y"
                  unit="m"
                  value={current.ult.hitboxHeight}
                  min={1.4}
                  max={7.5}
                  step={0.2}
                  onChange={(v) => updateMoveField('ult', 'hitboxHeight', v)}
                />
                <SliderRow
                  label="奥行 Z"
                  unit="m"
                  value={current.ult.hitboxDepth}
                  min={1.4}
                  max={11.0}
                  step={0.2}
                  onChange={(v) => updateMoveField('ult', 'hitboxDepth', v)}
                />
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Live Procedural Texture & Weapon Icon Preview */}
      <div className="mt-6">
        <TexturePreview abilityId={selectedId} />
      </div>
    </div>
  );
}
