import { KNOWLEDGE_BASE, type KnowledgeChunk } from './knowledgeBase';

export function retrieveKnowledgeChunks(query: string, topK = 3): KnowledgeChunk[] {
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  if (tokens.length === 0) {
    return KNOWLEDGE_BASE.slice(0, topK);
  }

  const scored = KNOWLEDGE_BASE.map((chunk) => {
    let score = 0;
    const topicLower = chunk.topic.toLowerCase();
    const contentLower = chunk.content.toLowerCase();

    for (const tok of tokens) {
      if (chunk.keywords.some((kw) => kw.includes(tok) || tok.includes(kw))) {
        score += 4;
      }
      if (topicLower.includes(tok)) {
        score += 3;
      }
      if (contentLower.includes(tok)) {
        score += 1.5;
      }
    }
    return { chunk, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const filtered = scored.filter((s) => s.score > 0).slice(0, topK).map((s) => s.chunk);
  return filtered.length > 0 ? filtered : KNOWLEDGE_BASE.slice(0, topK);
}
