FROM python:3.11-slim

WORKDIR /app

# Install all dependencies in one layer (faster build)
COPY requirements.txt .
RUN pip install --no-cache-dir \
    torch --index-url https://download.pytorch.org/whl/cpu \
    && pip install --no-cache-dir -r requirements.txt

# Copy app code
COPY . .

# Model will be auto-downloaded from HuggingFace on first startup
# (only 49MB, takes ~10s)

EXPOSE 8000

CMD ["python", "server.py"]
