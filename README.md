# SpaceX Launch Tracker — Alexa Skill

An Alexa Skill that tracks SpaceX launches and sends configurable notifications to your Echo devices before each launch.

## What It Does

- **"Alexa, open SpaceX Tracker"** → Welcome + options
- **"What is the next launch?"** → Details on the next SpaceX launch
- **"Upcoming launches"** → Lists the next 5 launches with dates
- **"Set notifications for 1 hour before"** → Alerts you 1 hour before each launch
- **"Set notifications for 30 minutes before"** → Change the lead time
- **"Check my notifications"** → See your current settings
- **"Stop notifications"** → Turn off alerts

## Architecture

```
┌─────────────────────────┐
│   Alexa / Echo Device   │
└────────┬────────────────┘
         │ Voice Request
         ▼
┌─────────────────────────┐     ┌──────────────────────┐
│   AWS Lambda Function   │◄────│  CloudWatch Events   │
│  (Skill + Scheduled)    │     │  (every 15 minutes)  │
└────┬──────────┬─────────┘     └──────────────────────┘
     │          │
     ▼          ▼
┌─────────┐ ┌──────────────┐
│ DynamoDB │ │ Launch Lib 2 │
│ (prefs + │ │    API       │
│  cache)  │ │ + spacex.com │
└─────────┘ └──────────────┘
     │
     ▼
┌──────────────────────────┐
│ Alexa Proactive Events   │
│ API + Reminders API      │
│ → Echo device alerts     │
└──────────────────────────┘
```

**Data Sources:**
- **Primary:** [Launch Library 2 API](https://thespacedevs.com/llapi) — free tier (15 req/hr), provides exact launch times
- **Fallback:** Scraping [spacex.com/launches](https://www.spacex.com/launches) — approximate dates only

**Notification Methods:**
- **Proactive Events API** — Automatic notifications pushed to Echo devices (even when skill isn't active)
- **Reminders API** — On-device reminders created during skill sessions

## Prerequisites

1. **AWS Account** with CLI configured (`aws configure`)
2. **AWS SAM CLI** installed ([install guide](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html))
3. **Node.js 18+** installed
4. **Amazon Developer Account** ([developer.amazon.com](https://developer.amazon.com))

## Setup Guide

### Step 1: Create the Alexa Skill

1. Go to the [Alexa Developer Console](https://developer.amazon.com/alexa/console/ask)
2. Click **Create Skill**
3. Enter name: **SpaceX Launch Tracker**
4. Choose **Custom** model, **Provision your own** backend
5. Click **Create Skill**, then choose **Start from Scratch**

### Step 2: Configure the Interaction Model

1. In the Alexa Console, go to **Build** → **Interaction Model** → **JSON Editor**
2. Paste the contents of `models/en-US.json`
3. Click **Save Model** then **Build Model**

### Step 3: Deploy the AWS Backend

```bash
cd spacex-launch-tracker

# Install dependencies
npm install

# Deploy with SAM (first time — interactive guided setup)
sam build && sam deploy --guided
```

During guided deployment, you'll be prompted for:
- **Stack Name:** `spacex-launch-tracker`
- **AWS Region:** `us-east-1` (recommended — closest to Alexa services)
- **AlexaSkillId:** Your skill ID from the Alexa Console (found under **Endpoint** or skill overview, starts with `amzn1.ask.skill.`)
- **AlexaClientId:** From Alexa Console → **Build** → **Permissions** → scroll down to find Client ID
- **AlexaClientSecret:** Same section, Client Secret

### Step 4: Connect the Skill to Lambda

1. After `sam deploy` completes, copy the **AlexaSkillFunctionArn** from the outputs
2. In the Alexa Console, go to **Endpoint**
3. Select **AWS Lambda ARN**
4. Paste the ARN in the **Default Region** field
5. Click **Save Endpoints**

### Step 5: Enable Permissions

1. In the Alexa Console, go to **Build** → **Permissions**
2. Enable **Reminders** (read/write)
3. Under **Proactive Events**, ensure the skill has the `AMAZON.MessageAlert.Activated` event publication

### Step 6: Enable Notifications in Alexa App

1. Open the **Alexa app** on your phone
2. Go to **Skills & Games** → find **SpaceX Launch Tracker**
3. Tap **Settings** → enable **Notifications**
4. Also grant **Reminders** permission if prompted

### Step 7: Test It!

```bash
# Test locally with SAM
sam local invoke AlexaSkillFunction --event events/skill-event.json

# Or test in the Alexa Console
# Go to Test tab, enable testing, and type/say:
# "open spacex tracker"
# "what is the next launch"
# "set notifications for one hour before"
```

## Project Structure

```
spacex-launch-tracker/
├── lambda/
│   ├── index.js                  # Main Lambda entry point
│   ├── scheduled.js              # CloudWatch scheduled event handler
│   ├── handlers/
│   │   ├── commonHandlers.js     # Launch, Help, Stop, Error handlers
│   │   ├── launchHandlers.js     # NextLaunch, UpcomingLaunches intents
│   │   └── reminderHandlers.js   # Set/Check/Disable notification intents
│   └── services/
│       ├── launchService.js      # Fetch launches (API + scraper)
│       ├── dynamoService.js      # DynamoDB operations
│       └── notificationService.js# Proactive Events + Reminders APIs
├── models/
│   └── en-US.json                # Alexa interaction model (intents + slots)
├── skill-package/
│   └── skill.json                # Alexa Skill manifest
├── infrastructure/
│   └── template.yaml             # AWS SAM/CloudFormation template
├── events/                       # Sample events for local testing
│   ├── skill-event.json
│   └── scheduled-event.json
├── package.json
├── .env.example
└── README.md
```

## Configuration

### Notification Lead Time

Users configure their preferred notification time via voice:

| Command | Lead Time |
|---|---|
| "Set notifications for 30 minutes before" | 30 min |
| "Set notifications for 1 hour before" | 60 min |
| "Set notifications for 2 hours before" | 120 min |
| "Set notifications for 1 day before" | 1440 min |

The default (if no time is specified) is **1 hour before**.

### Polling Interval

The CloudWatch Events rule runs every **15 minutes** by default. To change this, edit the `Schedule` property in `infrastructure/template.yaml`:

```yaml
Schedule: rate(15 minutes)  # Change to rate(5 minutes), rate(1 hour), etc.
```

## Costs

This skill runs well within AWS Free Tier:
- **Lambda:** ~3,000 invocations/month (well under 1M free tier)
- **DynamoDB:** Minimal read/write (well under 25 RCU/WCU free tier)
- **CloudWatch Events:** Free for this volume
- **Launch Library 2 API:** Free tier (15 requests/hour)

## Troubleshooting

| Problem | Solution |
|---|---|
| "I couldn't find any launches" | Launch Library 2 API may be rate-limited. Wait a few minutes. |
| No notifications arriving | Check Alexa app → Skill Settings → Notifications is ON |
| Reminders not created | Grant Reminders permission in Alexa app for this skill |
| Proactive events not working | Verify ClientId/Secret in SAM parameters; check CloudWatch Logs |
| `sam deploy` fails | Ensure AWS CLI is configured: `aws sts get-caller-identity` |

## Going to Production

When ready to publish, change the Proactive Events endpoint in `notificationService.js`:

```javascript
// Change from:
`${ALEXA_API_BASE}/v1/proactiveEvents/stages/development`
// To:
`${ALEXA_API_BASE}/v1/proactiveEvents`
```

Then submit the skill for certification in the Alexa Developer Console.
