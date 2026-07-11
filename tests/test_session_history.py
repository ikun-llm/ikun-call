import unittest
from threading import Lock

import torch

from engine.llm import LLMEngine


class FakeTokenizer:
    def __init__(self):
        self.calls = []
        self.eos_token_id = 0

    def apply_chat_template(self, messages, **_kwargs):
        self.calls.append(messages)
        return torch.tensor([[1]])

    def decode(self, _tokens, **_kwargs):
        return "reply"


class FakeModel:
    def generate(self, input_ids, **_kwargs):
        return torch.cat((input_ids, torch.tensor([[2]])), dim=1)


class SessionHistoryTest(unittest.TestCase):
    def setUp(self):
        self.engine = object.__new__(LLMEngine)
        self.engine.device = torch.device("cpu")
        self.engine.tokenizer = FakeTokenizer()
        self.engine.model = FakeModel()
        self.engine._generation_lock = Lock()

    def test_histories_are_isolated_by_caller(self):
        first_history = []
        second_history = []

        self.engine.chat("first", first_history)
        self.engine.chat("second", second_history)

        self.assertEqual([item["content"] for item in first_history], ["first", "reply"])
        self.assertEqual([item["content"] for item in second_history], ["second", "reply"])
        self.assertNotIn("first", [item["content"] for item in self.engine.tokenizer.calls[1]])


if __name__ == "__main__":
    unittest.main()
