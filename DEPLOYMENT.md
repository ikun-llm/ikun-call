# Ikun Call Deployment

## Target

- Platform: Tencent CloudBase container service
- Environment: `ai-native-2gknzsob14f42138`
- Service: `ikun-call`
- Container port: `8000`
- Health endpoint: `/health`

## Current Status

The service record exists and allows public access, but CloudBase reports
`ResourceUnavailable.ResourceFrozen` because the environment was suspended after
prolonged inactivity. A deployment retry on 2026-07-12 was rejected before upload.
The service is therefore not considered a live website until the environment is
reactivated and the health endpoint is verified.

Reactivate the resource by following the
[CloudBase server reactivation guide](https://docs.cloudbase.net/run/faq/server), then run:

```bash
tcb -e ai-native-2gknzsob14f42138 cloudrun deploy \
  --serviceName ikun-call \
  --port 8000 \
  --source . \
  --force
```

After deployment, retrieve the service URL and verify both endpoints:

```bash
tcb -e ai-native-2gknzsob14f42138 cloudrun list \
  --serviceName ikun-call \
  --serverType container \
  --json
curl -fsS "${IKUN_CALL_URL}/health"
```

## Local Container Verification

```bash
docker build -t ikun-call .
docker run --rm -p 8000:8000 ikun-call
curl -fsS http://127.0.0.1:8000/health
```

The container runs as the unprivileged `app` user and downloads the public
`IKUN-LLM/ikun-2.5B` model on a cold start when no sibling model directory exists.
