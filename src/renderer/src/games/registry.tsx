import type { ComponentType, ReactNode } from 'react'
import type { ArcadeHostApi, AppSettings } from '@shared/types'
import {
  HeartsIcon,
  MineIcon,
  ReversiIcon,
  SolitaireIcon
} from '../components/Icons'
import SolitaireGame from './solitaire/SolitaireGame'
import HeartsGame from './hearts/HeartsGame'
import MinesweeperGame from './minesweeper/MinesweeperGame'
import ReversiGame from './reversi/ReversiGame'
import FreeCellGame from './freecell/FreeCellGame'
import SpiderGame from './spider/SpiderGame'

export interface BuiltinGameProps {
  host: ArcadeHostApi
  settings: AppSettings
  onExit: () => void
  onStatsChanged: () => void
}

export interface BuiltinGame {
  id: string
  name: string
  tagline: string
  description: string
  accent: string
  icon: ComponentType<{ size?: number }>
  component: ComponentType<BuiltinGameProps> | null
  /** false = announced as a placeholder for a future release. */
  available: boolean
}

export const BUILTIN_GAMES: BuiltinGame[] = [
  {
    id: 'solitaire',
    name: '纸牌',
    tagline: 'Klondike · 经典接龙',
    description: 'Win7 纸牌复刻，支持抽 1 / 抽 3、计分与自动完成。',
    accent: 'linear-gradient(145deg, #1f7cc4, #0a3a66)',
    icon: SolitaireIcon,
    component: SolitaireGame,
    available: true
  },
  {
    id: 'hearts',
    name: '红心大战',
    tagline: 'Hearts · 四人对抗',
    description: '避开红桃与黑桃皇后，先打满 100 分者出局。',
    accent: 'linear-gradient(145deg, #c0392b, #611411)',
    icon: HeartsIcon,
    component: HeartsGame,
    available: true
  },
  {
    id: 'minesweeper',
    name: '扫雷',
    tagline: 'Minesweeper · 逻辑排雷',
    description: '经典扫雷，初 / 中 / 高三档难度与计时排行。',
    accent: 'linear-gradient(145deg, #4b6584, #1e2a38)',
    icon: MineIcon,
    component: MinesweeperGame,
    available: true
  },
  {
    id: 'reversi',
    name: '黑白棋',
    tagline: 'Reversi · 翻转对决',
    description: '夹住对方棋子完成翻转，终局子多者胜。',
    accent: 'linear-gradient(145deg, #2f9e6f, #123a2b)',
    icon: ReversiIcon,
    component: ReversiGame,
    available: true
  },
  {
    id: 'freecell',
    name: '空当接龙',
    tagline: 'FreeCell · 靠策略取胜',
    description: '四格空位与四个回收区，几乎每局可解。',
    accent: 'linear-gradient(145deg, #8e6bd6, #34205e)',
    icon: SolitaireIcon,
    component: FreeCellGame,
    available: true
  },
  {
    id: 'spider',
    name: '蜘蛛纸牌',
    tagline: 'Spider · 十列排序',
    description: '十列牌堆、双副牌，按花色 K→A 清除。',
    accent: 'linear-gradient(145deg, #b8860b, #4d3806)',
    icon: SolitaireIcon,
    component: SpiderGame,
    available: true
  }
]

export function getBuiltin(id: string): BuiltinGame | undefined {
  return BUILTIN_GAMES.find((game) => game.id === id)
}

export function renderBuiltinIcon(game: BuiltinGame, size = 48): ReactNode {
  const Icon = game.icon
  return <Icon size={size} />
}

