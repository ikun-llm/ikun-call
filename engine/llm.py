import torch
from transformers import AutoTokenizer, AutoModelForCausalLM
from config import MODEL_PATH, SYSTEM_PROMPT, MAX_NEW_TOKENS, TEMPERATURE, TOP_P


class LLMEngine:
    def __init__(self):
        self.tokenizer = AutoTokenizer.from_pretrained(
            MODEL_PATH, trust_remote_code=True
        )
        self.model = AutoModelForCausalLM.from_pretrained(
            MODEL_PATH, trust_remote_code=True, dtype=torch.float16
        )
        self.model.eval()
        self.history = []

    def chat(self, user_text):
        self.history.append({"role": "user", "content": user_text})
        messages = (
            [{"role": "system", "content": SYSTEM_PROMPT}]
            + self.history[-10:]
        )
        input_ids = self.tokenizer.apply_chat_template(
            messages,
            tokenize=True,
            add_generation_prompt=True,
            return_tensors="pt",
        )
        attention_mask = torch.ones_like(input_ids)
        with torch.no_grad():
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
        self.history.append({"role": "assistant", "content": reply})
        return reply

    def reset(self):
        self.history.clear()
