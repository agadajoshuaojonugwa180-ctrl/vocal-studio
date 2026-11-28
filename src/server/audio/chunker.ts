export interface TextChunk {
  index: number;
  text: string;
  wordCount: number;
  charCount: number;
}

export interface ChunkerOptions {
  maxWordsPerChunk?: number;
  maxCharsPerChunk?: number;
}

/**
 * Intelligent sentence-boundary text chunker designed for speech engines.
 * Prevents truncation, avoids splitting inside words or quotes,
 * and maintains punctuation rhythm and narrative flow.
 */
export function chunkScript(text: string, options: ChunkerOptions = {}): TextChunk[] {
  const maxWords = options.maxWordsPerChunk || 280;
  const maxChars = options.maxCharsPerChunk || 1600;

  const normalized = text.trim();
  if (!normalized) return [];

  // Split into paragraphs first to preserve pause rhythm
  const rawParagraphs = normalized.split(/\n+/);
  const chunks: TextChunk[] = [];

  let currentChunkText = '';
  let currentWordCount = 0;
  let currentChunkIndex = 0;

  const pushChunk = () => {
    const trimmed = currentChunkText.trim();
    if (trimmed.length > 0) {
      const words = trimmed.split(/\s+/).filter(Boolean).length;
      chunks.push({
        index: currentChunkIndex++,
        text: trimmed,
        wordCount: words,
        charCount: trimmed.length
      });
    }
    currentChunkText = '';
    currentWordCount = 0;
  };

  for (const paragraph of rawParagraphs) {
    const trimmedPara = paragraph.trim();
    if (!trimmedPara) continue;

    // Sentence splitting regex that keeps sentence-ending punctuation attached to the preceding sentence
    // Matches sentences ending with . ! ? followed by space, quote, or end of line
    const sentences = trimmedPara.match(/[^.!?]+[.!?]+["']?|[^.!?]+$/g) || [trimmedPara];

    for (let sentence of sentences) {
      sentence = sentence.trim();
      if (!sentence) continue;

      const sentenceWords = sentence.split(/\s+/).filter(Boolean).length;
      const sentenceChars = sentence.length;

      // Handle the rare case where an individual sentence is extremely long (> maxWords or > maxChars)
      if (sentenceWords > maxWords || sentenceChars > maxChars) {
        // If we have accumulated text, flush it first
        if (currentWordCount > 0) {
          pushChunk();
        }

        // Split exceptionally long sentence at clause boundaries (commas, semicolons, dashes)
        const clauses = sentence.split(/(?<=[,;:\u2014\-])\s+/);
        let clauseAccum = '';
        let clauseWords = 0;

        for (const clause of clauses) {
          const cWords = clause.split(/\s+/).filter(Boolean).length;
          if (clauseWords + cWords > maxWords && clauseWords > 0) {
            currentChunkText = clauseAccum;
            pushChunk();
            clauseAccum = clause;
            clauseWords = cWords;
          } else {
            clauseAccum = clauseAccum ? `${clauseAccum} ${clause}` : clause;
            clauseWords += cWords;
          }
        }
        if (clauseAccum.trim()) {
          currentChunkText = clauseAccum;
          pushChunk();
        }
        continue;
      }

      // Check if adding this sentence exceeds chunk budget
      if (
        (currentWordCount + sentenceWords > maxWords || currentChunkText.length + sentenceChars > maxChars) &&
        currentWordCount > 0
      ) {
        pushChunk();
      }

      currentChunkText = currentChunkText ? `${currentChunkText} ${sentence}` : sentence;
      currentWordCount += sentenceWords;
    }

    // Add paragraph break pause indication if building multi-paragraph chunk
    if (currentChunkText && !currentChunkText.endsWith('\n\n')) {
      currentChunkText += ' ';
    }
  }

  // Push remaining text
  if (currentChunkText.trim()) {
    pushChunk();
  }

  return chunks;
}
