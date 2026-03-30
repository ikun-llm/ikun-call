FROM python:3.11-slim

WORKDIR /app

# Install PyTorch CPU-only (much smaller than full CUDA build)
RUN pip install --no-cache-dir \
    torch --index-url https://download.pytorch.org/whl/cpu

# Install other dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Pre-download model from HuggingFace at build time
RUN python -c "from transformers import AutoTokenizer, AutoModelForCausalLM; \
    AutoTokenizer.from_pretrained('IKUN-LLM/ikun-2.5B'); \
    AutoModelForCausalLM.from_pretrained('IKUN-LLM/ikun-2.5B')"

COPY . .

EXPOSE 8000

CMD ["python", "server.py"]
