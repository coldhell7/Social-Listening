#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

echo "=== Social Listening Platform ==="
echo ""

# Check prerequisites
command -v uv >/dev/null 2>&1 || { echo "uv is required. Install: curl -LsSf https://astral.sh/uv/install.sh | sh"; exit 1; }
command -v redis-cli >/dev/null 2>&1 || { echo "Redis is required. Install: brew install redis"; exit 1; }
command -v psql >/dev/null 2>&1 || { echo "PostgreSQL is required. Install: brew install postgresql@16"; exit 1; }

# Check services
echo "Checking Redis..."
redis-cli ping >/dev/null 2>&1 || { echo "Starting Redis..."; brew services start redis; }
echo "Redis OK"

echo "Checking PostgreSQL..."
pg_isready -q 2>/dev/null || { echo "Starting PostgreSQL..."; brew services start postgresql@16; sleep 2; }
echo "PostgreSQL OK"

# Setup database
echo ""
echo "Setting up database..."
psql postgres -c "SELECT 1 FROM pg_roles WHERE rolname='social'" | grep -q 1 2>/dev/null || {
    psql postgres -c "CREATE USER social WITH PASSWORD 'social' CREATEDB;"
    psql postgres -c "CREATE DATABASE social_listening OWNER social;"
    echo "Database created"
}

# Install Python deps
echo ""
echo "Installing Python dependencies..."
cd "$PROJECT_DIR"
uv pip install -e ".[dev]" --quiet

# Init database
echo "Initializing database..."
uv run python scripts/init_db.py

# Start backend
echo ""
echo "Starting backend API on http://localhost:8000..."
uv run uvicorn backend.api.main:app --host 0.0.0.0 --port 8000 --reload &
BACKEND_PID=$!

# Setup .env if not exists
if [ ! -f "$PROJECT_DIR/.env" ]; then
    cp "$PROJECT_DIR/.env.example" "$PROJECT_DIR/.env"
    echo ""
    echo "╔══════════════════════════════════════════════════════╗"
    echo "║  .env file created. Edit it with your credentials   ║"
    echo "╚══════════════════════════════════════════════════════╝"
fi

echo ""
echo "╔══════════════════════════════════════════╗"
echo "║  Social Listening Platform is running!   ║"
echo "║                                          ║"
echo "║  API Docs: http://localhost:8000/docs    ║"
echo "║  API:      http://localhost:8000         ║"
echo "║                                          ║"
echo "║  To start frontend:                      ║"
echo "║    cd frontend && npm run dev            ║"
echo "║                                          ║"
echo "║  Press Ctrl+C to stop                    ║"
echo "╚══════════════════════════════════════════╝"

trap "kill $BACKEND_PID 2>/dev/null" EXIT
wait
