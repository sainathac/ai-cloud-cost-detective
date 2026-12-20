# Contributing

Thanks for your interest in AI Cloud Cost Detective.

## Getting started

1. Fork and clone the repository
2. Follow the [Quickstart](README.md#quickstart) in the README to run the app locally
3. Create a feature branch: `git checkout -b my-feature`

## Ground rules

- **Never commit secrets.** All credentials live in `.env` files (git-ignored); only `.env.example` placeholders belong in the repo
- Keep pull requests focused — one change per PR
- Match the existing code style (TypeScript strict mode on the frontend, standard Python conventions on the backend)

## Before opening a PR

```bash
# Backend imports cleanly
cd backend && python -c "import main"

# Frontend typechecks and builds
cd frontend && npm run build
```

## What makes a good contribution

- Bug fixes with a clear description of the failure mode
- New analysis heuristics or prompt improvements for `ai_analyzer.py`
- UI polish and accessibility improvements
- Documentation and example updates

Open an issue first for large changes so the approach can be discussed before code is written.
