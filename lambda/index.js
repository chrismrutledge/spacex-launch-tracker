/**
 * Main Lambda entry point for the SpaceX Launch Tracker Alexa Skill.
 *
 * This single Lambda handles two event sources:
 * 1. Alexa Skill requests (voice interactions)
 * 2. CloudWatch Scheduled Events (periodic launch check & notifications)
 */
const Alexa = require('ask-sdk-core');

// Handlers
const { LaunchRequestHandler, HelpIntentHandler, CancelAndStopIntentHandler, FallbackIntentHandler, SessionEndedRequestHandler, ErrorHandler } = require('./handlers/commonHandlers');
const { NextLaunchIntentHandler, UpcomingLaunchesIntentHandler } = require('./handlers/launchHandlers');
const { SetNotificationIntentHandler, CheckNotificationIntentHandler, DisableNotificationIntentHandler } = require('./handlers/reminderHandlers');
const { handleScheduledEvent } = require('./scheduled');

// ── Alexa Skill builder ─────────────────────────────────────────────────────

const skill = Alexa.SkillBuilders.custom()
  .addRequestHandlers(
    LaunchRequestHandler,
    NextLaunchIntentHandler,
    UpcomingLaunchesIntentHandler,
    SetNotificationIntentHandler,
    CheckNotificationIntentHandler,
    DisableNotificationIntentHandler,
    HelpIntentHandler,
    CancelAndStopIntentHandler,
    FallbackIntentHandler,
    SessionEndedRequestHandler
  )
  .addErrorHandlers(ErrorHandler)
  .withApiClient(new Alexa.DefaultApiClient())
  .create();

// ── Lambda handler ──────────────────────────────────────────────────────────

exports.handler = async (event, context) => {
  console.log('Received event:', JSON.stringify(event, null, 2));

  // CloudWatch Scheduled Event — check for upcoming launches and send notifications
  if (event.source === 'aws.events' || event['detail-type'] === 'Scheduled Event') {
    return handleScheduledEvent(event, context);
  }

  // Alexa Skill Request
  return skill.invoke(event, context);
};
