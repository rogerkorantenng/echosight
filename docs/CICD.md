# CI/CD Setup Guide

EchoSight uses GitHub Actions for continuous integration and deployment.

## Workflows

| Workflow | Trigger | Actions |
|----------|---------|---------|
| `backend.yml` | Push to `backend/**` | Test → Build Docker → Push ECR → Deploy App Runner |
| `dashboard.yml` | Push to `dashboard/**` | Test → Build → Deploy Amplify |
| `extension.yml` | Push to `extension/**` | Test → Build → Upload artifact |

## Required GitHub Secrets

Go to your repository → Settings → Secrets and variables → Actions → New repository secret

| Secret | Value | Description |
|--------|-------|-------------|
| `AWS_ACCESS_KEY_ID` | Your AWS access key | IAM user with ECR/App Runner/Amplify access |
| `AWS_SECRET_ACCESS_KEY` | Your AWS secret key | Corresponding secret key |
| `AWS_ACCOUNT_ID` | `854924711083` | Your AWS account ID |

## IAM Permissions Required

The IAM user needs these permissions:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "ecr:GetAuthorizationToken",
        "ecr:BatchCheckLayerAvailability",
        "ecr:GetDownloadUrlForLayer",
        "ecr:BatchGetImage",
        "ecr:PutImage",
        "ecr:InitiateLayerUpload",
        "ecr:UploadLayerPart",
        "ecr:CompleteLayerUpload"
      ],
      "Resource": "*"
    },
    {
      "Effect": "Allow",
      "Action": [
        "apprunner:StartDeployment",
        "apprunner:DescribeService"
      ],
      "Resource": "arn:aws:apprunner:us-east-1:*:service/echosight-*"
    },
    {
      "Effect": "Allow",
      "Action": [
        "amplify:CreateDeployment",
        "amplify:StartDeployment",
        "amplify:GetJob"
      ],
      "Resource": "arn:aws:amplify:us-east-1:*:apps/d3b70blj8317cd/*"
    }
  ]
}
```

## How It Works

### Backend Deployment
1. Push code to `backend/` folder
2. GitHub Actions runs tests and linting
3. Builds Docker image
4. Pushes to ECR with commit SHA tag
5. Triggers App Runner deployment

### Dashboard Deployment
1. Push code to `dashboard/` folder
2. GitHub Actions runs type checking
3. Builds production bundle
4. Uploads to Amplify
5. Starts Amplify deployment

### Extension Build
1. Push code to `extension/` folder
2. GitHub Actions runs type checking
3. Builds extension
4. Uploads as artifact (download from Actions tab)

## Manual Deployment

If you need to deploy manually:

```bash
# Backend
cd backend
docker build -t echosight-api .
docker tag echosight-api:latest 854924711083.dkr.ecr.us-east-1.amazonaws.com/echosight-api:latest
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin 854924711083.dkr.ecr.us-east-1.amazonaws.com
docker push 854924711083.dkr.ecr.us-east-1.amazonaws.com/echosight-api:latest

# Dashboard
cd dashboard
npm run build
cd dist && zip -r ../build.zip .
# Upload via AWS Console or CLI
```

## Monitoring Deployments

- **App Runner**: https://console.aws.amazon.com/apprunner
- **Amplify**: https://console.aws.amazon.com/amplify
- **GitHub Actions**: Your repo → Actions tab
