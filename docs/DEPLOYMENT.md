# EchoSight Deployment Guide

## Quick Deploy Options

### Option 1: Render (Recommended for Hackathons)

**Backend:**
1. Connect your GitHub repo to [Render](https://render.com)
2. Create a new Web Service
3. Set root directory to `backend`
4. Use the render.yaml configuration (auto-detected)
5. Add environment variables:
   - `AWS_ACCESS_KEY_ID` (optional, for Nova AI)
   - `AWS_SECRET_ACCESS_KEY` (optional, for Nova AI)

**Dashboard:**
1. Deploy to Vercel or Netlify
2. Set `VITE_API_URL` to your Render backend URL

### Option 2: Vercel + Railway

**Backend (Railway):**
```bash
cd backend
railway init
railway up
```

**Dashboard (Vercel):**
```bash
cd dashboard
vercel --prod
```
Set `VITE_API_URL` environment variable to your Railway URL.

### Option 3: Docker Compose (Self-hosted)

```bash
# Build and run all services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

Access:
- Backend API: http://localhost:8000
- Dashboard: http://localhost:3000

### Option 4: AWS (Full Production)

**Prerequisites:**
- AWS CLI configured
- ECR repository created
- ECS cluster or App Runner configured

**Backend to AWS App Runner:**
```bash
cd backend

# Build and push Docker image
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin <account>.dkr.ecr.us-east-1.amazonaws.com
docker build -t echosight-api .
docker tag echosight-api:latest <account>.dkr.ecr.us-east-1.amazonaws.com/echosight-api:latest
docker push <account>.dkr.ecr.us-east-1.amazonaws.com/echosight-api:latest

# Deploy with App Runner (via console or CLI)
```

**Dashboard to AWS Amplify:**
```bash
cd dashboard
amplify init
amplify add hosting
amplify publish
```

## Environment Variables

### Backend
| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | Yes | Database connection string |
| `JWT_SECRET_KEY` | Yes | Secret for JWT tokens |
| `AWS_ACCESS_KEY_ID` | No | For Amazon Nova AI |
| `AWS_SECRET_ACCESS_KEY` | No | For Amazon Nova AI |
| `AWS_REGION` | No | AWS region (default: us-east-1) |

### Dashboard
| Variable | Required | Description |
|----------|----------|-------------|
| `VITE_API_URL` | Yes | Backend API URL |

## Chrome Extension

The extension is not deployed to a server - users load it locally:

1. Build the extension:
   ```bash
   cd extension
   npm run build
   ```

2. Load in Chrome:
   - Go to `chrome://extensions`
   - Enable "Developer mode"
   - Click "Load unpacked"
   - Select the `extension/dist` folder

For Chrome Web Store publishing, follow the [official guide](https://developer.chrome.com/docs/webstore/publish/).

## Post-Deployment Checklist

- [ ] Backend health endpoint responding: `GET /health`
- [ ] Dashboard loads and shows analytics
- [ ] Extension can connect to backend (update `BACKEND_URL` if needed)
- [ ] CORS configured for production domains
- [ ] HTTPS enabled on all endpoints
- [ ] Environment variables secured
