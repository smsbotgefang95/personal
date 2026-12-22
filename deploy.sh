#!/bin/bash

# Exit immediately if any command fails
set -e

# --- Configuration Variables ---
DOMAIN="personal.homehomehooray.com"
WEB_ROOT="/var/www/personal"
BUILD_DIR="$HOME/personal"
DATA_DIR="$HOME/personal-data"
KEY_FILE="$HOME/.ssh/id_ed25519_personal"
REPO_URL="git@github.com:smsbotgefang95/personal.git"
NGINX_CONF="personal"
CURRENT_USER=$(logname || echo $USER)
VOCAB_API_PORT="8016"

echo "=================================================="
echo "🚀 Starting Isolated Multi-page Deployment for $DOMAIN"
echo "=================================================="

# 1. Handle SSH Key Isolation (Scoped to the entire 'personal' repo)
if [ ! -f "$KEY_FILE" ]; then
    echo "🔑 No dedicated key found. Generating a secure repository SSH key..."
    mkdir -p "$HOME/.ssh"
    ssh-keygen -t ed25519 -f "$KEY_FILE" -N "" -C "contabo-personal-apps"
    
    echo ""
    echo "⚠️  ACTION REQUIRED: Paste this public key into your GitHub repository deploy keys!"
    echo "👉 Go to: https://github.com/smsbotgefang95/personal/settings/keys"
    echo "👉 Click 'Add deploy key', name it 'Contabo Personal Repo Key', and paste the text below:"
    echo "----------------------------------------------------------------"
    cat "${KEY_FILE}.pub"
    echo "----------------------------------------------------------------"
    echo "Once you have added it to GitHub, run this script again to deploy!"
    exit 0
fi

# 2. Tell Git to explicitly use this specific key for the remaining operations
export GIT_SSH_COMMAND="ssh -i $KEY_FILE -o IdentitiesOnly=yes"

# 3. Fetch or pull the latest update from GitHub
if [ ! -d "$BUILD_DIR/.git" ]; then
    echo "📁 First time setup: Cloning repository from GitHub..."
    mkdir -p "$BUILD_DIR"
    git clone "$REPO_URL" "$BUILD_DIR"
else
    echo "🔄 Repository found. Pulling latest code changes..."
    cd "$BUILD_DIR"
    git pull
fi

# 4. Sync files to Nginx web root (cleanly excluding metadata)
echo "🧹 Cleaning and copying pages to web root..."
sudo mkdir -p "$WEB_ROOT"
# Native sources and the bundled itinerary are not website assets.
# Retire the former public Life Events file. The private journal lives outside both trees.
rsync -av --delete --exclude='/site-revisions.json' --filter='H /data/life-events.json' --filter='H /scripts/.fixtures/kpi-dashboard.html.txt' --filter='H /server/vocabulary_api.py' --filter='H /server/financial_compass/' --exclude='/ios/' --exclude='/macos/' --exclude='.git*' --exclude='README.md' --exclude='deploy.sh' "$BUILD_DIR/" "$WEB_ROOT/"

echo "📚 Preparing shared vocabulary data..."
mkdir -p "$DATA_DIR"
if [ ! -e "$DATA_DIR/books.key" ]; then
    (umask 077; set -C; python3 -c 'import secrets; print(secrets.token_urlsafe(32))' > "$DATA_DIR/books.key")
    echo "Created private Books access key in $DATA_DIR/books.key"
fi
if [ ! -f "$DATA_DIR/vocabulary-overrides.json" ]; then
    cp "$BUILD_DIR/data/vocabulary-overrides.json" "$DATA_DIR/vocabulary-overrides.json"
fi
if [ ! -f "$DATA_DIR/time-entries.json" ]; then
    printf '{\n  "entries": [],\n  "activeEntry": null,\n  "updatedAt": null\n}\n' > "$DATA_DIR/time-entries.json"
