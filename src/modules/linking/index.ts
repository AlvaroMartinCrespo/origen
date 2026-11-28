import { similarity } from "@/lib/text";
import { pipelineConfig } from "@/config/pipeline";
import type { Article } from "@/types/content";

/** Ordena paginas publicadas afines, excluyendo la propia y duplicados. */
export function relatedPages(
  article: Article,
  candidates: Article[],
): Article[] {
  return [
    ...new Map(
      candidates
        .filter((candidate) => candidate.id !== article.id)
        .map((candidate) => [candidate.id, candidate]),
    ).values(),
  ]
    .map((candidate) => ({
      candidate,
      score:
        (candidate.topicSlug === article.topicSlug ? 1 : 0) +
        similarity(
          article.content.entities.join(" "),
          candidate.content.entities.join(" "),
        ),
    }))
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, pipelineConfig.maxRelatedPages)
    .map((entry) => entry.candidate);
}
