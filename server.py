import json
import base64
import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from config import HOST, PORT

pipeline = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global pipeline
    from engine.pipeline import VoicePipeline
    pipeline = VoicePipeline()
    yield


app = FastAPI(lifespan=lifespan)
app.mount("/static", StaticFiles(directory="static"), name="static")


@app.get("/")
async def index():
    return FileResponse("static/index.html")


@app.get("/health")
async def health():
    return {"status": "ok", "model_loaded": pipeline is not None}


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    await ws.accept()
    print("[ws] Client connected")
    try:
        while True:
            data = await ws.receive_text()
            msg = json.loads(data)

            if msg.get("type") == "chat":
                user_text = msg["text"]

                await ws.send_text(json.dumps({
                    "type": "status",
                    "status": "thinking",
                }))

                loop = asyncio.get_event_loop()
                reply, audio = await loop.run_in_executor(
                    None,
                    lambda: asyncio.run(pipeline.process(user_text)),
                )

                await ws.send_text(json.dumps({
                    "type": "reply",
                    "text": reply,
                    "audio": base64.b64encode(audio).decode(),
                }))

            elif msg.get("type") == "reset":
                pipeline.reset()
                await ws.send_text(json.dumps({"type": "reset_ok"}))

    except WebSocketDisconnect:
        print("[ws] Client disconnected")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=HOST, port=PORT)
