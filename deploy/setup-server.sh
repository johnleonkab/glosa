#!/usr/bin/env sh
# Prepares a fresh Ubuntu/Debian VPS for Glosa: Docker, a firewall, and the code in /opt/glosa.
# Run as a user with sudo:   curl -fsSL <raw url of this file> | sh
# Then put your .env in /opt/glosa and run: docker compose -f compose.prod.yaml up -d --build
set -eu

REPO="${GLOSA_REPO:-https://github.com/johnleonkab/glosa.git}"
DIR=/opt/glosa

if ! command -v docker >/dev/null 2>&1; then
  echo "Installing Docker…"
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER" || true
fi

if command -v ufw >/dev/null 2>&1; then
  echo "Opening SSH, HTTP and HTTPS in the firewall…"
  sudo ufw allow OpenSSH
  sudo ufw allow 80/tcp
  sudo ufw allow 443/tcp
  sudo ufw allow 443/udp
  sudo ufw --force enable
fi

if [ ! -d "$DIR/.git" ]; then
  sudo git clone "$REPO" "$DIR"
  sudo chown -R "$USER" "$DIR"
else
  git -C "$DIR" pull --ff-only
fi

echo "Done. Next: create $DIR/.env (see .env.example) and run:"
echo "  cd $DIR && docker compose -f compose.prod.yaml up -d --build"
