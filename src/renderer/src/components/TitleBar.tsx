import { useEffect, useState } from 'react'
import { CloseIcon, LogoMark, MaximizeIcon, MinimizeIcon, RestoreIcon } from './Icons'

export function TitleBar(): React.JSX.Element {
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    let alive = true
    void window.arcadeHost.window
      .isMaximized()
      .then((value) => {
        if (alive) setMaximized(value)
      })
      .catch(() => undefined)
    const off = window.arcadeHost.window.onMaximizeChange((value) => setMaximized(value))
    return () => {
      alive = false
      off()
    }
  }, [])

  return (
    <header className="titlebar">
      <div className="titlebar-drag" onDoubleClick={() => window.arcadeHost.window.toggleMaximize()}>
        <LogoMark size={22} />
        <span className="titlebar-name">游戏集锦</span>
        <span className="titlebar-tag">CLASSIC ARCADE</span>
      </div>
      <div className="window-controls">
        <button
          className="window-btn"
          title="最小化"
          onClick={() => window.arcadeHost.window.minimize()}
        >
          <MinimizeIcon />
        </button>
        <button
          className="window-btn"
          title={maximized ? '还原' : '最大化'}
          onClick={() => window.arcadeHost.window.toggleMaximize()}
        >
          {maximized ? <RestoreIcon /> : <MaximizeIcon />}
        </button>
        <button
          className="window-btn danger"
          title="关闭"
          onClick={() => window.arcadeHost.window.close()}
        >
          <CloseIcon />
        </button>
      </div>
    </header>
  )
}
