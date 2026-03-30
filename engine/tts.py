import io
import edge_tts
from config import TTS_VOICE, TTS_RATE


class TTSEngine:
    async def synthesize(self, text: str) -> bytes:
        communicate = edge_tts.Communicate(text, TTS_VOICE, rate=TTS_RATE)
        buffer = io.BytesIO()
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                buffer.write(chunk["data"])
        return buffer.getvalue()