fi
if [ ! -f "$DATA_DIR/urine-log.json" ]; then
    printf '{\n  "entries": [],\n  "updatedAt": null\n}\n' > "$DATA_DIR/urine-log.json"
fi
if [ ! -f "$DATA_DIR/water-log.json" ]; then
    printf '{\n  "entries": [],\n  "updatedAt": null\n}\n' > "$DATA_DIR/water-log.json"
fi
if [ ! -f "$DATA_DIR/smart-shopping.json" ]; then
    printf '{\n  "itemEdits": {},\n  "itemAdds": {},\n  "customBrandOptions": [],\n  "itemPurchases": {},\n  "itemRemovals": {},\n  "itemRestorations": {},\n  "itemMoves": {},\n  "updatedAt": null\n}\n' > "$DATA_DIR/smart-shopping.json"
fi
if [ ! -f "$DATA_DIR/question-progress.json" ]; then
    cat > "$DATA_DIR/question-progress.json" <<'EOF'
{
  "progress": {
    "1": "review",
    "27": "learned",
    "28": "learned",
    "42": "review",
    "50": "learning",
    "68": "tolearn",
    "69": "tolearn",
    "91": "tolearn",
    "92": "tolearn",
    "93": "tolearn",
    "99": "review"
  },
  "updatedAt": null
}
EOF
fi
if [ ! -f "$DATA_DIR/learning-english-custom.json" ]; then
    if [ -f "$BUILD_DIR/data/learning-english-custom.json" ]; then
        cp "$BUILD_DIR/data/learning-english-custom.json" "$DATA_DIR/learning-english-custom.json"
    else
        printf '{\n  "vocabulary": [],\n  "sentences": [],\n  "chunks": [],\n  "dialogues": [],\n  "updatedAt": null\n}\n' > "$DATA_DIR/learning-english-custom.json"
    fi
fi

if [ ! -f "$DATA_DIR/vocabulary-api.env" ]; then
    VOCAB_ADMIN_KEY=$(python3 - <<'PY'
import secrets
print(secrets.token_urlsafe(24))
PY
)
    cat > "$DATA_DIR/vocabulary-api.env" <<EOF
VOCAB_API_HOST=127.0.0.1
VOCAB_API_PORT=$VOCAB_API_PORT
VOCAB_DATA_PATH=$DATA_DIR/vocabulary-overrides.json
VOCAB_PUBLIC_PATH=$WEB_ROOT/data/vocabulary-overrides.json
VOCAB_REPO_DIR=$BUILD_DIR
VOCAB_ADMIN_KEY=$VOCAB_ADMIN_KEY
TIME_ENTRIES_DATA_PATH=$DATA_DIR/time-entries.json
TIME_ENTRIES_ADMIN_KEY=$VOCAB_ADMIN_KEY
URINE_LOG_DATA_PATH=$DATA_DIR/urine-log.json
URINE_LOG_ADMIN_KEY=$VOCAB_ADMIN_KEY
WATER_LOG_DATA_PATH=$DATA_DIR/water-log.json
WATER_LOG_ADMIN_KEY=$VOCAB_ADMIN_KEY
SMART_SHOPPING_DATA_PATH=$DATA_DIR/smart-shopping.json
SMART_SHOPPING_ADMIN_KEY=$VOCAB_ADMIN_KEY
QUESTION_PROGRESS_DATA_PATH=$DATA_DIR/question-progress.json
WORD_PROGRESS_DATA_PATH=$DATA_DIR/word-progress.json
LEARNING_ENGLISH_CUSTOM_DATA_PATH=$DATA_DIR/learning-english-custom.json
LEARNING_ENGLISH_CUSTOM_PUBLIC_PATH=$WEB_ROOT/data/learning-english-custom.json
LEARNING_ENGLISH_CUSTOM_ADMIN_KEY=$VOCAB_ADMIN_KEY
OPENAI_API_KEY=${OPENAI_API_KEY:-}
OPENAI_VOCAB_MODEL=${OPENAI_VOCAB_MODEL:-gpt-4o-mini}
VOCAB_GIT_SYNC=1
GIT_SSH_COMMAND="ssh -i $KEY_FILE -o IdentitiesOnly=yes"
EOF
    chmod 600 "$DATA_DIR/vocabulary-api.env"
    echo "Created vocabulary admin key at $DATA_DIR/vocabulary-api.env"
