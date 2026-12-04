import type { ExtractedEntities } from '../types/forensics';

const DATE_REGEX =
  /\b(?:\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{4}[-/]\d{1,2}[-/]\d{1,2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/gi;

const REG_ID_REGEX =
  /\b(?:(?:REG|ID|CERT|INV|ROLL|USN|REF|NO)[.:\s#-]*[A-Z0-9-]{4,20}|[A-Z]{2,5}\d{4,12}[A-Z0-9-]*)\b/g;

const NUMERIC_REGEX =
  /\b(?:\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?%|\$\s?\d+(?:,\d{3})*(?:\.\d{2})?|(?:CGPA|GPA|MARKS|SCORE|TOTAL)\s*[:\-]?\s*\d+(?:\.\d+)?)\b/gi;

const ORG_REGEX =
  /\b([A-Z][A-Za-z&.,' ]{2,45}(?:University|Institute|College|Academy|School|Corporation|Inc\.|Ltd\.|LLC|Bank|Ministry|Department|Board)(?:[ \t]+of[ \t]+[A-Z][A-Za-z&., ]{2,35})?)\b/g;

const NAME_LINE_REGEX =
  /(?:Name|Student|Candidate|Issued[ \t]+to|Recipient|Authorized[ \t]+By|Signatory)[ \t]*[:\-][ \t]*([A-Z][a-zA-Z.'-]+(?:[ \t]+[A-Z][a-zA-Z.'-]+){1,3})/g;

function uniqueTop(items: string[], max = 12): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const clean = raw.replace(/\s+/g, ' ').trim();
    if (clean.length >= 2 && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      out.push(clean);
      if (out.length >= max) break;
    }
  }
  return out;
}

export function extractDocumentEntities(text: string): ExtractedEntities {
  if (!text || text.trim().length === 0) {
    return {
      names: [],
      dates: [],
      registrationIds: [],
      numericValues: [],
      organizations: [],
    };
  }

  const dates = uniqueTop(text.match(DATE_REGEX) || []);
  const registrationIds = uniqueTop(text.match(REG_ID_REGEX) || []);
  const numericValues = uniqueTop(text.match(NUMERIC_REGEX) || []);
  const organizations = uniqueTop(text.match(ORG_REGEX) || []);

  const namesList: string[] = [];
  let match: RegExpExecArray | null;
  NAME_LINE_REGEX.lastIndex = 0;
  while ((match = NAME_LINE_REGEX.exec(text)) !== null) {
    if (match[1]) namesList.push(match[1]);
  }

  return {
    names: uniqueTop(namesList),
    dates,
    registrationIds,
    numericValues,
    organizations,
  };
}
