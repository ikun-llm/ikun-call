FROM python:3.11-slim

WORKDIR /app
ENV PYTHONUNBUFFERED=1

# Install all dependencies in one layer (faster build)
COPY requirements.txt .
RUN pip install --no-cache-dir \
    torch --index-url https://download.pytorch.org/whl/cpu \
    && pip install --no-cache-dir -r requirements.txt

# Copy app code and run the service without root privileges.
RUN useradd --create-home app
COPY --chown=app:app . .

# Model will be auto-downloaded from HuggingFace on first startup
# (only 49MB, takes ~10s)

EXPOSE 8000

USER app

HEALTHCHECK --interval=30s --timeout=3s --start-period=60s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:' + __import__('os').environ.get('PORT', '8000') + '/health', timeout=2)"

CMD ["python", "server.py"]
