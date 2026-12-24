import type { LegoColor } from '../../types';

interface ColorPaletteProps {
  colors: LegoColor[];
  selectedColor: LegoColor | null;
  onColorSelect: (color: LegoColor) => void;
}

export function ColorPalette({ colors, selectedColor, onColorSelect }: ColorPaletteProps) {
  return (
    <div className="px-4 pt-2.5 pb-4 max-h-[124px] overflow-y-auto overscroll-contain" role="group" aria-label="Colors">
      <div className="grid gap-1.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(30px, 1fr))' }}>
        {colors.map((color) => {
          const isSelected = selectedColor?.id === color.id;
          return (
            <button
              key={color.id}
              onClick={() => onColorSelect(color)}
              className={`pressable h-7 [@media(pointer:coarse)]:h-9 rounded-inner border border-white/15 hover:border-white ${isSelected ? '!border-2 !border-white' : ''}`}
              style={{ backgroundColor: color.hex }}
              title={color.name}
              aria-label={`Apply ${color.name} to selected studs`}
            />
          );
        })}
      </div>
    </div>
  );
}
