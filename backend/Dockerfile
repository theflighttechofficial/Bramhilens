# Single container: API + built web app.
FROM node:22-slim AS web
WORKDIR /app
COPY app/package*.json ./
RUN npm ci
COPY app/ ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /srv
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 KALMOZHI_DATA_DIR=/data KALMOZHI_WEB_DIST=/srv/web
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./
COPY --from=web /app/dist /srv/web
VOLUME ["/data"]
EXPOSE 8000
CMD ["uvicorn", "kalmozhi.api:app", "--host", "0.0.0.0", "--port", "8000"]
