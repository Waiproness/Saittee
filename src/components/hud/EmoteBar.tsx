import { Smile } from 'lucide-react';
import { icons } from '../../types/room';
export function EmoteBar({
  react,
  open,
  toggle,
}: {
  react: (icon: string) => void;
  open: boolean;
  toggle: () => void;
}) {
  return (
    <>
      <button className="rail right-rail panel" aria-label="ส่งอีโมต" aria-expanded={open} onClick={toggle}>
        <Smile />
      </button>

      {open && (
        <aside className="emotes panel">
          {icons.map((icon) => (
            <button
              key={icon}
              onClick={() => {
                react(icon);
                toggle();
              }}
            >
              {icon}
            </button>
          ))}
        </aside>
      )}
    </>
  );
}
