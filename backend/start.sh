#!/bin/bash

echo "Installing backend dependencies..."
source .venv/bin/activate
pip install -r requirements.txt
echo "Starting backend..."
uvicorn app.main:app --reload --host localhost --port 8000
echo "Backend started successfully"
