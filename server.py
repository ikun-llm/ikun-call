import json
import base64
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
    history = []
    print("[ws] Client connected")
    try:
        while True:
            data = await ws.receive_text()
            msg = json.loads(data)

            if msg.get("type") == "chat":
                user_text = str(msg.get("text", "")).strip()
                if not user_text:
                    await ws.send_text(json.dumps({
                        "type": "error",
                        "message": "消息不能为空",
                    }, ensure_ascii=False))
                    continue

                await ws.send_text(json.dumps({
                    "type": "status",
                    "status": "thinking",
                }))

                reply, audio = await pipeline.process(user_text, history)

                await ws.send_text(json.dumps({
                    "type": "reply",
                    "text": reply,
                    "audio": base64.b64encode(audio).decode(),
                }))

            elif msg.get("type") == "reset":
                pipeline.reset(history)
                await ws.send_text(json.dumps({"type": "reset_ok"}))

    except WebSocketDisconnect:
        print("[ws] Client disconnected")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=HOST, port=PORT)
