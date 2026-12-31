import { readFileSync } from 'node:fs';
import { importer, type model } from '@coderline/alphatab';

export function fixtureBytes(name: string): Uint8Array {
  return new Uint8Array(readFileSync(new URL(`../fixtures/${name}`, import.meta.url)));
}

export function loadFixture(name: string): model.Score {
  return importer.ScoreLoader.loadScoreFromBytes(fixtureBytes(name));
}
