#!/bin/bash
set -e

# BigQuery Release Radar Startup Script
# Sets up virtualenv, installs dependencies and launches Flask server

echo "=================================================="
echo "🚀 Starting BigQuery Release Radar & Tweeter Setup"
echo "=================================================="

# Check if python3 is installed
if ! command -v python3 &> /dev/null
then
    echo "❌ Error: python3 is not installed. Please install Python 3."
    exit 1
fi

# Create virtual environment if it doesn't exist
if [ ! -d "venv" ]; then
    echo "📦 Creating virtual environment (venv)..."
    python3 -m venv venv
else
    echo "✓ Virtual environment already exists."
fi

# Activate virtual environment
echo "🔌 Activating virtual environment..."
source venv/bin/activate

# Upgrade pip
echo "🆙 Upgrading pip..."
pip install --upgrade pip

# Install requirements
echo "📥 Installing dependencies from requirements.txt..."
pip install -r requirements.txt

# Start the Flask app
echo "🔥 Starting BigQuery Release Radar web application..."
echo "🔗 App will be accessible at: http://localhost:5000"
echo "=================================================="

python app.py
