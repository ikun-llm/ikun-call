# Ikun Call Triage - 2026-06-27

## Repository

- GitHub: `ikun-llm/ikun-call`
- Category: FastAPI/WebSocket voice chat demo for ikun-2.5B

## Actions Taken

- Added `AGENTS.md` with runtime, model-path, and static frontend notes.
- Added `.env.example` for the `PORT` contract.

## Validation

- Passed: `python3 -m compileall server.py config.py engine`

## Follow-Up

- CloudBase service restoration is tracked in `DEPLOYMENT.md`; the environment is
  currently frozen and rejects deployment until it is reactivated.
