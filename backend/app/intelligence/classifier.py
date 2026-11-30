from __future__ import annotations

import re

from app.contracts.schemas import AIEnrichmentContract, EvidenceItem


def _extract_offer(text: str) -> tuple[str | None, str | None]:
    patterns = [
        r"(first consultation (?:is )?free[^.!?]*)",
        r"(flat \d+% off[^.!?]*)",
        r"(buy \d+ get \d+ free[^.!?]*)",
        r"(\d+ free minutes[^.!?]*)",
        r"(free (?:detailed )?janam kundali[^.!?]*)",
        r"(₹\s?\d+/min[^.!?]*)",
        r"(पहला मुफ्त परामर्श[^।!?]*)",
    ]
    for pat in patterns:
        m = re.search(pat, text, flags=re.IGNORECASE)
        if m:
            excerpt = m.group(1).strip()
            return excerpt, excerpt
    return None, None


def _detect_angle_and_appeal(text: str, industry: str | None) -> tuple[str, str, str]:
    lower = text.lower()
    if any(k in lower for k in ["relationship", "marriage", "love", "kundali milan"]):
        angle = "Relationship guidance"
        appeal = "Curiosity & reassurance"
        audience = "Inferred relationship-focused audience"
    elif any(k in lower for k in ["career", "business", "jee", "neet"]):
        angle = "Career & growth guidance"
        appeal = "Ambition & problem-solving"
        audience = "Inferred career/education-focused audience"
    elif any(k in lower for k in ["niacinamide", "sunscreen", "spf", "dermatologist", "pores"]):
        angle = "Clinical efficacy & skin health"
        appeal = "Trust & scientific proof"
        audience = "Inferred skincare-conscious audience"
    else:
        angle = f"{industry or 'General'} value proposition"
        appeal = "Curiosity"
        audience = "Inferred broad consumer audience"
    return angle, appeal, audience


def classify_advertisement(
    primary_text: str | None,
    headline: str | None,
    cta: str | None,
    industry: str | None,
    language: str | None,
) -> AIEnrichmentContract:
    """
    Deterministic + heuristic classifier producing evidence-backed AIEnrichmentContract.
    Can be upgraded to call Ollama / configured LLM while preserving the strict contract.
    """
    full_text = " ".join(filter(None, [headline, primary_text])).strip()
    evidence: list[EvidenceItem] = []

    offer, offer_excerpt = _extract_offer(full_text)
    if offer_excerpt:
        field_name = "primary_text" if primary_text and offer_excerpt.lower() in primary_text.lower() else "headline"
        evidence.append(EvidenceItem(field=field_name, excerpt=offer_excerpt))
    elif primary_text:
        evidence.append(EvidenceItem(field="primary_text", excerpt=primary_text[:120]))
    elif headline:
        evidence.append(EvidenceItem(field="headline", excerpt=headline[:120]))

    angle, appeal, audience = _detect_angle_and_appeal(full_text, industry)
    funnel_stage = "conversion" if offer or (cta and cta.lower() in {"shop now", "book now", "enroll now"}) else "consideration"
    hook = "Question-based opening" if "?" in full_text else "Direct benefit statement"

    return AIEnrichmentContract(
        industry=industry,
        marketing_objective="Lead generation, inferred" if "consultation" in full_text.lower() else "Conversion, inferred",
        marketing_angle=angle,
        funnel_stage=funnel_stage,
        emotional_appeal=appeal,
        target_audience=audience,
        offer=offer,
        cta_detected=cta,
        creative_hook=hook,
        language=language or "en",
        evidence=evidence,
        assessment_type="ai_inferred",
        model_version="heuristic-v1",
    )
