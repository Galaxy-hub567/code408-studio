# Stage 1: Build React + TypeScript + Vite frontend
FROM node:22-slim AS frontend-builder
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Production Python 3.12 + Tree-sitter 8-language AST + OJ Sandbox server
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONUTF8=1 \
    DIO_STUDY_HOST=0.0.0.0

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends git \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY app.py ai_client.py fsrs_engine.py oj_runner.py project_analyzer.py ./
COPY data ./data
COPY --from=frontend-builder /build/frontend/dist ./frontend/dist

EXPOSE 8788

CMD ["python", "app.py", "--host", "0.0.0.0"]
