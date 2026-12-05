import { Modal } from './Modal'

interface AboutDialogProps {
  onClose: () => void
}

export function AboutDialog({ onClose }: AboutDialogProps): React.JSX.Element {
  return (
    <Modal title="导入你自己的游戏" subtitle="游戏包 API v1 · 离线运行 · 无需联网" width={640} onClose={onClose}>
      <section className="settings-section">
        <h3>两种导入方式</h3>
        <ol className="doc-list">
          <li>
            <strong>zip 游戏包</strong>：把入口页面与 manifest.json 打成一个 zip，在侧边栏选择
            “导入游戏包”。安装后会复制到数据目录。
          </li>
          <li>
            <strong>开发文件夹</strong>：选择包含 manifest.json 的本地目录即可直接挂载，改完刷新游戏就能看到效果。
          </li>
        </ol>
      </section>

      <section className="settings-section">
        <h3>最小目录结构</h3>
        <pre className="code-block">{`my-game/
├─ manifest.json
├─ index.html
└─ assets/…`}</pre>
        <pre className="code-block">{`{
  "id": "my-game",
  "name": "我的小游戏",
  "version": "1.0.0",
  "entry": "index.html",
  "apiVersion": 1,
  "category": "puzzle"
}`}</pre>
      </section>

      <section className="settings-section">
        <h3>沙箱 SDK</h3>
        <p className="settings-note">
          游戏运行在隔离的 iframe 中，注入的 <code>window.Arcade</code> 提供
          <code>ready / exit / submitScore / getBestScore / save / load / getSettings / playSound</code>。
          游戏无法直接访问文件系统或网络。
        </p>
        <pre className="code-block">{`const { settings, bestScore } = await Arcade.ready();
window.addEventListener('pointerdown', () => Arcade.playSound('click'));
await Arcade.submitScore(1200);
await Arcade.save({ level: 3 });`}</pre>
      </section>

      <section className="settings-section">
        <h3>快捷键</h3>
        <dl className="about-grid">
          <div>
            <dt>N</dt>
            <dd>纸牌新局</dd>
          </div>
          <div>
            <dt>U</dt>
            <dd>撤销一步</dd>
          </div>
          <div>
            <dt>E</dt>
            <dd>自动完成</dd>
          </div>
          <div>
            <dt>Esc</dt>
            <dd>返回游戏库</dd>
          </div>
        </dl>
      </section>
    </Modal>
  )
}
