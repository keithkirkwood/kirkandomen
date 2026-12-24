PYTHON ?= venv/bin/python
BLACK ?= venv/bin/black
RUFF ?= venv/bin/ruff
UVICORN ?= venv/bin/uvicorn
NPM ?= npm
PY_DIRS := engine api tests

.DEFAULT_GOAL := help

.PHONY: help dev test test-py test-js lint lint-py lint-js format format-check check

help: ## Show available make targets
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-14s %s\n", $$1, $$2}'

dev: ## Start the local FastAPI dev server with auto-reload
	$(UVICORN) api.main:app --reload

test: test-py test-js ## Run all Python and JavaScript unit tests

test-py: ## Run Python pytest suite
	$(PYTHON) -m pytest -v

test-js: ## Run JavaScript Vitest suite
	$(NPM) run test

lint: lint-py lint-js ## Run Python (Ruff) and JavaScript (ESLint) linters

lint-py: ## Lint Python code with Ruff
	$(RUFF) check $(PY_DIRS)

lint-js: ## Lint JavaScript code with ESLint
	$(NPM) run lint

format: ## Format Python code with Black
	$(BLACK) $(PY_DIRS)

format-check: ## Check Python formatting with Black
	$(BLACK) --check $(PY_DIRS)

check: format-check lint test ## Run format check, all linters, and all unit tests