fi

if ! grep -q '^TIME_ENTRIES_DATA_PATH=' "$DATA_DIR/vocabulary-api.env"; then
    EXISTING_VOCAB_ADMIN_KEY=$(grep '^VOCAB_ADMIN_KEY=' "$DATA_DIR/vocabulary-api.env" | head -n 1 | cut -d= -f2-)
    cat >> "$DATA_DIR/vocabulary-api.env" <<EOF
TIME_ENTRIES_DATA_PATH=$DATA_DIR/time-entries.json
TIME_ENTRIES_ADMIN_KEY=$EXISTING_VOCAB_ADMIN_KEY
EOF
    echo "Added Time Tracking API settings to $DATA_DIR/vocabulary-api.env"
fi
if ! grep -q '^URINE_LOG_DATA_PATH=' "$DATA_DIR/vocabulary-api.env"; then
    EXISTING_VOCAB_ADMIN_KEY=$(grep '^VOCAB_ADMIN_KEY=' "$DATA_DIR/vocabulary-api.env" | head -n 1 | cut -d= -f2-)
    cat >> "$DATA_DIR/vocabulary-api.env" <<EOF
URINE_LOG_DATA_PATH=$DATA_DIR/urine-log.json
URINE_LOG_ADMIN_KEY=$EXISTING_VOCAB_ADMIN_KEY
EOF
    echo "Added urine log API settings to $DATA_DIR/vocabulary-api.env"
fi
if ! grep -q '^WATER_LOG_DATA_PATH=' "$DATA_DIR/vocabulary-api.env"; then
    EXISTING_VOCAB_ADMIN_KEY=$(grep '^VOCAB_ADMIN_KEY=' "$DATA_DIR/vocabulary-api.env" | head -n 1 | cut -d= -f2-)
    cat >> "$DATA_DIR/vocabulary-api.env" <<EOF
WATER_LOG_DATA_PATH=$DATA_DIR/water-log.json
WATER_LOG_ADMIN_KEY=$EXISTING_VOCAB_ADMIN_KEY
EOF
    echo "Added water log API settings to $DATA_DIR/vocabulary-api.env"
fi
if ! grep -q '^SMART_SHOPPING_DATA_PATH=' "$DATA_DIR/vocabulary-api.env"; then
    EXISTING_VOCAB_ADMIN_KEY=$(grep '^VOCAB_ADMIN_KEY=' "$DATA_DIR/vocabulary-api.env" | head -n 1 | cut -d= -f2-)
    cat >> "$DATA_DIR/vocabulary-api.env" <<EOF
SMART_SHOPPING_DATA_PATH=$DATA_DIR/smart-shopping.json
SMART_SHOPPING_ADMIN_KEY=$EXISTING_VOCAB_ADMIN_KEY
EOF
fi

if ! grep -q '^QUESTION_PROGRESS_DATA_PATH=' "$DATA_DIR/vocabulary-api.env"; then
    cat >> "$DATA_DIR/vocabulary-api.env" <<EOF
QUESTION_PROGRESS_DATA_PATH=$DATA_DIR/question-progress.json
EOF
    echo "Added Citizenship Question Progress API settings to $DATA_DIR/vocabulary-api.env"
fi

if ! grep -q '^WORD_PROGRESS_DATA_PATH=' "$DATA_DIR/vocabulary-api.env"; then
    echo "WORD_PROGRESS_DATA_PATH=$DATA_DIR/word-progress.json" >> "$DATA_DIR/vocabulary-api.env"
