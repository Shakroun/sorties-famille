import Svg, { Circle, Path, Rect } from 'react-native-svg';

/** Le ballon-épingle : « près de chez vous » + « sortie en famille ». Sa ficelle dessine le S de « Sorties ». */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 512 512" accessibilityLabel="Sorties en famille">
      <Rect width={512} height={512} rx={116} fill="#1E2A5A" />
      <Path d="M256 318 C 200 318, 192 352, 222 366 C 252 380, 302 382, 302 418 C 302 456, 232 460, 206 436" fill="none" stroke="#FFFFFF" strokeWidth={20} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M256 48 C 178 48, 124 104, 124 176 C 124 240, 182 272, 256 312 C 330 272, 388 240, 388 176 C 388 104, 334 48, 256 48 Z" fill="#FFC73A" />
      <Path d="M242 306 L 270 306 L 264 326 L 248 326 Z" fill="#FF6B4A" />
      <Circle cx={256} cy={172} r={50} fill="#FFFFFF" />
      <Path d="M256 140 l 10 20 22 3 -16 16 4 22 -20 -11 -20 11 4 -22 -16 -16 22 -3 Z" fill="#FF6B4A" />
      <Path d="M178 140 C 186 112, 208 92, 234 86" fill="none" stroke="#FFE7A3" strokeWidth={14} strokeLinecap="round" />
    </Svg>
  );
}
