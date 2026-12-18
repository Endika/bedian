import {
  MAX_LIMIT_LENGTH,
  MAX_LIMITS,
  normalizeLimits,
  type TableSettings,
  type TableSettingsIssue,
} from '../../domain/campaign/tableSettings';

export function pickTableSettings(settings: TableSettings): TableSettings {
  return {
    playMode: settings.playMode,
    gmMode: settings.gmMode,
    lines: settings.lines,
    veils: settings.veils,
    romance: settings.romance,
    distanceUnit: settings.distanceUnit,
    replyLength: settings.replyLength,
    barColors: settings.barColors,
  };
}

/** What would be saved: the same settings with both lists cleaned the way the database cleans them. */
export function cleanSettings(settings: TableSettings): TableSettings {
  return {
    ...pickTableSettings(settings),
    lines: normalizeLimits(settings.lines),
    veils: normalizeLimits(settings.veils),
  };
}

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((item, index) => item === b[index]);

export function sameSettings(a: TableSettings, b: TableSettings): boolean {
  const left = cleanSettings(a);
  const right = cleanSettings(b);
  return (
    left.playMode === right.playMode &&
    left.gmMode === right.gmMode &&
    left.romance === right.romance &&
    left.distanceUnit === right.distanceUnit &&
    left.replyLength === right.replyLength &&
    sameList(left.barColors, right.barColors) &&
    sameList(left.lines, right.lines) &&
    sameList(left.veils, right.veils)
  );
}

export function issueMessage(issue: TableSettingsIssue): string {
  return issue.reason === 'too_many'
    ? `Caben como mucho ${MAX_LIMITS} temas en esta lista: quita alguno antes de añadir otro.`
    : `Ese tema es demasiado largo: caben hasta ${MAX_LIMIT_LENGTH} caracteres.`;
}