fi

if ! grep -q '^OPENAI_API_KEY=' "$DATA_DIR/vocabulary-api.env"; then
    cat >> "$DATA_DIR/vocabulary-api.env" <<EOF
OPENAI_API_KEY=${OPENAI_API_KEY:-}
OPENAI_VOCAB_MODEL=${OPENAI_VOCAB_MODEL:-gpt-4o-mini}
EOF
    echo "Added OpenAI vocabulary auto-fill settings to $DATA_DIR/vocabulary-api.env"
fi

if ! grep -q '^LEARNING_ENGLISH_CUSTOM_DATA_PATH=' "$DATA_DIR/vocabulary-api.env"; then
    EXISTING_VOCAB_ADMIN_KEY=$(grep '^VOCAB_ADMIN_KEY=' "$DATA_DIR/vocabulary-api.env" | head -n 1 | cut -d= -f2-)
    cat >> "$DATA_DIR/vocabulary-api.env" <<EOF
LEARNING_ENGLISH_CUSTOM_DATA_PATH=$DATA_DIR/learning-english-custom.json
LEARNING_ENGLISH_CUSTOM_PUBLIC_PATH=$WEB_ROOT/data/learning-english-custom.json
LEARNING_ENGLISH_CUSTOM_ADMIN_KEY=$EXISTING_VOCAB_ADMIN_KEY
EOF
    echo "Added Learning English custom content API settings to $DATA_DIR/vocabulary-api.env"
fi

if [ -n "${OPENAI_API_KEY:-}" ]; then
    python3 - "$DATA_DIR/vocabulary-api.env" "$OPENAI_API_KEY" "${OPENAI_VOCAB_MODEL:-gpt-4o-mini}" <<'PY'
from pathlib import Path
import sys

path = Path(sys.argv[1])
api_key = sys.argv[2]
model = sys.argv[3]
lines = path.read_text(encoding="utf-8").splitlines()
updates = {
    "OPENAI_API_KEY": api_key,
    "OPENAI_VOCAB_MODEL": model,
}
seen = set()
new_lines = []
for line in lines:
    key = line.split("=", 1)[0] if "=" in line else ""
    if key in updates:
        new_lines.append(f"{key}={updates[key]}")
        seen.add(key)
    else:
        new_lines.append(line)
for key, value in updates.items():
    if key not in seen:
        new_lines.append(f"{key}={value}")
path.write_text("\n".join(new_lines) + "\n", encoding="utf-8")
PY
    echo "Updated OpenAI vocabulary auto-fill key from deploy environment."
fi

# 5. Apply standard directory permissions
echo "🔒 Adjusting folder permissions..."
sudo chown -R "$CURRENT_USER":"$CURRENT_USER" "$WEB_ROOT"
mkdir -p "$WEB_ROOT/data"
cp "$DATA_DIR/vocabulary-overrides.json" "$WEB_ROOT/data/vocabulary-overrides.json"
cp "$DATA_DIR/learning-english-custom.json" "$WEB_ROOT/data/learning-english-custom.json"
chmod 644 "$WEB_ROOT/data/vocabulary-overrides.json" "$WEB_ROOT/data/learning-english-custom.json"

echo "🔁 Starting supervised vocabulary API..."
/bin/bash "$BUILD_DIR/scripts/install-personal-api-service.sh"

