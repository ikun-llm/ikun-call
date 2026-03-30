import time
from engine.llm import LLMEngine
from engine.tts import TTSEngine


class VoicePipeline:
    def __init__(self):
        print("[pipeline] Loading LLM...")
        self.llm = LLMEngine()
        self.tts = TTSEngine()
        print("[pipeline] Ready.")

    async def process(self, user_text: str) -> tuple:
        t0 = time.time()
        reply = self.llm.chat(user_text)
        t_llm = time.time() - t0

        t1 = time.time()
        audio = await self.tts.synthesize(reply)
        t_tts = time.time() - t1

        print(
            f"[pipeline] LLM={t_llm:.2f}s TTS={t_tts:.2f}s "
            f"reply={reply[:50]}"
        )
        return reply, audio

    def reset(self):
        self.llm.reset()
