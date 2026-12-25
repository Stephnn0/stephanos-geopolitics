.PHONY: setup dev test run reference

setup:
	cd backend && uv sync

dev:
	cd backend && uv run uvicorn app.main:create_app --factory --reload --host 127.0.0.1 --port 8765

test:
	cd backend && uv run pytest -q

reference:
	cd backend && uv run python scripts/build_reference.py

run:
	@echo "make run arrives in Task 10" && exit 1
