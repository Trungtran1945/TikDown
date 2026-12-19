# TikDown — một image chạy cả frontend (đã build) lẫn backend FastAPI ở cổng 8001.
# Stage 1: build frontend bằng Node.
FROM node:22-alpine AS frontend-builder
WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: runtime Python + ffmpeg (ghi live, cắt đoạn, gộp tiếng).
FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg \
 && rm -rf /var/lib/apt/lists/*
COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install -r ./backend/requirements.txt
COPY backend/ ./backend/
COPY --from=frontend-builder /build/dist ./frontend/dist
EXPOSE 8001
WORKDIR /app/backend
CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8001"]
