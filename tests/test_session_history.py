import unittest
from threading import Lock

import torch

from engine.llm import LLMEngine


class FakeTokenizer:
    def __init__(self, return_mapping=False):
        self.calls = []
        self.eos_token_id = 0
        self.return_mapping = return_mapping

    def apply_chat_template(self, messages, **_kwargs):
        self.calls.append(messages)
        input_ids = torch.tensor([[1]])
        if self.return_mapping:
            return {
                "input_ids": input_ids,
                "attention_mask": torch.ones_like(input_ids),
            }
        return input_ids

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

    def test_mapping_tokenizer_output_is_supported(self):
        self.engine.tokenizer = FakeTokenizer(return_mapping=True)

        history = []
        reply = self.engine.chat("hello", history)

        self.assertEqual(reply, "reply")
        self.assertEqual([item["content"] for item in history], ["hello", "reply"])


if __name__ == "__main__":
    unittest.main()
