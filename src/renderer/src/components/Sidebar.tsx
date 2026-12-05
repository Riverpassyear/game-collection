import {
  FolderIcon,
  PlusIcon,
  RefreshIcon,
  SettingsIcon,
  SolitaireIcon,
  SparkIcon
} from './Icons'

export type NavKey = 'all' | 'classic' | 'recent' | 'mine'

interface SidebarProps {
  nav: NavKey
  onNav: (key: NavKey) => void
  classicCount: number
  importedCount: number
  importing: boolean
  onImportZip: () => void
  onImportFolder: () => void
  onOpenSettings: () => void
  onOpenDataDir: () => void
}

const NAV_ITEMS: Array<{
  key: NavKey
  label: string
  hint: string
  icon: typeof SparkIcon
}> = [
  { key: 'all', label: '全部游戏', hint: '游戏库首页', icon: SparkIcon },
  { key: 'classic', label: '经典系列', hint: 'Win7 回忆', icon: SolitaireIcon },
  { key: 'recent', label: '最近游玩', hint: '接着上次的进度', icon: RefreshIcon },
  { key: 'mine', label: '我的游戏', hint: '导入的游戏', icon: FolderIcon }
]

export function Sidebar({
  nav,
  onNav,
  classicCount,
  importedCount,
  importing,
  onImportZip,
  onImportFolder,
  onOpenSettings,
  onOpenDataDir
}: SidebarProps): React.JSX.Element {
  const counts: Record<NavKey, number> = {
    all: classicCount + importedCount,
    classic: classicCount,
    recent: 0,
    mine: importedCount
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="brand-mark">
          <SolitaireIcon size={30} />
        </div>
        <div className="brand-text">
          <strong>游戏集锦</strong>
          <span>收集每一局快乐</span>
        </div>
      </div>

      <nav className="sidebar-nav">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.key}
              className={`nav-item${nav === item.key ? ' active' : ''}`}
              onClick={() => onNav(item.key)}
            >
              <span className="nav-icon">
                <Icon size={18} />
              </span>
              <span className="nav-label">
                {item.label}
                <small>{item.hint}</small>
              </span>
              {item.key !== 'recent' ? <span className="nav-count">{counts[item.key]}</span> : null}
            </button>
          )
        })}
      </nav>

      <div className="sidebar-import">
        <div className="sidebar-import-title">扩展游戏库</div>
        <button className="btn primary block" disabled={importing} onClick={onImportZip}>
          <PlusIcon size={16} />
          导入游戏包
        </button>
        <button className="btn ghost block" disabled={importing} onClick={onImportFolder}>
          <FolderIcon size={16} />
          注册开发文件夹
        </button>
        <p className="sidebar-tip">支持 zip 游戏包，或直接挂载本地开发目录。</p>
      </div>

      <div className="sidebar-footer">
        <button className="nav-item small" onClick={onOpenSettings}>
          <span className="nav-icon">
            <SettingsIcon size={17} />
          </span>
          <span className="nav-label">设置</span>
        </button>
        <button className="nav-item small" onClick={onOpenDataDir}>
          <span className="nav-icon">
            <FolderIcon size={17} />
          </span>
          <span className="nav-label">打开数据目录</span>
        </button>
      </div>
    </aside>
  )
}
