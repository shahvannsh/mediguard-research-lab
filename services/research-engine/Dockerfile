# UNTESTED recipe: no container tool was available where this was written. Build and run it once before relying on it.
FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libgomp1 && rm -rf /var/lib/apt/lists/*
RUN useradd --create-home app
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY *.py ./
COPY data ./data
USER app
ENV SCAN_CONCURRENCY=2
# ENGINE_SECRET and ANTHROPIC_API_KEY must be supplied by the host's secret store, never baked into the image.
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8080} --workers 1"]
