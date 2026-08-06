# Nginx TLS Termination Setup

This directory contains nginx configuration for production TLS termination.

## 🔒 TLS Certificate Setup

### Option 1: Let's Encrypt (Recommended for Production)

Let's Encrypt provides free, automated TLS certificates. Use Certbot for easy setup:

```bash
# Install Certbot (varies by OS)
# Ubuntu/Debian:
sudo apt-get update
sudo apt-get install certbot

# Generate certificates (replace with your domain)
sudo certbot certonly --standalone -d uatpilot.example.com

# Certificates will be placed in:
# /etc/letsencrypt/live/yourdomain.com/fullchain.pem
# /etc/letsencrypt/live/yourdomain.com/privkey.pem
```

**Update docker-compose.prod.yaml** to mount Let's Encrypt certificates:
```yaml
nginx:
  volumes:
    - /etc/letsencrypt:/etc/letsencrypt:ro
```

**Update nginx.conf** with Let's Encrypt certificate paths:
```nginx
ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;
```

**Automatic Renewal:**
Certbot installs a systemd timer/cron job that automatically renews certificates before expiry.

### Option 2: Commercial Certificate Authority

1. Purchase a certificate from a trusted CA (DigiCert, Sectigo, etc.)
2. Follow CA instructions to generate CSR and obtain certificates
3. Place certificates in `./nginx/certs/` directory:
   - `cert.pem` (certificate)
   - `key.pem` (private key)
   - `chain.pem` (certificate chain, if provided)

### Option 3: Self-Signed Certificates (Development/Testing ONLY)

⚠️ **Not suitable for production** - browsers will show security warnings

```bash
# Create certs directory if it doesn't exist
mkdir -p nginx/certs

# Generate self-signed certificate (valid for 365 days)
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout nginx/certs/key.pem \
  -out nginx/certs/cert.pem \
  -subj "/C=US/ST=State/L=City/O=Organization/CN=localhost"
```

## 📝 Configuration Steps

### 1. Update Domain Name

Edit `nginx/nginx.conf` and replace placeholders:
```nginx
server_name _;  # Change to: server_name uatpilot.example.com;
```

### 2. Place Certificates

Choose one of the certificate options above and ensure certificates are accessible to nginx.

### 3. Update Environment Variables

Ensure your `.env` files have the correct `DOMAIN` variable:
```bash
DOMAIN=uatpilot.example.com
```

### 4. Deploy

```bash
# Start production stack
docker compose -f docker-compose.prod.yaml up -d

# Check nginx logs
docker compose -f docker-compose.prod.yaml logs nginx

# Verify HTTPS is working
curl -k https://localhost  # Use your domain in production
```

## 🔥 Firewall Configuration

Ensure your firewall allows:
- Port 80 (HTTP) - for redirect to HTTPS and Let's Encrypt challenges
- Port 443 (HTTPS) - for secure application access

```bash
# Example: UFW (Ubuntu)
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp

# Example: firewalld (RHEL/CentOS)
sudo firewall-cmd --permanent --add-service=http
sudo firewall-cmd --permanent --add-service=https
sudo firewall-cmd --reload
```

## 📊 Security Headers

The nginx configuration includes modern security headers:
- `Strict-Transport-Security` (HSTS) - forces HTTPS
- `X-Frame-Options` - prevents clickjacking
- `X-Content-Type-Options` - prevents MIME sniffing
- `Content-Security-Policy` - controls resource loading

Review and adjust these based on your security requirements.

## 🔧 Troubleshooting

### Certificate Issues

```bash
# Check certificate validity
openssl x509 -in nginx/certs/cert.pem -text -noout

# Test SSL configuration
openssl s_client -connect localhost:443 -servername yourdomain.com
```

### Nginx Configuration Test

```bash
# Test nginx config without restarting
docker compose -f docker-compose.prod.yaml exec nginx nginx -t

# Reload nginx after config changes
docker compose -f docker-compose.prod.yaml exec nginx nginx -s reload
```

### View Logs

```bash
# Nginx access logs
docker compose -f docker-compose.prod.yaml logs -f nginx

# Check for SSL/TLS errors
docker compose -f docker-compose.prod.yaml exec nginx tail -f /var/log/nginx/error.log
```

## 📚 Additional Resources

- [Mozilla SSL Configuration Generator](https://ssl-config.mozilla.org/)
- [Let's Encrypt Documentation](https://letsencrypt.org/docs/)
- [Nginx SSL/TLS Best Practices](https://nginx.org/en/docs/http/configuring_https_servers.html)
- [SSL Labs Server Test](https://www.ssllabs.com/ssltest/) - test your SSL configuration

## 🎯 Production Checklist

- [ ] Real TLS certificates installed (not self-signed)
- [ ] Domain name configured in nginx.conf
- [ ] Environment variables updated with production values
- [ ] Firewall rules configured (ports 80, 443)
- [ ] Certificate auto-renewal configured (if using Let's Encrypt)
- [ ] Security headers reviewed and customized
- [ ] SSL/TLS configuration tested (Mozilla Observatory, SSL Labs)
- [ ] Backup strategy for certificates and private keys
- [ ] Monitoring/alerting for certificate expiry
