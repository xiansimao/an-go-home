import type { ChapterRule, Lesson, Level } from './board';
import { parseLevel } from './levels';
import { isRecord } from './storage';
import { CAMPAIGN } from './campaign';
import type { CampaignRule } from './campaign';

export const LEVEL_COUNT = 70;
export const EXTRA_BUNDLE = 'levels-extra';
export const EXTRA_ASSET = 'ordinary';

const LESSONS: readonly Lesson[] = ['slide', 'mud', 'portal', 'spring', 'turn', 'fork', 'jump', 'break'];

function parseChapter(value: unknown, id: string): ChapterRule | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value) || (value.phase !== 'lesson' && value.phase !== 'integration' && value.phase !== 'challenge') ||
      typeof value.buffer !== 'boolean' || typeof value.theme !== 'string' || !value.theme.trim() ||
      typeof value.score !== 'number' || !Number.isInteger(value.score) || value.score <= 0 ||
      typeof value.depth !== 'number' || !Number.isInteger(value.depth) || value.depth < 0 || value.depth > 3) {
    throw new Error('Invalid chapter rule in ' + id);
  }
  const lesson = LESSONS.find(item => item === value.lesson);
  if ((value.phase === 'challenge' && value.lesson !== undefined) || (value.phase !== 'challenge' && !lesson)) {
    throw new Error('Invalid chapter lesson in ' + id);
  }
  return { phase: value.phase, lesson, buffer: value.buffer, theme: value.theme, score: value.score, depth: value.depth };
}

function parseCampaign(value: unknown, id: string): CampaignRule | undefined {
  if (value === undefined) return undefined;
  const order = Number(id.slice('window-'.length));
  if (!isRecord(value) || !/^window-\d+$/.test(id) ||
      !CAMPAIGN.some(section => section.number === value.block && order >= section.from && order <= section.to) ||
      typeof value.block !== 'number' || typeof value.score !== 'number' ||
      (value.theme !== undefined && (typeof value.theme !== 'string' || !value.theme.trim())) ||
      !Number.isSafeInteger(value.score) || value.score < 8) {
    throw new Error('Invalid campaign rule in ' + id);
  }
  return { block: value.block, score: value.score, theme: value.theme };
}

export function parseLevelPack(data: unknown, practiceBoard = false): Level[] {
  if (!Array.isArray(data)) throw new Error('Expected a level list');
  return data.map((entry: unknown) => {
    if (!isRecord(entry) || typeof entry.id !== 'string' || typeof entry.version !== 'number' ||
        !Array.isArray(entry.rows) || !entry.rows.every((row: unknown) => typeof row === 'string')) {
      throw new Error('Invalid level record');
    }
    const rule = entry.difficulty;
    if (!isRecord(rule) ||
        (rule.guide !== undefined && typeof rule.guide !== 'string') ||
        (rule.hint !== undefined && (typeof rule.hint !== 'string' || !rule.hint.trim())) ||
        (rule.reference !== undefined &&
          (!Array.isArray(rule.reference) || !rule.reference.every((step: unknown) => typeof step === 'string'))) ||
        (rule.highlight !== undefined && typeof rule.highlight !== 'string') ||
        (rule.par !== undefined && typeof rule.par !== 'number') ||
        (rule.limit !== undefined && typeof rule.limit !== 'number') ||
        (rule.jumpRequiresObstacle !== undefined && typeof rule.jumpRequiresObstacle !== 'boolean') ||
        (rule.skills !== undefined && (!Array.isArray(rule.skills) ||
          !rule.skills.every((skill: unknown) => skill === 'jump' || skill === 'break'))) ||
        (rule.links !== undefined && (!Array.isArray(rule.links) ||
          !rule.links.every((link: unknown) => link === 'jump-mud' || link === 'break-spring' || link === 'turn-skill'))) ||
        (rule.isTutorial !== undefined && typeof rule.isTutorial !== 'boolean')) {
      throw new Error('Invalid difficulty record in ' + entry.id);
    }
    const level = parseLevel(entry.id, entry.version, entry.rows,
      { guide: rule.guide, hint: rule.hint, reference: rule.reference, highlight: rule.highlight, par: rule.par,
        isTutorial: rule.isTutorial, limit: rule.limit, skills: rule.skills, links: rule.links,
        jumpRequiresObstacle: rule.jumpRequiresObstacle, chapter: parseChapter(rule.chapter, entry.id),
        campaign: parseCampaign(rule.campaign, entry.id) }, entry.floors,
      { partnerships: entry.partnerships, obstacleDesign: entry.obstacleDesign, practice: practiceBoard, roads: entry.roads });
    for (const floor of level.floors) {
      if (!floor.intent || (floor.type === 'portal' && floor.variant !== 'near' &&
          (floor.to.y === floor.y || Math.abs(floor.to.x - floor.x) + Math.abs(floor.to.y - floor.y) < 4))) {
        throw new Error('Invalid special floor design in ' + entry.id);
      }
    }
    if (entry.practice === undefined) return level;
    const section = CAMPAIGN.find(item => item.number === level.difficulty.campaign?.block);
    if (practiceBoard || !section?.boardSize || section.from !== Number(level.id.slice(-2)) || section.number === 17 ||
        !isRecord(entry.practice) || entry.practice.practice !== undefined) {
      throw new Error('Invalid integration practice in ' + entry.id);
    }
    const [practice] = parseLevelPack([{ ...entry.practice, id: level.id, version: level.version }], true);
    if (!practice.difficulty.isTutorial || practice.difficulty.campaign || practice.difficulty.chapter ||
        (practice.partnerships ?? []).some(rule => section.number !== 16 || rule.type !== 'cage') ||
        (practice.partnerships?.length ?? 0) > 1 || !practice.difficulty.reference?.length ||
        !practice.difficulty.limit || practice.difficulty.limit > 10) {
      throw new Error('Invalid integration practice board in ' + entry.id);
    }
    return { ...level, practice };
  });
}