# The API installer above enables user lingering. The relay has its own unit,
# a clean environment and only in-memory handoffs. Preserve pending handoffs
# across unrelated deployments by restarting only for a code or unit change.
RELAY_SERVICE=personal-quickbooks-relay.service
RELAY_UNIT="$HOME/.config/systemd/user/$RELAY_SERVICE"
RELAY_SUM=$(sha256sum "$BUILD_DIR/server/financial_compass/relay.py")
RELAY_CONFIG=$(cat <<UNIT
# relay.py ${RELAY_SUM%% *}
[Unit]
Description=Personal QuickBooks OAuth relay

[Service]
Type=exec
ExecStart=/usr/bin/env -i /usr/bin/python3 -I -B %h/personal/server/financial_compass/relay.py
Restart=on-failure
RestartSec=5
UMask=0077
LimitCORE=0
NoNewPrivileges=yes
RestrictAddressFamilies=AF_INET
RestrictSUIDSGID=yes
LockPersonality=yes
MemoryDenyWriteExecute=yes
StandardOutput=null
StandardError=null

[Install]
WantedBy=default.target
UNIT
)
if ! cmp -s "$RELAY_UNIT" <(printf '%s\n' "$RELAY_CONFIG"); then
    printf '%s\n' "$RELAY_CONFIG" > "$RELAY_UNIT"
    systemctl --user daemon-reload
    systemctl --user restart "$RELAY_SERVICE"
else
    systemctl --user start "$RELAY_SERVICE"
fi
systemctl --user enable "$RELAY_SERVICE"
sleep 1
systemctl --user is-active --quiet "$RELAY_SERVICE"

