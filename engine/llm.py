import torch
from threading import Lock
from transformers import AutoTokenizer, AutoModelForCausalLM
from config import MODEL_PATH, SYSTEM_PROMPT, MAX_NEW_TOKENS, TEMPERATURE, TOP_P


class LLMEngine:
    def __init__(self):
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        dtype = torch.float16 if self.device.type == "cuda" else torch.float32
        self.tokenizer = AutoTokenizer.from_pretrained(
            MODEL_PATH, trust_remote_code=True
        )
        self.model = AutoModelForCausalLM.from_pretrained(
            MODEL_PATH, trust_remote_code=True, dtype=dtype
        ).to(self.device)
        self.model.eval()
        self._generation_lock = Lock()

    def chat(self, user_text, history):
        user_message = {"role": "user", "content": user_text}
        messages = (
            [{"role": "system", "content": SYSTEM_PROMPT}]
            + history[-10:]
            + [user_message]
        )
        encoded = self.tokenizer.apply_chat_template(
            messages,
            tokenize=True,
            add_generation_prompt=True,
            return_tensors="pt",
        )
        if hasattr(encoded, "get"):
            input_ids = encoded["input_ids"]
            attention_mask = encoded.get("attention_mask")
        else:
            input_ids = encoded
            attention_mask = None
        input_ids = input_ids.to(self.device)
        attention_mask = (
            attention_mask.to(self.device)
            if attention_mask is not None
            else torch.ones_like(input_ids)
        )
        with self._generation_lock, torch.no_grad():
            output_ids = self.model.generate(
                input_ids,
                attention_mask=attention_mask,
                max_new_tokens=MAX_NEW_TOKENS,
                do_sample=True,
                temperature=TEMPERATURE,
                top_p=TOP_P,
                pad_token_id=self.tokenizer.eos_token_id,
            )
        new_tokens = output_ids[0][input_ids.shape[1]:]
        reply = self.tokenizer.decode(
            new_tokens, skip_special_tokens=True
        ).strip()
        history.extend([
            user_message,
            {"role": "assistant", "content": reply},
        ])
        return reply
