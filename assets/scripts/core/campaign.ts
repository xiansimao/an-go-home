export interface PublishedSection {
  readonly number: number;
  readonly from: number;
  readonly to: number;
  readonly boardSize?: number;
  readonly minimumAnimals: number;
  readonly tutorial?: 'slide' | 'portal' | 'mud' | 'spring' | 'turn' | 'skills' | 'fork' | 'cage';
  readonly minimum?: Readonly<Partial<Record<
    'portal' | 'mud' | 'spring' | 'turn' | 'skillUses' | 'jumpUses' | 'breakUses' | 'fork' | 'cage', number
  >>>;
}

export const CAMPAIGN: readonly PublishedSection[] = [
  { number: 1, from: 1, to: 1, minimumAnimals: 1, tutorial: 'slide' },
  { number: 2, from: 2, to: 6, minimumAnimals: 6, boardSize: 9 },
  { number: 3, from: 7, to: 7, minimumAnimals: 1, tutorial: 'portal' },
  { number: 4, from: 8, to: 12, minimumAnimals: 8, boardSize: 10, minimum: { portal: 3 } },
  { number: 5, from: 13, to: 13, minimumAnimals: 1, tutorial: 'mud' },
  { number: 6, from: 14, to: 18, minimumAnimals: 9, boardSize: 11, minimum: { mud: 3, portal: 1 } },
  { number: 7, from: 19, to: 19, minimumAnimals: 1, tutorial: 'spring' },
  { number: 8, from: 20, to: 29, minimumAnimals: 10, boardSize: 12, minimum: { spring: 3, portal: 2, mud: 2 } },
  { number: 9, from: 30, to: 30, minimumAnimals: 1, tutorial: 'turn' },
  { number: 10, from: 31, to: 40, minimumAnimals: 10, boardSize: 13, minimum: { turn: 4, spring: 2, mud: 2, portal: 2 } },
  { number: 11, from: 41, to: 41, minimumAnimals: 2, tutorial: 'skills' },
  { number: 12, from: 42, to: 51, minimumAnimals: 11, boardSize: 14,
    minimum: { skillUses: 4, turn: 3, spring: 3, portal: 3, mud: 2 } },
  { number: 13, from: 52, to: 52, minimumAnimals: 3, tutorial: 'fork' },
  { number: 14, from: 53, to: 62, minimumAnimals: 12, boardSize: 15,
    minimum: { fork: 4, skillUses: 3, turn: 3, spring: 3, portal: 3, mud: 2 } },
  { number: 15, from: 63, to: 63, minimumAnimals: 2, tutorial: 'cage' },
  { number: 16, from: 64, to: 73, minimumAnimals: 13, boardSize: 16,
    minimum: { cage: 4, fork: 3, skillUses: 3, turn: 3, spring: 3, portal: 3, mud: 2 } },
  { number: 17, from: 74, to: 83, minimumAnimals: 14, boardSize: 17,
    minimum: { jumpUses: 3, breakUses: 3, fork: 3, turn: 3, spring: 3, portal: 3, mud: 3 } },
];

export interface CampaignRule {
  readonly block: number;
  readonly score: number;
  readonly theme?: string;
}

export const CAMPAIGN_MAX_EDGE = 17;
export const CAMPAIGN_MAX_STEPS = 120;

export function campaignScore(shortest: number, dependencyDepth: number): number {
  return 8 * shortest + Math.min(7, dependencyDepth);
}
