import { useMemo, useState } from 'react'
import type {
  AppInfo,
  AppSettings,
  GameStats,
  InstalledGame,
  SnapshotInfo
} from '@shared/types'
import { BUILTIN_GAMES } from '../games/registry'
import { ConfirmDialog } from './ConfirmDialog'
import { FolderIcon, TrashIcon } from './Icons'
import { Modal } from './Modal'

interface SettingsDialogProps {
  settings: AppSettings
  info: AppInfo | null
  games: InstalledGame[]
  stats: Record<string, GameStats>
  snapshots: Record<string, SnapshotInfo>
  onUpdate: (patch: Partial<AppSettings>) => Promise<void>
  onClose: () => void
  onOpenDataDir: () => void
  onOpenLogs: () => void
  onChooseDataDir: () => void
  onExportData: () => void
  onResetData: () => void
  onResetGame: (gameId: string) => void
}

export function SettingsDialog({
  settings,
  info,
  games,
  stats,
  snapshots,
  onUpdate,
  onClose,
  onOpenDataDir,
  onOpenLogs,
  onChooseDataDir,
  onExportData,
  onResetData,
  onResetGame
}: SettingsDialogProps): React.JSX.Element {
  const [saving, setSaving] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)

  const update = async (patch: Partial<AppSettings>): Promise<void> => {
    setSaving(true)
    try {
      await onUpdate(patch)
    } finally {
      setSaving(false)
    }
  }

  const gameRows = useMemo(
    () =>
      [
        ...BUILTIN_GAMES.filter((game) => game.available).map((game) => ({
          id: game.id,
          name: game.name
        })),
        ...games.map((game) => ({ id: game.id, name: game.name }))
      ].filter(
        (game) => (stats[game.id]?.plays ?? 0) > 0 || Boolean(snapshots[game.id])
      ),
    [games, snapshots, stats]
  )

  return (
    <Modal
      title="设置"
      subtitle="偏好会立即保存，并在下一局游戏生效。"
      width={600}
      onClose={onClose}
    >
      <section className="settings-section">
        <h3>游戏体验</h3>

        <label className="setting-row">
          <span>
            <strong>音效</strong>
            <small>纸牌点击、发牌与胜利提示音</small>
          </span>
          <input
            type="checkbox"
            className="switch"
            checked={settings.sound}
            disabled={saving}
            onChange={(event) => void update({ sound: event.target.checked })}
          />
        </label>

        <div className="setting-row">
          <span>
            <strong>抽牌张数</strong>
            <small>纸牌默认每次从牌堆翻开的张数</small>
          </span>
          <div className="segmented">
            {[1, 3].map((count) => (
              <button
                key={count}
                className={settings.drawCount === count ? 'active' : ''}
                disabled={saving}
                onClick={() => void update({ drawCount: count === 3 ? 3 : 1 })}
              >
                抽 {count}
              </button>
            ))}
          </div>
        </div>

        <label className="setting-row">
          <span>
            <strong>显示计时</strong>
            <small>在游戏工具栏中显示本局用时</small>
          </span>
          <input
            type="checkbox"
            className="switch"
            checked={settings.showTimer}
            disabled={saving}
            onChange={(event) => void update({ showTimer: event.target.checked })}
          />
        </label>
      </section>

      <section className="settings-section">
        <h3>数据与备份</h3>
        <div className="data-dir">
          <code title={info?.dataDir ?? ''}>{info?.dataDir ?? '加载中…'}</code>
          <button className="btn ghost" onClick={onOpenDataDir}>
            <FolderIcon size={15} />
            打开
          </button>
        </div>
        <div className="data-dir">
          <code title={info?.logPath ?? ''}>{info?.logPath ?? '日志尚未初始化'}</code>
          <button className="btn ghost" onClick={onOpenLogs}>
            <FolderIcon size={15} />
            打开日志
          </button>
        </div>
        <p className="settings-note">
          数据目录可以放在任意位置，日志会跟着一起迁移。更改目录会复制现有数据，重启后生效。
        </p>
        <div className="settings-actions">
          <button className="btn ghost" onClick={onChooseDataDir}>
            更改数据目录
          </button>
          <button className="btn ghost" onClick={onExportData}>
            导出数据
          </button>
          <button className="btn danger-ghost" onClick={() => setResetOpen(true)}>
            <TrashIcon size={15} />
            重置全部
          </button>
        </div>
      </section>

      {gameRows.length > 0 ? (
        <section className="settings-section">
          <h3>游戏数据</h3>
          <div className="game-data-list">
            {gameRows.map((game) => (
              <div className="game-data-row" key={game.id}>
                <div>
                  <strong>{game.name}</strong>
                  <small>
                    最佳 {stats[game.id]?.bestScore ?? 0} · 游玩 {stats[game.id]?.plays ?? 0} 次
                    {snapshots[game.id] ? ' · 有未完成对局' : ''}
                  </small>
                </div>
                <button className="btn ghost small" onClick={() => onResetGame(game.id)}>
                  单游戏清零
                </button>
              </div>
            ))}
          </div>
          <p className="settings-note">清零会删除该游戏的成绩与未完成快照，不影响其他游戏。</p>
        </section>
      ) : null}

      {info ? (
        <section className="settings-section">
          <h3>关于</h3>
          <dl className="about-grid">
            <div>
              <dt>应用版本</dt>
              <dd>v{info.version}</dd>
            </div>
            <div>
              <dt>Electron</dt>
              <dd>{info.electron}</dd>
            </div>
            <div>
              <dt>Chromium</dt>
              <dd>{info.chrome}</dd>
            </div>
            <div>
              <dt>游戏包 API</dt>
              <dd>v1</dd>
            </div>
          </dl>
        </section>
      ) : null}

      {resetOpen ? (
        <ConfirmDialog
          title="重置全部数据"
          danger
          confirmLabel="重置并重启"
          message={
            <>
              所有导入游戏、成绩、存档、设置与窗口状态都会被删除，且无法恢复。
              <br />
              建议先「导出数据」再继续。
            </>
          }
          onConfirm={() => {
            setResetOpen(false)
            onResetData()
          }}
          onClose={() => setResetOpen(false)}
        />
      ) : null}
    </Modal>
  )
}
