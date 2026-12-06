import { useEffect, useState } from 'react'
import {
  CloseIcon,
  ExitFullscreenIcon,
  FullscreenIcon,
  LogoMark,
  MaximizeIcon,
  MinimizeIcon,
  RestoreIcon
} from './Icons'

export function TitleBar(): React.JSX.Element {
  const [maximized, setMaximized] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)

  useEffect(() => {
    let alive = true
    void window.arcadeHost.window
      .isMaximized()
      .then((value) => {
        if (alive) setMaximized(value)
      })
      .catch(() => undefined)
    void window.arcadeHost.window
      .isFullscreen()
      .then((value) => {
        if (alive) setFullscreen(value)
      })
      .catch(() => undefined)
    const offMaximize = window.arcadeHost.window.onMaximizeChange((value) => setMaximized(value))
    const offFullscreen = window.arcadeHost.window.onFullscreenChange((value) =>
      setFullscreen(value)
    )
    return () => {
      alive = false
      offMaximize()
      offFullscreen()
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
          title={fullscreen ? '退出全屏 (F11)' : '全屏 (F11)'}
          onClick={() => window.arcadeHost.window.toggleFullscreen()}
        >
          {fullscreen ? <ExitFullscreenIcon /> : <FullscreenIcon />}
        </button>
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
