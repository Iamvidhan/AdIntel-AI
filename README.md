# AdIntel AI — Meta Ads Intelligence & Competitor Analytics Platform

AI-powered competitive intelligence platform for discovering, collecting, normalising, analysing, and comparing advertisements across the Meta advertising ecosystem (Facebook & Instagram).

## Architecture

- **Backend (`backend/`)**: Python + FastAPI modular monolith with Pydantic contracts, SQLAlchemy ORM, Alembic migrations, Celery task orchestration, multi-provider ingestion adapters, deterministic analytics, and AI/ML intelligence & RAG drafting.
- **Browser Worker (`browser-worker/`)**: Node.js + TypeScript service for authorised Chromium collection (disabled by default via `ENABLE_BROWSER_COLLECTION=false`).
- **Frontend (`frontend/`)**: React + TypeScript + Vite + Tailwind CSS dashboard with Search & Discovery, Job Progress (SSE), Ad Gallery, Competitor Comparison, Watchlists, and AI Ad Drafting.
- **Fixtures (`fixtures/`)**: Offline development and testing datasets.

## Quick Start (Local Development)

### Backend
```bash
cd backend
py -m venv .venv
.venv\Scripts\activate
pip install -e ".[dev]"
uvicorn app.main:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

### Docker Compose (Full Stack: PostgreSQL + pgvector, Redis, Celery, MinIO)
```bash
docker compose up --build
```

## Core Principles (from PRD v1.0)
1. **Honest Data Provenance**: Observed facts, calculated metrics, AI-inferred labels (with evidence), and unavailable metrics (`null`, never `0`) are strictly separated.
2. **Authorised Collection Only**: Browser-based adapters (`playwright`, `puppeteer`) remain disabled unless explicitly authorised.
3. **Adapter-Based Ingestion**: All providers implement the `AdProvider` protocol and emit the normalised advertisement schema.
