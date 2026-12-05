import { useState } from 'react'
import type { AppInfo, AppSettings } from '@shared/types'
import { FolderIcon } from './Icons'
import { Modal } from './Modal'

interface SettingsDialogProps {
  settings: AppSettings
  info: AppInfo | null
  onUpdate: (patch: Partial<AppSettings>) => Promise<void>
  onClose: () => void
  onOpenDataDir: () => void
  onOpenLogs: () => void
}

export function SettingsDialog({
  settings,
  info,
  onUpdate,
  onClose,
  onOpenDataDir,
  onOpenLogs
}: SettingsDialogProps): React.JSX.Element {
  const [saving, setSaving] = useState(false)

  const update = async (patch: Partial<AppSettings>): Promise<void> => {
    setSaving(true)
    try {
      await onUpdate(patch)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title="设置"
      subtitle="偏好会立即保存，并在下一局游戏生效。"
      width={560}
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
        <h3>数据目录</h3>
        <div className="data-dir">
          <code title={info?.dataDir ?? ''}>{info?.dataDir ?? '加载中…'}</code>
          <button className="btn ghost" onClick={onOpenDataDir}>
            <FolderIcon size={15} />
            打开
          </button>
        </div>
        <p className="settings-note">
          游戏包、存档与成绩都保存在这里；删除目录会重置全部数据。
        </p>

        <div className="data-dir">
          <code title={info?.logPath ?? ''}>{info?.logPath ?? '日志尚未初始化'}</code>
          <button className="btn ghost" onClick={onOpenLogs}>
            <FolderIcon size={15} />
            打开日志
          </button>
        </div>
        <p className="settings-note">
          安装、注册游戏包时的失败原因会记录在运行日志中，反馈问题时请附上该文件。
        </p>
      </section>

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
    </Modal>
  )
}
