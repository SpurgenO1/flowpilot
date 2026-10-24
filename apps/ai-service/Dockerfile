# FlowPilot AI service: FastAPI + Tesseract. PaddleOCR is optional and large:
#   docker compose build --build-arg INSTALL_PADDLE=1 ai
FROM python:3.12-slim

ARG INSTALL_PADDLE=0
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1

RUN apt-get update \
 && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng tesseract-ocr-hin tesseract-ocr-tam tesseract-ocr-osd \
 && if [ "$INSTALL_PADDLE" = "1" ]; then apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libgomp1; fi \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt \
 && if [ "$INSTALL_PADDLE" = "1" ]; then pip install paddlepaddle==3.3.1 paddleocr==3.7.0; fi

COPY app ./app
RUN useradd --create-home --uid 10001 ai && chown -R ai /app
USER ai

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health', timeout=4)"
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]
