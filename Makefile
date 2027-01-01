.PHONY: setup dev web test run reference atlas factbook resources places companies timeline past

URL := http://127.0.0.1:8765
SOURCES := $(shell find frontend/src frontend/public -type f) \
	frontend/index.html frontend/package-lock.json frontend/vite.config.ts

setup:
	cd backend && uv sync
	cd frontend && npm ci

# API only, with reload. Run `make web` beside it for the UI with hot reload.
dev:
	cd backend && uv run uvicorn app.main:create_app --factory --reload --host 127.0.0.1 --port 8765

web:
	cd frontend && npm run dev

test:
	cd backend && uv run pytest -q
	cd frontend && npm test

reference:
	cd backend && uv run python scripts/build_reference.py

# Slow facts about each country. Needs network; the result is committed.
factbook:
	cd backend && uv run python -m scripts.build_factbook

# Where power plants, data centers, minerals, oil and gas are. Needs network; the result is committed.
resources:
	cd backend && uv run python -m scripts.build_resources

# Cities, peaks and terrain; technology companies; historical events. Need network; the results are committed.
places companies timeline:
	cd backend && uv run python -m scripts.build_$@

# One day a week of events since 2020, into data/geo.db. Downloads about 15 GB; can be stopped and resumed.
past:
	cd backend && uv run python -m scripts.load_past

# The 20 history maps. Needs network; the result is committed.
atlas:
	cd backend && uv run python -m scripts.build_history

frontend/dist/index.html: $(SOURCES)
	cd frontend && npm run build

# Build the UI if it changed, open the browser once the server answers, and serve until Ctrl-C.
run: frontend/dist/index.html
	@(curl -s -o /dev/null --retry 60 --retry-delay 1 --retry-connrefused $(URL)/api/health \
		&& { open $(URL) 2>/dev/null || xdg-open $(URL) 2>/dev/null || true; }) &
	cd backend && uv run uvicorn app.main:create_app --factory --host 127.0.0.1 --port 8765
