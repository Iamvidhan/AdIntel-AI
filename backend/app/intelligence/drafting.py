from __future__ import annotations

from app.contracts.schemas import AIDraftRequest
from app.intelligence.embeddings import compute_text_embedding, cosine_similarity


def generate_ad_drafts(
    request: AIDraftRequest,
    market_ads: list[dict],
) -> dict:
    """
    RAG-assisted original advertisement drafting pipeline:
    Brand brief -> Semantic retrieval -> Strategy extraction -> Original draft generation.
    """
    brief_text = f"{request.brand_name} {request.industry} {request.product_description} {request.target_audience}"
    brief_vec = compute_text_embedding(brief_text)

    scored = []
    for ad in market_ads:
        ad_text = f"{ad.get('headline', '')} {ad.get('primary_text', '')}"
        sim = cosine_similarity(brief_vec, compute_text_embedding(ad_text))
        scored.append((sim, ad))
    scored.sort(key=lambda x: x[0], reverse=True)
    top_evidence = [item[1] for item in scored[:3]]

    observed_angles = list({ad.get("marketing_angle") for ad in top_evidence if ad.get("marketing_angle")})
    observed_ctas = list({ad.get("cta") for ad in top_evidence if ad.get("cta")})

    drafts = [
        {
            "angle": "Problem-Solution Hook",
            "headline": f"Why {request.target_audience} choose {request.brand_name}",
            "primary_text": (
                f"Looking for a better way in {request.industry}? {request.brand_name} helps you "
                f"with {request.product_description}. Experience a {request.tone.lower()} approach today."
            ),
            "cta": observed_ctas[0] if observed_ctas else "Learn More",
            "video_script_outline": [
                "0-3s Hook: Ask a relatable pain-point question.",
                f"3-12s Solution: Introduce {request.brand_name} and key benefit.",
                "12-15s CTA: Direct invitation to try with zero friction.",
            ],
        },
        {
            "angle": "Trust & Clarity Angle",
            "headline": f"{request.brand_name}: Built for real results",
            "primary_text": (
                f"{request.product_description} Designed specifically for {request.target_audience}. "
                f"Start your journey with {request.brand_name}."
            ),
            "cta": "Get Started",
            "video_script_outline": [
                "0-3s Hook: Bold statement addressing common skepticism.",
                "3-12s Proof: Highlight transparent process and user benefit.",
                "12-15s CTA: Clear next step.",
            ],
        },
    ]

    return {
        "brand_name": request.brand_name,
        "industry": request.industry,
        "observed_market_angles": observed_angles,
        "retrieved_evidence_count": len(top_evidence),
        "drafts": drafts,
        "originality_notice": "Generated drafts are original compositions inspired by market patterns, not copies of competitor ads.",
        "model_version": "rag-template-v1",
    }
