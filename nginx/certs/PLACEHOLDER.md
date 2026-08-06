# TLS Certificate Placeholder

⚠️ **This directory must contain TLS certificates before deploying to production.**

## Required Files

Place your TLS certificates in this directory with the following names:
- `cert.pem` - Your TLS certificate (or `fullchain.pem` for Let's Encrypt)
- `key.pem` - Your private key (or `privkey.pem` for Let's Encrypt)

## NEVER Commit Certificates to Git

The `.gitignore` file in the parent directory ensures that `.pem`, `.key`, `.crt`, and `.cert` files are never committed to version control.

## For Development/Testing Only

To generate self-signed certificates for local testing:

```bash
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout key.pem \
  -out cert.pem \
  -subj "/C=US/ST=State/L=City/O=Organization/CN=localhost"
```

⚠️ Self-signed certificates will show browser warnings and should **never** be used in production.

## For Production

See the main README.md in the nginx directory for instructions on:
- Using Let's Encrypt (recommended)
- Using commercial certificates
- Configuring automatic renewal

---

**Security Note:** Private keys (`key.pem`, `privkey.pem`) must be kept secure. Unauthorized access to these files can compromise your entire application's security.
