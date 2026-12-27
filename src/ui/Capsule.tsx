import { View } from 'react-native';
import { color } from './theme';

// Two-tone capsules like the ones she draws on her calendars.
// `halves`: 2 = whole, 1 = half, 3 = one and a half. `outline` = still to come.
export function Capsules({ halves, scale = 1, outline = false }: { halves: number; scale?: number; outline?: boolean }) {
  const wholes = Math.floor(halves / 2);
  const half = halves % 2 === 1;
  const w = 15 * scale;
  const h = 30 * scale;
  const line = Math.max(1, 1.5 * scale);
  const top = outline ? '#FFFFFF' : color.capsuleA;
  const bottom = outline ? '#FFFFFF' : color.capsuleB;
  const edge = outline ? color.soft : '#222222';
  const piece = (key: string, isHalf: boolean) => (
    <View key={key} style={{ width: w, height: isHalf ? h / 2 : h, marginRight: 3 * scale }}>
      <View
        style={{
          flex: 1, backgroundColor: top, borderColor: edge, borderWidth: line,
          borderTopLeftRadius: w / 2, borderTopRightRadius: w / 2,
          borderBottomWidth: isHalf ? line : 0,
          borderBottomLeftRadius: isHalf ? 2 : 0, borderBottomRightRadius: isHalf ? 2 : 0,
        }}
      />
      {isHalf ? null : (
        <View style={{ flex: 1, backgroundColor: bottom, borderColor: edge, borderWidth: line, borderBottomLeftRadius: w / 2, borderBottomRightRadius: w / 2 }} />
      )}
    </View>
  );
  const items = [];
  for (let i = 0; i < Math.min(wholes, 4); i++) items.push(piece(`w${i}`, false));
  if (half) items.push(piece('h', true));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end' }} accessible={false}>
      {items}
    </View>
  );
}
