import type { CSSProperties, MouseEvent } from 'react'
import { isRed, rankLabel, type Card } from './cards'

interface PlayingCardProps {
  card?: Card
  hidden?: boolean
  selected?: boolean
  dim?: boolean
  className?: string
  style?: CSSProperties
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void
  onContextMenu?: (event: MouseEvent<HTMLButtonElement>) => void
  onDoubleClick?: (event: MouseEvent<HTMLButtonElement>) => void
}

export function PlayingCard({
  card,
  hidden = false,
  selected = false,
  dim = false,
  className = '',
  style,
  onClick,
  onContextMenu,
  onDoubleClick
}: PlayingCardProps): React.JSX.Element {
  const classes = [
    'pcard',
    hidden ? 'back' : '',
    card && isRed(card.suit) ? 'red' : '',
    selected ? 'selected' : '',
    dim ? 'dim' : '',
    className
  ]
    .filter(Boolean)
    .join(' ')

  const label = card ? rankLabel(card.rank) : ''
  const court = card ? card.rank > 10 : false

  return (
    <button
      type="button"
      className={classes}
      style={style}
      onClick={onClick}
      onContextMenu={onContextMenu}
      onDoubleClick={onDoubleClick}
      aria-label={hidden || !card ? '牌背' : `${label}${card.suit}`}
    >
      {hidden || !card ? (
        <span className="pcard-back" />
      ) : (
        <>
          <span className="pcard-corner top">
            <b>{label}</b>
            <i>{card.suit}</i>
          </span>
          {court ? (
            <span className="pcard-face">
              <b>{label}</b>
              <i>{card.suit}</i>
            </span>
          ) : (
            <span className="pcard-pip">{card.suit}</span>
          )}
          <span className="pcard-corner bottom">
            <b>{label}</b>
            <i>{card.suit}</i>
          </span>
        </>
      )}
    </button>
  )
}
