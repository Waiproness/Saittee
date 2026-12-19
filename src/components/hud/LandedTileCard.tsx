import { useState } from 'react';
import { Info, MapPin, X } from 'lucide-react';
import type { Classic } from '../../utils/classicSandbox';
import { getRent, hasColorMonopoly } from '../../utils/economy';

const money = (value: number) => '฿' + value.toLocaleString('en-US');

const KIND_LABELS: Record<string, string> = {
  START: 'จุดเริ่มต้น',
  ISLAND: 'เกาะร้าง',
  FESTIVAL: 'เทศกาล',
  WARP: 'ประตูวาร์ป',
  CHANCE: 'เสี่ยงดวง',
  MINIGAME: 'มินิเกม',
  EVENT: 'จุดพัก',
  PROPERTY: 'ที่ดิน',
};

export function LandedTileCard({
  game,
  hidden,
  onInspect,
}: {
  game: Classic;
  hidden: boolean;
  onInspect: (index: number) => void;
}) {
  const [dismissedSeq, setDismissedSeq] = useState(0);
  const landed = game.lastLanded;
  if (hidden || !landed || dismissedSeq === landed.seq) return null;
  const tile = game.board[landed.tileIndex];
  if (!tile) return null;
  const visitor = game.players.find((p) => p.id === landed.playerId);
  const owner = tile.kind === 'PROPERTY' ? game.players.find((p) => p.id === tile.ownerId) : null;

  return (
    <aside role="status" className="room-card landed-card panel">
      <button
        type="button"
        className="close"
        aria-label="ปิดป๊อปอัพสถานที่"
        onClick={() => setDismissedSeq(landed.seq)}
      >
        <X size={16} />
      </button>
      <small className="landed-badge">
        <MapPin size={13} /> #{tile.index} {KIND_LABELS[tile.kind] ?? tile.kind}
      </small>
      <strong>{tile.name}</strong>
      {visitor && <small className="block opacity-80">{visitor.displayName} เหยียบสถานที่นี้</small>}
      {tile.imageUrl && (
        <img
          className="landed-thumb"
          src={tile.imageUrl}
          alt={tile.name}
          onError={(e) => {
            e.currentTarget.hidden = true;
          }}
        />
      )}
      {tile.description ? (
        <p className="landed-desc">{tile.description}</p>
      ) : tile.kind === 'PROPERTY' ? (
        <p className="landed-desc">
          ราคา {money(tile.price)} • {owner ? `ของ ${owner.displayName}` : 'ที่ดินว่าง'}
        </p>
      ) : null}
      <button type="button" className="landed-more" onClick={() => onInspect(tile.index)}>
        <Info size={15} /> ดูรายละเอียด
      </button>
    </aside>
  );
}

export function TileDetailCard({
  game,
  index,
  onClose,
}: {
  game: Classic;
  index: number;
  onClose: () => void;
}) {
  const tile = game.board[index];
  if (!tile) return null;
  const owner = tile.kind === 'PROPERTY' ? game.players.find((p) => p.id === tile.ownerId) : null;

  return (
    <aside className="classic-info panel">
      <button type="button" className="close" aria-label="ปิดข้อมูล" onClick={onClose}>
        <X size={18} />
      </button>
      <small className="landed-badge">
        <MapPin size={13} /> #{tile.index} {KIND_LABELS[tile.kind] ?? tile.kind}
      </small>
      <h2>{tile.name}</h2>
      {tile.imageUrl && (
        <img
          className="tile-detail-img"
          src={tile.imageUrl}
          alt={tile.name}
          onError={(e) => {
            e.currentTarget.hidden = true;
          }}
        />
      )}
      {tile.description && <p className="tile-detail-desc">{tile.description}</p>}
      {tile.kind === 'PROPERTY' && (
        <div className="tile-detail-meta">
          <p>
            ราคา {money(tile.price)} • {tile.level === 3 ? '🏰 แลนด์มาร์ก' : 'Lv.' + tile.level}
          </p>
          <p>
            ค่าเช่า {money(getRent({ ...tile, ownerId: tile.ownerId ?? 'preview' }, undefined, false, game.board))}{' '}
            {(tile.rentMultiplier ?? 1) > 1 && `• เทศกาล X${tile.rentMultiplier} `}
            {tile.ownerId && hasColorMonopoly(game.board, tile.ownerId, tile.zone) && '• 🎨ครบสี X2'}
          </p>
          <p>เจ้าของ: {owner ? owner.displayName : 'ที่ดินว่าง'}</p>
        </div>
      )}
    </aside>
  );
}