# 6. Write/Verify the Nginx Configuration Block
# Keep the existing TLS listener during a deploy, including when ACME is offline.
# A new host still uses the HTTP bootstrap and Certbot installer below.
SITE_CONF="/etc/nginx/sites-available/$NGINX_CONF"
LISTENER="listen 80;"
REDIRECT=""
if [ -f "$SITE_CONF" ] && grep -Eq '^[[:space:]]*listen .*443' "$SITE_CONF"; then
    CERT_DIR="/etc/letsencrypt/live/$DOMAIN"
    if ! grep -Fq "ssl_certificate $CERT_DIR/fullchain.pem;" "$SITE_CONF" ||
       ! grep -Fq "ssl_certificate_key $CERT_DIR/privkey.pem;" "$SITE_CONF"; then
        echo "Unexpected certificate paths. Leaving the current nginx configuration intact." >&2
        exit 1
    fi
    LISTENER="listen 443 ssl;
    ssl_certificate $CERT_DIR/fullchain.pem;
    ssl_certificate_key $CERT_DIR/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;"
    REDIRECT="server {
    listen 80;
    server_name $DOMAIN;
    location ^~ /api/financial-compass/quickbooks/ {
        access_log off;
        error_log /dev/null;
        return 404;
    }
    location / { return 301 https://$DOMAIN\$request_uri; }
}"
fi
echo "🌐 Ensuring Nginx server configuration is updated..."
sudo tee /etc/nginx/sites-available/$NGINX_CONF > /dev/null <<EOF
server {
    $LISTENER
    server_name $DOMAIN;

    root $WEB_ROOT;
    index index.html;

    location / {
        try_files \$uri \$uri/ =404;
        expires -1;
        add_header Cache-Control "no-store, no-cache, must-revalidate, max-age=0";
    }

    # OAuth codes and tickets must stay out of both request and error logs.
    location = /api/financial-compass/quickbooks/callback {
        access_log off;
        error_log /dev/null;
        if (\$https != on) { return 404; }
        if (\$request_method != GET) { return 405; }
        proxy_pass http://127.0.0.1:18766;
        proxy_http_version 1.1;
        proxy_pass_request_headers off;
        proxy_pass_request_body off;
        proxy_set_header Content-Length "";
        proxy_next_upstream off;
        proxy_redirect off;
        proxy_cache off;
        proxy_buffering off;
        proxy_hide_header Cache-Control;
        add_header Cache-Control "no-store" always;
    }

    location = /api/financial-compass/quickbooks/claim {
        access_log off;
        error_log /dev/null;
        if (\$https != on) { return 404; }
        if (\$request_method != POST) { return 405; }
        client_max_body_size 1k;
        client_body_buffer_size 1k;
        proxy_pass http://127.0.0.1:18766;
        proxy_http_version 1.1;
        proxy_pass_request_headers off;
        proxy_set_header Content-Type \$http_content_type;
        proxy_next_upstream off;
        proxy_redirect off;
        proxy_cache off;
        proxy_buffering off;
        proxy_hide_header Cache-Control;
        add_header Cache-Control "no-store" always;
    }

    location = /api/books {
        client_max_body_size 8m;
        access_log off;
        proxy_pass http://127.0.0.1:$VOCAB_API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header Authorization \$http_authorization;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location = /api/books/session {
        client_max_body_size 1k;
        access_log off;
        proxy_pass http://127.0.0.1:$VOCAB_API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header Authorization \$http_authorization;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location = /api/books/assist {
        client_max_body_size 256k;
        access_log off;
        proxy_pass http://127.0.0.1:$VOCAB_API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header Authorization \$http_authorization;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location = /api/logic/open {
        client_max_body_size 48k;
        access_log off;
        proxy_pass http://127.0.0.1:$VOCAB_API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header Authorization \$http_authorization;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location = /api/logic/progress {
        client_max_body_size 512k;
        access_log off;
        proxy_pass http://127.0.0.1:$VOCAB_API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header Authorization \$http_authorization;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location = /api/traveling {
        client_max_body_size 1600k;
        access_log off;
        proxy_pass http://127.0.0.1:$VOCAB_API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header Authorization \$http_authorization;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location = /api/traveling/notes {
        client_max_body_size 200k;
        access_log off;
        proxy_pass http://127.0.0.1:$VOCAB_API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header Authorization \$http_authorization;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location = /api/vocabulary-overrides {
        proxy_pass http://127.0.0.1:$VOCAB_API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location = /api/life-journal {
        client_max_body_size 12m;
        access_log off;
        proxy_pass http://127.0.0.1:$VOCAB_API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header Authorization \$http_authorization;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location = /api/life-events {
        proxy_pass http://127.0.0.1:$VOCAB_API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location = /api/time-entries {
        client_max_body_size 16m;
        proxy_pass http://127.0.0.1:$VOCAB_API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location = /api/time-entries/tracker {
        client_max_body_size 16k;
        proxy_pass http://127.0.0.1:$VOCAB_API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location = /api/time-entries/tracker/history {
        client_max_body_size 16k;
        proxy_pass http://127.0.0.1:$VOCAB_API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location = /api/time-command {
        client_max_body_size 16k;
        proxy_pass http://127.0.0.1:$VOCAB_API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    # The native tracker uses local storage. Keep old bookmarks and shortcuts
    # from reaching the shared API or being served cached dashboard content.
    location = /kpi-dashboard.html { return 410; }
    location = /api/kpi-day { access_log off; return 410; }
    location ^~ /api/urine-entries { access_log off; return 410; }
    location ^~ /api/water-entries { access_log off; return 410; }

    location = /api/smart-shopping {
        client_max_body_size 64m;
        proxy_pass http://127.0.0.1:$VOCAB_API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location = /api/smart-shopping/item {
        client_max_body_size 1m;
        proxy_pass http://127.0.0.1:$VOCAB_API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location = /api/learning-english/vocabulary-autofill {
        proxy_pass http://127.0.0.1:$VOCAB_API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location = /api/learning-english/custom {
        proxy_pass http://127.0.0.1:$VOCAB_API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location = /api/citizenship/word-progress {
        client_max_body_size 64k;
        proxy_pass http://127.0.0.1:$VOCAB_API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location ^~ /api/citizenship/question-progress {
        proxy_pass http://127.0.0.1:$VOCAB_API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location ~ /\. {
        deny all;
    }

    location ~* \.html\$ {
        expires -1;
        add_header Cache-Control "no-store, no-cache, must-revalidate, max-age=0";
    }

    location ~* \.(css|js|png|jpg|jpeg|gif|ico|svg)\$ {
        expires 1d;
        add_header Cache-Control "public, no-transform";
    }
}
$REDIRECT
EOF

# 7. Activate the configuration block if not already linked
if [ ! -f "/etc/nginx/sites-enabled/$NGINX_CONF" ]; then
    sudo ln -s /etc/nginx/sites-available/$NGINX_CONF /etc/nginx/sites-enabled/
fi

# 8. Safety check Nginx syntax and reload the server configuration
echo "🧪 Testing Nginx configuration rules..."
sudo nginx -t

echo "🔄 Reloading Nginx safely..."
sudo systemctl reload nginx

# 9. Secure with SSL via Certbot
echo "🔒 Confirming SSL status via Certbot..."
# Avoid a dependency on ACME availability while the installed certificate
# is trusted, matches this domain, and has more than 30 days remaining.
if [ -n "$REDIRECT" ] && (
    set -o pipefail
    openssl s_client -connect 127.0.0.1:443 -servername "$DOMAIN" \
        -verify_hostname "$DOMAIN" -verify_return_error </dev/null 2>/dev/null |
        openssl x509 -noout -checkend 2592000
); then
    echo "Existing HTTPS certificate verified for $DOMAIN."
else
    sudo certbot --nginx -d "$DOMAIN" --keep-until-expiring --non-interactive --agree-tos --register-unsafely-without-email
fi

# Certbot can rewrite the active server block. Re-apply API upload limits after
# its nginx installer runs so sync endpoints retain their intended payload sizes.
echo "📦 Ensuring API upload limits are active..."
TMP_NGINX_CONF=$(mktemp)
python3 - "/etc/nginx/sites-available/$NGINX_CONF" > "$TMP_NGINX_CONF" <<'PY'
from pathlib import Path
import sys

path = Path(sys.argv[1])
text = path.read_text()
import re

# A restored Certbot configuration may predate the authenticated journal.
if not re.search(r"location\s+=\s+/api/life-journal\s*\{", text):
    marker = "    location = /api/life-events {"
    if marker not in text:
        raise SystemExit("missing nginx insertion point for /api/life-journal")
    text = text.replace(marker, """    location = /api/life-journal {
        client_max_body_size 12m;
        access_log off;
        proxy_pass http://127.0.0.1:8016;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header Authorization $http_authorization;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

""" + marker, 1)

for retired in ("= /kpi-dashboard.html", "= /api/kpi-day", "^~ /api/urine-entries", "^~ /api/water-entries"):
    if not re.search(r"location\s+" + re.escape(retired) + r"\s*\{[^}]*return 410;", text):
        raise SystemExit(f"missing retired route {retired}")

for endpoint, limit in (("books", "8m"), ("books/assist", "256k"), ("time-entries", "16m"), ("time-entries/tracker", "16k"), ("smart-shopping", "64m"), ("citizenship/word-progress", "64k"), ("logic/progress", "512k"), ("logic/open", "48k")):
    pattern = re.compile(r"(location = /api/" + re.escape(endpoint) + r" \{)([^}]*)(\})")
    if not pattern.search(text):
        raise SystemExit(f"missing /api/{endpoint} nginx location")
    def update_limit(match):
        body = re.sub(r"[ \t]*client_max_body_size\s+[^;]+;[ \t]*\n?", "", match.group(2))
        return match.group(1) + f"\n        client_max_body_size {limit};" + body + match.group(3)
    text = pattern.sub(update_limit, text)
print(text, end="")
PY
sudo tee "/etc/nginx/sites-available/$NGINX_CONF" > /dev/null < "$TMP_NGINX_CONF"
rm -f "$TMP_NGINX_CONF"

sudo nginx -t
sudo systemctl reload nginx

# Publish only after the entire release is available.
python3 "$BUILD_DIR/scripts/site-revisions.py" "$WEB_ROOT"

echo "=================================================="
echo "🎉 Success! Your multi-page site is live at: https://$DOMAIN"
echo "=================================================="
