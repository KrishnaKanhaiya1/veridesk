FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app \
    ENABLE_LIBREOFFICE_RUNTIME=true \
    PORT=8000

# Install LibreOffice Calc/Writer + minimal DejaVu/Liberation fonts for clean INR/table rendering
RUN apt-get update && apt-get install -y --no-install-recommends \
    libreoffice-calc \
    libreoffice-writer \
    fonts-dejavu-core \
    fonts-liberation \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir -r /app/backend/requirements.txt

COPY . /app/backend

# Ensure runtime writable dirs and non-root execution
RUN mkdir -p /app/backend/data/deals /app/backend/data/uploads /app/backend/data/exports /app/backend/static/crops_private \
    && groupadd --system veridesk \
    && useradd --system --gid veridesk --create-home veridesk \
    && chown -R veridesk:veridesk /app/backend

USER veridesk

EXPOSE 8000

CMD ["sh", "-c", "uvicorn backend.app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1"]
