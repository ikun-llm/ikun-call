# Ikun Call Deployment

## Target

- Platform: Tencent CloudBase container service
- Environment: `ai-native-2gknzsob14f42138`
- Service: `ikun-call`
- Container port: `8000`
- Health endpoint: `/health`
- Production URL: `https://ikun-call-223854-8-1255322707.sh.run.tcloudbase.com/`

## Current Status

As of 2026-07-12, the CloudBase environment has been reactivated and deployment
`006` is normal with 100% of traffic. Production verification passed for the
homepage, `/health`, WebSocket reset, model generation, text reply, and audio
payload.

The production fixes include:

- cache `IKUN-LLM/ikun-2.5B` in the image instead of downloading it during startup;
- accept both Tensor and Transformers 5.x `BatchEncoding` tokenizer output;
- keep the WebSocket reply alive when Edge TTS is unavailable and let the browser
  fall back to `speechSynthesis`.

For a normal source release, run:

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

The CPU PyTorch image is approximately 1.3 GB. A clean CloudBase source build may
exceed the provider's build-task time limit even after the image has been pushed.
If that happens, deploy the successfully pushed image through the CloudBase image
deployment flow instead of rebuilding the same source.

## Local Container Verification

```bash
docker build -t ikun-call .
docker run --rm -p 8000:8000 ikun-call
curl -fsS http://127.0.0.1:8000/health
```

The container runs as the unprivileged `app` user. The production Dockerfile caches
the public model at `/app/model`, and `MODEL_PATH` can override model resolution for
other environments.
