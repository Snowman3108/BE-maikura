import { Download, FileCode, Layers, Package } from 'lucide-react';
import { ABILITIES } from '../data/abilities';

interface InstallGuideProps {
  onDownloadAddon: () => void;
  onDownloadBp: () => void;
  onDownloadRp: () => void;
}

export function InstallGuide({
  onDownloadAddon,
  onDownloadBp,
  onDownloadRp,
}: InstallGuideProps) {
  return (
    <div className="mx-auto w-full max-w-[1060px] px-6 py-8">
      <div className="border-b border-white/10 pb-5">
        <h2 className="text-xl font-bold text-slate-100">
          ダウンロード・導入・役職タグ管理ガイド
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          タグを付けるだけで専用武器・スキル・ウルトが自動配布され、HP増加とクールタイム表示が自動で有効になります。
        </p>
      </div>

      {/* Download Options */}
      <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
        <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#121721] p-5">
          <div>
            <Package className="h-5 w-5 text-orange-400" />
            <h3 className="mt-3 text-base font-bold text-slate-100">
              一括パック (.mcaddon)
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              ビヘイビアーパックとリソースパック（3Dモデル・武器・テクスチャ）をまとめたおすすめ形式です。開くだけで両方まとめて導入されます。
            </p>
          </div>
          <button
            type="button"
            onClick={onDownloadAddon}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-orange-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-orange-500"
          >
            <Download className="h-3.5 w-3.5" />
            .mcaddon をダウンロード
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#121721] p-5">
          <div>
            <FileCode className="h-5 w-5 text-sky-400" />
            <h3 className="mt-3 text-base font-bold text-slate-100">
              アドオン本体 (.mcpack)
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              日本語コメント付きの scripts/main.js（役職tag管理・画面揺れ＆鈍足・OBB判定）、専用武器{ABILITIES.length}種、技巻物{ABILITIES.length * 2}種を含むBP単体です。
            </p>
          </div>
          <button
            type="button"
            onClick={onDownloadBp}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-white/10"
          >
            <Download className="h-3.5 w-3.5" />
            BP .mcpack をダウンロード
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#121721] p-5">
          <div>
            <Layers className="h-5 w-5 text-teal-400" />
            <h3 className="mt-3 text-base font-bold text-slate-100">
              テクスチャ＆3D (.mcpack)
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              {ABILITIES.length}属性の3Dモデル(.geo.json)、滑らかなアニメ、64×64テクスチャ、専用武器{ABILITIES.length}種＆巻物{ABILITIES.length * 2}種の16×16アイコン入りRP単体です。
            </p>
          </div>
          <button
            type="button"
            onClick={onDownloadRp}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-white/10"
          >
            <Download className="h-3.5 w-3.5" />
            RP .mcpack をダウンロード
          </button>
        </div>
      </div>

      {/* Step by step import */}
      <section className="mt-10 space-y-4">
        <h3 className="text-base font-bold text-slate-100">
          統合版への導入手順（3ステップ）
        </h3>
        <ol className="space-y-3 text-sm leading-relaxed text-slate-300">
          <li className="border-b border-white/10 pb-3">
            <span className="mr-2 font-mono text-xs text-slate-400">01.</span>
            ダウンロードした <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs">ElementalCraft_PvP.mcaddon</code> をダブルクリック（スマホ・iPadは「共有 ＞ Minecraftで開く」）します。
          </li>
          <li className="border-b border-white/10 pb-3">
            <span className="mr-2 font-mono text-xs text-slate-400">02.</span>
            ワールド設定 ＞「ビヘイビアーパック」「リソースパック」で両方を有効にします。実験的機能（ホリデークリエイター機能等）は基本不要です（古いバージョンで動かない場合のみ <strong className="text-slate-100">ベータ API</strong> をオンにしてください）。
          </li>
          <li className="pb-1">
            <span className="mr-2 font-mono text-xs text-slate-400">03.</span>
            チャット欄に <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs">/tag @s add fire</code>（または <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs">/function role_fire</code>）を入力すると、武器・スキル・ウルトの自動配布とHP増加、画面下のクールタイム常時表示が自動で始まります。
          </li>
        </ol>
      </section>

      {/* Tag Role Table */}
      <section className="mt-10">
        <h3 className="text-base font-bold text-slate-100">
          役職タグ・専用武器・HP増加一覧
        </h3>
        <div className="mt-3 overflow-x-auto rounded-xl border border-white/10 bg-[#121721]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                <th className="px-4 py-3 font-medium">属性</th>
                <th className="px-4 py-3 font-medium">付与コマンド (tag)</th>
                <th className="px-4 py-3 font-medium">自動配布される専用武器</th>
                <th className="px-4 py-3 font-medium">増加HP</th>
                <th className="px-4 py-3 font-medium">通常 / ウルト</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-slate-300">
              {ABILITIES.map((ab) => (
                <tr key={ab.id}>
                  <td className="px-4 py-3 font-semibold whitespace-nowrap" style={{ color: ab.accentHex }}>
                    {ab.styleJa}・{ab.nameJa}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] whitespace-nowrap">
                    <div>/tag @s add {ab.roleTag}</div>
                    <div className="text-slate-400">/function role_{ab.roleTag}</div>
                  </td>
                  <td className="px-4 py-3 text-[11px]">
                    <div className="font-semibold text-slate-100">
                      {ab.weapon.nameJa}（{ab.weapon.attackDamage} dmg）
                    </div>
                    <div className="text-slate-400">{ab.weapon.summaryJa}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] whitespace-nowrap text-emerald-300">
                    +{ab.bonusHpHearts * 2} HP（+{ab.bonusHpHearts}♥）
                  </td>
                  <td className="px-4 py-3 text-[11px] whitespace-nowrap">
                    <div>{ab.skill.nameJa}</div>
                    <div className="text-slate-400">{ab.ult.nameJa}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modding Tips */}
      <section className="mt-10 rounded-xl border border-white/10 bg-[#121721] p-6">
        <h3 className="text-base font-bold text-slate-100">
          改造のコツ
        </h3>
        <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-300">
          <li>
            ・<strong>役職のHP・武器・追加効果を変える：</strong> <code className="font-mono text-slate-100">scripts/main.js</code> 先頭の <code className="font-mono text-slate-100">ROLE_CONFIG</code> を書き換えるだけです。
          </li>
          <li>
            ・<strong>画面揺れ・自分への鈍足・威力を変える：</strong> 同じファイルの <code className="font-mono text-slate-100">ABILITY_CONFIG</code> で <code className="font-mono text-slate-100">selfShakeIntensity</code> や <code className="font-mono text-slate-100">selfSlowDurationSec</code> を調整できます。
          </li>
          <li>
            ・<strong>別の役職へ切り替える：</strong> <code className="font-mono text-slate-100">/function role_water</code> のように実行すると、古い武器と巻物を自動回収してから新しい装備とHPを付与します。
          </li>
        </ul>
      </section>
    </div>
  );
}
