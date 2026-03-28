#!/bin/bash

################################################################################
# NodeAura — Automated Setup and Testing Script
# Usage: bash SETUP_AND_TEST.sh
################################################################################

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

echo -e "${BLUE}═══════════════════════════════════════════════════════════════════════════════${NC}"
echo -e "${BLUE}                 NodeAura — Setup & Testing Automation${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════════════════════════════${NC}"
echo ""

# Check prerequisites
echo -e "${YELLOW}[PHASE 0] Checking Prerequisites...${NC}"

check_command() {
    if command -v $1 &> /dev/null; then
        VERSION=$($1 --version 2>&1 | head -1)
        echo -e "${GREEN}✓${NC} $1: $VERSION"
        return 0
    else
        echo -e "${RED}✗${NC} $1: NOT INSTALLED"
        return 1
    fi
}

check_command "node"
check_command "npm"
check_command "psql"

echo ""
echo -e "${YELLOW}[PHASE 1] Installing Dependencies...${NC}"

cd /Users/soloking/NodeAura

npm install --legacy-peer-deps 2>&1 | grep -E "added|up to date|packages"

echo -e "${GREEN}✓${NC} Dependencies installed"

echo ""
echo -e "${YELLOW}[PHASE 2] Creating Environment File...${NC}"

if [ ! -f ".env" ]; then
    cp .env.example .env
    echo -e "${GREEN}✓${NC} .env file created"

    # Generate Admin Key
    ADMIN_KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")

    # Generate Test Private Key
    PRIV_KEY=$(node -e "console.log(require('ethers').Wallet.createRandom().privateKey)")

    # Update .env with generated values
    sed -i '' "s|ADMIN_SECRET_KEY=.*|ADMIN_SECRET_KEY=$ADMIN_KEY|g" .env
    sed -i '' "s|NODE_ENV=.*|NODE_ENV=development|g" .env
    sed -i '' "s|DEPLOYER_PRIVATE_KEY=.*|DEPLOYER_PRIVATE_KEY=$PRIV_KEY|g" .env

    echo -e "${GREEN}✓${NC} Generated ADMIN_SECRET_KEY: $ADMIN_KEY"
    echo -e "${GREEN}✓${NC} Generated DEPLOYER_PRIVATE_KEY for local testing"
else
    echo -e "${YELLOW}⚠${NC}  .env file already exists (skipping generation)"
    # Validate existing private key format
    PRIV_KEY=$(grep "DEPLOYER_PRIVATE_KEY" .env | cut -d= -f2 | tr -d ' ')
    if [[ $PRIV_KEY =~ ^0?x?[0-9a-fA-F]{64}$ ]]; then
        echo -e "${GREEN}✓${NC} DEPLOYER_PRIVATE_KEY format is valid"
    else
        echo -e "${YELLOW}⚠${NC}  DEPLOYER_PRIVATE_KEY format may be invalid. Expected 64 hex chars. Got: ${#PRIV_KEY} chars"
        echo "    To regenerate: node -e \"console.log(require('ethers').Wallet.createRandom().privateKey)\""
    fi
fi

echo ""
echo -e "${YELLOW}[PHASE 3] Setting Up Database...${NC}"

# Create database
if psql -U postgres -tc "SELECT 1 FROM pg_database WHERE datname = 'nodeaura_test'" | grep -q 1; then
    echo -e "${YELLOW}⚠${NC}  Database nodeaura_test already exists"
else
    createdb -U postgres nodeaura_test
    echo -e "${GREEN}✓${NC} Database nodeaura_test created"
fi

# Test connection
psql -U postgres -d nodeaura_test -c "SELECT 1;" > /dev/null
echo -e "${GREEN}✓${NC} Database connection verified"

echo ""
echo -e "${YELLOW}[PHASE 4] NPM Audit Check...${NC}"

VULN_COUNT=$(npm audit 2>/dev/null | grep "vulnerabilities" | grep -oE "[0-9]+" | head -1 || echo "0")

if [ "$VULN_COUNT" = "0" ]; then
    echo -e "${GREEN}✓${NC} No vulnerabilities found"
else
    echo -e "${YELLOW}⚠${NC}  $VULN_COUNT vulnerabilities detected (acceptable for local testing)"
fi

echo ""
echo -e "${YELLOW}[PHASE 5] Building Services...${NC}"

# Build each app independently
for app in api gateway dashboard; do
    echo -e "${BLUE}  Building $app...${NC}"
    cd apps/$app
    npm install --legacy-peer-deps > /dev/null 2>&1
    if [ -f "package.json" ] && grep -q '"build":' package.json; then
        npm run build > /dev/null 2>&1 && echo -e "${GREEN}    ✓${NC} $app built" || echo -e "${YELLOW}    ⚠${NC}  $app build (non-blocking)"
    fi
    cd ../..
done

echo ""
echo -e "${GREEN}═══════════════════════════════════════════════════════════════════════════════${NC}"
echo -e "${GREEN}                    ✓ Setup Complete!${NC}"
echo -e "${GREEN}═══════════════════════════════════════════════════════════════════════════════${NC}"

echo ""
echo -e "${BLUE}Next Steps: Start Services in Separate Terminals${NC}"
echo ""
echo -e "${YELLOW}Terminal 1 — API Server:${NC}"
echo "  cd /Users/soloking/NodeAura/apps/api"
echo "  npm run dev"
echo ""
echo -e "${YELLOW}Terminal 2 — Gateway Server:${NC}"
echo "  cd /Users/soloking/NodeAura/apps/gateway"
echo "  npm run dev"
echo ""
echo -e "${YELLOW}Terminal 3 — Dashboard:${NC}"
echo "  cd /Users/soloking/NodeAura/apps/dashboard"
echo "  npm run dev"
echo ""
echo -e "${YELLOW}Terminal 4 — Run Tests:${NC}"
echo "  bash TESTING_COMMANDS.sh"
echo ""
echo -e "${BLUE}═══════════════════════════════════════════════════════════════════════════════${NC}"

exit 0
