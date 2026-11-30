import { ArrowRight, Eye, Globe2, Layers3 } from "lucide-react";
import { Action } from "./Controls";

export const suggestedQueries = ["Astrotalk", "Skincare", "Fitness apps"];

export function DiscoveryHero() {
  return (
    <header className="page-heading"><h1>Ad discovery</h1><p>Search competitor creatives by brand, domain, or keyword.</p></header>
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
