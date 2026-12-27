import { View } from 'react-native';
import { color } from './theme';

// A small two-tone capsule, like the ones she draws on her calendars.
// `halves` 2 = whole, 1 = half, 3 = one and a half, and so on.
export function Capsules({ halves, scale = 1 }: { halves: number; scale?: number }) {
  const wholes = Math.floor(halves / 2);
  const half = halves % 2 === 1;
  const w = 15 * scale;
  const h = 30 * scale;
  const piece = (key: string, top: string, bottom: string | null) => (
    <View key={key} style={{ width: w, height: bottom ? h : h / 2, marginRight: 4 * scale }}>
      <View style={{ flex: 1, backgroundColor: top, borderTopLeftRadius: w / 2, borderTopRightRadius: w / 2, borderWidth: 1.5, borderColor: '#222', borderBottomWidth: bottom ? 0 : 1.5, borderBottomLeftRadius: bottom ? 0 : 3, borderBottomRightRadius: bottom ? 0 : 3 }} />
      {bottom ? (
        <View style={{ flex: 1, backgroundColor: bottom, borderBottomLeftRadius: w / 2, borderBottomRightRadius: w / 2, borderWidth: 1.5, borderColor: '#222' }} />
      ) : null}
    </View>
  );
  const items = [];
  for (let i = 0; i < Math.min(wholes, 6); i++) items.push(piece(`w${i}`, color.capsuleA, color.capsuleB));
  if (half) items.push(piece('h', color.capsuleA, null));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end' }} accessible={false}>
      {items}
    </View>
  );
}
