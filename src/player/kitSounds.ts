// The attribute is for Node, which the tests load this module in; Vite reads the file either way.
import gains from './kitSoundGains.json' with { type: 'json' };

/** One choice of drum sounds. */
export interface KitSound {
  id: string;
  label: string;
  /**
   * The kit's sound font, under the site's base: recorded sounds for the drums and cymbals of the drawn kit,
   * built by `pnpm make-kits`. Null for the percussion of GeneralUser GS itself, which needs no file of its own.
   */
  file: string | null;
  /**
   * What the player multiplies every percussion volume by. A recorded kit is built this much under the level
   * of the GeneralUser GS percussion, because a recorded hit at full level is still quieter than one of those.
   */
  gain: number;
}

export const KIT_SOUNDS = [
  { id: 'rock', label: 'Rock', file: 'kits/rock.sf3', gain: gains.rock },
  { id: 'jazz', label: 'Jazz', file: 'kits/jazz.sf3', gain: gains.jazz },
  { id: 'metal', label: 'Metal', file: 'kits/metal.sf3', gain: gains.metal },
  { id: 'studio', label: 'Studio', file: 'kits/studio.sf3', gain: gains.studio },
  { id: 'brushes', label: 'Brushes', file: 'kits/brushes.sf3', gain: gains.brushes },
  { id: 'midi', label: 'General MIDI', file: null, gain: 1 },
] as const satisfies readonly KitSound[];

export type KitSoundId = (typeof KIT_SOUNDS)[number]['id'];

export const DEFAULT_KIT_SOUND: KitSoundId = 'rock';

export function isKitSoundId(value: unknown): value is KitSoundId {
  return KIT_SOUNDS.some((kit) => kit.id === value);
}

export function kitSoundOf(id: KitSoundId): (typeof KIT_SOUNDS)[number] {
  return KIT_SOUNDS.find((kit) => kit.id === id)!;
}
