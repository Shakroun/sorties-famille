import Svg, { Circle, Path, Rect } from 'react-native-svg';

/** Le ballon-épingle : « près de chez vous » + « sortie en famille ». */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 512 512" accessibilityLabel="Sorties en famille">
      <Rect width={512} height={512} rx={116} fill="#1E2A5A" />
      <Path d="M256 392 C 230 418, 286 434, 258 462" fill="none" stroke="#FFFFFF" strokeWidth={13} strokeLinecap="round" />
      <Path d="M256 64 C 166 64, 104 130, 104 212 C 104 286, 170 322, 256 372 C 342 322, 408 286, 408 212 C 408 130, 346 64, 256 64 Z" fill="#FFC73A" />
      <Path d="M238 366 L 274 366 L 266 394 L 246 394 Z" fill="#FF6B4A" />
      <Circle cx={256} cy={206} r={58} fill="#FFFFFF" />
      <Path d="M256 170 l 11 23 25 4 -18 18 4 25 -22 -12 -22 12 4 -25 -18 -18 25 -4 Z" fill="#FF6B4A" />
      <Path d="M168 168 C 178 136, 202 114, 232 106" fill="none" stroke="#FFE7A3" strokeWidth={16} strokeLinecap="round" />
    </Svg>
  );
}
