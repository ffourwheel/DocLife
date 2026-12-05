FROM python:3.12-slim-bookworm

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
RUN mkdir /models && chown 10001:10001 /models
COPY server.py .
USER 10001:10001
ENV PYTHONUNBUFFERED=1 DOCLIFE_MODEL_DIR=/models DOCLIFE_EMBEDDINGS_HOST=0.0.0.0
CMD ["python", "server.py"]
