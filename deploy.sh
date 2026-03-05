#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Usage: ./deploy.sh [options]

Options:
  --host <ip>            Server IP or hostname (default: from .env)
  --user <name>          SSH username (default: from .env or current user)
  --port <port>          SSH port (default: from .env or 22)
  --remote-dir <path>    Remote app directory (default: from .env)
  --image <name:tag>     Docker image tag (default: gold-price:latest)
  --compose <file>       Compose file (default: docker-compose.yaml)
  --env <file>           Env file to upload (default: .env if exists)
  --skip-build           Skip local docker build
  --skip-save            Skip docker save (assumes image exists locally)
  --skip-upload          Skip uploading image tar
EOF
}

# Source .env for defaults if it exists
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ -f "$SCRIPT_DIR/.env" ]]; then
  set -a
  source "$SCRIPT_DIR/.env"
  set +a
fi

HOST="${DEPLOY_HOST:-}"
USER="${DEPLOY_USER:-$(whoami)}"
PORT="${DEPLOY_PORT:-22}"
REMOTE_DIR="${DEPLOY_REMOTE_DIR:-}"
IMAGE="gold-price:latest"
COMPOSE_FILE="docker-compose.yaml"
ENV_FILE=""
SKIP_BUILD="false"
SKIP_SAVE="false"
SKIP_UPLOAD="false"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --host)
      HOST="$2"
      shift 2
      ;;
    --user)
      USER="$2"
      shift 2
      ;;
    --port)
      PORT="$2"
      shift 2
      ;;
    --remote-dir)
      REMOTE_DIR="$2"
      shift 2
      ;;
    --image)
      IMAGE="$2"
      shift 2
      ;;
    --compose)
      COMPOSE_FILE="$2"
      shift 2
      ;;
    --env)
      ENV_FILE="$2"
      shift 2
      ;;
    --skip-build)
      SKIP_BUILD="true"
      shift
      ;;
    --skip-save)
      SKIP_SAVE="true"
      shift
      ;;
    --skip-upload)
      SKIP_UPLOAD="true"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1"
      usage
      exit 1
      ;;
  esac
done

if [[ -z "$HOST" ]]; then
  echo "Missing --host (set DEPLOY_HOST in .env or pass --host)"
  usage
  exit 1
fi

if [[ -z "$REMOTE_DIR" ]]; then
  echo "Missing --remote-dir (set DEPLOY_REMOTE_DIR in .env or pass --remote-dir)"
  usage
  exit 1
fi

COMPOSE_PATH="$SCRIPT_DIR/$COMPOSE_FILE"

if [[ ! -f "$COMPOSE_PATH" ]]; then
  echo "Compose file not found: $COMPOSE_PATH"
  exit 1
fi

if [[ -z "$ENV_FILE" ]]; then
  if [[ -f "$SCRIPT_DIR/.env" ]]; then
    ENV_FILE=".env"
  fi
fi

ENV_PATH=""
if [[ -n "$ENV_FILE" ]]; then
  ENV_PATH="$SCRIPT_DIR/$ENV_FILE"
  if [[ ! -f "$ENV_PATH" ]]; then
    echo "Env file not found: $ENV_PATH"
    exit 1
  fi
fi

TAR_PATH="$SCRIPT_DIR/gold-price-image.tar"

if [[ "$SKIP_BUILD" != "true" ]]; then
  echo "Building image $IMAGE"
  docker build -t "$IMAGE" "$SCRIPT_DIR"
fi

if [[ "$SKIP_SAVE" != "true" ]]; then
  echo "Saving image to $TAR_PATH"
  docker save -o "$TAR_PATH" "$IMAGE"
fi

SSH_TARGET="$USER@$HOST"

echo "Preparing remote directory: $REMOTE_DIR"
ssh -p "$PORT" "$SSH_TARGET" "mkdir -p '$REMOTE_DIR'"

echo "Uploading compose file"
scp -P "$PORT" "$COMPOSE_PATH" "$SSH_TARGET:$REMOTE_DIR/docker-compose.yaml"
if [[ -n "$ENV_PATH" ]]; then
  echo "Uploading env file"
  scp -P "$PORT" "$ENV_PATH" "$SSH_TARGET:$REMOTE_DIR/.env"
fi

if [[ "$SKIP_UPLOAD" != "true" ]]; then
  echo "Uploading image tar"
  scp -P "$PORT" "$TAR_PATH" "$SSH_TARGET:/tmp/gold-price-image.tar"
fi

echo "Deploying on remote"
ssh -p "$PORT" "$SSH_TARGET" "set -e; \
  if [ -f /tmp/gold-price-image.tar ]; then docker load -i /tmp/gold-price-image.tar && rm -f /tmp/gold-price-image.tar; fi; \
  cd '$REMOTE_DIR'; \
  if docker compose version >/dev/null 2>&1; then docker compose down && docker compose up -d; else docker-compose down && docker-compose up -d; fi"

echo "Deploy complete"
