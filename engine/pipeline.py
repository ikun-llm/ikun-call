import asyncio
import time
from engine.llm import LLMEngine
from engine.tts import TTSEngine


class VoicePipeline:
    def __init__(self):
        print("[pipeline] Loading LLM...")
        self.llm = LLMEngine()
        self.tts = TTSEngine()
        print("[pipeline] Ready.")

    async def process(self, user_text: str, history: list) -> tuple:
        t0 = time.time()
        reply = await asyncio.to_thread(self.llm.chat, user_text, history)
        t_llm = time.time() - t0

        t1 = time.time()
        try:
            audio = await self.tts.synthesize(reply)
        except Exception as exc:
            print(f"[pipeline] TTS fallback: {type(exc).__name__}: {exc}")
            audio = b""
        t_tts = time.time() - t1

        print(
            f"[pipeline] LLM={t_llm:.2f}s TTS={t_tts:.2f}s "
            f"reply={reply[:50]}"
        )
        return reply, audio

    def reset(self, history: list):
        history.clear()
