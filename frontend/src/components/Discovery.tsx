import { ArrowRight, AudioLines, Eye, Globe2, Layers3, ScanLine, Sparkles } from "lucide-react";
import { Action } from "./Controls";

export const suggestedQueries = ["Astrotalk", "Skincare", "Fitness apps"];

export function DiscoveryHero() {
  return (
    <section className="discovery-hero">
      <div className="hero-copy">
        <div className="hero-label"><AudioLines size={15} /> AD INTELLIGENCE</div>
        <h1>Discover competitor<br className="hero-break" /> <em>ads.</em></h1>
        <p>Explore competitor creatives, spot recurring offers, and see how brands position their campaigns.</p>
      </div>
      <div className="hero-art" aria-hidden="true">
        <div className="radar">
          <span className="radar-ring ring-inner" /><span className="radar-ring ring-middle" />
          <span className="radar-sweep" /><span className="radar-core" />
          <span className="radar-point point-top" /><span className="radar-point point-right" /><span className="radar-point point-bottom" />
        </div>
        <div className="radar-chip radar-chip-top"><ScanLine size={15} /> Creative signals</div>
        <div className="radar-chip radar-chip-bottom"><Sparkles size={15} /> Marketing angles</div>
      </div>
    </section>
  );
}

export function DiscoveryStart({ onPreview }: { onPreview: () => void }) {
  return (
    <section aria-labelledby="results-heading" className="discovery-start">
      <div className="results-heading">
        <div><h2 id="results-heading">Ad results</h2><p>Review creatives, delivery details, and marketing angles.</p></div>
      </div>
      <div className="discovery-empty">
        <div className="empty-illustration" aria-hidden="true"><span /><div><Layers3 size={27} strokeWidth={1.7} /></div><i /></div>
        <h3>No ads to show yet</h3>
        <p>Run a search to explore competitor ads, or open a sample to see what an ad preview contains.</p>
        <Action className="secondary-action" hint="Open an illustrative ad preview" onClick={onPreview}><Eye size={16} /> Preview sample ad <ArrowRight size={15} /></Action>
      </div>
      <div className="coverage-note"><Globe2 size={15} /><span>Coverage varies by source and region.</span></div>
    </section>
  );
}
