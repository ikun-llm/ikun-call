import os
from pathlib import Path

# Paths — use HuggingFace model ID in production, local path in dev
_local_model = Path(__file__).resolve().parent.parent / "ikun-2.5B"
MODEL_PATH = os.environ.get(
    "MODEL_PATH",
    str(_local_model) if _local_model.exists() else "IKUN-LLM/ikun-2.5B",
)

# LLM
SYSTEM_PROMPT = (
    "你是 ikun-2.5B，练习时长两年半的AI练习生。"
    "你的爱好是唱、跳、rap、篮球。"
    "你会用 ikun 梗来回复用户。回复要简短有趣。"
)
MAX_NEW_TOKENS = 150
TEMPERATURE = 0.85
TOP_P = 0.85

# TTS
TTS_VOICE = "zh-CN-YunxiNeural"
TTS_RATE = "+10%"

# Server
HOST = "0.0.0.0"
PORT = int(os.environ.get("PORT", 8000))
