import { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { ABILITIES, ABILITY_BY_ID } from '../data/abilities';
import type { AbilityParamsMap, ElementId } from '../types/addon';
import {
  buildAnimationJson,
  buildBehaviorEntityJson,
  buildClientEntityJson,
  buildGeometryJson,
  buildLangFile,
  buildMainScriptJs,
  buildPlayerAnimationsJson,
  buildReadmeGuide,
  buildWeaponAnimationJson,
  buildWeaponAttachableJson,
  buildWeaponGeometryJson,
  downloadTextFile,
} from '../lib/bedrockExporter';

interface CodeInspectorProps {
  selectedId: ElementId;
  onSelectAbility: (id: ElementId) => void;
  paramsMap: AbilityParamsMap;
}

type FileTabKey =
  | 'script'
  | 'player_anim'
  | 'geo_ult'
  | 'geo_skill'
  | 'weapon_geo'
  | 'weapon_anim'
  | 'weapon_attachable'
  | 'animation'
  | 'bp_entity'
  | 'rp_entity'
  | 'lang'
  | 'readme';

export function CodeInspector({
  selectedId,
  onSelectAbility,
  paramsMap,
}: CodeInspectorProps) {
  const [fileTab, setFileTab] = useState<FileTabKey>('script');
  const [copied, setCopied] = useState(false);

  const ab = ABILITY_BY_ID[selectedId];
  const params = paramsMap[selectedId];

  const fileMeta = useMemo(() => {
    switch (fileTab) {
      case 'script':
        return {
          filename: 'main.js',
          path: 'ElementalPvP_BP/scripts/main.js',
          desc: `全${ABILITIES.length}属性・${ABILITIES.length * 2}技・専用3D武器スイング・ジャンプ禁止・プレイヤー全身アニメ連携をまとめたメインコード。`,
          content: buildMainScriptJs(paramsMap),
        };
      case 'player_anim':
        return {
          filename: 'elemental_player.animation.json',
          path: 'ElementalPvP_RP/animations/elemental_player.animation.json',
          desc: '武器振り・スキル・ウルト待機・ウルト発射時にプレイヤー自身に再生する全身アニメーション。',
          content: buildPlayerAnimationsJson(paramsMap),
        };
      case 'geo_ult':
        return {
          filename: `elemental_${ab.id}_ult.geo.json`,
          path: `ElementalPvP_RP/models/entity/elemental_${ab.id}_ult.geo.json`,
          desc: 'Blockbenchでそのまま開けるウルト用3Dモデル定義（16ピクセル=1ブロック）です。',
          content: buildGeometryJson(`geometry.elemental_${ab.id}_ult`, ab.ultBones),
        };
      case 'geo_skill':
        return {
          filename: `elemental_${ab.id}_skill.geo.json`,
          path: `ElementalPvP_RP/models/entity/elemental_${ab.id}_skill.geo.json`,
          desc: '通常スキル用3Dモデル定義（UVは64×64テクスチャの各象限に自動割り当て済み）。',
          content: buildGeometryJson(`geometry.elemental_${ab.id}_skill`, ab.skillBones),
        };
      case 'weapon_geo':
        return {
          filename: `elemental_${ab.id}_weapon.geo.json`,
          path: `ElementalPvP_RP/models/entity/elemental_${ab.id}_weapon.geo.json`,
          desc: 'プレイヤーの右手に装着される専用3D武器モデル（Blockbenchで編集可能）。',
          content: buildWeaponGeometryJson(ab),
        };
      case 'weapon_anim':
        return {
          filename: `elemental_${ab.id}_weapon.animation.json`,
          path: `ElementalPvP_RP/animations/elemental_${ab.id}_weapon.animation.json`,
          desc: '専用3D武器の構え＆振りかぶり待機付き固有スイングアニメーション。',
          content: buildWeaponAnimationJson(ab, params),
        };
      case 'weapon_attachable':
        return {
          filename: `${ab.id}_weapon.json`,
          path: `ElementalPvP_RP/attachables/${ab.id}_weapon.json`,
          desc: '武器アイテムと3Dモデル・テクスチャ・固有モーションを紐付ける定義。',
          content: buildWeaponAttachableJson(ab),
        };
      case 'animation':
        return {
          filename: `elemental_${ab.id}.animation.json`,
          path: `ElementalPvP_RP/animations/elemental_${ab.id}.animation.json`,
          desc: 'catmullrom補間＋終了時scale:[0,0,0]保持で残像ゼロの滑らかなアニメーション。',
          content: buildAnimationJson(ab, params),
        };
      case 'bp_entity':
        return {
          filename: `${ab.id}_ult.json`,
          path: `ElementalPvP_BP/entities/${ab.id}_ult.json`,
          desc: 'ビヘイビアー側のエンティティ定義。collision_boxサイズもパラメータと同期します。',
          content: buildBehaviorEntityJson(
            ab.entityUltId,
            params.ult.hitboxWidth,
            params.ult.hitboxHeight,
            true
          ),
        };
      case 'rp_entity':
        return {
          filename: `${ab.id}_ult.entity.json`,
          path: `ElementalPvP_RP/entity/${ab.id}_ult.entity.json`,
          desc: 'モデル・テクスチャ・アニメーションコントローラを紐付けるクライアント定義。',
          content: buildClientEntityJson(ab, true),
        };
      case 'lang':
        return {
          filename: 'ja_JP.lang',
          path: 'ElementalPvP_RP/texts/ja_JP.lang',
          desc: 'マイクラ内で表示される日本語アイテム名・エンティティ名一覧。',
          content: buildLangFile(),
        };
      case 'readme':
        return {
          filename: 'README_改造ガイド.txt',
          path: 'ElementalPvP_BP/README_改造ガイド.txt',
          desc: '導入手順と、改造するときに触るべきファイルの早見表。',
          content: buildReadmeGuide(),
        };
    }
  }, [fileTab, ab, params, paramsMap]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fileMeta.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted iframe
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1160px] px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h2 className="text-xl font-bold text-slate-100">
            コード確認・個別ファイル書き出し
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            改造しやすいように日本語コメントを豊富に入れています。単体ダウンロードも一括 .mcaddon 書き出しも可能です。
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/5"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'コピーしました' : 'コピー'}
          </button>
          <button
            type="button"
            onClick={() => downloadTextFile(fileMeta.filename, fileMeta.content)}
            className="flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-white/10 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-white/20"
          >
            <Download className="h-3.5 w-3.5" />
            このファイルをDL
          </button>
        </div>
      </div>

      {/* Element Switcher (for model/anim JSON inspection) */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1">
          {(
            [
              ['script', 'main.js（本体スクリプト）'],
              ['player_anim', '自分アニメーション'],
              ['weapon_geo', '3D武器 (.geo.json)'],
              ['weapon_anim', '武器モーション'],
              ['weapon_attachable', '武器Attachable'],
              ['geo_ult', 'ウルト3D (.geo.json)'],
              ['geo_skill', 'スキル3D (.geo.json)'],
              ['animation', '技アニメーション'],
              ['bp_entity', 'BPエンティティ'],
              ['rp_entity', 'RPエンティティ'],
              ['lang', '日本語名 (ja_JP)'],
              ['readme', '改造ガイド'],
            ] as [FileTabKey, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFileTab(key)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                fileTab === key
                  ? 'bg-white/15 text-white'
                  : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {fileTab !== 'script' &&
          fileTab !== 'player_anim' &&
          fileTab !== 'lang' &&
          fileTab !== 'readme' && (
          <div className="flex items-center gap-1">
            {ABILITIES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectAbility(item.id)}
                className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                  item.id === selectedId
                    ? 'text-white'
                    : 'bg-[#141923] text-slate-400 hover:text-white'
                }`}
                style={
                  item.id === selectedId ? { backgroundColor: item.accentHex } : undefined
                }
              >
                {item.styleJa.replace('の型', '')}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* File Info Line */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span className="font-mono text-slate-300">{fileMeta.path}</span>
        <span>{fileMeta.desc}</span>
      </div>

      {/* Code Viewer */}
      <div className="mt-2 overflow-hidden rounded-xl border border-white/10 bg-[#0D1118]">
        <pre className="max-h-[58vh] overflow-auto p-5 font-mono text-xs leading-6 text-slate-200">
          <code>{fileMeta.content}</code>
        </pre>
      </div>
    </div>
  );
}
