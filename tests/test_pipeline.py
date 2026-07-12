import asyncio
import unittest

from engine.pipeline import VoicePipeline


class FakeLLM:
    def chat(self, user_text, history):
        history.append({"role": "user", "content": user_text})
        return "reply"


class FailingTTS:
    async def synthesize(self, _text):
        raise RuntimeError("tts unavailable")


class PipelineFallbackTest(unittest.TestCase):
    def test_tts_failure_keeps_text_reply(self):
        pipeline = object.__new__(VoicePipeline)
        pipeline.llm = FakeLLM()
        pipeline.tts = FailingTTS()

        reply, audio = asyncio.run(pipeline.process("hello", []))

        self.assertEqual(reply, "reply")
        self.assertEqual(audio, b"")


if __name__ == "__main__":
    unittest.main()
