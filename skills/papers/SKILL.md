---
name: papers
description: Use when working with research papers.
---

- Papers are kept in `~/Documents/repositories/reading-list`. Each has a Markdown version for agents to read. See its `AGENTS.md`.
- Download new papers there, and maintain the repo as you see fit.
- You should generally read the whole paper.
- Use `~/Documents/repositories/reading-list/tools/alphaxiv.py` (alphaXiv's MCP server, used from the command line) for alphaXiv search, reports and paper Q&A, not browser control. Run `alphaxiv.py --help`, then `tools` and `schema NAME`.
  - Common commands: `discover`, `paper ID [--full]`, `ask ID "question"`, and `call NAME k=v`.
  - Auth comes from `ALPHAXIV_API_KEY` (or `~/.config/alphaxiv/api_key`), or from a one-time `alphaxiv.py login` that the user runs.
  - Without auth, use the arXiv API with curl (`export.arxiv.org/api/query`) and download PDFs from `arxiv.org/pdf/ID`.
